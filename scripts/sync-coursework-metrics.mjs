// Copies the numeric results quoted by the CS 3630 coursework pages from
// the private source-of-truth metrics files and recorded run CSVs into a small
// public snapshot.
// The metrics files are read from the source repository's HEAD commit, not
// from its working tree, so source.commit always names the bytes used.
// Usage:
//   node scripts/sync-coursework-metrics.mjs
//   node scripts/sync-coursework-metrics.mjs --check
// The source repository defaults to ~/Documents/CS3630 and can be overridden
// with CS3630_REPO.

import { execFileSync } from 'node:child_process'
import { readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const repo = process.env.CS3630_REPO ?? join(homedir(), 'Documents', 'CS3630')
const outputPath = resolve(root, 'src/data/coursework-metrics.json')
const metricsRelative = 'docs/preview/figures/metrics.json'
const rrtMetricsRelative = 'docs/preview/figures/rrt-metrics.json'
const lab4DataRelative = 'lab4_release/data'
const lab4SourceGlob = 'lab4_release/data/*/progress.csv'

const round = (value, digits) => Number(value.toFixed(digits))

function fail(message) {
  console.error(message)
  process.exit(1)
}

function git(args) {
  return execFileSync('git', ['-C', repo, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
}

function requireRepo() {
  let inside = ''
  try {
    inside = git(['rev-parse', '--is-inside-work-tree']).trim()
  } catch {
    fail(`CS3630 repository not found or not a git repository: ${repo}`)
  }
  if (inside !== 'true') fail(`CS3630 repository not found or not a git repository: ${repo}`)
}

function readCommittedJson(commit, relativePath) {
  let text
  try {
    text = git(['show', `${commit}:${relativePath}`])
  } catch {
    fail(`missing ${relativePath} in ${repo} at ${commit}`)
  }
  try {
    return JSON.parse(text)
  } catch {
    fail(`${relativePath} at ${commit} is not valid JSON`)
  }
}

function readCommittedText(commit, relativePath) {
  try {
    return git(['show', `${commit}:${relativePath}`])
  } catch {
    fail(`missing ${relativePath} in ${repo} at ${commit}`)
  }
}

function parseProgressCsv(text, relativePath) {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
  if (lines.length !== 2) {
    fail(`${relativePath} must have a header and exactly one data row, found ${Math.max(0, lines.length - 1)} data rows`)
  }
  const header = lines[0].split(',').map((column) => column.trim())
  const values = lines[1].split(',').map((value) => value.trim())
  if (header.length !== values.length) {
    fail(`${relativePath} header has ${header.length} columns but the data row has ${values.length}`)
  }
  const required = [
    'Eval_AverageReturn',
    'Initial_DataCollection_AverageReturn',
    'training loss',
  ]
  const row = Object.fromEntries(header.map((column, index) => [column, values[index]]))
  for (const column of required) {
    if (!(column in row)) fail(`${relativePath} is missing column ${column}`)
  }
  const numeric = {}
  for (const column of required) {
    const cell = row[column]
    // Number('') is 0, so an empty cell would otherwise pass as a real measurement.
    if (cell === undefined || cell === '') fail(`${relativePath} column ${column} is empty`)
    const value = Number(cell)
    if (!Number.isFinite(value)) fail(`${relativePath} column ${column} is not numeric`)
    numeric[column] = value
  }
  return {
    eval_average_return: numeric.Eval_AverageReturn,
    training_loss: numeric['training loss'],
    initial_data_collection_average_return: numeric.Initial_DataCollection_AverageReturn,
  }
}

function readLab4Runs(commit) {
  let directories
  try {
    directories = git(['ls-tree', '--name-only', `${commit}:${lab4DataRelative}`])
      .split(/\r?\n/)
      .map((name) => name.trim())
      .filter(Boolean)
  } catch {
    fail(`missing ${lab4DataRelative} in ${repo} at ${commit}`)
  }
  const runs = {}
  for (const directory of directories) {
    const relativePath = `${lab4DataRelative}/${directory}/progress.csv`
    const parsed = parseProgressCsv(readCommittedText(commit, relativePath), relativePath)
    const key = /(^|_)full($|_)/.test(directory) ? 'full' : 'short'
    if (runs[key]) fail(`more than one Lab 4 ${key} run under ${lab4DataRelative}`)
    runs[key] = parsed
  }
  if (!runs.short || !runs.full) fail(`expected one short and one full Lab 4 run under ${lab4DataRelative}`)
  if (runs.short.initial_data_collection_average_return !== runs.full.initial_data_collection_average_return) {
    fail('Lab 4 runs disagree on Initial_DataCollection_AverageReturn')
  }
  return {
    runs: {
      short: {
        eval_average_return: runs.short.eval_average_return,
        training_loss: runs.short.training_loss,
      },
      full: {
        eval_average_return: runs.full.eval_average_return,
        training_loss: runs.full.training_loss,
      },
    },
    expert_average_return: runs.short.initial_data_collection_average_return,
  }
}

function buildSnapshot(metrics, rrtMetrics, lab4, commit) {
  const hardFrames = metrics.frames
    .filter((frame) => frame.split === 'hard')
    .map((frame) => ({
      frame: frame.frame_id.replace(/^result_2018-08-24-/, ''),
      pq: frame.custom.pq,
      baseline_pq: frame.baseline.pq,
      tp: frame.custom.tp,
      fp: frame.custom.fp,
      fn: frame.custom.fn,
    }))

  const figureSlot = (slot) => {
    const figure = metrics.figures.find((item) => item.slot === slot)
    if (!figure) throw new Error(`Missing figure slot ${slot}`)
    return {
      frame: figure.frame_id.replace(/^result_2018-08-24-/, ''),
      custom_pq: figure.custom_pq,
      baseline_pq: figure.baseline_pq,
      gt_objects: figure.gt_objects,
      custom: {
        tp: figure.custom_counts.tp,
        fp: figure.custom_counts.fp,
        fn: figure.custom_counts.fn,
      },
      baseline: {
        tp: figure.baseline_counts.tp,
        fp: figure.baseline_counts.fp,
        fn: figure.baseline_counts.fn,
      },
    }
  }

  const convergenceFor = (maze) => {
    const entry = rrtMetrics.convergence.find((item) => item.maze === maze)
    if (!entry) throw new Error(`Missing convergence series for ${maze}`)
    const first = entry.samples[0]
    const optimal = entry.ta_optimal_cost
    return {
      first_node: first[0],
      first_cost: first[1],
      first_ratio: round(first[1] / optimal, 3),
      samples: entry.samples,
      ta_optimal_cost: optimal,
    }
  }

  const sampleCost = (series, node) => {
    const sample = series.samples.find((item) => item[0] === node)
    if (!sample) throw new Error(`Missing convergence sample at node ${node}`)
    return sample[1]
  }

  const maze1 = convergenceFor('maze1')
  const maze2 = convergenceFor('maze2')
  const maze3 = convergenceFor('maze3')
  const maze2NodeNear200 = 197
  const maze2NodeFinal = 529
  const maze2Cost197 = sampleCost(maze2, maze2NodeNear200)
  const maze2Cost529 = sampleCost(maze2, maze2NodeFinal)

  return {
    source: {
      files: [metricsRelative, rrtMetricsRelative, lab4SourceGlob],
      commit,
    },
    lab1: {
      protocol: {
        frames_per_split: metrics.protocol.frames_per_split,
        iou_threshold: metrics.protocol.iou_threshold,
      },
      splits: {
        easy: {
          custom: { mean_pq: metrics.splits.easy.custom.mean_pq },
          baseline: { mean_pq: metrics.splits.easy.baseline.mean_pq },
        },
        hard: {
          custom: {
            mean_pq: metrics.splits.hard.custom.mean_pq,
            tp: metrics.splits.hard.custom.tp,
            fp: metrics.splits.hard.custom.fp,
            fn: metrics.splits.hard.custom.fn,
          },
          baseline: {
            mean_pq: metrics.splits.hard.baseline.mean_pq,
            tp: metrics.splits.hard.baseline.tp,
            fp: metrics.splits.hard.baseline.fp,
            fn: metrics.splits.hard.baseline.fn,
          },
        },
      },
      hard_frames: hardFrames,
      figures: {
        'hard-a': figureSlot('hard-a'),
        'hard-b': figureSlot('hard-b'),
      },
    },
    lab3: {
      protocol: {
        seed: rrtMetrics.protocol.seed,
        node_floor_before_stopping: rrtMetrics.protocol.node_floor_before_stopping,
        node_ceiling: rrtMetrics.protocol.node_ceiling,
        smoothing_iterations: rrtMetrics.protocol.smoothing_iterations,
      },
      maps: rrtMetrics.maps.map((map) => ({
        maze: map.maze,
        cost: map.cost,
        ta_optimal_cost: map.ta_optimal_cost,
        ratio_to_optimal: map.ratio_to_optimal,
        nodes: map.nodes,
        smoothed_points: map.smoothed_points,
        smoothed_collisions: map.smoothed_collisions,
      })),
      convergence: {
        first_solution_node: {
          maze1: maze1.first_node,
          maze2: maze2.first_node,
          maze3: maze3.first_node,
        },
        first_solution_ratio: {
          maze1: maze1.first_ratio,
          maze2: maze2.first_ratio,
          maze3: maze3.first_ratio,
        },
        first_solution_cost: {
          maze1: maze1.first_cost,
          maze2: maze2.first_cost,
          maze3: maze3.first_cost,
        },
        maze2_cost_sample_nodes: {
          near_200: maze2NodeNear200,
          final: maze2NodeFinal,
        },
        maze2_cost_at_node_197: maze2Cost197,
        maze2_ratio_at_node_197: round(maze2Cost197 / maze2.ta_optimal_cost, 3),
        maze2_cost_from_node_529: maze2Cost529,
        maze2_ratio_from_node_529: round(maze2Cost529 / maze2.ta_optimal_cost, 3),
      },
    },
    lab4,
  }
}

async function main() {
  requireRepo()
  const commit = git(['rev-parse', 'HEAD']).trim()
  const metrics = readCommittedJson(commit, metricsRelative)
  const rrtMetrics = readCommittedJson(commit, rrtMetricsRelative)
  const lab4 = readLab4Runs(commit)
  const snapshot = buildSnapshot(metrics, rrtMetrics, lab4, commit)
  const serialized = `${JSON.stringify(snapshot, null, 2)}\n`

  if (process.argv.includes('--check')) {
    let current = ''
    try {
      current = await readFile(outputPath, 'utf8')
    } catch {
      fail('coursework-metrics.json is missing; run node scripts/sync-coursework-metrics.mjs')
    }
    if (current !== serialized) {
      fail('coursework-metrics.json is out of date; run node scripts/sync-coursework-metrics.mjs')
    }
    console.log('coursework-metrics.json matches metrics.json, rrt-metrics.json and the Lab 4 progress CSVs')
  } else {
    await writeFile(outputPath, serialized)
    console.log(`wrote ${outputPath}`)
  }
}

main().catch((error) => fail(error instanceof Error ? error.message : String(error)))

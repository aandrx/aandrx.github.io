// Copies the numeric results quoted by the two CS 3630 coursework pages from
// the private source-of-truth metrics files into a small public snapshot.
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

const round = (value, digits) => Number(value.toFixed(digits))

async function readJson(relativePath) {
  const text = await readFile(resolve(repo, relativePath), 'utf8')
  return JSON.parse(text)
}

function gitCommit() {
  return execFileSync('git', ['-C', repo, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
}

function buildSnapshot(metrics, rrtMetrics, commit) {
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
  const maze2Cost197 = sampleCost(maze2, 197)
  const maze2Cost529 = sampleCost(maze2, 529)

  return {
    source: {
      files: [metricsRelative, rrtMetricsRelative],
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
        maze2_cost_at_node_197: maze2Cost197,
        maze2_ratio_at_node_197: round(maze2Cost197 / maze2.ta_optimal_cost, 3),
        maze2_cost_from_node_529: maze2Cost529,
        maze2_ratio_from_node_529: round(maze2Cost529 / maze2.ta_optimal_cost, 3),
      },
    },
  }
}

const check = process.argv.includes('--check')
const metrics = await readJson(metricsRelative)
const rrtMetrics = await readJson(rrtMetricsRelative)
const snapshot = buildSnapshot(metrics, rrtMetrics, gitCommit())
const serialized = `${JSON.stringify(snapshot, null, 2)}\n`

if (check) {
  let current = ''
  try {
    current = await readFile(outputPath, 'utf8')
  } catch {
    console.error('coursework-metrics.json is missing; run node scripts/sync-coursework-metrics.mjs')
    process.exit(1)
  }
  if (current !== serialized) {
    console.error('coursework-metrics.json is out of date; run node scripts/sync-coursework-metrics.mjs')
    process.exit(1)
  }
  console.log('coursework-metrics.json matches metrics.json and rrt-metrics.json')
} else {
  await writeFile(outputPath, serialized)
  console.log(`wrote ${outputPath}`)
}

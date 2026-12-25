import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, stat } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import sharp from 'sharp'
import ts from 'typescript'

// The coursework pages render straight from src/data/coursework.json, so the
// failure mode worth catching is content drift: a figure pointing at a file that
// was never copied into public/, a panel declared at the wrong size, or a table
// whose footer does not line up with its head. These checks are cheap and run
// against the real files rather than a fixture.

const projectRoot = fileURLToPath(new URL('../', import.meta.url))
const source = JSON.parse(await readFile(join(projectRoot, 'src/data/coursework.json'), 'utf8'))
const metrics = JSON.parse(await readFile(join(projectRoot, 'src/data/coursework-metrics.json'), 'utf8'))
const entries = source.entries
const fixed = (value, digits) => value.toFixed(digits)
const round = (value, digits) => Number(value.toFixed(digits))

test('coursework entries have unique kebab-case slugs', () => {
  const slugs = entries.map((entry) => entry.slug)
  assert.deepEqual(new Set(slugs).size, slugs.length, 'slugs are unique')
  for (const slug of slugs) {
    assert.match(slug, /^[a-z0-9]+(-[a-z0-9]+)*$/, `${slug} is kebab-case`)
  }
})

test('every coursework entry states its own contribution and its limits', () => {
  for (const entry of entries) {
    if (entry.stats) {
      assert.equal(entry.stats.length, 3, `${entry.slug} has three headline stats`)
      for (const stat of entry.stats) {
        assert.ok(stat.value && stat.label, `${entry.slug} stat is complete`)
      }
    }
    assert.ok(entry.learning.trim().length > 0, `${entry.slug} states what the assignment taught`)
    assert.ok(entry.built.items.length > 0, `${entry.slug} lists what was built`)
    assert.ok(entry.staffProvided.length > 0, `${entry.slug} lists what the course provided`)
    assert.ok(entry.limits.paras.length > 0, `${entry.slug} states where it breaks`)
    assert.ok(entry.notes.paras.length > 0, `${entry.slug} documents how it was measured`)
    assert.ok(entry.summary.length <= 60, `${entry.slug} summary stays short enough for a row`)
    assert.doesNotMatch(entry.summary, /\d/, `${entry.slug} summary is plain language; results belong on its page`)
  }
})

test('coursework page states the course title and lists assignments in course order', () => {
  assert.equal(source.courseTitle, 'Introduction to Robotics and Perception')
  assert.deepEqual(entries.map((entry) => entry.tag), ['Lab 1', 'Project 2', 'Lab 3', 'Lab 4'])
})

test('coursework attribution avoids claiming scaffold or staff files as student work', () => {
  const rrt = entries.find((entry) => entry.slug === 'rrt-path-planning')
  const lab1 = entries.find((entry) => entry.slug === 'lab1-instance-segmentation')
  const lab2 = entries.find((entry) => entry.slug === 'lab2-particle-filter')
  const lab4 = entries.find((entry) => entry.slug === 'lab4-behaviour-cloning')
  assert.ok(rrt && lab1 && lab2 && lab4)
  for (const item of lab2.built.items) {
    assert.ok(!/resampl/i.test(item), `Project 2 built item must not claim resampling: ${item}`)
    assert.ok(!/best_estimate|pose estimate/i.test(item), `Project 2 built item must not claim the pose estimate: ${item}`)
  }
  const lab2Staff = lab2.staffProvided.join(' ')
  assert.match(lab2Staff, /resample_particles/, 'Project 2 attributes resampling to the course')
  assert.match(lab2Staff, /compute_best_estimate/, 'Project 2 attributes the pose estimate to the course')
  for (const item of lab4.built.items) {
    assert.ok(!/nn\.MSELoss|torch\.optim\.Adam/.test(item), `Lab 4 built item must not claim staff loss or optimizer setup: ${item}`)
  }
  const lab4Staff = lab4.staffProvided.join(' ')
  assert.match(lab4Staff, /nn\.MSELoss\(\)/, 'Lab 4 attributes the MSE loss setup to the course')
  assert.match(lab4Staff, /torch\.optim\.Adam/, 'Lab 4 attributes the Adam setup to the course')
  assert.ok(
    lab4.limits.paras.join(' ').includes(
      'one hidden layer of 32 units in the short run, and two hidden layers of 256 units each in the full run',
    ),
    'Lab 4 states the network shapes recorded in the saved checkpoints',
  )
  for (const item of rrt.built.items) {
    assert.ok(!item.includes('rewire_goal'), `rrt built item must not mention staff rewire_goal: ${item}`)
    assert.ok(!item.includes('paths/') && !item.includes('.pkl'), `rrt built item must not claim staff paths: ${item}`)
    if (item.includes('finalise_smooth_path')) {
      assert.match(item, /`finalise_smooth_path\(10\)` call after the loop (is|are) (the )?course('s)? scaffold, not mine/, `finalise_smooth_path must be attributed to the course: ${item}`)
    }
  }
  const rrtText = JSON.stringify(rrt)
  assert.ok(!rrtText.includes('3-unit'), 'rrt entry must not use 3-unit size wording')
  assert.ok(!rrtText.includes('2-unit'), 'rrt entry must not use 2-unit size wording')
  assert.ok(lab1.built.items.some((item) => item.includes('segmentation.py')), 'lab1 built list mentions segmentation.py')
})

test('Project 2 states that no accuracy metric was recorded and omits result blocks', () => {
  const lab2 = entries.find((entry) => entry.slug === 'lab2-particle-filter')
  assert.ok(lab2)
  const text = JSON.stringify(lab2)
  assert.match(text, /No localisation accuracy metric was recorded/, 'Project 2 states plainly that no accuracy metric exists')
  assert.equal(lab2.stats, undefined, 'Project 2 has no headline stats')
  assert.equal(lab2.bars, undefined, 'Project 2 has no bars')
  assert.equal(lab2.table, undefined, 'Project 2 has no table')
  for (const banned of [/Gradescope/i, /autograder/i, /q1_test_bc/, /10k/, /width[- ]?256/i, /reflection/i]) {
    assert.doesNotMatch(text, banned, `Project 2 entry avoids private or graded material: ${banned}`)
  }
  const lab4 = entries.find((entry) => entry.slug === 'lab4-behaviour-cloning')
  assert.ok(lab4)
  const lab4Text = JSON.stringify(lab4)
  for (const banned of [/Gradescope/i, /autograder/i, /q1_test_bc/, /10k/, /width[- ]?256/i, /reflection/i]) {
    assert.doesNotMatch(lab4Text, banned, `Lab 4 entry avoids private or graded material: ${banned}`)
  }
})

test('coursework figures exist in public/ at their declared size', async () => {
  for (const entry of entries) {
    for (const figure of entry.figures) {
      assert.equal(
        figure.items.length % figure.columns,
        0,
        `${entry.slug} panels divide into ${figure.columns} columns`,
      )
      assert.ok(figure.caption.trim().length > 0, `${entry.slug} figure has a caption`)
      for (const item of figure.items) {
        assert.ok(item.alt.trim().length > 0, `${item.src} has alt text`)
        assert.ok(item.src.startsWith('/coursework/'), `${item.src} lives under /coursework/`)
        const file = join(projectRoot, 'public', item.src.replace(/^\//, ''))
        await stat(file)
        const meta = await sharp(file).metadata()
        assert.equal(meta.width, item.width, `${item.src} width matches the markup`)
        assert.equal(meta.height, item.height, `${item.src} height matches the markup`)
      }
    }
  }
})

test('coursework bar and table rows have unique labels', () => {
  for (const entry of entries) {
    if (entry.bars) {
      // React keys only need to be unique among siblings, so grouped bars are
      // checked per group: "Baseline" legitimately appears in each split.
      const barNameSets = entry.bars.kind === 'groups'
        ? entry.bars.groups.map((group) => group.rows.map((row) => row.name))
        : [entry.bars.rows.map((row) => row.name)]
      for (const names of barNameSets) {
        assert.equal(new Set(names).size, names.length, `${entry.slug} bar rows are distinct`)
      }
    }
    if (entry.table) {
      const tableKeys = entry.table.rows.map((row) => row[0])
      assert.equal(new Set(tableKeys).size, tableKeys.length, `${entry.slug} table rows are distinct`)
    }
  }
})

test('coursework prose keeps backticks balanced', () => {
  // `rich()` toggles on every backtick, so an odd count would swallow the rest of
  // a paragraph into a <code> span with no error anywhere.
  const countBackticks = (value) => (value.match(/`/g) ?? []).length
  const prose = (entry) => [
    ...entry.lede,
    entry.learning,
    ...entry.concept.paras,
    ...entry.built.items,
    ...entry.staffProvided,
    ...entry.limits.paras,
    ...entry.notes.paras,
  ]
  for (const entry of entries) {
    for (const paragraph of prose(entry)) {
      assert.equal(countBackticks(paragraph) % 2, 0, `${entry.slug} has balanced backticks: ${paragraph.slice(0, 40)}…`)
    }
  }
})

test('coursework tables stay rectangular', () => {
  for (const entry of entries) {
    if (!entry.table) continue
    const { head, rows, foot } = entry.table
    assert.ok(rows.length > 0, `${entry.slug} has table rows`)
    for (const row of rows) {
      assert.equal(row.length, head.length, `${entry.slug} row matches the head width`)
    }
    assert.equal(foot.length, head.length, `${entry.slug} footer matches the head width`)
  }
})

test('coursework bar values match their encoding', () => {
  for (const entry of entries) {
    const { bars } = entry
    if (!bars) continue
    if (bars.kind === 'groups') {
      for (const group of bars.groups) {
        for (const row of group.rows) {
          assert.ok(row.percent >= 0 && row.percent <= 100, `${entry.slug} percent is a share of one`)
          assert.ok(row.display, `${entry.slug} bar shows its value`)
        }
      }
      continue
    }
    const [low, high] = bars.scale
    assert.ok(low < 1 && high > 1, `${entry.slug} deviation scale brackets the reference`)
    for (const row of bars.rows) {
      assert.ok(row.value >= low && row.value <= high, `${entry.slug} marker ${row.name} sits on the scale`)
    }
  }
})

test('coursework numbers match the public metrics snapshot at displayed rounding', () => {
  const lab1 = entries.find((entry) => entry.slug === 'lab1-instance-segmentation')
  const rrt = entries.find((entry) => entry.slug === 'rrt-path-planning')
  const lab4 = entries.find((entry) => entry.slug === 'lab4-behaviour-cloning')
  assert.ok(lab1 && rrt && lab4)

  assert.deepEqual(metrics.source.files, [
    'docs/preview/figures/metrics.json',
    'docs/preview/figures/rrt-metrics.json',
    'lab4_release/data/*/progress.csv',
  ])
  assert.match(metrics.source.commit, /^[0-9a-f]{40}$/)

  const { easy, hard } = metrics.lab1.splits
  assert.equal(lab1.stats[0].value, fixed(hard.custom.mean_pq, 3))
  assert.equal(lab1.stats[1].value, fixed(hard.baseline.mean_pq, 3))
  const hardRatio = round(hard.custom.mean_pq / hard.baseline.mean_pq, 1)
  assert.equal(lab1.stats[2].value, `${hardRatio.toFixed(1)}×`)

  const groups = Object.fromEntries(lab1.bars.groups.map((group) => [group.title, group.rows]))
  const expectedBars = {
    'Easy split': [['Baseline', easy.baseline.mean_pq, 'base'], ['This method', easy.custom.mean_pq, 'own']],
    'Hard split': [['Baseline', hard.baseline.mean_pq, 'base'], ['This method', hard.custom.mean_pq, 'own']],
  }
  for (const [title, rows] of Object.entries(expectedBars)) {
    assert.equal(groups[title].length, rows.length)
    for (const [index, [name, value, tone]] of rows.entries()) {
      const row = groups[title][index]
      assert.equal(row.name, name)
      assert.equal(row.display, fixed(value, 3))
      assert.equal(row.percent, round(value * 100, 2))
      assert.equal(row.tone, tone)
    }
  }

  const frameCountWord = { 10: 'Ten' }[metrics.lab1.protocol.frames_per_split.hard]
  assert.ok(frameCountWord, 'protocol frame count has a spelled-out form used in the lede')
  assert.equal(lab1.lede.join(' ').includes(`${frameCountWord} frames each in an easy and a hard split`), true)
  assert.equal(lab1.lede.join(' ').includes(`IoU ${metrics.lab1.protocol.iou_threshold}`), true)
  assert.equal(metrics.lab1.protocol.frames_per_split.easy, metrics.lab1.protocol.frames_per_split.hard)

  assert.equal(lab1.table.rows.length, metrics.lab1.hard_frames.length)
  for (const [index, row] of lab1.table.rows.entries()) {
    const frame = metrics.lab1.hard_frames[index]
    assert.deepEqual(row, [
      frame.frame,
      fixed(frame.pq, 3),
      fixed(frame.baseline_pq, 3),
      String(frame.tp),
      String(frame.fp),
      String(frame.fn),
    ])
  }
  assert.deepEqual(lab1.table.foot, [
    'Summary',
    `${fixed(hard.custom.mean_pq, 3)} mean`,
    `${fixed(hard.baseline.mean_pq, 3)} mean`,
    `${hard.custom.tp} total`,
    `${hard.custom.fp} total`,
    `${hard.custom.fn} total`,
  ])

  const bestCaption = lab1.figures[0].caption
  const best = metrics.lab1.figures['hard-a']
  assert.ok(bestCaption.includes(`PQ ${fixed(best.custom_pq, 3)}`), 'best frame PQ matches snapshot')
  assert.ok(bestCaption.includes(`scores ${fixed(best.baseline_pq, 3)}`), 'best frame baseline matches snapshot')
  const worstCaption = lab1.figures[1].caption
  const worst = metrics.lab1.figures['hard-b']
  const words = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
  assert.ok(worstCaption.includes(`${words[worst.gt_objects]} objects`), 'worst frame object count matches snapshot')
  assert.ok(worstCaption.includes(`PQ ${fixed(worst.custom_pq, 3)}`), 'worst frame PQ matches snapshot')
  assert.ok(worstCaption.includes(`${words[worst.custom.tp]} matched`), 'worst frame matched count matches snapshot')
  assert.ok(worstCaption.includes(`${words[worst.custom.fn]} missed`), 'worst frame missed count matches snapshot')
  assert.ok(worstCaption.includes(`${words[worst.custom.fp]} extra`), 'worst frame extra count matches snapshot')

  const maps = Object.fromEntries(metrics.lab3.maps.map((map) => [map.maze, map]))
  const worstRatio = Math.max(...metrics.lab3.maps.map((map) => map.ratio_to_optimal))
  const worstCollisions = Math.max(...metrics.lab3.maps.map((map) => map.smoothed_collisions))
  assert.equal(rrt.stats[0].value, `${worstRatio.toFixed(2)}×`)
  assert.equal(rrt.stats[1].value, String(worstCollisions))
  assert.equal(rrt.stats[2].value, `${metrics.lab3.maps.length}/${metrics.lab3.maps.length}`)
  assert.ok(metrics.lab3.maps.every((map) => map.ratio_to_optimal <= 1.1), 'all maps sit inside the 1.1x grader threshold')

  assert.equal(rrt.bars.rows.length, metrics.lab3.maps.length)
  for (const row of rrt.bars.rows) {
    const map = maps[row.name.toLowerCase().replace('maze ', 'maze')]
    assert.ok(map, `bar row ${row.name} matches a snapshot map`)
    assert.equal(row.value, map.ratio_to_optimal)
    assert.equal(row.display, `${map.ratio_to_optimal.toFixed(3)}×`)
  }

  assert.equal(rrt.table.rows.length, metrics.lab3.maps.length)
  for (const row of rrt.table.rows) {
    const map = maps[row[0]]
    assert.ok(map, `table row ${row[0]} matches a snapshot map`)
    assert.equal(row[1], map.cost.toFixed(3))
    assert.equal(row[2], map.ta_optimal_cost.toFixed(2))
    assert.equal(row[3], map.ratio_to_optimal.toFixed(3))
    assert.equal(row[4], String(map.smoothed_points))
    assert.equal(row[6], String(map.smoothed_collisions))
  }
  const smoothedTotal = metrics.lab3.maps.reduce((sum, map) => sum + map.smoothed_points, 0)
  assert.equal(rrt.table.foot[3], `${worstRatio.toFixed(3)} max`)
  assert.equal(rrt.table.foot[4], String(smoothedTotal))
  assert.equal(rrt.table.foot[6], String(worstCollisions))
  assert.equal(rrt.table.rows.reduce((sum, row) => sum + Number(row[4]), 0), smoothedTotal)
  const waypointLimitTotal = rrt.table.rows.reduce((sum, row) => sum + Number(row[5]), 0)
  assert.equal(rrt.table.foot[5], String(waypointLimitTotal))

  // Released grader limits, tied to their maze so two rows cannot trade values.
  assert.deepEqual(Object.fromEntries(rrt.table.rows.map((row) => [row[0], row[5]])), { maze1: '5', maze2: '9', maze3: '6' })

  const mapFigures = rrt.figures[0]
  for (const [index, maze] of ['maze1', 'maze2', 'maze3'].entries()) {
    assert.ok(mapFigures.items[index].label.includes(`${maps[maze].nodes} nodes`), `${maze} label shows its node count`)
  }
  assert.ok(mapFigures.caption.includes(`seed ${metrics.lab3.protocol.seed}`))
  assert.ok(mapFigures.caption.includes(`${maps.maze1.nodes} nodes`))
  assert.ok(rrt.table.caption.includes(`seed ${metrics.lab3.protocol.seed}`))

  const convergence = metrics.lab3.convergence
  const convergenceAlt = rrt.figures[1].items[0].alt
  const convergenceCaption = rrt.figures[1].caption
  const limits = rrt.limits.paras.join(' ')
  assert.ok(convergenceAlt.includes(`node ${convergence.first_solution_node.maze2}`))
  assert.ok(convergenceAlt.includes(`${convergence.first_solution_ratio.maze2.toFixed(2)}`))
  assert.ok(convergenceAlt.includes(`node ${convergence.first_solution_node.maze3}`))
  assert.ok(convergenceCaption.includes(`node ${convergence.first_solution_node.maze2}`))
  assert.ok(convergenceCaption.includes(`${convergence.first_solution_ratio.maze2.toFixed(2)}×`))
  assert.ok(convergenceCaption.includes(`node ${convergence.first_solution_node.maze3}`))
  assert.ok(limits.includes(convergence.maze2_cost_at_node_197.toFixed(2)))
  assert.ok(limits.includes(convergence.maze2_cost_from_node_529.toFixed(2)))
  assert.ok(limits.includes(`node 529`))
  assert.ok(limits.includes(`node ${convergence.first_solution_node.maze3}`))

  const rrtText = [
    ...rrt.lede,
    rrt.learning,
    ...rrt.concept.paras,
    ...rrt.built.items,
    ...rrt.staffProvided,
    ...rrt.limits.paras,
    ...rrt.notes.paras,
  ].join(' ')
  assert.ok(rrtText.includes(`at least ${metrics.lab3.protocol.node_floor_before_stopping} nodes`))
  assert.ok(rrtText.includes(`${metrics.lab3.protocol.node_ceiling} nodes`))
  assert.ok(rrtText.includes(`with ${metrics.lab3.protocol.smoothing_iterations} iterations`))
  assert.equal(lab1.bars.caption.includes('0 to 1'), true)

  const shortRun = metrics.lab4.runs.short
  const fullRun = metrics.lab4.runs.full
  const expert = metrics.lab4.expert_average_return
  assert.equal(lab4.stats[0].value, fixed(shortRun.eval_average_return, 1))
  assert.equal(lab4.stats[1].value, fixed(fullRun.eval_average_return, 1))
  assert.equal(lab4.stats[2].value, fixed(expert, 1))
  const lab4Rows = lab4.bars.groups[0].rows
  assert.equal(lab4Rows[0].name, 'Short run')
  assert.equal(lab4Rows[0].display, fixed(shortRun.eval_average_return, 1))
  assert.equal(lab4Rows[0].percent, round((shortRun.eval_average_return / fullRun.eval_average_return) * 100, 2))
  assert.equal(lab4Rows[1].name, 'Full run')
  assert.equal(lab4Rows[1].display, fixed(fullRun.eval_average_return, 1))
  assert.equal(lab4Rows[1].percent, 100)
  assert.deepEqual(lab4.table.rows, [
    ['Short run', fixed(shortRun.eval_average_return, 1), fixed(shortRun.training_loss, 4)],
    ['Full run', fixed(fullRun.eval_average_return, 1), fixed(fullRun.training_loss, 6)],
  ])
  assert.deepEqual(lab4.table.foot, ['Expert demonstrations', fixed(expert, 1), '-'])
  assert.ok(lab4.figures[0].items[0].alt.includes(fixed(shortRun.eval_average_return, 1)))
  assert.ok(lab4.figures[0].items[0].alt.includes(fixed(fullRun.eval_average_return, 1)))
  assert.ok(lab4.figures[0].items[0].alt.includes(fixed(expert, 1)))
  assert.ok(lab4.figures[0].caption.includes(fixed(expert, 1)))
})

test('repeated coursework claims match their exact metric', () => {
  // The generic guard below only checks that each numeric token equals some
  // snapshot value. This table pins each prose or metadata claim to the exact
  // snapshot field it restates, at the precision displayed on the page, so
  // swapping a number for a different real snapshot value fails.
  const lab1 = entries.find((entry) => entry.slug === 'lab1-instance-segmentation')
  const rrt = entries.find((entry) => entry.slug === 'rrt-path-planning')
  const lab4 = entries.find((entry) => entry.slug === 'lab4-behaviour-cloning')
  assert.ok(lab1 && rrt && lab4)

  const words = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
  const word = (value) => words[value] ?? String(value)
  const Word = (value) => word(value).replace(/^./, (char) => char.toUpperCase())
  const fixed = (value, digits) => value.toFixed(digits)

  const { easy, hard } = metrics.lab1.splits
  const frames = metrics.lab1.protocol.frames_per_split
  const lab1HardA = metrics.lab1.figures['hard-a']
  const lab1HardB = metrics.lab1.figures['hard-b']

  const maps = Object.fromEntries(metrics.lab3.maps.map((map) => [map.maze, map]))
  const mapCount = metrics.lab3.maps.length
  const worstRatio = Math.max(...metrics.lab3.maps.map((map) => map.ratio_to_optimal))
  const worstCollisions = Math.max(...metrics.lab3.maps.map((map) => map.smoothed_collisions))
  const convergence = metrics.lab3.convergence
  const near200 = Math.ceil(convergence.maze2_cost_sample_nodes.near_200 / 100) * 100
  const maze3Window = Math.ceil((maps.maze1.nodes - convergence.first_solution_node.maze3) / 100) * 100
  const noCollisions = `${worstCollisions === 0 ? 'no' : worstCollisions} collisions`

  const shortRun = metrics.lab4.runs.short
  const fullRun = metrics.lab4.runs.full
  const expert = metrics.lab4.expert_average_return

  const claims = [
    // Lab 1: metadata and stat labels.
    { slug: lab1.slug, field: 'metaDescription', expected: `${fixed(hard.custom.mean_pq, 3)} on the hard split against ${fixed(hard.baseline.mean_pq, 3)} for the staff baseline` },
    { slug: lab1.slug, field: 'stats[2].label', expected: `${fixed(hard.custom.mean_pq, 4)} against ${fixed(hard.baseline.mean_pq, 4)}` },

    // Lab 1: lede, captions and staff-provided frame counts.
    { slug: lab1.slug, field: 'lede[1]', expected: `${Word(frames.hard)} frames each in an easy and a hard split` },
    { slug: lab1.slug, field: 'lede[1]', expected: `IoU ${metrics.lab1.protocol.iou_threshold}` },
    { slug: lab1.slug, field: 'bars.caption', expected: `${word(frames.hard)} frames per split` },
    { slug: lab1.slug, field: 'staffProvided[2]', expected: `${word(frames.easy)} easy frames and ${word(frames.hard)} hard frames` },
    { slug: lab1.slug, field: 'table.caption', expected: `all ${word(frames.hard)} frames` },

    // Lab 1: hard-a figure caption and alt text.
    { slug: lab1.slug, field: 'figures[0].caption', expected: `${word(lab1HardA.gt_objects)} objects` },
    { slug: lab1.slug, field: 'figures[0].caption', expected: `all ${word(lab1HardA.custom.tp)} found` },
    { slug: lab1.slug, field: 'figures[0].caption', expected: `PQ ${fixed(lab1HardA.custom_pq, 3)}` },
    { slug: lab1.slug, field: 'figures[0].caption', expected: `scores ${fixed(lab1HardA.baseline_pq, 3)}` },
    { slug: lab1.slug, field: 'figures[0].caption', expected: `into ${word(lab1HardA.baseline.fp)} mask` },
    { slug: lab1.slug, field: 'figures[0].items[0].alt', expected: `${word(lab1HardA.gt_objects)} objects` },
    { slug: lab1.slug, field: 'figures[0].items[1].alt', expected: `${word(lab1HardA.gt_objects)} tinted instance masks` },
    { slug: lab1.slug, field: 'figures[0].items[2].alt', expected: `all ${word(lab1HardA.gt_objects)} objects` },
    { slug: lab1.slug, field: 'figures[0].items[3].alt', expected: `${word(lab1HardA.gt_objects)} separate tinted masks` },

    // Lab 1: hard-b figure caption and alt text.
    { slug: lab1.slug, field: 'figures[1].caption', expected: `${word(lab1HardB.gt_objects)} objects` },
    { slug: lab1.slug, field: 'figures[1].caption', expected: `${word(lab1HardB.custom.tp)} matched` },
    { slug: lab1.slug, field: 'figures[1].caption', expected: `${word(lab1HardB.custom.fn)} missed` },
    { slug: lab1.slug, field: 'figures[1].caption', expected: `${word(lab1HardB.custom.fp)} extra instances` },
    { slug: lab1.slug, field: 'figures[1].caption', expected: `PQ ${fixed(lab1HardB.custom_pq, 3)}` },
    { slug: lab1.slug, field: 'figures[1].items[0].alt', expected: `${word(lab1HardB.gt_objects)} objects` },
    { slug: lab1.slug, field: 'figures[1].items[1].alt', expected: `${word(lab1HardB.gt_objects)} separate tinted instance masks` },
    { slug: lab1.slug, field: 'figures[1].items[2].alt', expected: `${word(lab1HardB.baseline.fp)} tinted mask` },
    { slug: lab1.slug, field: 'figures[1].items[3].alt', expected: `${word(lab1HardB.custom.fp)} extra instances` },

    // Lab 1: limits and notes.
    { slug: lab1.slug, field: 'limits.paras[0]', expected: fixed(lab1HardA.custom_pq, 3) },
    { slug: lab1.slug, field: 'limits.paras[0]', expected: `${word(lab1HardA.gt_objects)} well-separated objects` },
    { slug: lab1.slug, field: 'limits.paras[0]', expected: fixed(lab1HardB.custom_pq, 3) },
    { slug: lab1.slug, field: 'limits.paras[0]', expected: `pile of ${word(lab1HardB.gt_objects)}` },
    { slug: lab1.slug, field: 'limits.paras[1]', expected: fixed(easy.custom.mean_pq, 3) },
    { slug: lab1.slug, field: 'limits.paras[1]', expected: fixed(easy.baseline.mean_pq, 3) },
    { slug: lab1.slug, field: 'notes.paras[0]', expected: `IoU ${metrics.lab1.protocol.iou_threshold}` },

    // RRT: metadata and stat labels.
    { slug: rrt.slug, field: 'metaDescription', expected: `${fixed(worstRatio, 3)}x` },
    { slug: rrt.slug, field: 'metaDescription', expected: noCollisions },
    { slug: rrt.slug, field: 'stats[0].label', expected: `${word(mapCount)} maps` },

    // RRT: lede and concept.
    { slug: rrt.slug, field: 'lede[1]', expected: `${Word(mapCount)} maps` },
    { slug: rrt.slug, field: 'concept.paras[1]', expected: `with ${metrics.lab3.protocol.smoothing_iterations} iterations` },

    // RRT: maze map figure labels, caption and convergence chart.
    { slug: rrt.slug, field: 'figures[0].items[0].label', expected: `${maps.maze1.nodes} nodes` },
    { slug: rrt.slug, field: 'figures[0].items[1].label', expected: `${maps.maze2.nodes} nodes` },
    { slug: rrt.slug, field: 'figures[0].items[2].label', expected: `${maps.maze3.nodes} nodes` },
    { slug: rrt.slug, field: 'figures[0].caption', expected: `${Word(mapCount)} runs` },
    { slug: rrt.slug, field: 'figures[0].caption', expected: `seed ${metrics.lab3.protocol.seed}` },
    { slug: rrt.slug, field: 'figures[0].caption', expected: `All ${word(mapCount)} stop at ${maps.maze1.nodes} nodes` },

    // RRT: convergence alt text, per-map ratios and node positions.
    { slug: rrt.slug, field: 'figures[1].items[0].alt', expected: `maze 1 starts at about ${fixed(convergence.first_solution_ratio.maze1, 2)}` },
    { slug: rrt.slug, field: 'figures[1].items[0].alt', expected: `settles at ${fixed(maps.maze1.ratio_to_optimal, 2)}` },
    { slug: rrt.slug, field: 'figures[1].items[0].alt', expected: `starts at ${fixed(convergence.first_solution_ratio.maze2, 2)} at node ${convergence.first_solution_node.maze2}` },
    { slug: rrt.slug, field: 'figures[1].items[0].alt', expected: `about ${fixed(convergence.maze2_ratio_at_node_197, 2)} within ${near200} nodes` },
    { slug: rrt.slug, field: 'figures[1].items[0].alt', expected: `reaching ${fixed(convergence.maze2_ratio_from_node_529, 2)} at node ${convergence.maze2_cost_sample_nodes.final}` },
    { slug: rrt.slug, field: 'figures[1].items[0].alt', expected: `at node ${convergence.first_solution_node.maze3} at about ${fixed(convergence.first_solution_ratio.maze3, 2)}` },
    { slug: rrt.slug, field: 'figures[1].items[0].alt', expected: `settles at ${fixed(maps.maze3.ratio_to_optimal, 2)}` },

    // RRT: convergence caption.
    { slug: rrt.slug, field: 'figures[1].caption', expected: `node ${convergence.first_solution_node.maze2}` },
    { slug: rrt.slug, field: 'figures[1].caption', expected: `${fixed(convergence.first_solution_ratio.maze2, 2)}×` },
    { slug: rrt.slug, field: 'figures[1].caption', expected: `${fixed(convergence.maze2_ratio_from_node_529, 2)}×` },
    { slug: rrt.slug, field: 'figures[1].caption', expected: `node ${convergence.first_solution_node.maze3}` },
    { slug: rrt.slug, field: 'figures[1].caption', expected: `inside ${maze3Window} nodes` },

    // RRT: limits, table caption and notes.
    { slug: rrt.slug, field: 'limits.paras[0]', expected: `${metrics.lab3.protocol.node_ceiling} nodes` },
    { slug: rrt.slug, field: 'limits.paras[0]', expected: `at least ${metrics.lab3.protocol.node_floor_before_stopping} nodes` },
    { slug: rrt.slug, field: 'limits.paras[0]', expected: `${fixed(convergence.first_solution_cost.maze2, 2)} to ${fixed(convergence.maze2_cost_at_node_197, 2)}` },
    { slug: rrt.slug, field: 'limits.paras[0]', expected: `first ${near200} nodes` },
    { slug: rrt.slug, field: 'limits.paras[0]', expected: `${fixed(convergence.maze2_cost_from_node_529, 2)} by node ${convergence.maze2_cost_sample_nodes.final}` },
    { slug: rrt.slug, field: 'limits.paras[0]', expected: `node ${convergence.first_solution_node.maze3}` },
    { slug: rrt.slug, field: 'limits.paras[1]', expected: `${maps.maze1.nodes} nodes` },
    { slug: rrt.slug, field: 'limits.paras[2]', expected: `${fixed(maps.maze3.ratio_to_optimal, 3)}×` },
    { slug: rrt.slug, field: 'table.caption', expected: `All ${word(mapCount)} maps` },
    { slug: rrt.slug, field: 'table.caption', expected: `seed ${metrics.lab3.protocol.seed}` },
    { slug: rrt.slug, field: 'notes.paras[0]', expected: `seeds fixed at ${metrics.lab3.protocol.seed}` },
    { slug: rrt.slug, field: 'notes.paras[1]', expected: `stops at ${maps.maze1.nodes} nodes` },
    { slug: rrt.slug, field: 'notes.paras[1]', expected: `at least ${metrics.lab3.protocol.node_floor_before_stopping} nodes` },
    { slug: rrt.slug, field: 'notes.paras[1]', expected: `${metrics.lab3.protocol.node_ceiling}-node cap` },

    // Lab 4: metadata and stat values.
    { slug: lab4.slug, field: 'metaDescription', expected: fixed(fullRun.eval_average_return, 1) },
    { slug: lab4.slug, field: 'metaDescription', expected: fixed(expert, 1) },
    { slug: lab4.slug, field: 'stats[0].value', expected: fixed(shortRun.eval_average_return, 1) },
    { slug: lab4.slug, field: 'stats[1].value', expected: fixed(fullRun.eval_average_return, 1) },
    { slug: lab4.slug, field: 'stats[2].value', expected: fixed(expert, 1) },

    // Lab 4: bars, figure and table values.
    { slug: lab4.slug, field: 'bars.caption', expected: fixed(expert, 1) },
    { slug: lab4.slug, field: 'figures[0].items[0].alt', expected: fixed(shortRun.eval_average_return, 1) },
    { slug: lab4.slug, field: 'figures[0].items[0].alt', expected: fixed(fullRun.eval_average_return, 1) },
    { slug: lab4.slug, field: 'figures[0].items[0].alt', expected: fixed(expert, 1) },
    { slug: lab4.slug, field: 'figures[0].caption', expected: fixed(expert, 1) },
    { slug: lab4.slug, field: 'table.rows[0][1]', expected: fixed(shortRun.eval_average_return, 1) },
    { slug: lab4.slug, field: 'table.rows[0][2]', expected: fixed(shortRun.training_loss, 4) },
    { slug: lab4.slug, field: 'table.rows[1][1]', expected: fixed(fullRun.eval_average_return, 1) },
    { slug: lab4.slug, field: 'table.rows[1][2]', expected: fixed(fullRun.training_loss, 6) },
    { slug: lab4.slug, field: 'table.foot[1]', expected: fixed(expert, 1) },
  ]

  const resolveField = (root, path) => {
    let value = root
    for (const part of path.split('.')) {
      const match = part.match(/^([^[]+)(.*)$/)
      assert.ok(match, `valid field path segment: ${part}`)
      value = value[match[1]]
      for (const index of match[2].matchAll(/\[(\d+)\]/g)) value = value[Number(index[1])]
    }
    return value
  }

  for (const { slug, field, expected } of claims) {
    const entry = entries.find((item) => item.slug === slug)
    assert.ok(entry, `${slug} entry exists`)
    const text = resolveField(entry, field)
    assert.equal(typeof text, 'string', `${slug} ${field} is a string`)
    assert.ok(
      text.includes(expected),
      `${slug} ${field} should state "${expected}" but reads "${text}"`,
    )
  }
})

test('every displayed coursework number is guarded by the metrics or an explicit allowlist', () => {
  // Whole-entry guard: every numeric token in every string of every entry must
  // either match a value in coursework-metrics.json at the displayed precision
  // (or a value derived from those metrics) or be an explicit non-metric
  // constant listed below with its source.
  const metricValues = []
  const addMetric = (value) => {
    if (typeof value === 'number' && Number.isFinite(value)) metricValues.push(value)
  }
  const walkNumbers = (value) => {
    if (typeof value === 'number') addMetric(value)
    else if (Array.isArray(value)) for (const item of value) walkNumbers(item)
    else if (value && typeof value === 'object') for (const item of Object.values(value)) walkNumbers(item)
  }
  walkNumbers(metrics)

  // Derived from the snapshot: the hard-split ratio, the bar percentages, the
  // per-map cost ratios, and convergence windows rounded up to hundreds.
  const { easy, hard } = metrics.lab1.splits
  addMetric(hard.custom.mean_pq / hard.baseline.mean_pq)
  for (const split of [easy, hard]) {
    for (const side of [split.custom, split.baseline]) addMetric(side.mean_pq * 100)
  }
  for (const map of metrics.lab3.maps) addMetric(map.cost / map.ta_optimal_cost)
  addMetric(metrics.lab3.maps.reduce((sum, map) => sum + map.smoothed_points, 0))
  const convergence = metrics.lab3.convergence
  addMetric(Math.ceil(convergence.maze2_cost_sample_nodes.near_200 / 100) * 100)
  addMetric(Math.ceil((metrics.lab3.maps[0].nodes - convergence.first_solution_node.maze3) / 100) * 100)

  const allowlistGroups = {
    // Method settings and code constants from the released scaffolds and my
    // solution: step limit 75, rewiring floor 0.2, goal reconnection 15 and
    // 0.001, node cap 20000 and 800-node floor, smoothing iterations 10,
    // seed 0, 5 percent goal bias, boundary steps 10 mm, 2 m range cut,
    // 8 mm plane margin, 455 px component floor, gamma 6 and 4 (factor 2),
    // map sizes 3 and 2, connectivity 4 and 1, and the 0 and 1 used for axis
    // bounds, n + 1 offsets, array indices and the reference ratio.
    methodSettings: [75, 0.2, 15, 0.001, 20000, 800, 10, 0, 5, 2, 8, 455, 6, 4, 3, 1],
    // Released grader values from localtests.py: smoothed-waypoint limits
    // 5, 9 and 6 and their total 20, plus the 1.1x threshold.
    releasedGrader: [5, 9, 20, 1.1],
    // Values computed by formula in the prose: rewiring radii 0.55 and 0.37
    // at 802 nodes, and the node counts where the 0.2 floor would bind,
    // about 8,100 and 3,200.
    formulaValues: [0.55, 0.37, 8100, 3200],
    // Counts and labels: Lab 1 / Lab 3 / Lab 4 / Project 2 numbering, CS 3630,
    // Maze 1 / 2 / 3 figure labels, 640 x 480 image dimensions, and the
    // deviation chart view bounds 0.95 and 1.05.
    countsAndLabels: [3630, 640, 480, 0.95, 1.05, 1.0],
    // Project 2 settings and captured CSV facts: PARTICLE_COUNT 2000, 100
    // injected random poses, 10 LiDAR rays, 5 percent uniform likelihood term,
    // pose and odometry CSVs with 578 steps and 579 lines, and the LiDAR header
    // advertising 360 range columns.
    lab2Facts: [2000, 100, 578, 579, 360, 10, 5],
    // Lab 4 hidden layer widths, read from the tensor shapes in the two saved
    // policy checkpoints. The exact sentence is pinned in the attribution test.
    lab4NetworkWidths: [32, 256],
  }
  const allowlist = new Set(Object.values(allowlistGroups).flat())

  // Pull numeric tokens out of raw text. Strip frame ids and date-like ids
  // first, and split WxH dimensions so both sides are checked. A token may not
  // start or end inside an identifier such as lab1 or connected_components_4.
  const frameId = /result_\d{4}-\d{2}-\d{2}-|\b\d{2}-\d{2}-\d{2}\b/g
  const dimensions = /(\d+(?:\.\d+)?)\s?x\s?(\d+(?:\.\d+)?)/g
  const numericToken = /(?<![A-Za-z0-9_])\d+(?:,\d{3})*(?:\.\d+)?(?:\s?(?:×|%|mm|px|x|m(?![A-Za-z0-9])))?(?![A-Za-z0-9_])/g

  const stringsOf = (value, path, out) => {
    if (typeof value === 'string') out.push({ path, text: value })
    else if (Array.isArray(value)) value.forEach((item, index) => stringsOf(item, `${path}[${index}]`, out))
    else if (value && typeof value === 'object') {
      for (const [key, item] of Object.entries(value)) stringsOf(item, `${path}.${key}`, out)
    }
    return out
  }

  const problems = []
  for (const entry of entries) {
    for (const { path, text } of stringsOf(entry, entry.slug, [])) {
      const cleaned = text.replace(frameId, ' ').replace(dimensions, '$1 $2')
      for (const match of cleaned.matchAll(numericToken)) {
        const rawNumber = match[0]
          .replace(/\s?(?:×|%|mm|px|x|m)$/, '')
          .replace(/,/g, '')
        const value = Number(rawNumber)
        const decimals = rawNumber.includes('.') ? rawNumber.split('.')[1].length : 0
        const inSnapshot = metricValues.some((metric) => metric.toFixed(decimals) === rawNumber)
        if (!inSnapshot && !allowlist.has(value)) {
          problems.push(`${path}: ${match[0]} in "${text.slice(Math.max(0, match.index - 30), match.index + 40)}"`)
        }
      }
    }
  }
  assert.deepEqual(problems, [], `unguarded coursework numbers:\n${problems.join('\n')}`)
})

test('coursework files avoid en and em dashes', async () => {
  for (const relative of [
    'src/data/coursework.json',
    'src/data/coursework-metrics.json',
    'src/lib/coursework-data.ts',
    'src/app/projects/[slug]/coursework-article.tsx',
    'src/app/projects/page.tsx',
  ]) {
    const text = await readFile(join(projectRoot, relative), 'utf8')
    assert.equal(/[\u2013\u2014]/.test(text), false, `${relative} has no en or em dash`)
  }
})

// Coursework shares /projects/<slug>/ with the project catalog, and the old
// /coursework/ URLs redirect there. Both depend on the slugs in the JSON.
test('coursework slugs do not collide with project slugs', async () => {
  const projectData = await readFile(join(projectRoot, 'src/lib/project-data.ts'), 'utf8')
  const js = ts.transpileModule(projectData, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
  const { PROJECTS, MORE_PROJECTS } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'))
  const catalog = [...PROJECTS, ...MORE_PROJECTS].map((project) => project.slug)
  const projectSlugs = new Set(catalog)
  assert.ok(catalog.length > 0)
  assert.equal(projectSlugs.size, catalog.length, 'project slugs are unique')
  for (const entry of source.entries) {
    assert.ok(!projectSlugs.has(entry.slug), `${entry.slug} is not also a project slug`)
  }
})

test('old /coursework/ URLs redirect to their /projects/ pages', async () => {
  const require = createRequire(import.meta.url)
  const nextConfig = require(join(projectRoot, 'next.config.js'))
  const redirects = await nextConfig.redirects()
  const map = new Map(redirects.map((redirect) => [redirect.source, redirect]))
  assert.equal(map.get('/coursework/')?.destination, '/projects/', '/coursework/ redirects to the projects index')
  assert.equal(map.get('/coursework/')?.permanent, true, '/coursework/ redirect is permanent')
  for (const entry of source.entries) {
    const redirect = map.get(`/coursework/${entry.slug}/`)
    assert.equal(redirect?.destination, `/projects/${entry.slug}/`, `/coursework/${entry.slug}/ redirects to its project page`)
    assert.equal(redirect?.permanent, true, `/coursework/${entry.slug}/ redirect is permanent`)
  }
})

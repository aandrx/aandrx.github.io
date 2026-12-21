import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, stat } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import sharp from 'sharp'

// The coursework pages render straight from src/data/coursework.json, so the
// failure mode worth catching is content drift: a figure pointing at a file that
// was never copied into public/, a panel declared at the wrong size, or a table
// whose footer does not line up with its head. These checks are cheap and run
// against the real files rather than a fixture.

const projectRoot = fileURLToPath(new URL('../', import.meta.url))
const source = JSON.parse(await readFile(join(projectRoot, 'src/data/coursework.json'), 'utf8'))
const entries = source.entries

test('coursework entries have unique kebab-case slugs', () => {
  const slugs = entries.map((entry) => entry.slug)
  assert.deepEqual(new Set(slugs).size, slugs.length, 'slugs are unique')
  for (const slug of slugs) {
    assert.match(slug, /^[a-z0-9]+(-[a-z0-9]+)*$/, `${slug} is kebab-case`)
  }
})

test('every coursework entry states its own contribution and its limits', () => {
  for (const entry of entries) {
    assert.equal(entry.stats.length, 3, `${entry.slug} has three headline stats`)
    for (const stat of entry.stats) {
      assert.ok(stat.value && stat.label, `${entry.slug} stat is complete`)
    }
    assert.ok(entry.built.items.length > 0, `${entry.slug} lists what was built`)
    assert.ok(entry.limits.paras.length > 0, `${entry.slug} states where it breaks`)
    assert.ok(entry.notes.paras.length > 0, `${entry.slug} documents how it was measured`)
    assert.ok(entry.summary.length <= 90, `${entry.slug} summary stays short enough for a row`)
  }
})

test('coursework attribution avoids claiming scaffold or staff files as student work', () => {
  const rrt = entries.find((entry) => entry.slug === 'rrt-path-planning')
  const lab1 = entries.find((entry) => entry.slug === 'lab1-instance-segmentation')
  assert.ok(rrt && lab1)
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
    // React keys only need to be unique among siblings, so grouped bars are
    // checked per group: "Baseline" legitimately appears in each split.
    const barNameSets = entry.bars.kind === 'groups'
      ? entry.bars.groups.map((group) => group.rows.map((row) => row.name))
      : [entry.bars.rows.map((row) => row.name)]
    for (const names of barNameSets) {
      assert.equal(new Set(names).size, names.length, `${entry.slug} bar rows are distinct`)
    }
    const tableKeys = entry.table.rows.map((row) => row[0])
    assert.equal(new Set(tableKeys).size, tableKeys.length, `${entry.slug} table rows are distinct`)
  }
})

test('coursework prose keeps backticks balanced', () => {
  // `rich()` toggles on every backtick, so an odd count would swallow the rest of
  // a paragraph into a <code> span with no error anywhere.
  const countBackticks = (value) => (value.match(/`/g) ?? []).length
  const prose = (entry) => [
    ...entry.lede,
    ...entry.concept.paras,
    ...entry.built.items,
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

// Coursework shares /projects/<slug>/ with the project catalog, and the old
// /coursework/ URLs redirect there. Both depend on the slugs in the JSON.
test('coursework slugs do not collide with project slugs', async () => {
  const projectData = await readFile(join(projectRoot, 'src/lib/project-data.ts'), 'utf8')
  const projectSlugs = new Set([...projectData.matchAll(/slug: '([^']+)'/g)].map((match) => match[1]))
  assert.ok(projectSlugs.size >= 10, 'project slugs were read from project-data.ts')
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

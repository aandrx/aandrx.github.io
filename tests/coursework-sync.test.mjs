import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

// The sync script reads a private repository locally, so CI cannot run it for
// real. These tests build a throwaway git repository with the same layout and
// check that the Lab 4 CSV parser rejects bad input before it reaches the
// public snapshot.

const script = fileURLToPath(new URL('../scripts/sync-coursework-metrics.mjs', import.meta.url))
const header = 'Eval_AverageReturn,Initial_DataCollection_AverageReturn,training loss'

async function fixtureRepo(fullRow) {
  const dir = await mkdtemp(join(tmpdir(), 'coursework-sync-'))
  const git = (...args) => {
    const result = spawnSync('git', ['-C', dir, '-c', 'user.name=fixture', '-c', 'user.email=fixture@example.invalid', ...args], { encoding: 'utf8' })
    assert.equal(result.status, 0, result.stderr)
  }
  await mkdir(join(dir, 'docs/preview/figures'), { recursive: true })
  await writeFile(join(dir, 'docs/preview/figures/metrics.json'), '{"frames":[],"figures":[]}\n')
  await writeFile(join(dir, 'docs/preview/figures/rrt-metrics.json'), '{"maps":[],"convergence":[]}\n')
  for (const [name, row] of [['run_short', '886.7,4713.6,0.1077'], ['run_full', fullRow]]) {
    await mkdir(join(dir, 'lab4_release/data', name), { recursive: true })
    await writeFile(join(dir, 'lab4_release/data', name, 'progress.csv'), `${header}\n${row}\n`)
  }
  git('init', '-q')
  git('add', '.')
  git('commit', '-q', '-m', 'fixture')
  return dir
}

function runCheck(repo) {
  return spawnSync(process.execPath, [script, '--check'], {
    encoding: 'utf8',
    env: { ...process.env, CS3630_REPO: repo },
  })
}

test('sync script rejects an empty Lab 4 measurement instead of reading it as zero', async () => {
  const repo = await fixtureRepo('4735.3,4713.6,')
  try {
    const result = runCheck(repo)
    assert.notEqual(result.status, 0)
    assert.match(result.stderr, /column training loss is empty/)
  } finally {
    await rm(repo, { recursive: true, force: true })
  }
})

test('sync script accepts filled Lab 4 measurements past the CSV parser', async () => {
  const repo = await fixtureRepo('4735.3,4713.6,0.0001')
  try {
    const result = runCheck(repo)
    // The fixture has no convergence data, so a run that got through the CSV parser
    // stops at exactly this later step and nowhere else.
    assert.notEqual(result.status, 0)
    assert.match(result.stderr, /^Missing convergence series for maze1\s*$/)
  } finally {
    await rm(repo, { recursive: true, force: true })
  }
})

import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import ts from 'typescript'

const tempDirectory = mkdtempSync(path.join(os.tmpdir(), 'github-activity-test-'))
const source = readFileSync(new URL('../src/lib/github-activity.ts', import.meta.url), 'utf8')
const output = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText
const modulePath = path.join(tempDirectory, 'github-activity.mjs')
writeFileSync(modulePath, output)
const { buildActivity, getFixtureActivity } = await import(pathToFileURL(modulePath).href)

after(() => rmSync(tempDirectory, { recursive: true, force: true }))

const publicRepo = {
  nameWithOwner: 'aandrx/public',
  url: 'https://github.com/aandrx/public',
  isPrivate: false,
}

const privateRepo = {
  nameWithOwner: 'aandrx/secret',
  url: 'https://github.com/aandrx/secret',
  isPrivate: true,
}

const collection = {
  totalCommitContributions: 4,
  totalPullRequestContributions: 1,
  totalPullRequestReviewContributions: 0,
  totalIssueContributions: 0,
  restrictedContributionsCount: 2,
  contributionCalendar: {
    totalContributions: 5,
    months: [{ name: 'Nov', firstDay: '2026-11-01', year: 2026 }],
    weeks: [{
      contributionDays: [
        { date: '2026-11-02', contributionCount: 1, contributionLevel: 'FIRST_QUARTILE' },
        { date: '2026-11-03', contributionCount: 3, contributionLevel: 'THIRD_QUARTILE' },
        { date: '2026-11-04', contributionCount: 1, contributionLevel: 'FIRST_QUARTILE' },
        { date: '2026-11-05', contributionCount: 9, contributionLevel: 'FOURTH_QUARTILE' },
      ],
    }],
  },
  commitContributionsByRepository: [
    {
      repository: publicRepo,
      contributions: { totalCount: 1, nodes: [{ occurredAt: '2026-11-02T08:00:00Z', commitCount: 1 }] },
    },
    {
      repository: privateRepo,
      contributions: { totalCount: 3, nodes: [{ occurredAt: '2026-11-03T08:00:00Z', commitCount: 3 }] },
    },
  ],
  pullRequestContributionsByRepository: [
    {
      repository: privateRepo,
      contributions: {
        totalCount: 1,
        nodes: [{
          occurredAt: '2026-11-04T08:00:00Z',
          pullRequest: { title: 'Secret change', url: 'https://github.com/aandrx/secret/pull/1', number: 1, state: 'OPEN', merged: false },
        }],
      },
    },
  ],
  pullRequestReviewContributionsByRepository: [],
  issueContributionsByRepository: [],
}

test('private contributions are counted but never named or linked', () => {
  const data = buildActivity(
    'aandrx',
    collection,
    '2026-11-04T12:00:00Z',
    '2026-08-07T00:00:00Z',
    '2026-11-04T12:00:00Z',
    'live',
  )

  const privateActivity = data.repositories.find((repo) => repo.isPrivate)
  assert.ok(privateActivity, 'private contributions are represented')
  assert.equal(privateActivity.name, 'Private work')
  assert.equal(privateActivity.url, null)
  assert.equal(privateActivity.commits, 3)
  assert.equal(privateActivity.pullRequests, 1)
  assert.equal(data.events.some((event) => event.repo.includes('secret')), false)
  assert.ok(data.mapEvents.every((event) => !event.isPrivate && !event.repo.includes('secret')))
  assert.doesNotMatch(JSON.stringify(data), /aandrx\/secret|Secret change/)
  assert.equal(data.calendar.totalContributions, 5)
  assert.equal(data.calendar.weeks.flatMap((week) => week.days).some((day) => day.date === '2026-11-05'), false)
  assert.equal(data.calendar.weeks.flatMap((week) => week.days).some((day) => day.date === '2026-11-04'), true, 'boundary day remains in the calendar')
  assert.equal(data.totals.restricted, 2)
})

test('public repositories remain named and linked', () => {
  const data = buildActivity(
    'aandrx',
    collection,
    '2026-11-04T12:00:00Z',
    '2026-08-07T00:00:00Z',
    '2026-11-04T12:00:00Z',
    'live',
  )

  const publicActivity = data.repositories.find((repo) => repo.name === 'aandrx/public')
  assert.ok(publicActivity)
  assert.equal(publicActivity.url, 'https://github.com/aandrx/public')
  assert.equal(publicActivity.commits, 1)
  assert.ok(data.events.some((event) => event.repo === 'aandrx/public'))
})

test('REST enriches matching events while preserving other recent contributions and separate actions', () => {
  const at = '2026-11-04T08:00:00Z'
  const entries = [1, 2].map((number) => ({
    occurredAt: at,
    issue: { title: 'Issue', url: `${publicRepo.url}/issues/${number}`, number, state: 'OPEN' },
  }))
  const rest = ['opened', 'closed'].map((action, i) => ({
    id: String(i), type: 'IssuesEvent', repo: { name: publicRepo.nameWithOwner }, created_at: at,
    payload: { action, issue: { number: 1, title: 'Issue', html_url: entries[0].issue.url } },
  }))
  const data = buildActivity('aandrx', { ...collection, issueContributionsByRepository: [
    { repository: publicRepo, contributions: { nodes: entries, totalCount: 2 } },
  ] }, at, '2026-08-07T00:00:00Z', at, 'live', rest)
  const issues = data.events.filter((event) => event.type === 'issue')
  assert.equal(issues.length, 3)
  assert.ok(issues.some((event) => event.url === entries[1].issue.url))
})

test('activity follows GitHub page cursors for totals and month buckets', async (t) => {
  const { getActivityData } = await import(pathToFileURL(modulePath).href)
  const previous = process.env.GITHUB_TOKEN
  process.env.GITHUB_TOKEN = 'fixture'
  t.after(() => { if (previous === undefined) delete process.env.GITHUB_TOKEN; else process.env.GITHUB_TOKEN = previous })
  const empty = { nodes: [], pageInfo: { hasNextPage: false, endCursor: null } }
  const node = (i) => ({ occurredAt: '2026-11-04T08:00:00Z', issue: { repository: publicRepo, number: i, title: 'Issue', url: `${publicRepo.url}/issues/${i}` } })
  let pages = 0
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (!url.endsWith('/graphql')) return Response.json([])
    pages++
    const { variables } = JSON.parse(init.body)
    const result = variables.after
      ? { issueContributions: { ...empty, nodes: [node(101)] } }
      : { ...collection, pullRequestContributions: empty, pullRequestReviewContributions: empty,
        issueContributions: { nodes: Array.from({ length: 100 }, (_, i) => node(i + 1)), pageInfo: { hasNextPage: true, endCursor: 'page-1' } } }
    return Response.json({ data: { user: { contributionsCollection: result } } })
  })
  const result = await getActivityData({ events: [] }, { throwOnError: true })
  assert.equal(pages, 2)
  const repo = result.repositories.find((r) => r.name === publicRepo.nameWithOwner)
  assert.equal(repo.issues, 101)
  assert.equal(repo.months['2026-11'], 102)
})

test('map retains public days outside the balanced timeline', () => {
  const fixture = JSON.parse(readFileSync(new URL('../src/data/github-activity-fixture.json', import.meta.url)))
  const data = getFixtureActivity(getFixtureActivity(fixture))
  assert.deepEqual(data.mapEvents, fixture.events.filter((event) => !event.isPrivate))
  assert.ok(data.events.length < data.mapEvents.length)
  for (const day of ['2026-10-28', '2026-11-03']) {
    assert.ok(data.mapEvents.some(event => event.occurredAt.startsWith(day)))
  }
})

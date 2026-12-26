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
const { buildActivity, getActivityData, getFixtureActivity } = await import(pathToFileURL(modulePath).href)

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

const sampleActivity = () => buildActivity('aandrx', collection, '2026-11-04T12:00:00Z', '2026-08-07T00:00:00Z', '2026-11-04T12:00:00Z', 'live')

test('private contributions are counted but never named or linked', () => {
  const data = sampleActivity()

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
  const data = sampleActivity()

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

test('pull request and review events keep their actions without a title in the event feed', () => {
  const at = '2026-11-04T08:00:00Z'
  const pull = (number, extra = {}) => ({ id: number, number, url: `https://api.github.com/repos/${publicRepo.nameWithOwner}/pulls/${number}`, head: {}, base: {}, ...extra })
  const event = (id, type, action, pull_request, extra = {}) => ({
    id: String(id), type, repo: { name: publicRepo.nameWithOwner }, created_at: at, payload: { action, number: pull_request.number, pull_request, ...extra },
  })
  const pullUrl = (number) => `${publicRepo.url}/pull/${number}`
  const review = { html_url: `${pullUrl(9)}#pullrequestreview-1` }
  const data = buildActivity('aandrx', {
    ...collection,
    pullRequestContributionsByRepository: [
      ...collection.pullRequestContributionsByRepository,
      { repository: publicRepo, contributions: { totalCount: 1, nodes: [{ occurredAt: at, pullRequest: { title: 'Add rows', url: pullUrl(7), number: 7, state: 'MERGED', merged: true } }] } },
    ],
    pullRequestReviewContributionsByRepository: [
      { repository: publicRepo, contributions: { totalCount: 1, nodes: [{ occurredAt: at, pullRequestReview: { url: review.html_url, pullRequest: { title: 'Fix map', url: pullUrl(9), number: 9 } } }] } },
    ],
  }, at, '2026-08-07T00:00:00Z', at, 'live', [
    event(1, 'PullRequestEvent', 'opened', pull(7)),
    event(2, 'PullRequestEvent', 'merged', pull(7)),
    event(3, 'PullRequestEvent', 'closed', pull(8)),
    event(4, 'PullRequestEvent', 'closed', pull(6, { merged: true, title: 'Old format', html_url: pullUrl(6) })),
    event(5, 'PullRequestEvent', 'labeled', pull(7)),
    event(6, 'PullRequestReviewEvent', 'created', pull(9), { review }),
    event(7, 'PullRequestReviewEvent', 'updated', pull(9), { review }),
    event(8, 'PullRequestReviewEvent', 'dismissed', pull(9), { review }),
  ])
  const seen = data.mapEvents.filter((item) => item.type !== 'commit').map(({ action, title, url }) => `${action} | ${title} | ${url}`)
  assert.deepEqual(seen.sort(), [
    `Closed pull request | #8 | ${pullUrl(8)}`,
    `Dismissed review on pull request | #9 Fix map | ${review.html_url}`,
    `Merged pull request | #6 Old format | ${pullUrl(6)}`,
    `Merged pull request | #7 Add rows | ${pullUrl(7)}`,
    `Opened pull request | #7 Add rows | ${pullUrl(7)}`,
    `Reviewed pull request | #9 Fix map | ${review.html_url}`,
    `Updated review on pull request | #9 Fix map | ${review.html_url}`,
  ])
  assert.doesNotMatch(JSON.stringify(data), /Secret change/)
})

test('activity follows GitHub page cursors for totals and month buckets', async (t) => {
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
  const result = await getActivityData('aandrx')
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

test('cached activity is kept per GitHub login and falls back when GitHub fails', async (t) => {
  const cacheSource = readFileSync(new URL('../src/lib/github-activity-cache.ts', import.meta.url), 'utf8')
    .replace("import { unstable_cache } from 'next/cache'", `const store = new Map()
const unstable_cache = (load, parts) => (...args) => {
  const key = JSON.stringify([parts, args])
  if (!store.has(key)) store.set(key, load(...args))
  return store.get(key)
}`)
    .replace("import fixtureJson from '@/data/github-activity-fixture.json'", 'const fixtureJson = { events: [] }')
    .replace("'@/lib/github-activity'", `'${pathToFileURL(modulePath).href}'`)
  const file = path.join(tempDirectory, 'github-activity-cache.mjs')
  writeFileSync(file, ts.transpileModule(cacheSource, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText)
  const { getCachedActivityData } = await import(pathToFileURL(file).href)
  const previous = { GITHUB_TOKEN: process.env.GITHUB_TOKEN, GITHUB_LOGIN: process.env.GITHUB_LOGIN }
  t.after(() => { for (const [key, value] of Object.entries(previous)) if (value === undefined) delete process.env[key]; else process.env[key] = value })
  const empty = { nodes: [], pageInfo: { hasNextPage: false, endCursor: null } }
  t.mock.method(globalThis, 'fetch', async (url) => url.endsWith('/graphql')
    ? Response.json({ data: { user: { contributionsCollection: { ...collection, pullRequestContributions: empty, pullRequestReviewContributions: empty, issueContributions: empty } } } })
    : Response.json([]))
  process.env.GITHUB_TOKEN = 'fixture'
  for (const login of ['first', 'second', 'first']) {
    process.env.GITHUB_LOGIN = login
    assert.equal((await getCachedActivityData()).login, login)
  }

  t.mock.method(console, 'error', () => {})
  t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 500 }))
  process.env.GITHUB_LOGIN = 'failing'
  assert.deepEqual((await getCachedActivityData()).events, [], 'a failed request shows the saved activity instead of an error')
})

import assert from 'node:assert/strict'
import puppeteer from 'puppeteer-core'
import { isInterruptedDecode } from './browser.mjs'
import coursework from '../src/data/coursework.json' with { type: 'json' }

const baseURL = process.env.SITE_URL ?? 'http://127.0.0.1:3000'
const endpoint = process.env.BROWSER_WS_ENDPOINT ?? 'ws://127.0.0.1:9222/session'
const browser = await puppeteer.connect({ browserWSEndpoint: endpoint, protocol: 'webDriverBiDi' })
const context = await browser.createBrowserContext()
const page = await context.newPage()
const errors = []

async function expectRedirect(source, destination) {
  const response = await fetch(`${baseURL}${source}`, { redirect: 'manual' })
  assert.equal(response.status, 308, `${source} returns a permanent redirect`)
  const location = response.headers.get('location')
  assert.ok(location, `${source} returns a location`)
  const resolved = new URL(location, baseURL)
  assert.equal(resolved.pathname, destination, `${source} redirects to ${destination}`)
}

async function expectStatus(path, status = 200) {
  const response = await fetch(`${baseURL}${path}`, { redirect: 'manual' })
  assert.equal(response.status, status, `${path} returns ${status}`)
}

try {
  // The crawl leaves each page as soon as its links are readable, often mid-download.
  page.on('pageerror', (error) => { if (!isInterruptedDecode(error)) errors.push(error.stack ?? error.message) })

  await expectRedirect('/mockups/', '/')
  await expectRedirect('/mockups/museum/', '/')
  await expectRedirect('/mockups/museum/feed/', '/feed/')
  await expectRedirect('/mockups/museum/feed/on-small-tools/', '/feed/on-small-tools/')
  await expectRedirect('/about/', '/photo/about/')
  await expectRedirect('/contact/', '/photo/contact/')
  await expectRedirect('/works/', '/photo/works/')
  await expectRedirect('/works/wingspan/', '/photo/works/wingspan/')
  await expectRedirect('/works/nightfind-2026/', '/photo/works/nightfind-2026/')
  for (const slug of ['nightfind-2026', 'project-one', 'project-two', 'project-three', 'project-five']) {
    const response = await fetch(`${baseURL}/photo/works/${slug}/`, { redirect: 'manual' })
    assert.equal(response.status, 307)
    assert.equal(new URL(response.headers.get('location'), baseURL).pathname, '/photo/works/')
  }
  await expectRedirect('/coursework/', '/projects/')
  for (const { slug } of coursework.entries) {
    await expectRedirect(`/coursework/${slug}/`, `/projects/${slug}/`)
  }

  for (const path of [
    '/',
    '/projects/',
    '/projects/sink/',
    '/projects/lab1-instance-segmentation/',
    '/projects/lab2-particle-filter/',
    '/projects/rrt-path-planning/',
    '/projects/lab4-behaviour-cloning/',
    '/feed/',
    '/feed/on-small-tools/',
    '/photo/',
    '/photo/feed/',
    '/photo/about/',
    '/photo/contact/',
    '/photo/works/',
    '/photo/works/wingspan/',
    '/sitemap.xml',
    '/robots.txt',
  ]) {
    await expectStatus(path)
  }

  const personal = await fetch(`${baseURL}/`).then((response) => response.text())
  const notes = await fetch(`${baseURL}/feed/`).then((response) => response.text())
  assert.doesNotMatch(personal, /noindex/i, 'personal home is indexable')
  assert.doesNotMatch(notes, /noindex/i, 'notes index is indexable')
  const sitemap = await fetch(`${baseURL}/sitemap.xml`).then((response) => response.text())
  assert.match(sitemap, /<loc>https:\/\/www\.andrxwliu\.me\/<\/loc>/, 'sitemap uses the canonical domain')
  assert.match(sitemap, /<loc>.*\/projects\/<\/loc>/, 'sitemap includes the projects index')
  assert.match(sitemap, /<loc>.*\/projects\/sink\/<\/loc>/, 'sitemap includes a project detail page')
  assert.match(sitemap, /<loc>.*\/feed\/<\/loc>/, 'sitemap includes the personal feed')
  assert.match(sitemap, /<loc>.*\/photo\/works\/wingspan\/<\/loc>/, 'sitemap includes photography works')

  const crawlPaths = ['/', '/projects/', '/feed/', '/photo/', '/photo/feed/', '/photo/about/', '/photo/contact/', '/photo/works/', '/photo/works/wingspan/']
  const internal = new Set()
  for (const path of crawlPaths) {
    await page.goto(`${baseURL}${path}`, { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => typeof history.state?.__scrollKey === 'string')
    if (path === '/') {
      const personalLinks = await page.$$eval('.museum-nav a', (links) => links.map((link) => link.getAttribute('href')))
      assert.deepEqual(personalLinks, ['#projects', '/feed/', '/photo/'], 'personal nav points to the new hierarchy')
    }
    if (path === '/photo/') {
      const photoTitle = await page.$eval('.title.section a', (link) => link.getAttribute('href'))
      assert.equal(photoTitle, '/', 'photography home links back to the personal home')
    }
    if (path === '/photo/works/') {
      const cards = await page.$$eval('.project-item', (items) => items.map((item) => item.getAttribute('href')))
      assert.ok(cards.length > 0 && cards.every((href) => href?.startsWith('/photo/works/')), 'works index links stay under /photo/works/')
    }
    const hrefs = await page.$$eval('a[href]', (links) => links.map((link) => link.getAttribute('href')))
    for (const href of hrefs) {
      if (!href || href.startsWith('#')) continue
      const url = new URL(href, `${baseURL}${path}`)
      if (url.origin !== new URL(baseURL).origin) continue
      // Plain links may leave out the trailing slash; the site adds it and nothing else.
      if (/\/$|\.[^/]+$/.test(url.pathname)) internal.add(url.pathname)
      else {
        await expectRedirect(url.pathname, `${url.pathname}/`)
        internal.add(`${url.pathname}/`)
      }
    }
    if (path === '/feed/') {
      const firstNote = await page.$('.feed-row-link[href^="/feed/"]')
      assert.ok(firstNote, 'feed index links to a note')
      await firstNote.click()
      await page.waitForSelector('[data-feed-article]')
      assert.match(new URL(page.url()).pathname, /^\/feed\/[^/]+\/$/, 'note links open under /feed/')
      assert.ok(await page.$('.feed-related a'), 'note page exposes a related link')
    }
  }
  for (const path of internal) await expectStatus(path)
  console.log(`PASS: redirect map and ${internal.size} internal links resolve`)

  assert.deepEqual(errors, [], 'application runtime errors')
  console.log('PASS: production route hierarchy')
} finally {
  await context.close()
  await browser.disconnect()
}

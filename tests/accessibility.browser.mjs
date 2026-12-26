import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import puppeteer from 'puppeteer-core'
import { cutOff } from './browser.mjs'

const baseURL = process.env.SITE_URL ?? 'http://127.0.0.1:3000'
const endpoint = process.env.BROWSER_WS_ENDPOINT ?? 'ws://127.0.0.1:9222/session'
const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js')
const routes = [
  '/',
  '/projects/',
  '/projects/sink/',
  '/projects/voice-plotter/',
  '/projects/lab1-instance-segmentation/',
  '/projects/lab2-particle-filter/',
  '/projects/rrt-path-planning/',
  '/projects/lab4-behaviour-cloning/',
  '/feed/',
  '/feed/on-small-tools/',
  '/feed/photographing-empty-rooms/',
  '/photo/',
  '/photo/feed/',
  '/photo/about/',
  '/photo/contact/',
  '/photo/works/',
  '/photo/works/wingspan/',
  '/photo/works/nightfind-2025/',
  '/photo/works/starry-night-2026/',
  '/lab/recent-work/',
]
const viewports = [[1440, 900], [390, 844]]
const browser = await puppeteer.connect({ browserWSEndpoint: endpoint, protocol: 'webDriverBiDi' })
const context = await browser.createBrowserContext()
const errors = []

try {
  for (const [width, height] of viewports) {
    const titles = new Set()
    for (const route of routes) {
      const page = await context.newPage()
      page.on('pageerror', (error) => errors.push(`${route}: ${error.stack ?? error.message}`))
      try {
        await page.setViewport({ width, height })
        const response = await page.goto(`${baseURL}${route}`, { waitUntil: 'domcontentloaded', timeout: 60000 })
        assert.ok([200, 304].includes(response?.status() ?? 0), `${route} returns 200 or 304`)
        await page.waitForFunction((isActivityLab) => {
          // The scroll key marks mounted client effects. Column layout and activity data settle separately.
          const hydrated = typeof history.state?.__scrollKey === 'string'
          const pendingColumns = document.querySelector('.dynamic-columns[data-columns-ready="false"]')
          const activitySource = document.querySelector('.activity-lab')?.dataset.source
          return hydrated && !pendingColumns && (!isActivityLab || ['live', 'fixture'].includes(activitySource))
        }, { timeout: 20000 }, route === '/lab/recent-work/')
        const skipHash = route === '/lab/recent-work/' ? null : await page.$eval('.skip-link', link => link.hash)
        const title = await page.title()
        assert.ok(title && !titles.has(title), `${route} needs a distinct page title, got ${title}`)
        titles.add(title)
        assert.equal((await page.$$('main')).length, 1, `${route} has a main landmark`)
        assert.equal((await page.$$('main h1')).length, 1, `${route} has a primary heading`)
        if (route !== '/lab/recent-work/') {
          assert.ok(await page.$eval('.skip-link', link => document.querySelector(link.hash) !== null), `${route} skip destination`)
        }
        if (route.startsWith('/photo/') && width === 1440) {
          const lines = await page.evaluate(() => {
            const at = (selector) => {
              const box = document.querySelector(selector)?.getBoundingClientRect()
              return box && [Math.round(box.left), Math.round(box.top)]
            }
            return { title: at('main h1'), photoTop: at('main img')?.[1] ?? null }
          })
          assert.deepEqual(lines.title, [280, 40], `${route} title position`)
          if (route === '/photo/contact/') assert.equal(lines.photoTop, null, `${route} has no photograph`)
          else assert.equal(lines.photoTop, 101, `${route} photos start 101px down, got ${lines.photoTop}`)
        }
        if (width === 390 && skipHash === '#main-content') {
          const margin = await page.$eval('#main-content', node => getComputedStyle(node).scrollMarginBlockStart)
          assert.equal(margin, route.startsWith('/photo/') ? '110px' : '16px', `${route} heading scroll offset on phones`)
        }
        if (route === '/photo/') {
          const sidebar = await page.$eval('.sidebar', node => {
            const items = [...node.querySelectorAll('.nav-item')]
            return {
              labels: items.map(item => item.textContent.trim()),
              vertical: items.every((item, index) => !index ||
                item.getBoundingClientRect().top >= items[index - 1].getBoundingClientRect().bottom),
              extraLinks: node.querySelectorAll('.portfolio-return, a[href="/photo/works"], a[href="/photo/works/"]').length,
              arrow: getComputedStyle(items[0], '::after').content,
            }
          })
          assert.deepEqual(sidebar, {
            labels: ['Works', 'Feed', 'About', 'Contact'], vertical: true, extraLinks: 0, arrow: 'none',
          }, `compact photography navigation at ${width}px`)
          const [printWidth, usableWidth] = await page.$eval('.photo-home img', image =>
            [image.getBoundingClientRect().width, document.documentElement.clientWidth])
          assert.ok(Math.abs(printWidth - (width === 390 ? usableWidth - 60 : (height - 190) * 1920 / 1371)) < 1, 'the home photo fills the window below the title')
        }
        if (route.startsWith('/photo/')) {
          const menu = () => page.evaluate(() => ({
            button: getComputedStyle(document.querySelector('.menu-toggle')).display !== 'none',
            expanded: document.querySelector('.menu-toggle').getAttribute('aria-expanded'),
            links: getComputedStyle(document.querySelector('#photo-menu')).visibility,
          }))
          const waitForMenu = (open) => page.waitForFunction((expectedOpen) => {
            const nav = document.querySelector('#photo-menu')
            const toggle = document.querySelector('.menu-toggle')
            if (!nav || !toggle || toggle.getAttribute('aria-expanded') !== String(expectedOpen)) return false
            const style = getComputedStyle(nav)
            // The panel becomes visible before its opening animation unclips it.
            return expectedOpen ? style.visibility === 'visible' && style.clipPath === 'inset(0px)' : style.visibility === 'hidden'
          }, { timeout: 5000 }, open)
          if (width === 1440) {
            assert.deepEqual(await menu(), { button: false, expanded: 'false', links: 'visible' }, `${route} lists its links on wide screens`)
          } else {
            assert.deepEqual(await menu(), { button: true, expanded: 'false', links: 'hidden' }, `${route} starts with the phone menu closed`)
            assert.equal(await page.$$eval('#photo-menu a, #photo-menu button', nodes => nodes.filter(node => getComputedStyle(node).visibility !== 'hidden').length), 0, `${route} closed phone menu hides every link`)
            await page.click('.menu-toggle')
            await waitForMenu(true)
            // Exercise the shared drawer interactions once. Axe still checks the open drawer on every route.
            if (route === '/photo/') {
              await page.keyboard.press('Tab')
              assert.ok(await page.evaluate(() => document.activeElement.closest('#photo-menu') !== null), 'Tab moves from the button into the menu')
              await page.keyboard.press('Escape')
              await waitForMenu(false)
              assert.ok(await page.evaluate(() => document.activeElement.matches('.menu-toggle')), 'Escape returns focus to the button')
              await page.click('.menu-toggle')
              await waitForMenu(true)
              await page.mouse.click(20, 700)
              await waitForMenu(false)
              await page.click('.menu-toggle')
              await waitForMenu(true)
            }
          }
        }
        await page.addScriptTag({ path: axePath })
        const violations = await page.evaluate(async () => {
          const result = await axe.run(document, {
            runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
          })
          return result.violations.map((violation) => ({
            id: violation.id,
            impact: violation.impact,
            help: violation.help,
            nodes: violation.nodes.map((node) => ({
              target: node.target,
              html: node.html,
              summary: node.failureSummary,
            })),
          }))
        })
        assert.deepEqual(violations, [], `${route} at ${width}px has accessibility violations:\n${JSON.stringify(violations, null, 2)}`)
        if (width === 390) {
          await page.setViewport({ width: 320, height: 640 })
          await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
          if (await page.$('.coursework-table')) {
            assert.ok(await page.$eval('.coursework-table-wrap', region =>
              region.tabIndex === 0 && region.scrollWidth > region.clientWidth &&
              Array.from(region.querySelectorAll('tbody tr')).every(row => row.querySelector('th[scope="row"]'))
            ), `${route} keeps the wide table keyboard-scrollable with row headers`)
          }
          const clipped = await page.evaluate(() => {
            const nodes = document.querySelectorAll('main, .sidebar, .feed-top, .projects-row-summary, .museum-project-summary, .museum-nav, .museum-experience-row, .projects-row-title')
            return Array.from(nodes).filter(node => node.clientWidth && node.scrollWidth > node.clientWidth + 1)
              .map(node => node.className)
          })
          assert.deepEqual(clipped, [], `${route} reflows at 320px`)
          assert.deepEqual(await cutOff(page), [], `${route} fits the page at 320px`)
          if (route === '/photo/') {
            for (const tabletWidth of [769, 840, 1024]) {
              await page.setViewport({ width: tabletWidth, height: 768 })
              const fits = await page.$eval('.photo-home img', image => {
                const box = image.getBoundingClientRect()
                return box.width > 0 && box.right <= innerWidth && Math.abs(box.width / box.height - 1920 / 1371) < 0.01
              })
              assert.ok(fits, `full photograph fits at ${tabletWidth}px`)
            }
          }
        }
      } catch (error) {
        errors.push(`${route} at ${width}px: ${error.message}`)
        console.error(errors.at(-1))
      } finally {
        await page.close()
      }
    }
    if (!errors.length) console.log(`PASS: accessibility audit at ${width}px`)
  }

  assert.deepEqual(errors, [], 'accessibility and runtime errors')
  console.log('PASS: WCAG A and AA accessibility audit')
} finally {
  await context.close()
  await browser.disconnect()
}

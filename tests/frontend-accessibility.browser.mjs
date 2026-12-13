import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import puppeteer from 'puppeteer-core'

const site = process.env.SITE_URL ?? 'http://127.0.0.1:3000'
const browser = await puppeteer.connect({ browserWSEndpoint: process.env.BROWSER_WS_ENDPOINT, protocol: 'webDriverBiDi' })
const context = await browser.createBrowserContext()
const axePath = createRequire(import.meta.url).resolve('axe-core/axe.min.js')
try {
  const page = await context.newPage()
  const html = await (await fetch(site)).text()
  assert.match(html, /<img\b[^>]*class="museum-poster"[^>]*src="\/museum\/works\//)
  assert.doesNotMatch(html, /<[^>]+class="museum-loading/)
  await page.evaluateOnNewDocument(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type.includes('webgl') ? null : original.call(this, type, ...args)
    }
  })
  await page.goto(site, {waitUntil: 'networkidle2'})
  const next = 'button[aria-label="Next photograph"]'
  await page.waitForSelector(next)
  const initial = await page.$eval('.museum-poster', image => image.src)
  await page.focus(next)
  await page.keyboard.press('Enter')
  await page.waitForFunction(src => {
    const image = document.querySelector('.museum-poster')
    return image.src !== src && image.naturalWidth > 0 && !image.hidden
  }, {}, initial)
  for (const selector of ['.museum-project-toggle', '#experience h2 button', '#organizations h2 button']) {
    await page.focus(selector)
    for (const key of ['Enter', 'Space']) {
      const before = await page.$eval(selector, button => button.ariaExpanded)
      await page.keyboard.press(key)
      await page.waitForFunction((selector, before) => {
        const button = document.querySelector(selector)
        const body = document.getElementById(button.getAttribute('aria-controls'))
        return button.ariaExpanded !== before && body.getAttribute('aria-hidden') === before
      }, {}, selector, before)
    }
  }
  for (const id of ['projects-more', 'feed-more']) {
    const toggle = '[aria-controls="' + id + '"]'
    assert.ok(await page.$eval('#' + id, panel => panel.inert))
    await page.focus(toggle)
    await page.keyboard.press('Enter')
    await page.waitForFunction(id => !document.getElementById(id).inert, {}, id)
    await page.keyboard.press('Tab')
    assert.ok(await page.evaluate(id => document.getElementById(id).contains(document.activeElement), id))
    await page.focus(toggle)
    await page.keyboard.press(' ')
    await page.waitForFunction(id => document.getElementById(id).inert, {}, id)
    await page.keyboard.press('Tab')
    assert.equal(await page.evaluate(id => document.getElementById(id).contains(document.activeElement), id), false)
  }

  // Stub only this page's submission. No request reaches a contact backend.
  await page.evaluateOnNewDocument(() => {
    const fetchResource = window.fetch.bind(window)
    window.contactSubmissions = []
    window.fetch = async (url, options) => {
      if (url !== '/api/contact/') return fetchResource(url, options)
      window.contactSubmissions.push(JSON.parse(options.body))
      if (window.contactSubmissions.length === 2) throw new TypeError('Network error')
      return new Response('{}', { status: window.contactSubmissions.length === 1 ? 429 : 201 })
    }
  })
  await page.goto(site + '/photo/contact/', {waitUntil: 'networkidle2'})
  await page.setViewport({width: 390, height: 844})
  await page.focus('.skip-link')
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => document.activeElement.id === 'main-content')
  await page.keyboard.press('Tab')
  assert.ok(await page.evaluate(() => document.activeElement.matches('a[href^="tel:"]')))
  await page.click('.contact-post button')
  await page.waitForSelector('dialog[open]')
  await page.click('button[type="submit"]')
  await page.waitForFunction(() => document.activeElement.id === 'contact-name')
  const invalid = await page.$$eval('[aria-invalid="true"]', fields => fields.map(field => ({
    name: field.name, label: field.labels[0].textContent, error: document.getElementById(field.getAttribute('aria-describedby')).textContent,
  })))
  assert.deepEqual(invalid.map(field => field.name), ['name', 'email', 'message'])
  assert.ok(invalid.every(field => field.label && field.error))
  await page.addScriptTag({path: axePath})
  const violations = await page.evaluate(async () => (await axe.run(document, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
  })).violations.map(issue => [issue.id, issue.nodes.map(node => node.target)]))
  assert.deepEqual(violations, [], 'open contact form with errors passes axe')
  await page.type('#contact-name', ' Test user ')
  await page.type('#contact-email', 'reader@example.com')
  await page.$eval('#contact-message', textarea => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(textarea, 'm'.repeat(8001))
    textarea.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await page.click('button[type="submit"]')
  await page.waitForFunction(() => document.activeElement.id === 'contact-message' && document.querySelector('#contact-message-error')?.textContent.includes('8000'))
  assert.equal(await page.evaluate(() => window.contactSubmissions.length), 0)
  await page.keyboard.press('End')
  await page.keyboard.press('Backspace')
  for (const expected of ['Too many messages', 'Connection interrupted']) {
    await page.click('button[type="submit"]')
    await page.waitForFunction(text => document.querySelector('dialog [role="alert"]').textContent.includes(text), {}, expected)
    assert.equal(await page.$eval('textarea', element => element.value.length), 8000)
  }
  await page.click('button[type="submit"]')
  await page.waitForFunction(() => document.activeElement.textContent === 'Done')
  assert.match(await page.$eval('dialog [role="status"]', element => element.textContent), /sent successfully/)
  const payloads = await page.evaluate(() => window.contactSubmissions)
  assert.equal(payloads.length, 3)
  assert.ok(payloads.every(draft => draft.name === 'Test user' && draft.message.length === 8000))
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => !document.querySelector('dialog').open)
  assert.match(await page.evaluate(() => document.activeElement.textContent), /Send me a message/)
  console.log('PASS: server-rendered gallery, fallback navigation, keyboard disclosures and accessible contact validation, retry and success')
} finally {
  await context.close()
  await browser.disconnect()
}

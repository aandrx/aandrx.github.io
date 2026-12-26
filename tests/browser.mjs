import os from 'node:os'
import path from 'node:path'
import puppeteer from 'puppeteer-core'
import { Browser, computeExecutablePath, detectBrowserPlatform } from '@puppeteer/browsers'

export const launchFirefox = ({ reducedMotion } = {}) => puppeteer.launch({
  browser: 'firefox',
  headless: true,
  executablePath: process.env.FIREFOX_PATH ?? computeExecutablePath({
    browser: Browser.FIREFOX,
    buildId: 'stable_154.0.1',
    cacheDir: path.join(os.homedir(), '.cache/puppeteer'),
    platform: detectBrowserPlatform(),
  }),
  // Firefox rejects media emulation over BiDi, so the preference is set at launch.
  extraPrefsFirefox: reducedMotion === undefined ? {} : { 'ui.prefersReducedMotion': reducedMotion ? 1 : 0 },
})

// Use the shared Firefox when the production gate supplies one. Standalone runs
// launch their own. Only a browser launched here is closed.
export async function openPage() {
  if (process.env.SITE_URL && process.env.BROWSER_WS_ENDPOINT) {
    const browser = await puppeteer.connect({ browserWSEndpoint: process.env.BROWSER_WS_ENDPOINT, protocol: 'webDriverBiDi' })
    const context = await browser.createBrowserContext()
    return { page: await context.newPage(), close: async () => { await context.close(); await browser.disconnect() } }
  }
  const browser = await launchFirefox()
  return { page: await browser.newPage(), close: () => browser.close() }
}

// Elements that stick out past either side of the window. The pages hide sideways
// overflow, so the document's scrollWidth never grows and cannot detect this.
// Scrolling areas inside the main content are allowed, and so is text shortened
// with an ellipsis, whose box keeps its full width. The outer page layout also
// scrolls, but content that only fits by scrolling the whole page is a failure.
// Positions ignore how far the page is scrolled. The window width includes the
// scrollbar, so content hidden only underneath the scrollbar is not reported.
// Content in a closed <details> is skipped: Firefox keeps its old size after a resize.
export const cutOff = (page) => page.evaluate(() => [...document.querySelectorAll('body *')].filter((node) => {
  const box = node.getBoundingClientRect()
  const left = box.left + window.scrollX
  if (box.width <= 1 || box.height <= 1 || (left >= -1 && left + box.width <= window.innerWidth + 1)) return false
  if (!node.checkVisibility({ visibilityProperty: true }) || node.closest('.sr-only, .visually-hidden')) return false
  const main = node.closest('main')
  for (let parent = node.parentElement; main && parent && parent !== main; parent = parent.parentElement) {
    const { overflowX, textOverflow } = getComputedStyle(parent)
    if (['auto', 'scroll'].includes(overflowX) || (overflowX === 'hidden' && textOverflow === 'ellipsis')) return false
  }
  return true
}).map((node) => {
  const box = node.getBoundingClientRect()
  return `${node.tagName.toLowerCase()}.${node.getAttribute('class') ?? ''} ${Math.round(box.left)}..${Math.round(box.right)}`
}).slice(0, 5))

// Firefox can report a canceled native image decode as a page error when a test
// aborts an image or leaves a page during downloads. An error thrown by a script
// has a source location in its stack and is never treated as one of these.
export const isInterruptedDecode = (error) =>
  error.message === 'Image corrupt or truncated.' && !/\.(?:m?js|tsx?):\d/.test(error.stack ?? '')

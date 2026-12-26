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

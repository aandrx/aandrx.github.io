// Text of every prefers-reduced-motion rule in the page's own stylesheets.
export const readReducedMotionCss = (page) => page.evaluate(() => {
  const chunks = []
  const walk = (rules) => {
    for (const rule of rules) {
      if (!rule.cssRules) continue
      if (rule.conditionText?.includes('prefers-reduced-motion')) chunks.push(rule.cssText)
      else walk(rule.cssRules)
    }
  }
  for (const sheet of document.styleSheets) {
    try {
      walk(sheet.cssRules)
    } catch {
      // Cross-origin stylesheets are not part of the app bundle.
    }
  }
  return chunks.join('\n')
})

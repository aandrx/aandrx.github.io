import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { ESLint } from 'eslint'

const root = fileURLToPath(new URL('..', import.meta.url))
const routePath = 'src/app/photo/works/project-three/page.tsx'
const eslint = new ESLint({ cwd: root })

async function restrictedMessages(code, filePath = routePath) {
  const [result] = await eslint.lintText(code, { filePath })
  // An ignored file or a sample that does not parse would otherwise look allowed.
  assert.equal(await eslint.isPathIgnored(filePath), false, `${filePath} is linted`)
  assert.deepEqual(result?.messages.filter((message) => message.fatal), [], 'the sample parses')
  return result.messages.filter((message) => message.ruleId === 'no-restricted-syntax')
}

test('route-scoped rule rejects direct and computed Image constructors', async (t) => {
  const snippets = [
    'new Image()',
    'new globalThis.Image()',
    'new window.Image()',
    "new globalThis['Image']()",
    'new window["Image"]()',
    'new globalThis[`Image`]()',
    'new window[`Image`]()',
  ]

  for (const snippet of snippets) {
    await t.test(snippet, async () => {
      const messages = await restrictedMessages(snippet)
      assert.equal(messages.length, 1, `${snippet} should be rejected`)
      assert.match(messages[0].message, /ProjectGallery/)
      assert.match(messages[0].message, /PortfolioImage/)
      assert.match(messages[0].message, /src\/data\/image-sources\.json/)
    })
  }
})

test('supported gallery and image JSX is allowed in a route', async () => {
  const code = `
    import Image from 'next/image'
    import ProjectGallery from '@/components/ProjectGallery'
    import PortfolioImage from '@/components/PortfolioImage'

    export default function Page() {
      return (
        <ProjectGallery title="Example" images={[]}>
          <Image src="/example.webp" alt="Example" width={100} height={100} />
          <PortfolioImage src="folder/example" alt="Example" />
        </ProjectGallery>
      )
    }
  `

  assert.deepEqual(await restrictedMessages(code), [])
})

test('the rule does not catch non-route code', async () => {
  const code = `
    export function measure() {
      const img = new globalThis.Image()
      const other = new window['Image']()
      return [img, other]
    }
  `

  assert.deepEqual(await restrictedMessages(code, 'src/lib/image-loader.ts'), [])
  assert.deepEqual(await restrictedMessages(code, 'src/app/photo/works/project-three/helper.ts'), [])
})

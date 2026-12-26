import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import test from 'node:test'
import sharp from 'sharp'
import ts from 'typescript'

const read = (path) => readFile(new URL('../' + path, import.meta.url), 'utf8')
const registry = JSON.parse(await read('src/data/photo-collections.json'))
const metadata = JSON.parse(await read('src/data/image-metadata.json'))

test('photo registry matches published pages and has distinct descriptions and covers', async () => {
  const dir = new URL('../src/app/photo/works/', import.meta.url)
  const published = []
  for (const item of await readdir(dir, { withFileTypes: true })) {
    if (!item.isDirectory()) continue
    const files = await readdir(new URL(item.name + '/', dir))
    if (files.includes('page.tsx')) published.push(item.name)
  }
  assert.deepEqual(published.sort(), registry.map(item => item.slug).sort())
  for (const field of ['description', 'image', 'title']) {
    assert.equal(new Set(registry.map(item => item[field])).size, registry.length)
  }
  for (const item of registry) {
    assert.ok(metadata[item.image], item.slug)
    const page = await read('src/app/photo/works/' + item.slug + '/page.tsx')
    assert.ok(page.includes(`collectionMetadata('${item.slug}')`))
  }
})

test('each wall image has all three smaller sizes with the original aspect ratio', async () => {
  const source = await read('src/app/page.tsx')
  // Read the array itself, so every entry counts however it is written.
  const { statements } = ts.createSourceFile('page.tsx', source, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TSX)
  const gallery = statements.filter(ts.isVariableStatement).flatMap((item) => [...item.declarationList.declarations])
    .find((item) => item.name.getText() === 'GALLERY')?.initializer
  assert.ok(gallery?.elements.length, 'the wall gallery was found')
  const images = gallery.elements.map((item) => {
    const image = item.properties.find((property) => property.name?.getText() === 'image')?.initializer
    assert.ok(image && ts.isStringLiteralLike(image), `wall item has an image path: ${item.getText()}`)
    assert.match(image.text, /^\/museum\/works\/[^/]+\.webp$/)
    return image.text.split('/').at(-1)
  })
  for (const file of images) {
    const folder = new URL('../public/museum/works/', import.meta.url)
    const full = await sharp(new URL(file, folder).pathname).metadata()
    for (const width of [720, 1080, 1440]) {
      const small = await sharp(new URL(width + '/' + file, folder).pathname).metadata()
      assert.equal(small.width, width)
      assert.ok(Math.abs(small.height - width * full.height / full.width) <= 1)
    }
  }
})

test('a custom photo origin preserves revisions, registry keys and old published URLs', async () => {
  const source = await read('src/lib/portfolio-images.ts')
  const js = ts.transpileModule(source
    .replace("import metadataJson from '@/data/image-metadata.json'", 'const metadataJson = ' + JSON.stringify(metadata))
    .replace('process.env.NEXT_PUBLIC_IMAGE_ORIGIN', "'https://photos.example.org/'"), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const { getPortfolioAsset } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'))
  for (const [key, asset] of Object.entries(metadata)) {
    const rebased = getPortfolioAsset(key)
    for (const [index, { src }] of asset.variants.entries()) {
      const dest = rebased.variants[index].src
      assert.equal(dest, src.replace(new URL(src).origin, 'https://photos.example.org'))
      assert.equal(getPortfolioAsset(dest), getPortfolioAsset(src))
    }
  }
  assert.throws(() => getPortfolioAsset('https://other.example.org/' + registry[0].image))
})

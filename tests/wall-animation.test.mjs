import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import ts from 'typescript'

const source = readFileSync(new URL('../src/components/museum/wall-animation.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022}})
const { createWallAnimation } = await import('data:text/javascript,' + encodeURIComponent(outputText))

test('wall animation coalesces input, settles, pauses offscreen, and resumes', () => {
  const frames = new Map()
  let id = 0
  globalThis.requestAnimationFrame = callback => { frames.set(++id, callback); return id }
  globalThis.cancelAnimationFrame = frame => frames.delete(frame)
  try {
    let moving = true
    const deltas = []
    const wall = createWallAnimation(delta => { deltas.push(delta); return moving })
    const tick = now => {
      assert.equal(frames.size, 1)
      const [[frame, callback]] = frames
      frames.delete(frame)
      callback(now)
    }
    wall.request()
    assert.equal(frames.size, 0)
    wall.setVisible(true)
    wall.request()
    tick(100)
    moving = false
    tick(116)
    assert.equal(frames.size, 0)
    wall.request()
    wall.setVisible(false)
    wall.request()
    assert.equal(frames.size, 0)
    wall.setVisible(true)
    tick(6000)
    assert.deepEqual(deltas, [1 / 60, 0.016, 1 / 60])
    assert.equal(frames.size, 0)
  } finally {
    delete globalThis.requestAnimationFrame
    delete globalThis.cancelAnimationFrame
  }
})

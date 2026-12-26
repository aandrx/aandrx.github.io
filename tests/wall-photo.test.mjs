import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as THREE from 'three'
import ts from 'typescript'

const source = await readFile(new URL('../src/components/museum/wall-photo.ts', import.meta.url), 'utf8')
const js = ts.transpileModule(source.replace("from 'three'", `from '${import.meta.resolve('three')}'`), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText
const { createWallPhoto, fitPhotoWithinBounds } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'))

test('a wall photo is one uncropped, undistorted plane with no frame', () => {
  for (const item of [
    { width: 1.417, height: 1.88, aspect: 1920 / 2688 },
    { width: 2.121, height: 1.54, aspect: 1920 / 1371 },
  ]) {
    const { photo, material } = createWallPhoto(item)
    photo.updateMatrixWorld(true)
    const meshes = []
    photo.traverse((object) => { if (object.isMesh) meshes.push(object) })
    assert.equal(meshes.length, 1, 'only the photograph is drawn')
    assert.equal(meshes[0].material, material)
    // Measure what is drawn, after every scale and rotation.
    const size = new THREE.Box3().setFromObject(photo).getSize(new THREE.Vector3())
    assert.ok(Math.abs(size.x / size.y - item.aspect) < 1e-6, `drawn ratio ${size.x / size.y} is ${item.aspect}`)
    assert.ok(size.x <= item.width + 1e-6 && size.y <= item.height + 1e-6)
    const uv = meshes[0].geometry.getAttribute('uv')
    const corners = Array.from({ length: uv.count }, (_, i) => `${uv.getX(i)},${uv.getY(i)}`).sort()
    assert.deepEqual(corners, ['0,0', '0,1', '1,0', '1,1'], 'the full image is shown')
  }
})

test('fitPhotoWithinBounds preserves aspect and touches one bound', () => {
  const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is close to ${expected}`)

  // Tall photo inside a near-matching box: height touches, width shrinks.
  const tall = fitPhotoWithinBounds(1.417, 1.88, 1920 / 2688)
  close(tall.height, 1.88)
  close(tall.width / tall.height, 1920 / 2688)
  assert.ok(tall.width <= 1.417)

  // Wide photo inside a narrower box: width touches, height shrinks.
  const wide = fitPhotoWithinBounds(2.121, 1.54, 1920 / 1371)
  close(wide.width, 2.121)
  close(wide.width / wide.height, 1920 / 1371)
  assert.ok(wide.height <= 1.54)

  // Degenerate aspects fall back to the bounds ratio instead of producing NaN.
  const fallback = fitPhotoWithinBounds(2, 1, 0)
  close(fallback.width, 2)
  close(fallback.height, 1)
})

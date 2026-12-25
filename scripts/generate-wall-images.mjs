// Generate the same smaller WebP resources for the static poster and WebGL.
import { mkdir, readdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const dir = new URL('../public/museum/works/', import.meta.url)
for (const width of [720, 1080, 1440]) {
  const out = new URL(`${width}/`, dir)
  await mkdir(out, { recursive: true })
  for (const file of await readdir(dir)) {
    if (!file.endsWith('.webp') || file === 'nightfind-2026.webp') continue
    await sharp(fileURLToPath(new URL(file, dir)))
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: 84 })
      .toFile(fileURLToPath(new URL(file, out)))
  }
}

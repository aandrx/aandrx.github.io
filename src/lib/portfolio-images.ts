import metadataJson from '@/data/image-metadata.json'

const publishedOrigin = 'https://pub-a490d2e7f9254d579a1364365ba09b45.r2.dev'

// Metadata stays portable between previews and production. A custom R2 domain
// serves the same object paths, including each immutable revision query.
export const IMAGE_ORIGIN = process.env.NEXT_PUBLIC_IMAGE_ORIGIN?.trim().replace(/\/$/, '') || publishedOrigin
if (!IMAGE_ORIGIN.startsWith('https://') || new URL(IMAGE_ORIGIN).origin !== IMAGE_ORIGIN) {
  throw new Error('NEXT_PUBLIC_IMAGE_ORIGIN must be an HTTPS origin without a path')
}

export interface ImageVariant {
  size: number
  width: number
  height: number
  src: string
  revision: string
}
export interface PortfolioAsset {
  width: number
  height: number
  color: string
  variants: ImageVariant[]
}
const metadata: Record<string, PortfolioAsset> = { ...metadataJson }
if (IMAGE_ORIGIN !== publishedOrigin) {
  for (const [key, asset] of Object.entries(metadata)) {
    metadata[key] = {
      ...asset,
      variants: asset.variants.map((variant) => ({
        ...variant, src: variant.src.replace(publishedOrigin, IMAGE_ORIGIN),
      })),
    }
  }
}

export function imageKey(src: string): string {
  if (!src.startsWith('https://')) return src.replace(/^\//, '').replace(/-(720|1920)w\.webp$/, '')
  const url = new URL(src)
  if (url.origin !== IMAGE_ORIGIN && url.origin !== publishedOrigin) throw new Error('Unregistered image origin')
  return url.pathname.slice(1).replace(/-(720|1920)w\.webp$/, '')
}

export function getPortfolioAsset(src: string): PortfolioAsset {
  const key = imageKey(src)
  const asset = metadata[key]
  if (!asset) throw new Error(`Missing metadata for ${key}. Run npm run images:generate after registering the image.`)
  return asset
}

export function imageSizes(asset: PortfolioAsset, mode: 'gallery' | 'carousel'): string {
  const ratio = asset.width / asset.height
  if (mode === 'gallery') return `(max-width: 768px) calc(100vw - 60px), calc(max(250px, 100vh - 190px) * ${ratio})`
  return `min(${58 * ratio}vh, ${520 * ratio}px)`
}

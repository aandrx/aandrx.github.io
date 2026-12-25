import type { Metadata } from 'next'
import collections from '@/data/photo-collections.json'
import { getPortfolioAsset } from './portfolio-images'

export function collectionMetadata(slug: string): Metadata {
  const collection = collections.find((item) => item.slug === slug)
  if (!collection) throw new Error(`Unlisted photo collection: ${slug}`)
  const { title, description, image } = collection
  const cover = getPortfolioAsset(image).variants[1]
  const url = `/photo/works/${slug}/`
  return {
    title, description, alternates: { canonical: url },
    openGraph: { title, description, url, images: [{ url: cover.src, width: cover.width, height: cover.height, alt: `${title} collection cover` }] },
  }
}

import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { COURSEWORK, getCoursework, getNextCoursework } from '@/lib/coursework-data'
import CourseworkArticle from './coursework-article'

type Props = {
  params: Promise<{ slug: string }>
}

export const dynamicParams = false

export function generateStaticParams() {
  return COURSEWORK.map((entry) => ({ slug: entry.slug }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const entry = getCoursework(slug)
  if (!entry) return {}
  return {
    title: `${entry.title} · Coursework · Andrew Liu`,
    description: entry.metaDescription,
    alternates: {
      canonical: `/coursework/${entry.slug}/`,
    },
  }
}

export default async function CourseworkEntryPage({ params }: Props) {
  const { slug } = await params
  const entry = getCoursework(slug)
  if (!entry) notFound()

  return <CourseworkArticle entry={entry} next={getNextCoursework(slug)} />
}

import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { COURSEWORK, getCoursework, getNextCoursework } from '@/lib/coursework-data'
import { PROJECT_ENTRIES, getNextProject, getProject } from '@/lib/project-data'
import CourseworkArticle from './coursework-article'
import ProjectArticle from './project-article'
import VoicePlotterArticle from './voice-plotter-article'

type Props = {
  params: Promise<{ slug: string }>
}

export const dynamicParams = false

// Projects and coursework share /projects/<slug>/, so each slug may belong to only one of them.
const collisions = COURSEWORK.filter((entry) => getProject(entry.slug))
if (collisions.length > 0) {
  throw new Error(`Coursework slugs collide with project slugs: ${collisions.map((entry) => entry.slug).join(', ')}`)
}

export function generateStaticParams() {
  return [...PROJECT_ENTRIES, ...COURSEWORK].map((entry) => ({ slug: entry.slug }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const project = getProject(slug)
  if (project) {
    return {
      title: `${project.title} · Andrew Liu`,
      description: project.detail,
      openGraph: {
        title: `${project.title} · Andrew Liu`,
        description: project.detail,
        url: `/projects/${project.slug}/`,
        ...(project.slug === 'voice-plotter' && { images: ['/projects/voice-plotter/hero.jpeg'] }),
      },
      alternates: {
        canonical: `/projects/${project.slug}/`,
      },
    }
  }
  const entry = getCoursework(slug)
  if (entry) {
    return {
      title: `${entry.title} · Coursework · Andrew Liu`,
      description: entry.metaDescription,
      alternates: {
        canonical: `/projects/${entry.slug}/`,
      },
    }
  }
  return {}
}

export default async function ProjectPage({ params }: Props) {
  const { slug } = await params
  const project = getProject(slug)
  if (project) {
    if (project.slug === 'voice-plotter') {
      return <VoicePlotterArticle project={project} next={getNextProject(slug)} />
    }
    return <ProjectArticle project={project} next={getNextProject(slug)} />
  }

  const entry = getCoursework(slug)
  if (entry) return <CourseworkArticle entry={entry} next={getNextCoursework(slug)} />

  notFound()
}

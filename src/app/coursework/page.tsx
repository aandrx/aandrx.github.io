import type { Metadata } from 'next'
import Link from 'next/link'
import { COURSEWORK, COURSEWORK_PAGE } from '@/lib/coursework-data'
import CourseworkTop from './coursework-top'
import '../feed/feed.css'
import '../projects/projects.css'
import './coursework.css'

export const metadata: Metadata = {
  title: 'Coursework · Andrew Liu',
  description: `${COURSEWORK_PAGE.course} assignments with measured results: ${COURSEWORK.map((entry) => entry.title).join(', ')}.`,
  alternates: {
    canonical: '/coursework/',
  },
}

export default function CourseworkIndexPage() {
  return (
    <main className="feed-page feed-index">
      <CourseworkTop />
      <div className="feed-index-inner">
        <h1 className="feed-index-title">{COURSEWORK_PAGE.heading}</h1>
        <p className="coursework-intro">
          {COURSEWORK_PAGE.intro} {COURSEWORK_PAGE.course} ran in {COURSEWORK_PAGE.term}.
        </p>
        <ul className="feed-list coursework-list">
          {COURSEWORK.map((entry) => (
            <li className="feed-row" key={entry.slug}>
              <Link className="feed-row-link projects-row-link" href={`/coursework/${entry.slug}/`}>
                <span className="projects-row-head">
                  <strong className="projects-row-title">{entry.title}</strong>
                  <span className="projects-row-tag">{entry.tag}</span>
                </span>
                <span className="projects-row-summary">{entry.summary}</span>
              </Link>
            </li>
          ))}
        </ul>
        <div className="feed-index-foot">
          <Link href="/projects/">Other work</Link>
          {' · '}
          <a href="https://github.com/aandrx" target="_blank" rel="noreferrer" aria-label="aandrx on GitHub (opens in a new tab)">aandrx on GitHub</a>
        </div>
      </div>
    </main>
  )
}

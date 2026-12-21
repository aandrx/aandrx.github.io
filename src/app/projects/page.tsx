import type { Metadata } from 'next'
import Link from 'next/link'
import { COURSEWORK, COURSEWORK_PAGE } from '@/lib/coursework-data'
import { PROJECT_GROUPS, type ProjectItem } from '@/lib/project-data'
import { getCachedActivityData } from '@/lib/github-activity-cache'
import ActivityTimeline from '@/components/activity/activity-timeline'
import ContributionMap from '@/components/activity/contribution-map'
import FocusGraph from '@/components/activity/focus-graph'
import ProjectsTop from './projects-top'
import '../feed/feed.css'
import '../lab/recent-work/lab.css'
import './projects.css'
import './coursework.css'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Projects · Andrew Liu',
  description: 'Selected software projects, experiments, and client work.',
  alternates: {
    canonical: '/projects/',
  },
}

type ProjectRowItem = Pick<ProjectItem, 'slug' | 'title' | 'summary' | 'tag'>

function ProjectRow({ project }: { project: ProjectRowItem }) {
  return (
    <li className="feed-row">
      <Link className="feed-row-link projects-row-link" href={`/projects/${project.slug}/`}>
        <span className="projects-row-head">
          <strong className="projects-row-title">{project.title}</strong>
          {project.tag ? <span className="projects-row-tag">{project.tag}</span> : null}
        </span>
        <span className="projects-row-summary">{project.summary}</span>
      </Link>
    </li>
  )
}

export default async function ProjectsIndexPage() {
  const activity = await getCachedActivityData()

  return (
    <main className="feed-page feed-index">
      <ProjectsTop />
      <div className="feed-index-inner">
        <h1 id="main-content" tabIndex={-1} className="feed-index-title">Projects</h1>
        <div className="activity-lab projects-activity-shell">
          <ContributionMap calendar={activity.calendar} events={activity.events} showIndex={false} showHeading={false} bare />
        </div>
        {PROJECT_GROUPS.map((group) => (
          <section key={group.title} aria-labelledby={`projects-group-${group.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}>
            <h2 className="feed-year" id={`projects-group-${group.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}>{group.title}</h2>
            <ul className="feed-list">
              {group.entries.map((project) => <ProjectRow key={project.slug} project={project} />)}
            </ul>
          </section>
        ))}
        <section aria-labelledby="projects-group-coursework">
          <h2 className="feed-year" id="projects-group-coursework">{COURSEWORK_PAGE.heading}</h2>
          <p className="coursework-intro">
            {COURSEWORK_PAGE.intro} {COURSEWORK_PAGE.course} ran in {COURSEWORK_PAGE.term}. The four assignments ran from perception to imitation learning: {COURSEWORK_PAGE.arc.map((item, index) => (
              <span key={item.tag}>
                {index > 0 ? (index === COURSEWORK_PAGE.arc.length - 1 ? ' and ' : ', ') : ''}
                {item.tag} {item.focus}
              </span>
            ))}.
          </p>
          <ul className="feed-list">
            {COURSEWORK.map((entry) => <ProjectRow key={entry.slug} project={entry} />)}
          </ul>
        </section>
        <details className="projects-activity">
          <summary className="projects-activity-summary">
            <span className="projects-activity-summary-main">More recent activity</span>
            <span className="projects-activity-summary-note">Focus and timeline</span>
          </summary>
          <div className="activity-lab projects-activity-shell">
            <div className="lab-lower">
              <FocusGraph
                repositories={activity.repositories}
                months={activity.calendar.months}
                totals={activity.totals}
                to={activity.to}
                showIndex={false}
              />
              <ActivityTimeline events={activity.events} showIndex={false} />
            </div>
          </div>
        </details>
        <div className="feed-index-foot">
          <a href="https://github.com/aandrx" target="_blank" rel="noreferrer" aria-label="aandrx on GitHub (opens in a new tab)">aandrx on GitHub</a>
        </div>
      </div>
    </main>
  )
}

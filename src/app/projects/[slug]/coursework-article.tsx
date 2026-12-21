import Link from 'next/link'
import type { ReactNode } from 'react'
import {
  COURSEWORK_PAGE,
  type CourseworkBars,
  type CourseworkEntry,
  type CourseworkFigure,
} from '@/lib/coursework-data'
import ProjectsTop from '../projects-top'
import '../../feed/feed.css'
import '../../feed/[slug]/feed-article.css'
import '../coursework.css'

/** Renders `backticked` spans as inline code. Content stays plain strings in JSON. */
function rich(text: string): ReactNode[] {
  return text.split('`').map((part, index) =>
    index % 2 === 1 ? <code key={`${index}-${part}`}>{part}</code> : part,
  )
}

function Bars({ bars }: { bars: CourseworkBars }) {
  if (bars.kind === 'groups') {
    return (
      <figure className="coursework-chart">
        <div className="coursework-bars">
          {bars.groups.map((group) => (
            <div key={group.title}>
              <p className="coursework-bars-title">{group.title}</p>
              {group.rows.map((row) => (
                <div className={row.tone === 'own' ? 'coursework-bar-row is-own' : 'coursework-bar-row'} key={row.name}>
                  <span className="coursework-bar-name">{row.name}</span>
                  <span className="coursework-bar-track">
                    <span
                      className={row.tone === 'base' ? 'coursework-bar-fill is-base' : 'coursework-bar-fill'}
                      style={{ width: `${row.percent}%` }}
                    />
                  </span>
                  <span className="coursework-bar-value">{row.display}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
        <figcaption>{bars.caption}</figcaption>
      </figure>
    )
  }

  const [low, high] = bars.scale
  const position = (value: number) => ((value - low) / (high - low)) * 100
  return (
    <figure className="coursework-chart">
      <div className="coursework-bars">
        <div>
          <p className="coursework-bars-title">{bars.title}</p>
          {bars.rows.map((row) => (
            <div className="coursework-bar-row" key={row.name}>
              <span className="coursework-bar-name">{row.name}</span>
              <span className="coursework-bar-track is-dev">
                <span className="coursework-bar-ref" style={{ left: `${position(1)}%` }} />
                <span className="coursework-bar-mark" style={{ left: `${position(row.value)}%` }} />
              </span>
              <span className="coursework-bar-value">{row.display}</span>
            </div>
          ))}
        </div>
      </div>
      <figcaption>{bars.caption}</figcaption>
    </figure>
  )
}

function Figure({ figure }: { figure: CourseworkFigure }) {
  return (
    <figure className="coursework-figure">
      <div className={`coursework-panels is-cols-${figure.columns}`}>
        {figure.items.map((item) => (
          <div key={item.src}>
            <span className={item.tone === 'own' ? 'coursework-panel-label is-own' : 'coursework-panel-label'}>
              {item.label}
            </span>
            {/* eslint-disable-next-line @next/next/no-img-element -- generated figures, fixed dimensions */}
            <img
              src={item.src}
              alt={item.alt}
              width={item.width}
              height={item.height}
              loading="lazy"
              decoding="async"
            />
          </div>
        ))}
      </div>
      <figcaption>{figure.caption}</figcaption>
    </figure>
  )
}

type Props = {
  entry: CourseworkEntry
  next?: CourseworkEntry
}

export default function CourseworkArticle({ entry, next }: Props) {
  return (
    <main className="feed-page feed-article coursework-entry">
      <ProjectsTop />

      <article className="feed-article-main">
        <header className="feed-article-head">
          <h1 id="main-content" tabIndex={-1}>{entry.title}</h1>
          <p className="feed-article-date">
            {COURSEWORK_PAGE.course} · {COURSEWORK_PAGE.term} · {entry.tag} · {entry.assignment}
          </p>
        </header>

        {entry.stats ? (
          <dl className="coursework-stats" aria-label="Headline results">
            {entry.stats.map((stat) => (
              <div className={stat.muted ? 'coursework-stat is-muted' : 'coursework-stat'} key={stat.label}>
                <dt>{stat.label}</dt>
                <dd>{stat.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}

        <div className="feed-body">
          {entry.lede.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
          <p className="coursework-learning">{rich(entry.learning)}</p>
        </div>

        {entry.bars ? <Bars bars={entry.bars} /> : null}

        <div className="feed-body">
          <h2>{entry.concept.heading}</h2>
          {entry.concept.paras.map((paragraph) => (
            <p key={paragraph}>{rich(paragraph)}</p>
          ))}
        </div>

        {entry.figures.map((figure) => (
          <Figure figure={figure} key={figure.items[0].src} />
        ))}

        <div className="feed-body">
          <h2>{entry.built.heading}</h2>
          <ul>
            {entry.built.items.map((item) => (
              <li key={item}>{rich(item)}</li>
            ))}
          </ul>

          <h2>What the course provided</h2>
          <ul>
            {entry.staffProvided.map((item) => (
              <li key={item}>{rich(item)}</li>
            ))}
          </ul>

          <h2>{entry.limits.heading}</h2>
          {entry.limits.paras.map((paragraph) => (
            <p key={paragraph}>{rich(paragraph)}</p>
          ))}
        </div>

        {entry.table ? (
          <figure className="coursework-table-wrap" tabIndex={0} aria-labelledby="results-caption">
            <table className="coursework-table">
              <caption id="results-caption">{entry.table.caption}</caption>
              <thead>
                <tr>
                  {entry.table.head.map((cell) => (
                    <th key={cell} scope="col">{cell}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {entry.table.rows.map((row) => (
                  <tr key={row[0]}>
                    <th scope="row">{row[0]}</th>
                    {row.slice(1).map((cell, index) => (
                      <td key={`${row[0]}-${index}`}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">{entry.table.foot[0]}</th>
                  {entry.table.foot.slice(1).map((cell, index) => (
                    <td key={`foot-${index}`}>{cell}</td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </figure>
        ) : null}

        <div className="coursework-notes">
          {entry.notes.paras.map((paragraph) => (
            <p key={paragraph}>{rich(paragraph)}</p>
          ))}
          {entry.notes.commands.length > 0 ? (
            <pre>{entry.notes.commands.join('\n')}</pre>
          ) : null}
        </div>

        <footer className="feed-article-foot">
          <Link href="/projects/">← Projects</Link>
          {next ? (
            <Link href={`/projects/${next.slug}/`}>Next: {next.title} →</Link>
          ) : (
            <Link href="/projects/">Projects →</Link>
          )}
        </footer>
      </article>
    </main>
  )
}

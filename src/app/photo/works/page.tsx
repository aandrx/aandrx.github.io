import Link from 'next/link'
import Navigation from '@/components/Navigation'
import PortfolioImage from '@/components/PortfolioImage'

import projects from '@/data/photo-collections.json'

export const metadata = { title: 'Works', description: 'Explore Nightfind, Wingspan and photographs of Chinese Student Association events at Georgia Tech.' }

export default function WorksPage() {
  return (
    <div className="layout photo-index">
      <Navigation />
      <main className="main-content">
        <div className="home-header">
          <h1 id="main-content" tabIndex={-1} className="home-name">Works</h1>
        </div>
        <div className="content-area">
          <div className="project-grid">
            {projects.map((project, index) => (
              <Link key={project.slug} href={`/photo/works/${project.slug}`} className="project-item">
                <PortfolioImage
                  src={project.image}
                  alt={`${project.title} collection cover`}
                  mode="thumbnail"
                  priority={index < 2}
                />
                <h2 className="project-title">{project.title}</h2>
              </Link>
            ))}
          </div>
        </div>
      </main>
    </div>
  )
}

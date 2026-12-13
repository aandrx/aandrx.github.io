import Link from 'next/link'
import Navigation from '@/components/Navigation'
import PortfolioImage from '@/components/PortfolioImage'

const projects = [
  {
    id: 1,
    title: 'Wingspan',
    image: 'fuji-gt-2024-11-12-17-3/DSCF3711-Edit-Edit',
    alt: 'Wingspan collection cover',
    href: '/photo/works/wingspan'
  },
  {
    id: 2,
    title: 'Nightfind 2026',
    image: 'nightfind-2024-10-24-30/DSCF9391-Edit',
    alt: 'Nightfind 2026 collection cover',
    href: '/photo/works/nightfind-2026'
  },
  {
    id: 3,
    title: 'Nightfind 2025',
    image: 'fuji-gt-2025-1-15-31/DSCF9903-Edit',
    alt: 'Nightfind 2025 collection cover',
    href: '/photo/works/nightfind-2025'
  },
  {
    id: 4,
    title: 'Nightfind 2024',
    image: 'nightfind-2024-09-24-25/DSCF7571-Edit',
    alt: 'Nightfind 2024 collection cover',
    href: '/photo/works/nightfind-2024'
  },
  {
    id: 5,
    title: 'Starry Night 2026',
    image: 'starrynight-2026-10-15/DSCF3413-Edit',
    alt: 'Starry Night 2026 collection cover',
    href: '/photo/works/starry-night-2026'
  },
  {
    id: 6,
    title: 'Lantern Fest 2026',
    image: 'lantern-fest-2026-03-15/DSCF8346-Edit',
    alt: 'Lantern Fest 2026 collection cover',
    href: '/photo/works/lantern-fest-2026'
  },
  {
    id: 7,
    title: 'Starry Night 2025',
    image: 'starrynight-2025-10-16/DSCF5995-Edit',
    alt: 'Starry Night 2025 collection cover',
    href: '/photo/works/starry-night-2025'
  }
]

export const metadata = { title: 'Works' }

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
              <Link key={project.id} href={project.href} className="project-item">
                <PortfolioImage
                  src={project.image}
                  alt={project.alt}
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

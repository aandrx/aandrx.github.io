import Navigation from '@/components/Navigation'

interface ProjectPageProps {
  title: string
  children: React.ReactNode
}

export default function ProjectPage({ title, children }: Readonly<ProjectPageProps>) {
  return (
    <div className="layout photo-index">
      <Navigation />
      <main className="main-content">
        <div className="home-header">
          <h1 id="main-content" tabIndex={-1} className="home-name">{title}</h1>
        </div>
        <div className="content-area">
          <div className="page-content">
            {children}
          </div>
        </div>
      </main>
    </div>
  )
}

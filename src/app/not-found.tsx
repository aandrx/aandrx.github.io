import Navigation from '@/components/Navigation'

export const metadata = { title: 'Page not found · Andrew Liu' }

export default function NotFound() {
  return (
    <div className="layout photo-index not-found">
      <Navigation recovery />
      <main className="main-content">
        <div className="content-area">
          <div className="text-content">
            <h1 id="main-content" tabIndex={-1}>404 - Page not found</h1>
            <p>The page you're looking for doesn't exist.</p>
          </div>
        </div>
      </main>
    </div>
  )
}

import './home.css'
import Navigation from '@/components/Navigation'
import Link from 'next/link'
import PortfolioImage from '@/components/PortfolioImage'
import { IMAGE_ORIGIN } from '@/lib/portfolio-images'

export default function HomePage() {
  return (
    <div className="layout photo-home">
      <Navigation />
      <main id="container" className="ie">
        <div className="post">
          <div className="info">
            <h1 id="main-content" tabIndex={-1} className="title section"><Link href="/">Andrew Liu</Link><span className="sr-only"> Photography</span></h1>
            <div className="clear"></div>
          </div>
          <div className="imageElement ie">
            <div className="wp-caption">
              <PortfolioImage
                src={`${IMAGE_ORIGIN}/fuji-dc-2026-5-10/DSCF9023-1920w.webp`}
                alt="Black and white photograph of people resting at the foot of a tall stone wall"
                sizes="(max-width: 768px) calc(100vw - 60px), min(calc(100vw - 320px), calc(max(250px, 100vh - 190px) * 1920 / 1371))"
                priority
              />
            </div>
          </div>
        </div>

        <div className="tracer"></div>
        <div className="clear"></div>
      </main>
    </div>
  )
}

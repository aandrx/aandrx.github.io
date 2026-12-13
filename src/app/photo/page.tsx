import './home.css'
import Navigation from '@/components/Navigation'
import Link from 'next/link'
import Image from 'next/image'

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
          <div className="imageElement ie" data-width="1024" data-height="836">
            <div className="wp-caption">
              <Image
                width={1024}
                height={836}
                src="/homepage-image.jpg"
                alt="Lakeside scene with people and trees"
                className="wp-image-78"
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

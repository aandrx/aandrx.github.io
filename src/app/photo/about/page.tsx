import './about.css'
import Navigation from '@/components/Navigation'
import Image from 'next/image'

export const metadata = { title: 'About', description: 'Andrew Liu on photographing late walks, travel and student gatherings at Georgia Tech in Atlanta.' }

export default function AboutPage() {
  return (
    <div className="layout">
      <Navigation />
      <main id="container" className="about-container ie">
        <div className="post">
          <div className="info">
            <h1 id="main-content" tabIndex={-1} className="title section">About</h1>
            <div className="clear"></div>
          </div>
          
          <div className="content">
            <figure className="wp-block-gallery has-nested-images columns-default is-cropped wp-block-gallery-1 is-layout-flex wp-block-gallery-is-layout-flex" style={{ marginBottom: '40px' }}>
              <figure className="wp-block-image size-large">
                <div className="wp-caption" style={{ width: 'auto' }}>
                  <Image 
                    src="/about-image.jpg" 
                    alt="Portrait photo" 
                    className="about-image ie"
                    width={760}
                    height={507}
                    priority
                    style={{ width: '760px', height: 'auto' }}
                  />
                </div>
              </figure>
            </figure>

            <p>
              I’m <strong>Andrew Liu</strong>, a Computational Media student at Georgia Tech in Atlanta. I write software and make photographs. I started <em>Nightfind</em> on the walk back to my dorm after late classes. I’d stop under a light, steady the camera, and try another exposure.
            </p>

            <p>
              I photograph events for Georgia Tech’s Chinese Student Association. At <em>Starry Night</em> I like to watch the crowd as much as the stage. On trips, I keep the camera close for the long waits by airport windows. Those photographs became <em>Wingspan</em>.
            </p>
          </div>
        </div>

        <div className="tracer"></div>
        <div className="clear"></div>
      </main>
    </div>
  )
}

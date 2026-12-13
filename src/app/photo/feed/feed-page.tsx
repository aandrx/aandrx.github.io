'use client'

import './feed.css'
import Navigation from '@/components/Navigation'
import DynamicColumns from '@/components/DynamicColumns'
import FeedGallery from '@/components/FeedGallery'
import { memo, useEffect, useRef, useState } from 'react'

const FeedIntroduction = memo(function FeedIntroduction() {
  return (
    <DynamicColumns columnWidth={200} columnGap={40}>
      <p>Photographs and small series, newest first.</p>
      <p>Open a photograph to see the full frame. In a series, swipe or use the left and right arrow keys to move between photographs.</p>
    </DynamicColumns>
  )
})

export default function FeedPage() {
  const [contentVisible, setContentVisible] = useState(true)
  const fadeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 768px)')
    const resetScroll = () => {
      window.scrollTo(0, 0)
      document.documentElement.scrollTop = 0
      document.documentElement.scrollLeft = 0
      document.body.scrollTop = 0
      document.body.scrollLeft = 0
    }
    const onBreakpoint = () => {
      if (!mq.matches) resetScroll()
      setContentVisible(false)
      if (fadeTimer.current) clearTimeout(fadeTimer.current)
      fadeTimer.current = setTimeout(() => {
        if (!mq.matches) resetScroll()
        setContentVisible(true)
      }, 350)
    }
    const previous = window.history.scrollRestoration
    window.history.scrollRestoration = 'manual'
    resetScroll()
    mq.addEventListener('change', onBreakpoint)
    return () => {
      window.history.scrollRestoration = previous
      mq.removeEventListener('change', onBreakpoint)
      if (fadeTimer.current) clearTimeout(fadeTimer.current)
    }
  }, [])

  return (
    <div className="layout project-six-layout" id="feed-background">
      <Navigation />
      <main id="container" className="ie" style={{ opacity: contentVisible ? 1 : 0, transition: 'opacity 0.3s ease-in-out' }}>
        <div className="post">
          <div className="info">
            <h1 id="main-content" tabIndex={-1} className="title section">Feed</h1>
            <div className="clear" />
          </div>
          <div className="content"><FeedIntroduction /></div>
          <FeedGallery />
        </div>
        <div className="clear" />
      </main>
    </div>
  )
}

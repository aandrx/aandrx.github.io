'use client'

import './feed.css'
import Navigation from '@/components/Navigation'
import DynamicColumns from '@/components/DynamicColumns'
import FeedGallery from '@/components/FeedGallery'
import { memo, useEffect, useRef, useState } from 'react'

const FeedIntroduction = memo(function FeedIntroduction() {
  return (
    <DynamicColumns columnWidth={200} columnGap={40}>
      <p>The Horizontal Instagram Feed presents a unique take on social media grid layouts. This implementation flows horizontally across the entire page, creating an immersive scrolling experience.</p>
      <p>Instead of traditional scrollbars, the entire page scrolls horizontally to reveal more content. Each square maintains perfect proportions while filling the available height.</p>
      <p>The grid extends infinitely to the right, with the newest content appearing first. As you scroll, you journey through the collection in a cinematic flow.</p>
      <p>Scroll horizontally to explore the full grid, or click on any image to view it in detail.</p>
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
      <div id="container" className="ie" style={{ opacity: contentVisible ? 1 : 0, transition: 'opacity 0.3s ease-in-out' }}>
        <div className="post">
          <div className="info">
            <div className="title section">Feed</div>
            <div className="clear" />
          </div>
          <div className="content"><FeedIntroduction /></div>
          <FeedGallery />
        </div>
        <div className="clear" />
      </div>
    </div>
  )
}

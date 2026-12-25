'use client'

import { useEffect, useState } from 'react'

type Track = {
  title: string
  artist: string
  album: string
  albumArt: string | null
  url: string | null
  isPlaying: boolean
  playedAt: string | null
}

type Payload = { configured: boolean; track: Track | null; unavailable?: boolean }

const PLAYING_LABELS = [
  'On the stereo',
  'Currently playing',
  'Bopping to',
  'Ear candy',
  'Spinning',
  'Vibing to',
  'Now playing',
  'Locked into',
  'Soundtracking',
  'On repeat',
]

const IDLE_LABELS = [
  'Last played',
  'Most recently',
  'Still stuck on',
  'Left on repeat',
  'Recently spinning',
  'Last heard',
  'Still humming',
  'Paused on',
  'Last in queue',
  'Coming back to',
]

export default function SpotifyStatus() {
  const [track, setTrack] = useState<Track | null>(null)
  const [configured, setConfigured] = useState<boolean | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [unavailable, setUnavailable] = useState(false)
  const [playingLabel, setPlayingLabel] = useState(PLAYING_LABELS[0])
  const [idleLabel, setIdleLabel] = useState(IDLE_LABELS[0])

  useEffect(() => {
    setPlayingLabel(PLAYING_LABELS[Math.floor(Math.random() * PLAYING_LABELS.length)])
    setIdleLabel(IDLE_LABELS[Math.floor(Math.random() * IDLE_LABELS.length)])
  }, [])

  useEffect(() => {
    let active = true

    let inFlight = false
    const controller = new AbortController()
    const markIdle = () => setTrack((old) => old?.isPlaying ? { ...old, isPlaying: false } : old)
    const load = async () => {
      if (inFlight || document.hidden) return
      inFlight = true
      try {
        const response = await fetch('/api/spotify', {
          cache: 'no-store',
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]),
        })
        if (!response.ok) throw new Error('Playback unavailable')
        const data = (await response.json()) as Payload
        if (!active) return
        setConfigured(data.configured)
        setTrack(data.track)
        setUnavailable(Boolean(data.unavailable))
      } catch {
        if (active) {
          markIdle()
          setUnavailable(true)
        }
      } finally {
        inFlight = false
        if (active) setLoaded(true)
      }
    }

    void load()
    const timer = window.setInterval(load, 30_000)
    const onVisible = () => {
      if (document.hidden) markIdle()
      else void load()
    }
    window.addEventListener('focus', onVisible)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      active = false
      controller.abort()
      window.clearInterval(timer)
      window.removeEventListener('focus', onVisible)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  if (configured === false) {
    return <span className="museum-music-empty">On the stereo / Spotify not connected</span>
  }

  if (!track) {
    return <span className="museum-music-empty">On the stereo / {!loaded ? 'Loading' : unavailable ? 'Unavailable right now' : 'No recent track'}</span>
  }

  const art = track.albumArt && track.albumArt.startsWith('https://') ? track.albumArt : null
  const label = track.isPlaying ? playingLabel : idleLabel
  const content = (
    <>
      <span className="museum-music-copy" aria-live="polite">
        <span className="museum-music-label">{label}</span>{' '}
        <span className="museum-music-title">{track.title},</span>{' '}
        <span>{track.artist}</span>
      </span>
      {art ? <span className="museum-music-art" style={{ backgroundImage: `url("${art}")` }} aria-hidden="true" /> : null}
    </>
  )

  return track.url ? (
    <a className="museum-music" href={track.url} target="_blank" rel="noreferrer">
      {content}
    </a>
  ) : (
    <span className="museum-music">{content}</span>
  )
}

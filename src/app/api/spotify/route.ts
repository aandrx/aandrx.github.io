import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

type SpotifyTrack = {
  title: string
  artist: string
  album: string
  albumArt: string | null
  url: string | null
  isPlaying: boolean
  playedAt: string | null
}

type SpotifyImage = { url?: string }
type SpotifyArtist = { name?: string }
type SpotifyItem = {
  name?: string
  artists?: SpotifyArtist[]
  album?: { name?: string; images?: SpotifyImage[] }
  external_urls?: { spotify?: string }
}
type SpotifyPayload = {
  is_playing?: boolean
  item?: SpotifyItem | null
  items?: Array<{ track?: SpotifyItem; played_at?: string }>
}

const TOKEN_URL = 'https://accounts.spotify.com/api/token'
const API_URL = 'https://api.spotify.com/v1'

let tokenCache: { value: string; expiresAt: number } | null = null
let lastTrack: SpotifyTrack | null = null
let nextPollAt = 0
let pending: Promise<void> | undefined
let authorizationExpired = false
let lastLoadFailed = false
let rotatedRefreshToken: string | undefined
let rejectedAccessToken: string | undefined

function credentials() {
  return {
    clientId: process.env.SPOTIFY_CLIENT_ID,
    clientSecret: process.env.SPOTIFY_CLIENT_SECRET,
    refreshToken: process.env.SPOTIFY_REFRESH_TOKEN,
  }
}

function toTrack(item: SpotifyItem, isPlaying: boolean, playedAt: string | null): SpotifyTrack | null {
  if (!item.name) return null
  return {
    title: item.name,
    artist: item.artists?.map((artist) => artist.name).filter(Boolean).join(', ') || 'Unknown artist',
    album: item.album?.name || '',
    albumArt: item.album?.images?.[0]?.url || null,
    url: item.external_urls?.spotify || null,
    isPlaying,
    playedAt,
  }
}

function checkRateLimit(response: Response) {
  if (response.status !== 429) return
  const seconds = Number(response.headers.get('retry-after'))
  nextPollAt = Date.now() + (Number.isFinite(seconds) && seconds > 0 ? seconds : 30) * 1000
  throw new Error('Spotify rate limit')
}

async function accessToken(clientId: string, clientSecret: string, refreshToken: string) {
  if (tokenCache && tokenCache.expiresAt > Date.now() + 30_000) return tokenCache.value
  const key = process.env.SPOTIFY_STORAGE_KEY
  const refresh = (token: string) => exchangeToken(clientId, clientSecret, token)
  if (key) {
    const { getPrismaClient } = await import('@/lib/prisma')
    const { sharedSpotifyToken } = await import('@/lib/spotify-credentials')
    try {
      tokenCache = await sharedSpotifyToken(getPrismaClient(), key, clientId, refreshToken, rejectedAccessToken, refresh)
    } catch (error) {
      if (!authorizationExpired) console.warn('Spotify shared token unavailable. Check storage configuration and refresh status.')
      throw error
    }
  } else {
    // Keep the original environment-only setup available until storage is configured.
    const tokens = await refresh(rotatedRefreshToken ?? refreshToken)
    rotatedRefreshToken = tokens.refreshToken
    tokenCache = tokens
  }
  rejectedAccessToken = undefined
  return tokenCache.value
}

async function exchangeToken(clientId: string, clientSecret: string, refreshToken: string) {
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refreshToken }),
    cache: 'no-store',
    signal: AbortSignal.timeout(3500),
  })
  checkRateLimit(response)
  if (!response.ok) {
    if (response.status === 400 && (await response.json()).error === 'invalid_grant') {
      authorizationExpired = true
      console.warn('Spotify authorization expired. Run npm run spotify:auth and update the deployment refresh token.')
    }
    throw new Error('Spotify token refresh failed')
  }
  const data = (await response.json()) as { access_token?: string; expires_in?: number; refresh_token?: string }
  if (!data.access_token) throw new Error('Spotify token missing')
  return {
    value: data.access_token,
    refreshToken: data.refresh_token || refreshToken,
    expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000,
  }
}

async function spotify(path: string, token: string) {
  const response = await fetch(`${API_URL}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
    signal: AbortSignal.timeout(3500),
  })
  checkRateLimit(response)
  if (response.status === 401) {
    rejectedAccessToken = token
    tokenCache = null
  }
  if (!response.ok) throw new Error('Spotify playback request failed')
  return response
}

async function loadTrack(clientId: string, clientSecret: string, refreshToken: string) {
  nextPollAt = Date.now() + 30_000
  lastLoadFailed = false
  try {
    const token = await accessToken(clientId, clientSecret, refreshToken)
    const current = await spotify('/me/player/currently-playing', token)
    if (current.status === 200) {
      const payload = (await current.json()) as SpotifyPayload
      const track = payload.item ? toTrack(payload.item, Boolean(payload.is_playing), null) : null
      if (track) {
        lastTrack = track
        return
      }
    }

    const recent = await spotify('/me/player/recently-played?limit=1', token)
    if (recent.ok) {
      const payload = (await recent.json()) as SpotifyPayload
      const entry = payload.items?.[0]
      const track = entry?.track ? toTrack(entry.track, false, entry.played_at ?? null) : null
      if (track) {
        lastTrack = track
        return
      }
    }
    lastTrack = null
  } catch {
    lastLoadFailed = true
    if (lastTrack) lastTrack = { ...lastTrack, isPlaying: false }
  }
}

export async function GET() {
  const { clientId, clientSecret, refreshToken } = credentials()
  if (!clientId || !clientSecret || !refreshToken) {
    return NextResponse.json({ configured: false, track: null }, { headers: { 'Cache-Control': 'no-store' } })
  }
  if (!pending && !authorizationExpired && Date.now() >= nextPollAt) {
    pending = loadTrack(clientId, clientSecret, refreshToken).finally(() => { pending = undefined })
  }
  await pending
  const ttl = Math.max(1, Math.min(86400, Math.ceil((nextPollAt - Date.now()) / 1000)))
  // Without a remembered track, a failed request must not look like an empty history.
  const unavailable = lastLoadFailed && !lastTrack && !authorizationExpired
  return NextResponse.json({ configured: !authorizationExpired, track: lastTrack, ...(unavailable ? { unavailable } : {}) }, {
    headers: { 'Cache-Control': `public, max-age=0, s-maxage=${authorizationExpired ? 30 : ttl}` },
  })
}

import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { URL } from 'node:url'

const clientId = process.env.SPOTIFY_CLIENT_ID
const clientSecret = process.env.SPOTIFY_CLIENT_SECRET
const redirectUri = process.env.SPOTIFY_REDIRECT_URI || 'http://127.0.0.1:8888/callback'
const scopes = 'user-read-currently-playing user-read-recently-played'

if (!clientId || !clientSecret) {
  console.error('Set SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET first.')
  process.exit(1)
}

const callback = new URL(redirectUri)
if (callback.protocol !== 'http:' || callback.hostname !== '127.0.0.1' || !callback.port) {
  throw new Error('Set a loopback redirect URI with an explicit port.')
}
const port = callback.port
let state = randomBytes(32).toString('base64url')
const authorizeUrl = new URL('https://accounts.spotify.com/authorize')
authorizeUrl.searchParams.set('client_id', clientId)
authorizeUrl.searchParams.set('response_type', 'code')
authorizeUrl.searchParams.set('redirect_uri', redirectUri)
authorizeUrl.searchParams.set('scope', scopes)
authorizeUrl.searchParams.set('state', state)

const server = createServer(async (request, response) => {
  const url = new URL(request.url || '/', redirectUri)
  response.setHeader('Cache-Control', 'no-store')
  response.setHeader('Referrer-Policy', 'no-referrer')
  if (request.method !== 'GET' || url.pathname !== callback.pathname) {
    response.writeHead(404).end()
    return
  }
  if (!state || url.searchParams.get('state') !== state) {
    response.writeHead(400).end('Invalid authorization state.')
    return
  }
  if (url.searchParams.get('error')) {
    response.writeHead(400, { 'Content-Type': 'text/plain' }).end('Spotify authorization was denied.')
    state = null
    server.close()
    return
  }
  const code = url.searchParams.get('code')
  if (!code) {
    response.writeHead(400, { 'Content-Type': 'text/plain' }).end('Missing authorization code.')
    return
  }

  state = null
  try {
    const tokenResponse = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      signal: AbortSignal.timeout(10000),
      headers: {
        Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirectUri }),
    })
    const token = await tokenResponse.json()
    if (!tokenResponse.ok || !token.refresh_token) {
      response.writeHead(500, { 'Content-Type': 'text/plain' }).end('Could not exchange the Spotify authorization code.')
      return
    }
    response.writeHead(200, { 'Content-Type': 'text/plain' })
    response.end(`Spotify refresh token:\n\n${token.refresh_token}\n\nAdd it to .env.local as SPOTIFY_REFRESH_TOKEN.`)
    console.log('Add the token to .env.local, then restart the app.')
  } catch {
    response.writeHead(500, { 'Content-Type': 'text/plain' }).end('Spotify token exchange failed.')
  } finally {
    server.close()
  }
})

server.listen(Number(port), '127.0.0.1', () => {
  console.log('Add this exact redirect URI to your Spotify app:')
  console.log(`  ${redirectUri}\n`)
  console.log('Open this URL in your browser:')
  console.log(`  ${authorizeUrl.toString()}\n`)
})

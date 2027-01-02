import { PLAY_STORE_URL } from '../../src/site'

const HOUR_S = 3600

export const onRequestGet = async ({ request }: { request: Request }) => {
  const cache = await caches.open('store-version')
  const key = new URL('/store-version/android', request.url).href
  const cached = await cache.match(key)
  if (cached) return cached

  const listing = await fetch(`${PLAY_STORE_URL}&hl=en&gl=US`)
  const version = /\[\[\["(\d+\.\d+\.\d+)"\]\]/.exec(await listing.text())?.[1]
  if (!version)
    return Response.json(
      { error: 'Google Play did not report a version' },
      { status: 502, headers: { 'Cache-Control': 'no-store' } }
    )
  const response = Response.json(
    { results: [{ version }] },
    { headers: { 'Cache-Control': `public, max-age=${HOUR_S}` } }
  )
  await cache.put(key, response.clone())
  return response
}

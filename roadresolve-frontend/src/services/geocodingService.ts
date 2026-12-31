export interface GeocodingResult {
  id: string
  displayName: string
  lat: number
  lng: number
}

interface NominatimRawItem {
  place_id?: unknown
  display_name?: unknown
  lat?: unknown
  lon?: unknown
}

const NOMINATIM_ENDPOINT = 'https://nominatim.openstreetmap.org/search'
const MIN_REQUEST_INTERVAL_MS = 1100
let lastRequestTimestamp = 0

export async function searchLocations(
  query: string,
  signal?: AbortSignal,
): Promise<{ results: GeocodingResult[]; error: string | null }> {
  const trimmed = query.trim()
  if (trimmed.length < 3) {
    return {
      results: [],
      error: 'Enter at least 3 characters to search for an address or landmark.',
    }
  }

  const now = Date.now()
  const elapsed = now - lastRequestTimestamp
  if (lastRequestTimestamp > 0 && elapsed < MIN_REQUEST_INTERVAL_MS) {
    await new Promise((resolve) =>
      window.setTimeout(resolve, MIN_REQUEST_INTERVAL_MS - elapsed),
    )
  }
  if (signal?.aborted) {
    return { results: [], error: null }
  }

  lastRequestTimestamp = Date.now()
  const params = new URLSearchParams({
    format: 'jsonv2',
    q: trimmed,
    limit: '5',
    addressdetails: '1',
  })

  try {
    const response = await fetch(`${NOMINATIM_ENDPOINT}?${params.toString()}`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
      signal,
    })

    if (response.status === 429) {
      return {
        results: [],
        error: 'Location search is rate-limited right now. Please wait a moment and try again.',
      }
    }
    if (!response.ok) {
      return {
        results: [],
        error: `Location search failed (HTTP ${response.status}). You can still click on the map.`,
      }
    }

    const raw: unknown = await response.json()
    if (!Array.isArray(raw)) {
      return {
        results: [],
        error: 'Unexpected response from location search service.',
      }
    }

    const results: GeocodingResult[] = []
    for (const entry of raw) {
      if (typeof entry !== 'object' || entry === null) continue
      const item = entry as NominatimRawItem
      const lat = typeof item.lat === 'string' ? Number(item.lat) : NaN
      const lng = typeof item.lon === 'string' ? Number(item.lon) : NaN
      const displayName =
        typeof item.display_name === 'string' ? item.display_name.trim() : ''
      if (
        !displayName ||
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        lat < -90 ||
        lat > 90 ||
        lng < -180 ||
        lng > 180
      ) {
        continue
      }
      results.push({
        id: String(item.place_id ?? `${lat},${lng}`),
        displayName,
        lat,
        lng,
      })
    }

    return { results, error: null }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { results: [], error: null }
    }
    return {
      results: [],
      error:
        'Unable to reach the location search service. You can still click directly on the map.',
    }
  }
}

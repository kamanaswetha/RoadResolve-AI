import L from 'leaflet'
import { Loader2, MapPin, Search } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import { searchLocations, type GeocodingResult } from '../services/geocodingService'
import { createDamageMarkerIcon } from '../utils/leafletIcons'

interface LocationPickerMapProps {
  latitude: number | null
  longitude: number | null
  onChange: (lat: number, lng: number) => void
}

const DEFAULT_MAP_CENTER: [number, number] = [16.5787, 82.0061]

function MapClickHandler({
  onSelect,
}: {
  onSelect: (lat: number, lng: number) => void
}) {
  useMapEvents({
    click(event) {
      onSelect(event.latlng.lat, event.latlng.lng)
    },
  })
  return null
}

function MapViewSync({
  latitude,
  longitude,
}: {
  latitude: number | null
  longitude: number | null
}) {
  const map = useMap()
  const hasCenteredRef = useRef(false)

  useEffect(() => {
    if (latitude === null || longitude === null) return
    const target: [number, number] = [latitude, longitude]
    if (!hasCenteredRef.current || map.getZoom() < 14) {
      map.setView(target, Math.max(map.getZoom(), 15), { animate: true })
      hasCenteredRef.current = true
      return
    }
    if (!map.getBounds().contains(target)) {
      map.panTo(target, { animate: true })
    }
  }, [map, latitude, longitude])

  return null
}

export function LocationPickerMap({
  latitude,
  longitude,
  onChange,
}: LocationPickerMapProps) {
  const markerRef = useRef<L.Marker | null>(null)
  const searchAbortRef = useRef<AbortController | null>(null)

  const [searchQuery, setSearchQuery] = useState('')
  const [isSearching, setIsSearching] = useState(false)
  const [searchResults, setSearchResults] = useState<GeocodingResult[]>([])
  const [hasSearched, setHasSearched] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)

  useEffect(() => {
    return () => {
      searchAbortRef.current?.abort()
    }
  }, [])

  const handleSearch = async () => {
    searchAbortRef.current?.abort()
    const controller = new AbortController()
    searchAbortRef.current = controller

    setIsSearching(true)
    setSearchError(null)
    const { results, error } = await searchLocations(searchQuery, controller.signal)
    if (controller.signal.aborted) return

    setIsSearching(false)
    setHasSearched(error === null)
    setSearchResults(results)
    setSearchError(error)
  }

  const handleSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      void handleSearch()
    }
  }

  const handleSelectResult = (item: GeocodingResult) => {
    onChange(item.lat, item.lng)
    setSearchResults([])
    setHasSearched(false)
    setSearchError(null)
  }

  const hasCoordinates = latitude !== null && longitude !== null
  const initialCenter: [number, number] = hasCoordinates
    ? [latitude, longitude]
    : DEFAULT_MAP_CENTER
  const initialZoom = hasCoordinates ? 15 : 6

  const markerIcon = useMemo(
    () => createDamageMarkerIcon('Medium', 'Pending', true),
    [],
  )

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
      {/* Nominatim Address / Landmark Search */}
      <div className="border-b border-slate-200 bg-white p-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder="Search address, street, or landmark (e.g., Amalapuram Clocktower)"
              aria-label="Search location on map"
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-8 text-xs text-[#0F1F33] placeholder:text-slate-400 focus:border-[#16A085] focus:ring-2 focus:ring-[#16A085]/20 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => void handleSearch()}
            disabled={isSearching}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#142B45] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E3E62] disabled:opacity-60"
          >
            {isSearching ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Search className="h-3.5 w-3.5" />
            )}
            Search
          </button>
        </div>

        {searchError && (
          <p className="mt-2 text-xs text-amber-800">{searchError}</p>
        )}

        {!searchError && hasSearched && searchResults.length === 0 && (
          <p className="mt-2 text-xs text-slate-500">
            No matching locations found. Try a broader street/town name or click directly on the
            map.
          </p>
        )}

        {searchResults.length > 0 && (
          <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200 bg-slate-50">
            {searchResults.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => handleSelectResult(item)}
                  className="flex w-full items-start justify-between gap-2 px-3 py-2 text-left text-xs transition-colors hover:bg-[#E7F6F3]"
                >
                  <span className="flex items-start gap-1.5 text-[#142B45]">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#16A085]" />
                    <span>{item.displayName}</span>
                  </span>
                  <span className="shrink-0 font-mono text-[10px] text-slate-500">
                    {item.lat.toFixed(4)}, {item.lng.toFixed(4)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="h-64 w-full sm:h-72">
        <MapContainer
          center={initialCenter}
          zoom={initialZoom}
          scrollWheelZoom
          className="h-full w-full cursor-crosshair"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <MapClickHandler onSelect={onChange} />
          <MapViewSync latitude={latitude} longitude={longitude} />
          {hasCoordinates && (
            <Marker
              ref={markerRef}
              position={[latitude, longitude]}
              icon={markerIcon}
              draggable
              eventHandlers={{
                dragend: () => {
                  const marker = markerRef.current
                  if (!marker) return
                  const pos = marker.getLatLng()
                  onChange(pos.lat, pos.lng)
                },
              }}
            />
          )}
        </MapContainer>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-600">
        <span>
          Click on the map or drag the marker to set coordinates. Search results via OpenStreetMap
          Nominatim.
        </span>
        {hasCoordinates && (
          <span className="font-mono font-semibold text-[#142B45]">
            {latitude.toFixed(6)}, {longitude.toFixed(6)}
          </span>
        )}
      </div>
    </div>
  )
}

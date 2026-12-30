import L from 'leaflet'
import type { RepairStatus, SeverityLevel } from '../types/report'
import { getSeverityColorHex, getStatusColorHex } from './formatters'

/**
 * Generates an inline SVG pin marker for Leaflet so icons never break
 * across Vite bundling or offline environments.
 */
export function createDamageMarkerIcon(
  severity: SeverityLevel,
  status: RepairStatus,
  isSelected = false,
): L.DivIcon {
  const pinColor =
    status === 'Resolved' ? getStatusColorHex('Resolved') : getSeverityColorHex(severity)
  const size = isSelected ? 38 : 30
  const ring = isSelected
    ? `<circle cx="15" cy="14" r="13" fill="${pinColor}" fill-opacity="0.22" />`
    : ''

  const innerDot =
    status === 'Resolved'
      ? `<path d="M11.8 14.1L14 16.3L18.4 11.9" stroke="#FFFFFF" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>`
      : `<circle cx="15" cy="14" r="4" fill="#FFFFFF" />`

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${Math.round(size * 1.25)}" viewBox="0 0 30 38" fill="none">
      ${ring}
      <path d="M15 2C8.37 2 3 7.37 3 14C3 22.5 15 35.5 15 35.5C15 35.5 27 22.5 27 14C27 7.37 21.63 2 15 2Z" fill="${pinColor}" stroke="#FFFFFF" stroke-width="2"/>
      ${innerDot}
    </svg>
  `

  return L.divIcon({
    className: 'roadresolve-marker',
    html: svg,
    iconSize: [size, Math.round(size * 1.25)],
    iconAnchor: [size / 2, Math.round(size * 1.25) - 2],
    popupAnchor: [0, -Math.round(size * 1.1)],
  })
}

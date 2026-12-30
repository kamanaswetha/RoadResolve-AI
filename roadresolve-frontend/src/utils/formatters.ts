import type { RepairStatus, SeverityLevel } from '../types/report'

export function formatDate(isoString: string): string {
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return isoString
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

export function formatDateTime(isoString: string): string {
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return isoString
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

export function getStatusOrderIndex(status: RepairStatus): number {
  switch (status) {
    case 'Pending':
      return 0
    case 'Under Review':
      return 1
    case 'In Progress':
      return 2
    case 'Resolved':
      return 3
  }
}

export function getSeverityColorHex(severity: SeverityLevel): string {
  switch (severity) {
    case 'Critical':
      return '#DC2626'
    case 'High':
      return '#EA580C'
    case 'Medium':
      return '#D97706'
    case 'Low':
      return '#16A085'
  }
}

export function getStatusColorHex(status: RepairStatus): string {
  switch (status) {
    case 'Resolved':
      return '#16A085'
    case 'In Progress':
      return '#2563EB'
    case 'Under Review':
      return '#D97706'
    case 'Pending':
      return '#64748B'
  }
}

export function generateLocalReportId(): string {
  const randomDigits = Math.floor(1000 + Math.random() * 9000)
  return `RR-LOCAL-${randomDigits}`
}

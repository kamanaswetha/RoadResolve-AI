export const DAMAGE_TYPES = ['Pothole', 'Crack', 'Uneven Road', 'Other'] as const
export type DamageType = (typeof DAMAGE_TYPES)[number]

export const REPAIR_STATUSES = [
  'Pending',
  'Under Review',
  'In Progress',
  'Resolved',
] as const
export type RepairStatus = (typeof REPAIR_STATUSES)[number]

export const SEVERITY_LEVELS = ['Low', 'Medium', 'High', 'Critical'] as const
export type SeverityLevel = (typeof SEVERITY_LEVELS)[number]

export type DataSource = 'api' | 'sample'

export interface TimelineEvent {
  id: string
  status: RepairStatus
  timestamp: string
  note: string
  actor: string
}

export interface RoadReport {
  id: string
  title: string
  damageType: DamageType
  severity: SeverityLevel
  status: RepairStatus
  location: string
  landmark?: string
  coordinates: {
    lat: number
    lng: number
  }
  description: string
  imageUrl?: string
  reportedBy: string
  reportedAt: string
  updatedAt: string
  assignedUnit?: string
  isSample?: boolean
  timeline: TimelineEvent[]
}

export interface CreateReportPayload {
  damageType: DamageType
  location: string
  landmark?: string
  description: string
  latitude?: number
  longitude?: number
  imageFile?: File | null
  imagePreviewUrl?: string
  reportedBy?: string
}

export interface ApiResult<T> {
  data: T
  source: DataSource
  message?: string
  rawPayload?: unknown
}

export interface BackendConnectionState {
  checked: boolean
  reportsOnline: boolean
  detectionOnline: boolean
  repairsOnline: boolean
  detectionMessage?: string
  lastCheckedAt?: string
  baseUrl: string
}

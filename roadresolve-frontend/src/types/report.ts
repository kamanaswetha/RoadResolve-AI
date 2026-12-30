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

export type BackendDamageType =
  | 'pothole'
  | 'crack'
  | 'rutting'
  | 'surface_wear'
  | 'other'

export type BackendSeverityLevel = 'low' | 'medium' | 'high' | 'critical'

export type BackendRepairStatus =
  | 'reported'
  | 'verified'
  | 'in_progress'
  | 'resolved'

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
  backendId?: number
  title: string
  damageType: DamageType
  severity: SeverityLevel
  status: RepairStatus
  location: string
  landmark?: string
  coordinates?: {
    lat: number
    lng: number
  }
  description: string
  imageUrl?: string
  imageId?: string | null
  repairNotes?: string | null
  reportedBy: string
  reportedAt: string
  updatedAt: string
  assignedUnit?: string
  isSample?: boolean
  timeline: TimelineEvent[]
}

export interface CreateReportPayload {
  title: string
  damageType: DamageType
  severity: SeverityLevel
  location: string
  landmark?: string
  description: string
  latitude?: number
  longitude?: number
  imageFile?: File | null
  imagePreviewUrl?: string
  reportedBy?: string
}

export interface BackendImageUploadResponse {
  success: boolean
  image_id: string
  stored_filename: string
  original_filename: string
  storage_path: string
  file_size: number
  content_type: string
}

export interface BackendReportCreateRequest {
  title: string
  description?: string | null
  damage_type: BackendDamageType
  severity: BackendSeverityLevel
  latitude?: number | null
  longitude?: number | null
  address?: string | null
  landmark?: string | null
  reported_by?: string | null
  image_id?: string | null
}

export interface BackendReportItem {
  id: number
  title: string
  description: string | null
  damage_type: BackendDamageType
  severity: BackendSeverityLevel
  status: BackendRepairStatus
  latitude: number | null
  longitude: number | null
  address: string | null
  landmark: string | null
  reported_by: string | null
  image_id: string | null
  repair_notes: string | null
  created_at: string
  updated_at: string | null
}

export interface BackendReportCreateResponse {
  success: boolean
  persisted: boolean
  message: string
  report: BackendReportItem
}

export interface BackendReportListResponse {
  items: BackendReportItem[]
  message: string
}

export interface BackendRepairStatusUpdateResponse {
  persisted: boolean
  report_id: number
  requested_status: BackendRepairStatus
  notes: string | null
  updated_at: string | null
  message: string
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

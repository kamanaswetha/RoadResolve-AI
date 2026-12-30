import type {
  BackendDamageType,
  BackendImageUploadResponse,
  BackendRepairStatus,
  BackendRepairStatusUpdateResponse,
  BackendReportCreateRequest,
  BackendReportCreateResponse,
  BackendReportItem,
  BackendReportListResponse,
  BackendSeverityLevel,
  CreateReportPayload,
  DamageType,
  RepairStatus,
  RoadReport,
  SeverityLevel,
  TimelineEvent,
} from '../types/report'

const DAMAGE_TO_BACKEND: Record<DamageType, BackendDamageType> = {
  Pothole: 'pothole',
  Crack: 'crack',
  'Uneven Road': 'surface_wear',
  Other: 'other',
}

const DAMAGE_FROM_BACKEND: Record<BackendDamageType, DamageType> = {
  pothole: 'Pothole',
  crack: 'Crack',
  rutting: 'Uneven Road',
  surface_wear: 'Uneven Road',
  other: 'Other',
}

const SEVERITY_TO_BACKEND: Record<SeverityLevel, BackendSeverityLevel> = {
  Low: 'low',
  Medium: 'medium',
  High: 'high',
  Critical: 'critical',
}

const SEVERITY_FROM_BACKEND: Record<BackendSeverityLevel, SeverityLevel> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  critical: 'Critical',
}

const STATUS_TO_BACKEND: Record<RepairStatus, BackendRepairStatus> = {
  Pending: 'reported',
  'Under Review': 'verified',
  'In Progress': 'in_progress',
  Resolved: 'resolved',
}

const STATUS_FROM_BACKEND: Record<BackendRepairStatus, RepairStatus> = {
  reported: 'Pending',
  verified: 'Under Review',
  in_progress: 'In Progress',
  resolved: 'Resolved',
}

export function toBackendDamageType(value: DamageType): BackendDamageType {
  return DAMAGE_TO_BACKEND[value]
}

export function fromBackendDamageType(value: string): DamageType {
  if (value in DAMAGE_FROM_BACKEND) {
    return DAMAGE_FROM_BACKEND[value as BackendDamageType]
  }
  return 'Other'
}

export function toBackendSeverity(value: SeverityLevel): BackendSeverityLevel {
  return SEVERITY_TO_BACKEND[value]
}

export function fromBackendSeverity(value: string): SeverityLevel {
  if (value in SEVERITY_FROM_BACKEND) {
    return SEVERITY_FROM_BACKEND[value as BackendSeverityLevel]
  }
  return 'Medium'
}

export function toBackendStatus(value: RepairStatus): BackendRepairStatus {
  return STATUS_TO_BACKEND[value]
}

export function fromBackendStatus(value: string): RepairStatus {
  if (value in STATUS_FROM_BACKEND) {
    return STATUS_FROM_BACKEND[value as BackendRepairStatus]
  }
  return 'Pending'
}

export function isBackendReportItem(value: unknown): value is BackendReportItem {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return (
    typeof record.id === 'number' &&
    Number.isInteger(record.id) &&
    typeof record.title === 'string' &&
    typeof record.damage_type === 'string' &&
    typeof record.severity === 'string' &&
    typeof record.status === 'string' &&
    typeof record.created_at === 'string'
  )
}

export function isBackendReportListResponse(
  value: unknown,
): value is BackendReportListResponse {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return (
    Array.isArray(record.items) &&
    record.items.every((item) => isBackendReportItem(item)) &&
    typeof record.message === 'string'
  )
}

export function isBackendReportCreateResponse(
  value: unknown,
): value is BackendReportCreateResponse {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return (
    typeof record.success === 'boolean' &&
    typeof record.persisted === 'boolean' &&
    isBackendReportItem(record.report)
  )
}

export function isBackendImageUploadResponse(
  value: unknown,
): value is BackendImageUploadResponse {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return (
    record.success === true &&
    typeof record.image_id === 'string' &&
    record.image_id.length > 0
  )
}

export function isBackendRepairStatusUpdateResponse(
  value: unknown,
): value is BackendRepairStatusUpdateResponse {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return (
    typeof record.persisted === 'boolean' &&
    typeof record.report_id === 'number' &&
    typeof record.requested_status === 'string'
  )
}

export function toBackendCreatePayload(
  payload: CreateReportPayload,
  imageId?: string | null,
): BackendReportCreateRequest {
  const hasCoordinates =
    payload.latitude !== undefined &&
    payload.longitude !== undefined &&
    Number.isFinite(payload.latitude) &&
    Number.isFinite(payload.longitude)

  return {
    title: payload.title.trim(),
    description: payload.description.trim() || null,
    damage_type: toBackendDamageType(payload.damageType),
    severity: toBackendSeverity(payload.severity),
    latitude: hasCoordinates ? payload.latitude : null,
    longitude: hasCoordinates ? payload.longitude : null,
    address: payload.location.trim() || null,
    landmark: payload.landmark?.trim() || null,
    reported_by: payload.reportedBy?.trim() || null,
    image_id: imageId ?? null,
  }
}

export function mapBackendReportToUi(
  item: BackendReportItem,
  localImagePreviewUrl?: string,
): RoadReport {
  const uiStatus = fromBackendStatus(item.status)
  const hasCoordinates =
    typeof item.latitude === 'number' &&
    typeof item.longitude === 'number' &&
    Number.isFinite(item.latitude) &&
    Number.isFinite(item.longitude)

  const timeline: TimelineEvent[] = [
    {
      id: `${item.id}-created`,
      status: 'Pending',
      timestamp: item.created_at,
      note: 'Report persisted in PostgreSQL.',
      actor: item.reported_by?.trim() || 'Citizen Reporter',
    },
  ]

  if (uiStatus !== 'Pending' || item.repair_notes || item.updated_at) {
    timeline.push({
      id: `${item.id}-latest`,
      status: uiStatus,
      timestamp: item.updated_at ?? item.created_at,
      note: item.repair_notes?.trim() || `Current status: ${uiStatus}.`,
      actor: 'Road Maintenance Desk',
    })
  }

  return {
    id: String(item.id),
    backendId: item.id,
    title: item.title,
    damageType: fromBackendDamageType(item.damage_type),
    severity: fromBackendSeverity(item.severity),
    status: uiStatus,
    location: item.address?.trim() || 'Address not provided',
    landmark: item.landmark?.trim() || undefined,
    coordinates: hasCoordinates
      ? { lat: item.latitude as number, lng: item.longitude as number }
      : undefined,
    description: item.description?.trim() || 'No additional description provided.',
    imageUrl: localImagePreviewUrl,
    imageId: item.image_id,
    repairNotes: item.repair_notes,
    reportedBy: item.reported_by?.trim() || 'Citizen Reporter',
    reportedAt: item.created_at,
    updatedAt: item.updated_at ?? item.created_at,
    isSample: false,
    timeline,
  }
}

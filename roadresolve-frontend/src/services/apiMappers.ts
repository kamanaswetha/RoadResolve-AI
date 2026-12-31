import { resolveBackendUrl } from './apiClient'
import type {
  BackendBoundingBox,
  BackendDamageType,
  BackendDetectionAnalyzeResponse,
  BackendDetectionItem,
  BackendDetectionStatusResponse,
  BackendDuplicateCandidate,
  BackendDuplicateCheckResponse,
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
  DuplicateCandidate,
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

function isBackendBoundingBox(value: unknown): value is BackendBoundingBox {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return (
    typeof record.x1 === 'number' &&
    Number.isFinite(record.x1) &&
    typeof record.y1 === 'number' &&
    Number.isFinite(record.y1) &&
    typeof record.x2 === 'number' &&
    Number.isFinite(record.x2) &&
    typeof record.y2 === 'number' &&
    Number.isFinite(record.y2)
  )
}

export function isBackendDetectionItem(
  value: unknown,
): value is BackendDetectionItem {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return (
    typeof record.class_code === 'string' &&
    typeof record.class_label === 'string' &&
    typeof record.mapped_damage_type === 'string' &&
    record.mapped_damage_type in DAMAGE_FROM_BACKEND &&
    typeof record.confidence === 'number' &&
    Number.isFinite(record.confidence) &&
    record.confidence >= 0 &&
    record.confidence <= 1 &&
    isBackendBoundingBox(record.bbox)
  )
}

export function isBackendDetectionStatusResponse(
  value: unknown,
): value is BackendDetectionStatusResponse {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return (
    typeof record.status === 'string' &&
    typeof record.model_loaded === 'boolean' &&
    typeof record.model_name === 'string' &&
    Array.isArray(record.classes) &&
    record.classes.every((entry) => typeof entry === 'string') &&
    typeof record.message === 'string'
  )
}

export function isBackendDetectionAnalyzeResponse(
  value: unknown,
): value is BackendDetectionAnalyzeResponse {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  const hasValidSuggestion =
    record.suggested_damage_type === null ||
    (typeof record.suggested_damage_type === 'string' &&
      record.suggested_damage_type in DAMAGE_FROM_BACKEND)

  return (
    typeof record.success === 'boolean' &&
    typeof record.damage_detected === 'boolean' &&
    hasValidSuggestion &&
    Array.isArray(record.detections) &&
    record.detections.every((item) => isBackendDetectionItem(item)) &&
    typeof record.image_width === 'number' &&
    Number.isFinite(record.image_width) &&
    record.image_width >= 1 &&
    typeof record.image_height === 'number' &&
    Number.isFinite(record.image_height) &&
    record.image_height >= 1 &&
    typeof record.inference_time_ms === 'number' &&
    Number.isFinite(record.inference_time_ms) &&
    record.inference_time_ms >= 0 &&
    typeof record.message === 'string'
  )
}

function isBackendDuplicateCandidate(
  value: unknown,
): value is BackendDuplicateCandidate {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return (
    isBackendReportItem(record.report) &&
    typeof record.distance_metres === 'number' &&
    Number.isFinite(record.distance_metres) &&
    record.distance_metres >= 0 &&
    typeof record.is_resolved === 'boolean' &&
    typeof record.match_reason === 'string'
  )
}

export function isBackendDuplicateCheckResponse(
  value: unknown,
): value is BackendDuplicateCheckResponse {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return (
    typeof record.checked === 'boolean' &&
    typeof record.has_possible_duplicates === 'boolean' &&
    typeof record.threshold_metres === 'number' &&
    Number.isFinite(record.threshold_metres) &&
    Array.isArray(record.candidates) &&
    record.candidates.every((entry) => isBackendDuplicateCandidate(entry)) &&
    typeof record.message === 'string'
  )
}

export function mapBackendDuplicateToUi(
  item: BackendDuplicateCandidate,
): DuplicateCandidate {
  return {
    report: mapBackendReportToUi(item.report),
    distanceMetres: item.distance_metres,
    isResolved: item.is_resolved,
    matchReason: item.match_reason,
  }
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
      note: 'Report submitted successfully.',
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
    imageUrl: localImagePreviewUrl ?? resolveBackendUrl(item.image_url),
    imageId: item.image_id,
    repairNotes: item.repair_notes,
    reportedBy: item.reported_by?.trim() || 'Citizen Reporter',
    reportedAt: item.created_at,
    updatedAt: item.updated_at ?? item.created_at,
    isSample: false,
    timeline,
  }
}

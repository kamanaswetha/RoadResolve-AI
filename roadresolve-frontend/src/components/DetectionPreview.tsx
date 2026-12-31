import { Clock, Info, Trash2 } from 'lucide-react'
import { fromBackendDamageType } from '../services/apiMappers'
import type {
  BackendDetectionAnalyzeResponse,
  BackendDetectionItem,
} from '../types/report'

interface DetectionPreviewProps {
  imagePreview: string
  imageAlt: string
  detectionResult: BackendDetectionAnalyzeResponse | null
  onRemove: () => void
}

function getBoxColor(item: BackendDetectionItem): string {
  return item.mapped_damage_type === 'pothole' ? '#DC2626' : '#D97706'
}

export function DetectionPreview({
  imagePreview,
  imageAlt,
  detectionResult,
  onRemove,
}: DetectionPreviewProps) {
  const detections = detectionResult?.detections ?? []
  const suggestedLabel = detectionResult?.suggested_damage_type
    ? fromBackendDamageType(detectionResult.suggested_damage_type)
    : null

  return (
    <div>
      <div className="relative flex justify-center bg-slate-900/5 px-2 py-2">
        {/* Shrink wrapper to the exact uncropped image box so SVG coordinates stay aligned */}
        <div className="relative inline-block max-w-full">
          <img
            src={imagePreview}
            alt={imageAlt}
            className="block max-h-80 w-auto max-w-full rounded-lg object-contain"
          />
          {detectionResult && detections.length > 0 && (
            <svg
              viewBox={`0 0 ${detectionResult.image_width} ${detectionResult.image_height}`}
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 h-full w-full rounded-lg"
              aria-label="AI detected road damage bounding boxes"
            >
              {detections.map((item, index) => {
                const { x1, y1, x2, y2 } = item.bbox
                const width = Math.max(0, x2 - x1)
                const height = Math.max(0, y2 - y1)
                const color = getBoxColor(item)
                const labelText = `${item.class_code} ${(item.confidence * 100).toFixed(0)}%`
                const fontSize = Math.max(
                  12,
                  Math.round(detectionResult.image_height * 0.028),
                )
                const padX = fontSize * 0.4
                const padY = fontSize * 0.25
                const labelHeight = fontSize + padY * 2
                const approxLabelWidth = labelText.length * fontSize * 0.62 + padX * 2
                const labelY = y1 >= labelHeight ? y1 - labelHeight : y1
                const labelX = Math.max(
                  0,
                  Math.min(x1, detectionResult.image_width - approxLabelWidth),
                )

                return (
                  <g key={`${item.class_code}-${index}`}>
                    <rect
                      x={x1}
                      y={y1}
                      width={width}
                      height={height}
                      fill={color}
                      fillOpacity={0.12}
                      stroke={color}
                      strokeWidth={2}
                      vectorEffect="non-scaling-stroke"
                    />
                    <rect
                      x={labelX}
                      y={labelY}
                      width={approxLabelWidth}
                      height={labelHeight}
                      fill={color}
                      rx={2}
                    />
                    <text
                      x={labelX + padX}
                      y={labelY + fontSize}
                      fill="#FFFFFF"
                      fontSize={fontSize}
                      fontWeight="700"
                      fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    >
                      {labelText}
                    </text>
                  </g>
                )
              })}
            </svg>
          )}
        </div>

        <button
          type="button"
          onClick={onRemove}
          className="absolute top-3 right-3 inline-flex items-center gap-1.5 rounded-lg bg-[#142B45]/90 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-600"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Remove
        </button>
      </div>

      {detectionResult && (
        <div className="border-t border-slate-200 bg-slate-50/80 px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-semibold ${
                  detectionResult.damage_detected
                    ? 'bg-[#E7F6F3] text-[#0E6A58] ring-1 ring-[#B6E4DA]'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {detectionResult.damage_detected
                  ? `${detections.length} region${detections.length === 1 ? '' : 's'} detected`
                  : 'No confident detection'}
              </span>
              {suggestedLabel && (
                <span className="text-slate-600">
                  AI suggested category:{' '}
                  <strong className="text-[#142B45]">{suggestedLabel}</strong>
                </span>
              )}
            </div>
            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500">
              <Clock className="h-3 w-3" />
              {detectionResult.inference_time_ms.toFixed(0)} ms
            </span>
          </div>

          {detections.length === 0 ? (
            <p className="mt-2 flex items-start gap-1.5 text-xs text-slate-600">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
              No road damage was detected with sufficient confidence. You can still select the
              damage category manually and continue reporting.
            </p>
          ) : (
            <ul className="mt-2.5 grid gap-1.5 sm:grid-cols-2">
              {detections.map((item, index) => {
                const color = getBoxColor(item)
                return (
                  <li
                    key={`${item.class_code}-row-${index}`}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: color }}
                      />
                      <span className="truncate font-semibold text-[#142B45]">
                        {item.class_label}
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                        {item.class_code}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono font-semibold text-slate-700">
                      {(item.confidence * 100).toFixed(1)}%
                    </span>
                  </li>
                )
              })}
            </ul>
          )}

          <p className="mt-2.5 border-t border-slate-200/80 pt-2 text-[11px] text-slate-500">
            Supported AI classes: potholes (D40) and cracks (D00, D10, D20). Other damage types
            such as uneven road or surface wear must be selected manually.
          </p>
        </div>
      )}
    </div>
  )
}

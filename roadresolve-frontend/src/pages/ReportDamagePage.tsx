import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Compass,
  ImagePlus,
  Loader2,
  Map as MapIcon,
  MapPin,
  Radar,
  Send,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { DetectionPreview } from '../components/DetectionPreview'
import { DuplicateWarningPanel } from '../components/DuplicateWarningPanel'
import { LocationPickerMap } from '../components/LocationPickerMap'
import { SampleDataBanner } from '../components/SampleDataBanner'
import { useReports } from '../context/useReports'
import { fromBackendDamageType } from '../services/apiMappers'
import { analyzeRoadImage } from '../services/detectionService'
import {
  ALLOWED_IMAGE_EXTENSIONS,
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_IMAGE_SIZE_BYTES,
  checkDuplicateReports,
} from '../services/reportsService'
import {
  DAMAGE_TYPES,
  SEVERITY_LEVELS,
  type BackendDetectionAnalyzeResponse,
  type DamageType,
  type DuplicateCandidate,
  type DuplicateCheckResult,
  type RoadReport,
  type SeverityLevel,
} from '../types/report'

interface FormErrors {
  image?: string
  title?: string
  location?: string
  damageType?: string
  severity?: string
  coordinates?: string
  description?: string
}

function isSupportedImageFile(file: File): boolean {
  const lowerName = file.name.toLowerCase()
  const hasAllowedExtension = ALLOWED_IMAGE_EXTENSIONS.some((ext) =>
    lowerName.endsWith(ext),
  )
  const hasAllowedMime =
    !file.type ||
    (ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(file.type.toLowerCase())
  return hasAllowedExtension && hasAllowedMime
}

export function ReportDamagePage() {
  const { createReport } = useReports()

  const [title, setTitle] = useState('')
  const [damageType, setDamageType] = useState<DamageType | ''>('Pothole')
  const [severity, setSeverity] = useState<SeverityLevel>('Medium')
  const [location, setLocation] = useState('')
  const [landmark, setLandmark] = useState('')
  const [latitudeInput, setLatitudeInput] = useState('')
  const [longitudeInput, setLongitudeInput] = useState('')
  const [locationSource, setLocationSource] = useState<'manual' | 'gps' | 'map'>('manual')
  const [gpsAccuracyMeters, setGpsAccuracyMeters] = useState<number | null>(null)
  const [showMapPicker, setShowMapPicker] = useState(false)
  const [isLocating, setIsLocating] = useState(false)
  const [description, setDescription] = useState('')
  const [reportedBy, setReportedBy] = useState('')
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [imagePreview, setImagePreview] = useState<string>('')
  const [errors, setErrors] = useState<FormErrors>({})
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submittedInfo, setSubmittedInfo] = useState<{
    report: RoadReport
    message: string
  } | null>(null)

  const detectionRequestIdRef = useRef(0)
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [slowRequestActive, setSlowRequestActive] = useState(false)
  const [detectionResult, setDetectionResult] =
    useState<BackendDetectionAnalyzeResponse | null>(null)
  const [aiSuggestedType, setAiSuggestedType] = useState<DamageType | null>(null)
  const [detectionFeedback, setDetectionFeedback] = useState<{
    tone: 'info' | 'warning' | 'success'
    text: string
  } | null>(null)

  const duplicateCacheRef = useRef<Map<string, DuplicateCheckResult>>(new Map())
  const [isCheckingDuplicates, setIsCheckingDuplicates] = useState(false)
  const [duplicateNotice, setDuplicateNotice] = useState<string | null>(null)
  const [confirmedDuplicateKey, setConfirmedDuplicateKey] = useState<string | null>(null)
  const [duplicateWarning, setDuplicateWarning] = useState<{
    key: string
    candidates: DuplicateCandidate[]
    thresholdMetres: number
    awaitingConfirmation: boolean
  } | null>(null)

  useEffect(() => {
    if (!isAnalyzing && !isSubmitting) {
      return
    }
    const timer = window.setTimeout(() => {
      setSlowRequestActive(true)
    }, 3000)
    return () => {
      window.clearTimeout(timer)
      setSlowRequestActive(false)
    }
  }, [isAnalyzing, isSubmitting])

  const showSlowNotice = (isAnalyzing || isSubmitting) && slowRequestActive

  const activeCoords = useMemo(() => {
    const latRaw = latitudeInput.trim()
    const lngRaw = longitudeInput.trim()
    if (!latRaw || !lngRaw) return null
    const lat = Number(latRaw)
    const lng = Number(lngRaw)
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      return null
    }
    return { lat, lng }
  }, [latitudeInput, longitudeInput])

  const activeDuplicateKey =
    activeCoords && damageType
      ? `${activeCoords.lat.toFixed(6)},${activeCoords.lng.toFixed(6)}:${damageType}`
      : null

  useEffect(() => {
    if (!activeCoords || !damageType || !activeDuplicateKey) return
    if (duplicateCacheRef.current.has(activeDuplicateKey)) return

    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void (async () => {
        const res = await checkDuplicateReports(
          activeCoords.lat,
          activeCoords.lng,
          damageType,
          controller.signal,
        )
        if (controller.signal.aborted) return
        if (res.source === 'api' && res.data) {
          duplicateCacheRef.current.set(activeDuplicateKey, res.data)
          if (res.data.candidates.length > 0) {
            setDuplicateWarning({
              key: activeDuplicateKey,
              candidates: res.data.candidates,
              thresholdMetres: res.data.thresholdMetres,
              awaitingConfirmation: false,
            })
          } else {
            setDuplicateWarning((prev) => (prev?.key === activeDuplicateKey ? null : prev))
          }
        }
      })()
    }, 550)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [activeCoords, damageType, activeDuplicateKey])

  const handleImageChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return

    if (!isSupportedImageFile(file)) {
      setErrors((prev) => ({
        ...prev,
        image: 'Please upload a valid JPEG, JPG, PNG, or WEBP image.',
      }))
      return
    }
    if (file.size === 0) {
      setErrors((prev) => ({
        ...prev,
        image: 'Uploaded image file is empty.',
      }))
      return
    }
    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      setErrors((prev) => ({
        ...prev,
        image: 'Image size must be 5 MB or smaller.',
      }))
      return
    }

    setErrors((prev) => ({ ...prev, image: undefined }))
    detectionRequestIdRef.current += 1
    setIsAnalyzing(false)
    setDetectionResult(null)
    setAiSuggestedType(null)
    setDetectionFeedback(null)
    setImageFile(file)

    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImagePreview(reader.result)
      }
    }
    reader.readAsDataURL(file)
  }

  const handleRemoveImage = () => {
    detectionRequestIdRef.current += 1
    setIsAnalyzing(false)
    setImageFile(null)
    setImagePreview('')
    setDetectionResult(null)
    setAiSuggestedType(null)
    setDetectionFeedback(null)
  }

  const handleUseCurrentLocation = () => {
    if (!('geolocation' in navigator)) {
      setErrors((prev) => ({
        ...prev,
        coordinates:
          'Browser geolocation is not supported on this device. You can select the location on the map or enter the address manually.',
      }))
      return
    }

    setIsLocating(true)
    setErrors((prev) => ({ ...prev, coordinates: undefined }))
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLatitudeInput(position.coords.latitude.toFixed(6))
        setLongitudeInput(position.coords.longitude.toFixed(6))
        setLocationSource('gps')
        setGpsAccuracyMeters(
          Number.isFinite(position.coords.accuracy)
            ? Math.round(position.coords.accuracy)
            : null,
        )
        setIsLocating(false)
      },
      (geoError) => {
        setIsLocating(false)
        let message = 'Unable to capture current GPS coordinates.'
        if (geoError.code === geoError.PERMISSION_DENIED) {
          message =
            'Location permission was denied. You can select the location on the map or enter the address manually.'
        } else if (geoError.code === geoError.POSITION_UNAVAILABLE) {
          message =
            'Current location is unavailable. Please try again, pick a point on the map, or enter the address manually.'
        } else if (geoError.code === geoError.TIMEOUT) {
          message =
            'Location request timed out. Please try again, pick a point on the map, or enter the address manually.'
        } else if (geoError.message) {
          message = geoError.message
        }
        setErrors((prev) => ({
          ...prev,
          coordinates: message,
        }))
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    )
  }

  const handleMapLocationSelect = (lat: number, lng: number) => {
    setLatitudeInput(lat.toFixed(6))
    setLongitudeInput(lng.toFixed(6))
    setLocationSource('map')
    setGpsAccuracyMeters(null)
    setErrors((prev) => ({ ...prev, coordinates: undefined }))
  }

  const handleClearCoordinates = () => {
    setLatitudeInput('')
    setLongitudeInput('')
    setLocationSource('manual')
    setGpsAccuracyMeters(null)
    setErrors((prev) => ({ ...prev, coordinates: undefined }))
  }

  const handleCheckDetection = async () => {
    if (!imageFile) {
      setErrors((prev) => ({ ...prev, image: 'Upload an image before requesting AI analysis.' }))
      return
    }
    const requestId = detectionRequestIdRef.current + 1
    detectionRequestIdRef.current = requestId
    setIsAnalyzing(true)
    setDetectionResult(null)
    setAiSuggestedType(null)
    setDetectionFeedback(null)
    const result = await analyzeRoadImage(imageFile)
    if (detectionRequestIdRef.current !== requestId) {
      return
    }
    setIsAnalyzing(false)

    if (result.source === 'api' && result.data) {
      setDetectionResult(result.data)

      if (result.data.damage_detected && result.data.suggested_damage_type) {
        const suggested = fromBackendDamageType(result.data.suggested_damage_type)
        if (suggested === 'Pothole' || suggested === 'Crack') {
          // Prefill suggested category only; user retains full control and severity stays independent.
          setDamageType(suggested)
          setAiSuggestedType(suggested)
          setErrors((prev) => ({ ...prev, damageType: undefined }))
        }
        setDetectionFeedback({
          tone: 'success',
          text: `Detected ${result.data.detections.length} damage region(s) in ${result.data.inference_time_ms.toFixed(0)} ms. Suggested category: ${suggested}. You can adjust it below; select severity separately.`,
        })
      } else {
        setDetectionFeedback(null)
      }
    } else {
      setDetectionFeedback({
        tone: 'warning',
        text:
          result.message ||
          'AI detection is currently unavailable. You can still select a damage category manually and submit your report.',
      })
    }
  }

  const validate = (): FormErrors => {
    const nextErrors: FormErrors = {}
    const trimmedTitle = title.trim()

    if (!imageFile) {
      nextErrors.image = 'Please attach a photo of the road damage.'
    }
    if (!trimmedTitle || trimmedTitle.length < 3 || trimmedTitle.length > 120) {
      nextErrors.title = 'Enter a concise report title (3 to 120 characters).'
    }
    if (!location.trim() || location.trim().length < 5) {
      nextErrors.location = 'Enter a clear street name or location (minimum 5 characters).'
    }
    if (!damageType) {
      nextErrors.damageType = 'Select a damage category.'
    }
    if (!description.trim() || description.trim().length < 15) {
      nextErrors.description =
        'Provide a brief description of the damage and hazard (minimum 15 characters).'
    }

    const latRaw = latitudeInput.trim()
    const lngRaw = longitudeInput.trim()
    if ((latRaw && !lngRaw) || (!latRaw && lngRaw)) {
      nextErrors.coordinates = 'Provide both latitude and longitude together, or leave both blank.'
    } else if (latRaw && lngRaw) {
      const lat = Number(latRaw)
      const lng = Number(lngRaw)
      if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
        nextErrors.coordinates = 'Latitude must be between -90 and 90.'
      } else if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
        nextErrors.coordinates = 'Longitude must be between -180 and 180.'
      }
    }

    return nextErrors
  }

  const executeSubmission = async (
    parsedLat: number | undefined,
    parsedLng: number | undefined,
  ) => {
    if (!damageType) return
    setIsSubmitting(true)
    const { report, apiResult } = await createReport({
      title: title.trim(),
      damageType,
      severity,
      location: location.trim(),
      landmark: landmark.trim() || undefined,
      description: description.trim(),
      latitude: parsedLat,
      longitude: parsedLng,
      reportedBy: reportedBy.trim() || undefined,
      imageFile,
      imagePreviewUrl: imagePreview,
    })
    setIsSubmitting(false)

    if (!report || apiResult.source !== 'api') {
      setSubmitError(
        apiResult.message ||
          'Failed to submit report. Please try again.',
      )
      return
    }

    setSubmittedInfo({
      report,
      message: apiResult.message || 'Report submitted successfully.',
    })

    // Reset form fields only after confirmed persistence
    setTitle('')
    setSeverity('Medium')
    setLocation('')
    setLandmark('')
    setLatitudeInput('')
    setLongitudeInput('')
    setLocationSource('manual')
    setGpsAccuracyMeters(null)
    setShowMapPicker(false)
    setDescription('')
    setReportedBy('')
    detectionRequestIdRef.current += 1
    setIsAnalyzing(false)
    setImageFile(null)
    setImagePreview('')
    setDetectionResult(null)
    setAiSuggestedType(null)
    setDetectionFeedback(null)
    duplicateCacheRef.current.clear()
    setDuplicateWarning(null)
    setDuplicateNotice(null)
    setConfirmedDuplicateKey(null)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isSubmitting || isCheckingDuplicates) return

    setSubmitError(null)
    setSubmittedInfo(null)
    setDuplicateNotice(null)

    const validationErrors = validate()
    setErrors(validationErrors)

    if (Object.keys(validationErrors).length > 0 || !damageType) {
      return
    }

    const parsedLat = activeCoords?.lat
    const parsedLng = activeCoords?.lng

    if (activeCoords && activeDuplicateKey && confirmedDuplicateKey !== activeDuplicateKey) {
      let checkResult = duplicateCacheRef.current.get(activeDuplicateKey) ?? null
      if (!checkResult) {
        setIsCheckingDuplicates(true)
        const apiCheck = await checkDuplicateReports(
          activeCoords.lat,
          activeCoords.lng,
          damageType,
        )
        setIsCheckingDuplicates(false)

        if (apiCheck.source === 'api' && apiCheck.data) {
          checkResult = apiCheck.data
          duplicateCacheRef.current.set(activeDuplicateKey, checkResult)
        } else {
          setDuplicateNotice(
            'Could not verify nearby duplicate reports right now; proceeding with report submission.',
          )
        }
      }

      if (checkResult && checkResult.candidates.length > 0) {
        setDuplicateWarning({
          key: activeDuplicateKey,
          candidates: checkResult.candidates,
          thresholdMetres: checkResult.thresholdMetres,
          awaitingConfirmation: true,
        })
        return
      }
    }

    await executeSubmission(parsedLat, parsedLng)
  }

  const handleContinueDuplicateSubmission = async () => {
    if (isSubmitting || isCheckingDuplicates) return
    if (activeDuplicateKey) {
      setConfirmedDuplicateKey(activeDuplicateKey)
    }
    setDuplicateWarning((prev) =>
      prev ? { ...prev, awaitingConfirmation: false } : null,
    )
    await executeSubmission(activeCoords?.lat, activeCoords?.lng)
  }

  const handleCancelDuplicateSubmission = () => {
    setDuplicateWarning(null)
    setConfirmedDuplicateKey(null)
    setDuplicateNotice('Submission paused so you can review existing reports or update details.')
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <SampleDataBanner compact />

      {submitError && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900 shadow-xs"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
          <div className="flex-1">
            <h2 className="font-display font-bold text-red-950">Report Submission Failed</h2>
            <p className="mt-0.5 text-xs sm:text-sm text-red-800">{submitError}</p>
            <div className="mt-2">
              <Link
                to="/reports"
                className="inline-flex items-center gap-1 text-xs font-semibold text-red-900 underline underline-offset-2 hover:text-red-700"
              >
                Check Existing Reports
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          </div>
        </div>
      )}

      {submittedInfo && (
        <div
          role="status"
          className="rounded-2xl border border-[#B6E4DA] bg-[#E7F6F3] p-5 text-[#0E6A58] shadow-xs"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-[#16A085]" />
              <div>
                <h2 className="font-display text-base font-bold text-[#142B45]">
                  Report Saved — <span className="font-mono">#{submittedInfo.report.id}</span>
                </h2>
                <p className="mt-1 text-sm text-[#0E6A58]">{submittedInfo.message}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                to={`/reports/${submittedInfo.report.id}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#142B45] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E3E62]"
              >
                View Report
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                to="/map"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#96D7C8] bg-white px-4 py-2 text-xs font-semibold text-[#0E6A58] hover:bg-[#D5F0EA]"
              >
                View on Map
              </Link>
            </div>
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-200 bg-[#F8FAFC] px-6 py-5">
          <h2 className="font-display text-xl font-bold text-[#142B45]">
            Submit a Road Damage Report
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Provide clear photo evidence and accurate location details so authorities can review and
            prioritize repairs promptly.
          </p>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-6 p-6">
          {/* Image Upload */}
          <div>
            <label className="block text-sm font-semibold text-[#142B45]">
              Road Damage Photograph <span className="text-red-600">*</span>
            </label>
            <p className="mt-0.5 text-xs text-slate-500">
              Accepted formats: JPG, JPEG, PNG, or WebP (max 5 MB). Avoid capturing people or
              license plates.
            </p>
            <p className="mt-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
              For better AI results, upload a clear daylight photo of the road surface. Avoid heavy
              shadows, water reflections, blurry images and large camera overlays.
            </p>

            {!imagePreview ? (
              <label
                htmlFor="damage-photo"
                className={`mt-3 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
                  errors.image
                    ? 'border-red-300 bg-red-50/40 hover:border-red-400'
                    : 'border-slate-300 bg-[#F8FAFC] hover:border-[#16A085] hover:bg-[#E7F6F3]/30'
                }`}
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white text-[#142B45] shadow-xs">
                  <ImagePlus className="h-6 w-6 text-[#16A085]" />
                </div>
                <span className="mt-3 text-sm font-semibold text-[#142B45]">
                  Click to upload a road damage photo
                </span>
                <span className="mt-1 text-xs text-slate-500">
                  Clear daylight photos work best for assessment
                </span>
                <input
                  id="damage-photo"
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={handleImageChange}
                />
              </label>
            ) : (
              <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                <DetectionPreview
                  imagePreview={imagePreview}
                  imageAlt="Preview of uploaded road damage"
                  detectionResult={detectionResult}
                  onRemove={handleRemoveImage}
                />

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-3">
                  <div className="text-xs text-slate-600">
                    <span className="font-semibold text-[#142B45]">{imageFile?.name}</span>{' '}
                    {imageFile && `(${(imageFile.size / 1024).toFixed(0)} KB)`}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCheckDetection()}
                    disabled={isAnalyzing || isSubmitting}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#142B45] transition-colors hover:bg-slate-50 disabled:opacity-60"
                  >
                    {isAnalyzing ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Radar className="h-3.5 w-3.5 text-[#16A085]" />
                    )}
                    Analyse Road Damage
                  </button>
                </div>
              </div>
            )}

            {isAnalyzing && showSlowNotice && (
              <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-600">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#16A085]" />
                Connecting to the service. This may take a moment.
              </p>
            )}

            {errors.image && (
              <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-red-600">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                {errors.image}
              </p>
            )}

            {detectionFeedback && (
              <div
                className={`mt-3 rounded-lg border px-3.5 py-2.5 text-xs ${
                  detectionFeedback.tone === 'success'
                    ? 'border-[#B6E4DA] bg-[#E7F6F3] text-[#0E6A58]'
                    : detectionFeedback.tone === 'info'
                      ? 'border-slate-200 bg-slate-50 text-slate-700'
                      : 'border-amber-200 bg-amber-50 text-amber-900'
                }`}
              >
                {detectionFeedback.text}
              </div>
            )}
          </div>

          {/* Report Title */}
          <div>
            <label htmlFor="report-title" className="block text-sm font-semibold text-[#142B45]">
              Report Title <span className="text-red-600">*</span>
            </label>
            <input
              id="report-title"
              type="text"
              value={title}
              maxLength={120}
              onChange={(e) => {
                setTitle(e.target.value)
                setErrors((prev) => ({ ...prev, title: undefined }))
              }}
              placeholder="e.g., Deep pothole near bus bay entrance"
              className={`mt-1.5 w-full rounded-lg border bg-white px-3 py-2.5 text-sm text-[#0F1F33] placeholder:text-slate-400 focus:ring-2 focus:outline-none ${
                errors.title
                  ? 'border-red-400 focus:ring-red-200'
                  : 'border-slate-300 focus:border-[#16A085] focus:ring-[#16A085]/20'
              }`}
            />
            {errors.title ? (
              <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-600">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                {errors.title}
              </p>
            ) : (
              <p className="mt-1 text-xs text-slate-400">3 to 120 characters</p>
            )}
          </div>

          {/* Damage Type & Severity */}
          <div className="grid gap-5 lg:grid-cols-2">
            <div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="damage-type" className="block text-sm font-semibold text-[#142B45]">
                  Damage Type <span className="text-red-600">*</span>
                </label>
                {aiSuggestedType && damageType === aiSuggestedType && (
                  <span className="rounded-full bg-[#E7F6F3] px-2 py-0.5 text-[11px] font-semibold text-[#0E6A58] ring-1 ring-[#B6E4DA]">
                    AI suggested
                  </span>
                )}
                {aiSuggestedType && damageType !== aiSuggestedType && (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200">
                    Selected manually
                  </span>
                )}
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2.5">
                {DAMAGE_TYPES.map((type) => {
                  const active = damageType === type
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => {
                        setDamageType(type)
                        setErrors((prev) => ({ ...prev, damageType: undefined }))
                      }}
                      className={`rounded-lg border px-3 py-2.5 text-sm font-semibold transition-colors ${
                        active
                          ? 'border-[#142B45] bg-[#142B45] text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {type}
                    </button>
                  )
                })}
              </div>
              {errors.damageType && (
                <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-red-600">
                  <AlertCircle className="h-3.5 w-3.5" />
                  {errors.damageType}
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm font-semibold text-[#142B45]">
                Estimated Severity <span className="text-red-600">*</span>
              </label>
              <div className="mt-2 grid grid-cols-2 gap-2.5">
                {SEVERITY_LEVELS.map((level) => {
                  const active = severity === level
                  return (
                    <button
                      key={level}
                      type="button"
                      onClick={() => setSeverity(level)}
                      className={`rounded-lg border px-3 py-2.5 text-sm font-semibold transition-colors ${
                        active
                          ? 'border-[#16A085] bg-[#16A085] text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {level}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          {/* Location & Landmark */}
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="location" className="block text-sm font-semibold text-[#142B45]">
                Location / Street Address <span className="text-red-600">*</span>
              </label>
              <div className="relative mt-1.5">
                <MapPin className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="location"
                  type="text"
                  value={location}
                  onChange={(e) => {
                    setLocation(e.target.value)
                    setErrors((prev) => ({ ...prev, location: undefined }))
                  }}
                  placeholder="e.g., 100 Feet Road, Indiranagar"
                  className={`w-full rounded-lg border bg-white py-2.5 pr-3 pl-9 text-sm text-[#0F1F33] placeholder:text-slate-400 focus:ring-2 focus:outline-none ${
                    errors.location
                      ? 'border-red-400 focus:ring-red-200'
                      : 'border-slate-300 focus:border-[#16A085] focus:ring-[#16A085]/20'
                  }`}
                />
              </div>
              {errors.location && (
                <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-600">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  {errors.location}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="landmark" className="block text-sm font-semibold text-[#142B45]">
                Nearby Landmark <span className="text-xs font-normal text-slate-400">(Optional)</span>
              </label>
              <input
                id="landmark"
                type="text"
                value={landmark}
                onChange={(e) => setLandmark(e.target.value)}
                placeholder="e.g., Opposite Metro Gate B"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-[#0F1F33] placeholder:text-slate-400 focus:border-[#16A085] focus:ring-2 focus:ring-[#16A085]/20 focus:outline-none"
              />
            </div>
          </div>

          {/* Optional GPS / Map Coordinates */}
          {(() => {
            const latRaw = latitudeInput.trim()
            const lngRaw = longitudeInput.trim()
            const parsedLat = latRaw ? Number(latRaw) : NaN
            const parsedLng = lngRaw ? Number(lngRaw) : NaN
            const hasValidCoords =
              Boolean(latRaw) &&
              Boolean(lngRaw) &&
              Number.isFinite(parsedLat) &&
              Number.isFinite(parsedLng) &&
              parsedLat >= -90 &&
              parsedLat <= 90 &&
              parsedLng >= -180 &&
              parsedLng <= 180

            return (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="block text-sm font-semibold text-[#142B45]">
                        Location Coordinates{' '}
                        <span className="text-xs font-normal text-slate-400">
                          (Optional — provide both or leave blank)
                        </span>
                      </label>
                      {hasValidCoords ? (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            locationSource === 'gps'
                              ? 'bg-[#E7F6F3] text-[#0E6A58] ring-1 ring-[#B6E4DA]'
                              : locationSource === 'map'
                                ? 'bg-sky-50 text-sky-800 ring-1 ring-sky-200'
                                : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {locationSource === 'gps'
                            ? 'GPS captured'
                            : locationSource === 'map'
                              ? 'Map pin selected'
                              : 'Manual coordinates'}
                        </span>
                      ) : (
                        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200">
                          Address only (no GPS pin)
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Capture GPS coordinates or pick a point on the map so this report appears on
                      the live map. Manual addresses are saved as text only.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleUseCurrentLocation}
                      disabled={isLocating}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#142B45] transition-colors hover:bg-slate-50 disabled:opacity-60"
                    >
                      {isLocating ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Compass className="h-3.5 w-3.5 text-[#16A085]" />
                      )}
                      Use Current Location
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowMapPicker((prev) => !prev)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        showMapPicker
                          ? 'border-[#142B45] bg-[#142B45] text-white'
                          : 'border-slate-300 bg-white text-[#142B45] hover:bg-slate-50'
                      }`}
                    >
                      <MapIcon className="h-3.5 w-3.5" />
                      {showMapPicker ? 'Hide Map' : 'Select Location on Map'}
                    </button>
                    {(latRaw || lngRaw) && (
                      <button
                        type="button"
                        onClick={handleClearCoordinates}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100"
                      >
                        <X className="h-3.5 w-3.5" />
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                {hasValidCoords && locationSource === 'gps' && (
                  <p className="flex items-center gap-1.5 text-xs font-medium text-[#0E6A58]">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#16A085]" />
                    Detected location: <span className="font-mono">{parsedLat.toFixed(6)}, {parsedLng.toFixed(6)}</span>
                    {gpsAccuracyMeters !== null && (
                      <span className="text-[#0E6A58]/80">(±{gpsAccuracyMeters} m)</span>
                    )}
                  </p>
                )}

                {showMapPicker && (
                  <LocationPickerMap
                    latitude={hasValidCoords ? parsedLat : null}
                    longitude={hasValidCoords ? parsedLng : null}
                    onChange={handleMapLocationSelect}
                  />
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  <input
                    type="number"
                    step="any"
                    value={latitudeInput}
                    onChange={(e) => {
                      setLatitudeInput(e.target.value)
                      setLocationSource('manual')
                      setGpsAccuracyMeters(null)
                      setErrors((prev) => ({ ...prev, coordinates: undefined }))
                    }}
                    placeholder="Latitude (e.g., 16.578700)"
                    aria-label="Latitude"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-[#0F1F33] placeholder:text-slate-400 focus:border-[#16A085] focus:ring-2 focus:ring-[#16A085]/20 focus:outline-none"
                  />
                  <input
                    type="number"
                    step="any"
                    value={longitudeInput}
                    onChange={(e) => {
                      setLongitudeInput(e.target.value)
                      setLocationSource('manual')
                      setGpsAccuracyMeters(null)
                      setErrors((prev) => ({ ...prev, coordinates: undefined }))
                    }}
                    placeholder="Longitude (e.g., 82.006100)"
                    aria-label="Longitude"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-[#0F1F33] placeholder:text-slate-400 focus:border-[#16A085] focus:ring-2 focus:ring-[#16A085]/20 focus:outline-none"
                  />
                </div>
                {errors.coordinates && (
                  <p className="flex items-center gap-1.5 text-xs font-medium text-red-600">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    {errors.coordinates}
                  </p>
                )}
              </div>
            )
          })()}

          {/* Description */}
          <div>
            <label htmlFor="description" className="block text-sm font-semibold text-[#142B45]">
              Description <span className="text-red-600">*</span>
            </label>
            <textarea
              id="description"
              rows={4}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value)
                setErrors((prev) => ({ ...prev, description: undefined }))
              }}
              placeholder="Describe the size, road lane affected, and any safety risk to commuters..."
              className={`mt-1.5 w-full rounded-lg border bg-white px-3 py-2.5 text-sm text-[#0F1F33] placeholder:text-slate-400 focus:ring-2 focus:outline-none ${
                errors.description
                  ? 'border-red-400 focus:ring-red-200'
                  : 'border-slate-300 focus:border-[#16A085] focus:ring-[#16A085]/20'
              }`}
            />
            <div className="mt-1 flex items-center justify-between gap-2 text-xs">
              {errors.description ? (
                <p className="flex items-center gap-1.5 font-medium text-red-600">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  {errors.description}
                </p>
              ) : (
                <span className="text-slate-400">Minimum 15 characters</span>
              )}
              <span className="text-slate-400">{description.length} chars</span>
            </div>
          </div>

          {/* Reporter Name */}
          <div className="sm:max-w-xs">
            <label htmlFor="reported-by" className="block text-sm font-semibold text-[#142B45]">
              Your Name <span className="text-xs font-normal text-slate-400">(Optional)</span>
            </label>
            <input
              id="reported-by"
              type="text"
              value={reportedBy}
              onChange={(e) => setReportedBy(e.target.value)}
              placeholder="Citizen Reporter"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-[#0F1F33] placeholder:text-slate-400 focus:border-[#16A085] focus:ring-2 focus:ring-[#16A085]/20 focus:outline-none"
            />
          </div>

          {/* Duplicate Check Notice & Candidates */}
          {duplicateNotice && (
            <div
              role="status"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700"
            >
              {duplicateNotice}
            </div>
          )}

          {duplicateWarning && duplicateWarning.key === activeDuplicateKey && (
            <DuplicateWarningPanel
              candidates={duplicateWarning.candidates}
              thresholdMetres={duplicateWarning.thresholdMetres}
              isSubmitting={isSubmitting}
              awaitingConfirmation={duplicateWarning.awaitingConfirmation}
              onContinueAnyway={() => void handleContinueDuplicateSubmission()}
              onCancelSubmission={handleCancelDuplicateSubmission}
            />
          )}

          {/* Actions */}
          {isSubmitting && showSlowNotice && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-xl border border-[#B6E4DA] bg-[#E7F6F3] px-3.5 py-2.5 text-xs font-medium text-[#0E6A58]"
            >
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#16A085]" />
              Connecting to the service. This may take a moment. Please do not close or resubmit.
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-5">
            <p className="text-xs text-slate-500">
              Your photo and location details will be submitted for municipal review.
            </p>
            <button
              type="submit"
              disabled={isSubmitting || isCheckingDuplicates}
              className="inline-flex items-center gap-2 rounded-lg bg-[#16A085] px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#12846E] disabled:opacity-60"
            >
              {isCheckingDuplicates ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Checking nearby reports...
                </>
              ) : isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Submitting...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  Submit Report
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

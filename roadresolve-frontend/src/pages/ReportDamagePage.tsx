import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ImagePlus,
  Loader2,
  MapPin,
  Radar,
  Send,
  Trash2,
} from 'lucide-react'
import { useState, type ChangeEvent, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { SampleDataBanner } from '../components/SampleDataBanner'
import { useReports } from '../context/useReports'
import { analyzeRoadImage } from '../services/detectionService'
import { DAMAGE_TYPES, type DamageType, type RoadReport } from '../types/report'

interface FormErrors {
  image?: string
  location?: string
  damageType?: string
  description?: string
}

export function ReportDamagePage() {
  const { createReport, connection } = useReports()

  const [damageType, setDamageType] = useState<DamageType | ''>('Pothole')
  const [location, setLocation] = useState('')
  const [landmark, setLandmark] = useState('')
  const [description, setDescription] = useState('')
  const [reportedBy, setReportedBy] = useState('')
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [imagePreview, setImagePreview] = useState<string>('')
  const [errors, setErrors] = useState<FormErrors>({})
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submittedInfo, setSubmittedInfo] = useState<{
    report: RoadReport
    message: string
    source: 'api' | 'sample'
  } | null>(null)

  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [detectionFeedback, setDetectionFeedback] = useState<{
    tone: 'info' | 'warning' | 'success'
    text: string
  } | null>(null)

  const handleImageChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return

    if (!file.type.startsWith('image/')) {
      setErrors((prev) => ({ ...prev, image: 'Please upload a valid image file (JPG, PNG, WebP).' }))
      return
    }
    if (file.size > 8 * 1024 * 1024) {
      setErrors((prev) => ({ ...prev, image: 'Image size must be 8 MB or smaller.' }))
      return
    }

    setErrors((prev) => ({ ...prev, image: undefined }))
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
    setImageFile(null)
    setImagePreview('')
    setDetectionFeedback(null)
  }

  const handleCheckDetection = async () => {
    if (!imageFile) {
      setErrors((prev) => ({ ...prev, image: 'Upload an image before requesting AI analysis.' }))
      return
    }
    setIsAnalyzing(true)
    setDetectionFeedback(null)
    const result = await analyzeRoadImage(imageFile)
    setIsAnalyzing(false)

    if (result.source === 'api') {
      setDetectionFeedback({
        tone: 'success',
        text: 'Backend /detection/analyze responded successfully. Raw response is ready for schema mapping.',
      })
    } else {
      setDetectionFeedback({
        tone: 'warning',
        text:
          result.message ||
          'AI detection backend is unavailable. No simulated prediction is shown.',
      })
    }
  }

  const validate = (): FormErrors => {
    const nextErrors: FormErrors = {}
    if (!imageFile) {
      nextErrors.image = 'Please attach a photo of the road damage.'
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
    return nextErrors
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const validationErrors = validate()
    setErrors(validationErrors)

    if (Object.keys(validationErrors).length > 0 || !damageType) {
      return
    }

    setIsSubmitting(true)
    const { report, apiResult } = await createReport({
      damageType,
      location: location.trim(),
      landmark: landmark.trim() || undefined,
      description: description.trim(),
      reportedBy: reportedBy.trim() || undefined,
      imageFile,
      imagePreviewUrl: imagePreview,
    })
    setIsSubmitting(false)

    setSubmittedInfo({
      report,
      source: apiResult.source,
      message:
        apiResult.message ||
        (apiResult.source === 'api'
          ? 'Report submitted to the FastAPI backend.'
          : 'Backend offline — saved locally for this demo session.'),
    })

    // Reset form fields for another submission
    setLocation('')
    setLandmark('')
    setDescription('')
    setReportedBy('')
    setImageFile(null)
    setImagePreview('')
    setDetectionFeedback(null)
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <SampleDataBanner compact />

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
                  Report Submitted — <span className="font-mono">{submittedInfo.report.id}</span>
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
              Accepted formats: JPG, PNG, or WebP (max 8 MB). Avoid capturing people or license
              plates.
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
                  accept="image/*"
                  className="sr-only"
                  onChange={handleImageChange}
                />
              </label>
            ) : (
              <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                <div className="relative">
                  <img
                    src={imagePreview}
                    alt="Preview of uploaded road damage"
                    className="max-h-72 w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={handleRemoveImage}
                    className="absolute top-3 right-3 inline-flex items-center gap-1.5 rounded-lg bg-[#142B45]/90 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-3">
                  <div className="text-xs text-slate-600">
                    <span className="font-semibold text-[#142B45]">{imageFile?.name}</span>{' '}
                    {imageFile && `(${(imageFile.size / 1024).toFixed(0)} KB)`}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCheckDetection()}
                    disabled={isAnalyzing}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#142B45] transition-colors hover:bg-slate-50 disabled:opacity-60"
                  >
                    {isAnalyzing ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Radar className="h-3.5 w-3.5 text-[#16A085]" />
                    )}
                    Request AI Check (API)
                  </button>
                </div>
              </div>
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
                    : 'border-amber-200 bg-amber-50 text-amber-900'
                }`}
              >
                {detectionFeedback.text}
                <span className="ml-1 text-[11px] opacity-80">
                  (Endpoint: <code>POST /detection/analyze</code> · Status:{' '}
                  {connection.detectionOnline ? 'Online' : 'Offline'})
                </span>
              </div>
            )}
          </div>

          {/* Damage Type */}
          <div>
            <label htmlFor="damage-type" className="block text-sm font-semibold text-[#142B45]">
              Damage Type <span className="text-red-600">*</span>
            </label>
            <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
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

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-5">
            <p className="text-xs text-slate-500">
              Submits to <code className="rounded bg-slate-100 px-1 py-0.5 font-mono">POST /reports/</code>{' '}
              with automatic demo-session fallback if offline.
            </p>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 rounded-lg bg-[#16A085] px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#12846E] disabled:opacity-60"
            >
              {isSubmitting ? (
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

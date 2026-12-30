interface LogoProps {
  variant?: 'dark' | 'light'
  compact?: boolean
}

export function Logo({ variant = 'dark', compact = false }: LogoProps) {
  const titleColor = variant === 'light' ? 'text-white' : 'text-[#142B45]'
  const subColor = variant === 'light' ? 'text-slate-300' : 'text-slate-500'

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        width="36"
        height="36"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
        aria-hidden="true"
      >
        <rect
          width="36"
          height="36"
          rx="9"
          fill={variant === 'light' ? '#1E3E62' : '#142B45'}
        />
        <path d="M12.5 28L15.2 8H20.8L23.5 28H12.5Z" fill="#0E2034" />
        <path
          d="M18 10V13.2M18 16.8V20.2M18 23.8V26.4"
          stroke="#FFFFFF"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <circle
          cx="25.5"
          cy="11.5"
          r="5.5"
          fill="#16A085"
          stroke={variant === 'light' ? '#1E3E62' : '#142B45'}
          strokeWidth="1.6"
        />
        <path
          d="M23.3 11.6L24.8 13.1L27.8 9.9"
          stroke="#FFFFFF"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {!compact && (
        <div className="leading-tight">
          <div className={`font-display text-lg font-bold tracking-tight ${titleColor}`}>
            Road<span className="text-[#16A085]">Resolve</span>
          </div>
          <div className={`text-[10px] font-medium uppercase tracking-wider ${subColor}`}>
            Civic Road Monitoring
          </div>
        </div>
      )}
    </div>
  )
}

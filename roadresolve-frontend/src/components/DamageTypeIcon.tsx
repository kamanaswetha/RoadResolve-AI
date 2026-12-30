import { AlertTriangle, CircleDot, Construction, Waves } from 'lucide-react'
import type { DamageType } from '../types/report'

interface DamageTypeIconProps {
  type: DamageType
  className?: string
}

export function DamageTypeIcon({ type, className = 'h-4 w-4' }: DamageTypeIconProps) {
  switch (type) {
    case 'Pothole':
      return <CircleDot className={className} />
    case 'Crack':
      return <AlertTriangle className={className} />
    case 'Uneven Road':
      return <Waves className={className} />
    case 'Other':
      return <Construction className={className} />
  }
}

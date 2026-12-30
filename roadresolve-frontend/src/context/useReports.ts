import { useContext } from 'react'
import { ReportsContext, type ReportsContextValue } from './contextDef'

export function useReports(): ReportsContextValue {
  const ctx = useContext(ReportsContext)
  if (!ctx) {
    throw new Error('useReports must be used within a ReportsProvider')
  }
  return ctx
}

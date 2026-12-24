import { useEffect, useState } from 'react'

/** The latest value that was there. Keeps a panel's words in place while it slides away. */
export function useLast<T>(value: T | null | undefined): T | null {
  const [last, setLast] = useState<T | null>(value ?? null)
  useEffect(() => {
    if (value !== null && value !== undefined) setLast(value)
  }, [value])
  return value ?? last
}

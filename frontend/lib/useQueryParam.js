'use client'

import { useEffect, useState } from 'react'

/**
 * Read a query parameter from the browser URL after mount.
 *
 * Reading `window.location` directly (instead of `useSearchParams`) keeps these
 * client pages free of a Suspense requirement during `next build`.
 */
export function useQueryParams() {
  const [params, setParams] = useState(() => new URLSearchParams())

  useEffect(() => {
    setParams(new URLSearchParams(window.location.search))
  }, [])

  return params
}

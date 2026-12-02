'use client'

import { useCallback, useEffect, useState } from 'react'

import { api } from './api'

/** Reads the session. Display only — the server always decides access. */
export function useSession() {
  const [user, setUser] = useState(undefined) // undefined = still loading
  const [error, setError] = useState(null)

  const refresh = useCallback(async () => {
    try {
      const data = await api('/api/auth/session')
      setUser(data?.user ?? null)
      setError(null)
    } catch (err) {
      // A failed session read is treated as signed out, never as a crash.
      setUser(null)
      setError(err?.message ?? 'Could not check your session')
    }
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  return { user, loading: user === undefined, error, refresh }
}

/** Sign out on the server, then clear the local view. */
export async function signOut() {
  await api('/api/auth/logout', { method: 'POST' })
}

/** The signed-in user's own worker profile (null when they are not a worker). */
export function useMe() {
  const [state, setState] = useState({ user: undefined, profile: null, loading: true, error: null })

  const refresh = useCallback(async () => {
    setState((s) => ({ ...s, loading: true }))
    try {
      const data = await api('/api/me')
      setState({ user: data.user, profile: data.profile, loading: false, error: null })
    } catch (err) {
      setState({ user: null, profile: null, loading: false, error: err?.message ?? 'Failed' })
    }
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  return { ...state, refresh }
}

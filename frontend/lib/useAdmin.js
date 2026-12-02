'use client'

import { useSession } from './useSession'

export { signOut } from './useSession'

/**
 * The signed-in session, seen through the admin console's lens. `isAdmin` only
 * drives the UI — every /api/admin call is authorised again on the server.
 */
export function useAdmin() {
  const session = useSession()
  return { ...session, isAdmin: session.user?.role === 'admin' }
}

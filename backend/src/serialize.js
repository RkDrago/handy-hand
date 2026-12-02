import { CATEGORIES, categoryLabel } from './categories.js'
import { round1 } from './geo.js'

const ICONS = new Map(CATEGORIES.map((c) => [c.id, c.icon]))
const round3 = (n) => Math.round(n * 1000) / 1000

/** Mongo stores real Dates; the API speaks ISO strings. */
export function toIso(value) {
  if (!value) return null
  return value instanceof Date ? value.toISOString() : String(value)
}

/**
 * The public view of a worker profile. Deliberately excludes the phone number
 * and the owner's account id.
 */
export function publicWorker(w, { distanceKm = null } = {}) {
  if (!w) return null
  const hasLocation = Number.isFinite(w.lat) && Number.isFinite(w.lng)
  return {
    id: w._id,
    displayName: w.displayName,
    category: w.category,
    categoryLabel: categoryLabel(w.category),
    categoryIcon: ICONS.get(w.category) ?? '🧰',
    headline: w.headline ?? null,
    bio: w.bio ?? null,
    city: w.city ?? null,
    location: hasLocation ? { lat: round3(w.lat), lng: round3(w.lng) } : null,
    hourlyRate: w.hourlyRate ?? null,
    currency: w.currency ?? 'INR',
    availability: w.availability ?? 'available',
    isActive: Boolean(w.isActive),
    verified: w.verificationStatus === 'verified',
    verificationStatus: w.verificationStatus ?? 'pending',
    ...(distanceKm == null ? {} : { distanceKm: round1(distanceKm) }),
    createdAt: toIso(w.createdAt),
    updatedAt: toIso(w.updatedAt),
  }
}

/** The owner's own view — adds the contact number and review state. */
export function ownerWorker(w) {
  if (!w) return null
  return {
    ...publicWorker(w),
    phone: w.phone ?? null,
    verificationStatus: w.verificationStatus ?? 'pending',
    verificationNote: w.verificationNote ?? null,
    reviewedAt: toIso(w.reviewedAt),
  }
}

export function publicUser(u) {
  if (!u) return null
  return {
    sub: u._id,
    name: u.name ?? null,
    email: u.email ?? null,
    role: u.role ?? 'customer',
    picture: u.picture ?? null,
    emailVerified: Boolean(u.emailVerified),
    createdAt: toIso(u.createdAt),
  }
}

export function message(m, viewerSub) {
  return {
    id: m._id,
    conversationId: m.conversationId,
    senderSub: m.senderSub,
    mine: m.senderSub === viewerSub,
    body: m.body ?? null,
    image: m.imageKey ? { key: m.imageKey, url: `/api/images/${m.imageKey}` } : null,
    createdAt: toIso(m.createdAt),
  }
}

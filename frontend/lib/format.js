const AVAILABILITY = {
  available: 'Available',
  busy: 'Busy',
  away: 'Away',
}

export function availabilityLabel(value) {
  return AVAILABILITY[value] ?? 'Available'
}

/** "₹450 / hour" or "Rate on request". */
export function formatRate(rate, currency = 'INR') {
  if (rate == null) return 'Rate on request'
  try {
    return `${new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(rate)} / hour`
  } catch {
    return `${rate} ${currency} / hour`
  }
}

export function formatDistance(km) {
  if (km == null) return ''
  if (km < 1) return `${Math.max(1, Math.round(km * 1000))} m`
  return `${km} km`
}

/** Relative time for chat lists: "just now", "12 min ago", "3 Mar". */
export function timeAgo(iso) {
  if (!iso) return ''
  const then = new Date(iso.includes('T') ? iso : iso.replace(' ', 'T') + 'Z')
  if (Number.isNaN(then.getTime())) return ''
  const seconds = Math.round((Date.now() - then.getTime()) / 1000)
  if (seconds < 45) return 'just now'
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} h ago`
  const days = Math.round(hours / 24)
  if (days === 1) return 'yesterday'
  if (days < 7) return `${days} days ago`
  return then.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

export function clockTime(iso) {
  if (!iso) return ''
  const then = new Date(iso.includes('T') ? iso : iso.replace(' ', 'T') + 'Z')
  if (Number.isNaN(then.getTime())) return ''
  return then.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

/** "3 min ago" / "12 Mar, 4:05 pm" — used by the admin console. */
export function relativeTime(value) {
  const text = timeAgo(value)
  return text || '—'
}

export function dateTime(value) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function statusBadgeClass(status) {
  if (status === 'verified') return 'badge verified'
  if (status === 'rejected') return 'badge rejected'
  return 'badge pending'
}

export function initials(name) {
  return String(name ?? '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}

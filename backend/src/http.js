/** JSON error helper — always `{ error: string }`. */
export function fail(res, status, message) {
  res.status(status).json({ error: message })
  return null
}

/** Trimmed, length-capped string, or null when absent/empty. */
export function text(value, max = 500) {
  if (value == null) return null
  const s = String(value).trim()
  if (!s) return null
  return s.slice(0, max)
}

/** Required trimmed string. Returns null when missing or too short. */
export function requiredText(value, { min = 1, max = 500 } = {}) {
  const s = text(value, max)
  if (!s || s.length < min) return null
  return s
}

/** Finite number within [min, max], else null. */
export function numberIn(value, { min = -Infinity, max = Infinity } = {}) {
  if (value === null || value === undefined || value === '') return null
  const n = Number(value)
  if (!Number.isFinite(n) || n < min || n > max) return null
  return n
}

export function clampInt(value, { min, max, fallback }) {
  const n = Number(value)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, Math.trunc(n)))
}

/**
 * Wrap an async route so a rejected promise reaches the Express error handler.
 * Express 4 does not do this on its own.
 */
export function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)
}

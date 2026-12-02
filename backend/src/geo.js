const EARTH_RADIUS_KM = 6371

const toRad = (deg) => (deg * Math.PI) / 180

/** Great-circle distance in kilometres between two lat/lng pairs. */
export function haversineKm(lat1, lng1, lat2, lng2) {
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(a))
}

/** Parse a finite lat/lng pair from untrusted query input. */
export function parseLatLng(latRaw, lngRaw) {
  if (latRaw == null || lngRaw == null || latRaw === '' || lngRaw === '') return null
  const lat = Number(latRaw)
  const lng = Number(lngRaw)
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null
  // 0,0 is in the Atlantic and almost always a bad reading rather than a place.
  if (lat === 0 && lng === 0) return null
  return { lat, lng }
}

export function round1(n) {
  return Math.round(n * 10) / 10
}

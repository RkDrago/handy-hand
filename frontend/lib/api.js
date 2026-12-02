/** Error carrying the HTTP status and body so callers can special-case 401/403. */
export class ApiError extends Error {
  constructor(message, status, data = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.data = data
  }
}

/**
 * Fetch a same-origin path (proxied to the API). Paths must be relative —
 * this only runs in the browser.
 */
export async function api(path, { method = 'GET', body, headers, signal } = {}) {
  const init = { method, signal, credentials: 'same-origin', headers: { ...headers } }

  if (body instanceof FormData) {
    init.body = body
  } else if (body !== undefined) {
    init.headers['Content-Type'] = 'application/json'
    init.body = JSON.stringify(body)
  }

  const response = await fetch(path, init)
  const raw = await response.text()
  let data = null
  if (raw) {
    try {
      data = JSON.parse(raw)
    } catch {
      data = null
    }
  }

  if (!response.ok) {
    throw new ApiError(data?.error ?? `Request failed (${response.status})`, response.status, data)
  }
  return data
}

/** Upload an image file and return its stored key/url. */
export async function uploadImage(file, signal) {
  const { image } = await api('/api/uploads', {
    method: 'POST',
    body: file,
    headers: { 'Content-Type': file.type },
    signal,
  })
  return image
}

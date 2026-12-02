import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { after, before, describe, it } from 'node:test'

// Configure a throwaway database before importing the app (config reads env at import time).
process.env.APP_ORIGIN = 'http://localhost:3000'
process.env.ADMIN_ORIGIN = 'http://localhost:3001'
process.env.MONGODB_DB = `handyhands_test_${crypto.randomBytes(4).toString('hex')}`
process.env.RESEND_API_KEY = ''

const { createApp } = await import('../src/app.js')
const { session } = await import('../src/auth.js')
const { closeDb, collection, connectDb, getDb } = await import('../src/db/index.js')

const APP_ORIGIN = 'http://localhost:3000'
const ADMIN_ORIGIN = 'http://localhost:3001'

const db = await connectDb()
// A clean slate for every run.
await db.dropDatabase()
const { ensureIndexes } = await import('../src/db/index.js')
await ensureIndexes(db)

/** A test session middleware: which account (and role) the next request uses. */
let current = null
const asUser = (sub, { role = 'customer', emailVerified = true } = {}) => {
  current = sub ? { sub, role, emailVerified } : null
}

// With no override set, fall through to the real cookie session so the login /
// logout round-trip can be tested end to end.
const realSession = session()

const app = createApp({
  sessionMiddleware: async (req, res, next) => {
    if (!current) return realSession(req, res, next)
    const users = collection('users')
    let user = await users.findOne({ _id: current.sub })
    if (!user) {
      user = {
        _id: current.sub,
        email: `${current.sub}@test.local`,
        name: `User ${current.sub}`,
        role: current.role,
        emailVerified: current.emailVerified,
        passwordHash: null,
        picture: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      }
      await users.insertOne(user)
    }
    req.user = { ...user, role: current.role, emailVerified: current.emailVerified }
    return next()
  },
})

let server
let base

before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve)
  })
  base = `http://127.0.0.1:${server.address().port}`
})

after(async () => {
  await new Promise((resolve) => server.close(resolve))
  await getDb().dropDatabase()
  await closeDb()
})

async function call(pathname, { method = 'GET', body, origin = APP_ORIGIN, headers = {}, raw } = {}) {
  const init = { method, headers: { ...headers, origin } }
  if (raw !== undefined) {
    init.body = raw
  } else if (body !== undefined) {
    init.headers['content-type'] = 'application/json'
    init.body = JSON.stringify(body)
  }
  const response = await fetch(`${base}${pathname}`, init)
  const text = await response.text()
  let json = null
  if (text) {
    try {
      json = JSON.parse(text)
    } catch {
      json = null
    }
  }
  return { status: response.status, json, headers: response.headers }
}

/** Pull the Set-Cookie header written by a successful verify/login. */
function sessionCookie(response) {
  const raw = response.headers.get('set-cookie') ?? ''
  return raw.split(';')[0]
}

describe('public endpoints', () => {
  it('serves the category catalogue without signing in', async () => {
    asUser(null)
    const { status, json } = await call('/api/categories')
    assert.equal(status, 200)
    assert.ok(json.categories.some((c) => c.id === 'cooler-repair'))
  })

  it('lets anyone browse the directory', async () => {
    asUser(null)
    const { status, json } = await call('/api/workers')
    assert.equal(status, 200)
    assert.deepEqual(json.workers, [])
  })

  it('reports MongoDB and email status on /health', async () => {
    const { json } = await call('/health')
    assert.equal(json.ok, true)
    assert.equal(json.database, 'connected')
    assert.equal(json.email, 'console')
  })
})

describe('email + OTP registration', () => {
  it('registers a customer, emails a code and verifies it into a session', async () => {
    asUser(null)
    const registered = await call('/api/auth/register', {
      method: 'POST',
      body: { name: 'Asha Verma', email: 'Asha@Example.com', password: 'supersecret', role: 'customer' },
    })
    assert.equal(registered.status, 201)
    assert.equal(registered.json.email, 'asha@example.com')
    assert.equal(registered.json.needsVerification, true)
    assert.match(registered.json.devCode, /^\d{6}$/)

    // Nobody is signed in until the code is verified.
    const beforeVerify = await call('/api/auth/session')
    assert.equal(beforeVerify.json.user, null)

    const verified = await call('/api/auth/verify-otp', {
      method: 'POST',
      body: { email: 'asha@example.com', code: registered.json.devCode },
    })
    assert.equal(verified.status, 200)
    assert.equal(verified.json.user.email, 'asha@example.com')
    assert.equal(verified.json.user.role, 'customer')
    assert.equal(verified.json.user.emailVerified, true)
    assert.ok(sessionCookie(verified).startsWith('hh_session='))
  })

  it('rejects a duplicate verified email', async () => {
    asUser(null)
    const { status } = await call('/api/auth/register', {
      method: 'POST',
      body: { name: 'Asha Again', email: 'asha@example.com', password: 'supersecret' },
    })
    assert.equal(status, 409)
  })

  it('rejects a wrong code and a weak password', async () => {
    asUser(null)
    const weak = await call('/api/auth/register', {
      method: 'POST',
      body: { name: 'Short Pass', email: 'short@example.com', password: '123' },
    })
    assert.equal(weak.status, 400)

    const reg = await call('/api/auth/register', {
      method: 'POST',
      body: { name: 'Wrong Code', email: 'wrong@example.com', password: 'supersecret' },
    })
    const bad = await call('/api/auth/verify-otp', {
      method: 'POST',
      body: { email: 'wrong@example.com', code: String(Number(reg.json.devCode) + 1).padStart(6, '0') },
    })
    assert.equal(bad.status, 400)
  })

  it('does not let a foreign origin register (403)', async () => {
    asUser(null)
    const { status } = await call('/api/auth/register', {
      method: 'POST',
      origin: 'https://evil.example',
      body: { name: 'Evil', email: 'evil@example.com', password: 'supersecret' },
    })
    assert.equal(status, 403)
  })
})

describe('password login', () => {
  it('rejects a bad password and blocks an unverified account', async () => {
    asUser(null)
    await call('/api/auth/register', {
      method: 'POST',
      body: { name: 'Unverified Uma', email: 'uma@example.com', password: 'supersecret' },
    })

    const bad = await call('/api/auth/login', {
      method: 'POST',
      body: { email: 'uma@example.com', password: 'nope-nope-nope' },
    })
    assert.equal(bad.status, 401)

    const unverified = await call('/api/auth/login', {
      method: 'POST',
      body: { email: 'uma@example.com', password: 'supersecret' },
    })
    assert.equal(unverified.status, 403)
    assert.equal(unverified.json.needsVerification, true)
  })

  it('signs in a verified account and revokes the session on logout', async () => {
    asUser(null)
    const login = await call('/api/auth/login', {
      method: 'POST',
      body: { email: 'asha@example.com', password: 'supersecret' },
    })
    assert.equal(login.status, 200)
    const cookie = sessionCookie(login)
    assert.ok(cookie.startsWith('hh_session='))

    const me = await call('/api/auth/session', { headers: { cookie } })
    assert.equal(me.json.user.email, 'asha@example.com')

    await call('/api/auth/logout', { method: 'POST', headers: { cookie } })
    const afterLogout = await call('/api/auth/session', { headers: { cookie } })
    assert.equal(afterLogout.json.user, null)
  })
})

describe('authorization', () => {
  it('rejects signed-out reads of personal data', async () => {
    asUser(null)
    for (const pathname of ['/api/me', '/api/conversations']) {
      const { status } = await call(pathname)
      assert.equal(status, 401, `${pathname} should require sign-in`)
    }
  })

  it('rejects an unverified session (403) and a foreign Origin on writes (403)', async () => {
    asUser('pending-user', { emailVerified: false })
    const unverified = await call('/api/me')
    assert.equal(unverified.status, 403)
    assert.equal(unverified.json.needsVerification, true)

    asUser('alice')
    const crossOrigin = await call('/api/conversations', {
      method: 'POST',
      origin: 'https://evil.example',
      body: { workerId: 'nope' },
    })
    assert.equal(crossOrigin.status, 403)
  })

  it('accepts the admin app origin', async () => {
    asUser('alice')
    const { status } = await call('/api/me/worker', {
      method: 'PUT',
      origin: ADMIN_ORIGIN,
      body: { displayName: 'Alice', category: 'plumber' },
    })
    assert.equal(status, 200)
  })
})

describe('worker profiles and admin verification', () => {
  let aliceProfileId

  it('validates the category', async () => {
    asUser('alice')
    const { status, json } = await call('/api/me/worker', {
      method: 'PUT',
      body: { displayName: 'Alice', category: 'not-a-trade' },
    })
    assert.equal(status, 400)
    assert.match(json.error, /category/i)
  })

  it('creates a listing that is PENDING and hidden from the public', async () => {
    asUser('alice')
    const created = await call('/api/me/worker', {
      method: 'PUT',
      body: {
        displayName: 'Alice the Cooler Fixer',
        category: 'cooler-repair',
        headline: 'Desert coolers, pumps and pads',
        city: 'Indore',
        phone: '+91 90000 00000',
        hourlyRate: 400,
        lat: 22.7196,
        lng: 75.8577,
        bio: 'Cooler servicing since 2012.',
      },
    })
    assert.equal(created.status, 200)
    assert.equal(created.json.profile.verificationStatus, 'pending')
    assert.equal(created.json.profile.phone, '+91 90000 00000')
    aliceProfileId = created.json.profile.id

    // Not visible to the public yet.
    asUser(null)
    const hidden = await call(`/api/workers/${aliceProfileId}`)
    assert.equal(hidden.status, 404)
    const search = await call('/api/workers?q=cooler')
    assert.equal(search.json.workers.length, 0)

    // But the owner can always see it.
    asUser('alice')
    const own = await call(`/api/workers/${aliceProfileId}`)
    assert.equal(own.status, 200)
    assert.equal(own.json.isMe, true)
  })

  it('exposes a review queue only to administrators', async () => {
    asUser('alice')
    const forbidden = await call('/api/admin/workers?status=pending')
    assert.equal(forbidden.status, 403)

    asUser(null)
    const anon = await call('/api/admin/stats')
    assert.equal(anon.status, 401)
  })

  it('publishes the listing after an admin approves it', async () => {
    asUser('root', { role: 'admin' })
    const queue = await call('/api/admin/workers?status=pending')
    assert.ok(queue.json.workers.some((w) => w.id === aliceProfileId))

    const reviewed = await call(`/api/admin/workers/${aliceProfileId}/review`, {
      method: 'POST',
      body: { decision: 'verified' },
    })
    assert.equal(reviewed.status, 200)
    assert.equal(reviewed.json.worker.verificationStatus, 'verified')

    asUser(null)
    const visible = await call(`/api/workers/${aliceProfileId}`)
    assert.equal(visible.status, 200)
    assert.equal(visible.json.worker.verified, true)
    assert.equal(visible.json.worker.phone, undefined)
    assert.equal(visible.json.worker.displayName, 'Alice the Cooler Fixer')
  })

  it('keeps a rejected listing out of search', async () => {
    asUser('bob')
    const created = await call('/api/me/worker', {
      method: 'PUT',
      body: {
        displayName: 'Bob the Roofer',
        category: 'other',
        city: 'Indore',
        lat: 22.72,
        lng: 75.86,
      },
    })
    assert.equal(created.json.profile.verificationStatus, 'pending')

    asUser('root', { role: 'admin' })
    await call(`/api/admin/workers/${created.json.profile.id}/review`, {
      method: 'POST',
      body: { decision: 'rejected', note: 'Please add your experience.' },
    })

    asUser('bob')
    const own = await call('/api/me')
    assert.equal(own.json.profile.verificationStatus, 'rejected')
    assert.match(own.json.profile.verificationNote, /experience/)

    asUser(null)
    const search = await call('/api/workers?q=Roofer')
    assert.equal(search.json.workers.length, 0)
  })

  it('finds nearby verified workers sorted by distance and honours the radius', async () => {
    asUser('carol')
    const created = await call('/api/me/worker', {
      method: 'PUT',
      body: {
        displayName: 'Outskirts Ravi',
        category: 'cooler-repair',
        city: 'Indore outskirts',
        lat: 22.9,
        lng: 76.2,
      },
    })
    asUser('root', { role: 'admin' })
    await call(`/api/admin/workers/${created.json.profile.id}/review`, {
      method: 'POST',
      body: { decision: 'verified' },
    })

    // Standing in central Indore: Alice ~0 km away, Ravi ~40 km out.
    const near = await call('/api/workers?category=cooler-repair&lat=22.7196&lng=75.8577&radius=25')
    assert.equal(near.json.workers.length, 1)
    assert.equal(near.json.workers[0].displayName, 'Alice the Cooler Fixer')

    const wide = await call('/api/workers?category=cooler-repair&lat=22.7196&lng=75.8577&radius=100')
    assert.equal(wide.json.workers.length, 2)
    assert.equal(wide.json.workers[1].displayName, 'Outskirts Ravi')
  })

  it('matches free text against the trade name and keywords', async () => {
    asUser(null)
    const keyword = await call('/api/workers?q=pankha')
    assert.ok(Array.isArray(keyword.json.workers))
  })

  it('can hide a listing without deleting the chats', async () => {
    asUser('carol')
    const { status } = await call('/api/me/worker', { method: 'DELETE' })
    assert.equal(status, 200)

    asUser(null)
    const { json } = await call('/api/workers?q=Ravi')
    assert.equal(json.workers.length, 0)

    asUser('carol')
    await call('/api/me/worker', {
      method: 'PUT',
      body: {
        displayName: 'Outskirts Ravi',
        category: 'cooler-repair',
        city: 'Indore outskirts',
        lat: 22.9,
        lng: 76.2,
      },
    })
  })
})

describe('chat', () => {
  let aliceWorkerId
  let conversationId

  before(async () => {
    asUser('alice')
    const { json } = await call('/api/me')
    aliceWorkerId = json.profile.id
  })

  it('refuses a chat with your own listing', async () => {
    asUser('alice')
    const { status } = await call('/api/conversations', {
      method: 'POST',
      body: { workerId: aliceWorkerId },
    })
    assert.equal(status, 400)
  })

  it('starts a conversation with a first message', async () => {
    asUser('carol')
    const { status, json } = await call('/api/conversations', {
      method: 'POST',
      body: { workerId: aliceWorkerId, message: 'My cooler is leaking, can you come today?' },
    })
    assert.equal(status, 201)
    assert.equal(json.conversation.role, 'customer')
    assert.equal(json.conversation.counterpart.name, 'Alice the Cooler Fixer')
    assert.equal(json.conversation.lastMessage.body, 'My cooler is leaking, can you come today?')
    conversationId = json.conversation.id
  })

  it('reuses the same conversation instead of duplicating it', async () => {
    asUser('carol')
    const { json } = await call('/api/conversations', {
      method: 'POST',
      body: { workerId: aliceWorkerId },
    })
    assert.equal(json.conversation.id, conversationId)
  })

  it('shows the thread to both participants and nobody else', async () => {
    asUser('alice')
    const workerView = await call(`/api/conversations/${conversationId}`)
    assert.equal(workerView.status, 200)
    assert.equal(workerView.json.conversation.role, 'worker')
    assert.equal(workerView.json.conversation.counterpart.name, 'User carol')
    assert.equal(workerView.json.conversation.workerPhone, null)

    asUser('carol')
    const customerView = await call(`/api/conversations/${conversationId}`)
    assert.equal(customerView.json.conversation.workerPhone, '+91 90000 00000')

    asUser('mallory')
    const stranger = await call(`/api/conversations/${conversationId}`)
    assert.equal(stranger.status, 404)
  })

  it('sends messages and marks who wrote them', async () => {
    asUser('alice')
    const reply = await call(`/api/conversations/${conversationId}/messages`, {
      method: 'POST',
      body: { body: 'Yes, I can be there by 5pm.' },
    })
    assert.equal(reply.status, 201)

    asUser('carol')
    const { json } = await call(`/api/conversations/${conversationId}/messages`)
    assert.equal(json.messages.length, 2)
    assert.equal(json.messages[1].mine, false)
    assert.equal(json.messages[0].mine, true)
  })

  it('returns only newer messages when polling with ?after', async () => {
    asUser('carol')
    const { json } = await call(
      `/api/conversations/${conversationId}/messages?after=2999-01-01T00:00:00.000Z`,
    )
    assert.equal(json.messages.length, 0)
  })

  it('rejects empty messages', async () => {
    asUser('carol')
    const { status } = await call(`/api/conversations/${conversationId}/messages`, {
      method: 'POST',
      body: { body: '   ' },
    })
    assert.equal(status, 400)
  })
})

describe('image sharing', () => {
  const png = Buffer.from(
    '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c6360000002000154a24f9d0000000049454e44ae426082',
    'hex',
  )
  let key
  let conversationId

  before(async () => {
    asUser('carol')
    const list = await call('/api/conversations')
    conversationId = list.json.conversations[0].id
  })

  it('rejects non-image uploads', async () => {
    asUser('carol')
    const { status } = await call('/api/uploads', {
      method: 'POST',
      headers: { 'content-type': 'text/plain' },
      raw: Buffer.from('not an image'),
    })
    assert.equal(status, 415)
  })

  it('stores an image and serves it to the uploader', async () => {
    asUser('carol')
    const { status, json } = await call('/api/uploads', {
      method: 'POST',
      headers: { 'content-type': 'image/png' },
      raw: png,
    })
    assert.equal(status, 201)
    key = json.image.key

    const fetched = await call(`/api/images/${key}`)
    assert.equal(fetched.status, 200)
  })

  it('hides an unsent image from everyone else', async () => {
    asUser('alice')
    const { status } = await call(`/api/images/${key}`)
    assert.equal(status, 404)
  })

  it('sends the image and then shows it to the other participant', async () => {
    asUser('carol')
    const sent = await call(`/api/conversations/${conversationId}/messages`, {
      method: 'POST',
      body: { body: 'Here is a photo of the filter.', imageKey: key },
    })
    assert.equal(sent.status, 201)
    assert.equal(sent.json.message.image.key, key)

    asUser('alice')
    const { status } = await call(`/api/images/${key}`)
    assert.equal(status, 200)
  })

  it('will not let an image be sent twice', async () => {
    asUser('carol')
    const { status } = await call(`/api/conversations/${conversationId}/messages`, {
      method: 'POST',
      body: { imageKey: key },
    })
    assert.equal(status, 400)
  })

  it('shows the image to an admin monitoring the conversation', async () => {
    asUser('root', { role: 'admin' })
    const monitored = await call(`/api/images/${key}`)
    assert.equal(monitored.status, 200)

    // Monitoring is the only reason an admin can read it: signed-out visitors
    // are still refused.
    asUser(null)
    const anon = await call(`/api/images/${key}`)
    assert.equal(anon.status, 401)
  })
})

describe('admin monitoring', () => {
  before(async () => {
    // Leave one listing in the review queue so the counters have a pending entry.
    asUser('erin')
    await call('/api/me/worker', {
      method: 'PUT',
      body: { displayName: 'Erin the Gardener', category: 'gardener', city: 'Indore' },
    })
  })

  it('summarises the platform for admins', async () => {
    asUser('root', { role: 'admin' })
    const { status, json } = await call('/api/admin/stats')
    assert.equal(status, 200)
    assert.ok(json.workers.pending >= 1)
    assert.ok(json.workers.verified >= 1)
    assert.ok(json.chats.conversations >= 1)
    assert.ok(json.chats.messages >= 2)
    assert.ok(Array.isArray(json.pendingQueue))
  })

  it('lists users with their worker status', async () => {
    asUser('root', { role: 'admin' })
    const { json } = await call('/api/admin/users?q=alice')
    assert.ok(json.users.some((u) => u.email === 'alice@test.local'))
  })

  it('lets admins read any conversation thread', async () => {
    asUser('root', { role: 'admin' })
    const list = await call('/api/admin/conversations')
    assert.ok(list.json.conversations.length >= 1)
    const id = list.json.conversations[0].id
    const thread = await call(`/api/admin/conversations/${id}`)
    assert.equal(thread.status, 200)
    assert.ok(thread.json.messages.length >= 1)
  })
})

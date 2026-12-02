import crypto from 'node:crypto'

import { Router } from 'express'

import { isCategory } from '../categories.js'
import { collection } from '../db/index.js'
import { asyncHandler, fail, numberIn, requiredText, text } from '../http.js'
import { ownerWorker, publicUser } from '../serialize.js'

const router = Router()

const AVAILABILITY = new Set(['available', 'busy', 'away'])

/** The signed-in visitor plus their own worker profile, if they have one. */
router.get(
  '/me',
  asyncHandler(async (req, res) => {
    const profile = await collection('workers').findOne({ sub: req.user._id })
    res.json({ user: publicUser(req.user), profile: ownerWorker(profile) })
  }),
)

/**
 * Create or update the caller's worker profile. The owner is always taken from
 * the session — never from the request body.
 *
 * New listings (and edits to a listing that is not yet approved) are `pending`
 * until an administrator verifies them. An already-verified listing stays
 * verified through small edits.
 */
router.put(
  '/me/worker',
  asyncHandler(async (req, res) => {
    const body = req.body ?? {}

    const displayName = requiredText(body.displayName, { min: 2, max: 60 })
    if (!displayName) return fail(res, 400, 'Please enter your name (at least 2 characters).')

    const category = text(body.category, 40)
    if (!category || !isCategory(category)) return fail(res, 400, 'Choose a valid service category.')

    const headline = text(body.headline, 120)
    const about = text(body.bio, 1500)
    const phone = text(body.phone, 24)
    const city = text(body.city, 80)

    let lat = numberIn(body.lat, { min: -90, max: 90 })
    let lng = numberIn(body.lng, { min: -180, max: 180 })
    // Coordinates only count as a pair.
    if (lat == null || lng == null || (lat === 0 && lng === 0)) {
      lat = null
      lng = null
    }

    const hourlyRate = numberIn(body.hourlyRate, { min: 0, max: 1_000_000 })
    const availability = AVAILABILITY.has(body.availability) ? body.availability : 'available'

    const workers = collection('workers')
    const existing = await workers.findOne({ sub: req.user._id })
    const now = new Date()

    const fields = {
      displayName,
      category,
      headline,
      bio: about,
      phone,
      city,
      lat,
      lng,
      hourlyRate,
      currency: 'INR',
      availability,
      isActive: true,
      updatedAt: now,
    }

    if (existing) {
      const wasVerified = existing.verificationStatus === 'verified'
      const update = {
        ...fields,
        verificationStatus: wasVerified ? 'verified' : 'pending',
      }
      if (!wasVerified) {
        // A resubmitted listing goes back into the review queue.
        update.verificationNote = null
        update.reviewedBy = null
        update.reviewedAt = null
      }
      await workers.updateOne({ _id: existing._id }, { $set: update })
    } else {
      await workers.insertOne({
        _id: crypto.randomUUID(),
        sub: req.user._id,
        ...fields,
        verificationStatus: 'pending',
        verificationNote: null,
        reviewedBy: null,
        reviewedAt: null,
        createdAt: now,
      })
    }

    // Publishing a listing makes a customer a worker account.
    if (req.user.role === 'customer') {
      await collection('users').updateOne(
        { _id: req.user._id },
        { $set: { role: 'worker', updatedAt: now } },
      )
    }

    const profile = await workers.findOne({ sub: req.user._id })
    res.json({ profile: ownerWorker(profile) })
  }),
)

/** Take the profile out of search without deleting its history. */
router.delete(
  '/me/worker',
  asyncHandler(async (req, res) => {
    const result = await collection('workers').updateOne(
      { sub: req.user._id },
      { $set: { isActive: false, updatedAt: new Date() } },
    )
    if (result.matchedCount === 0) return fail(res, 404, 'You do not have a worker profile yet.')
    res.json({ ok: true })
  }),
)

export default router

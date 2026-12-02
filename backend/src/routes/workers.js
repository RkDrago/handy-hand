import { Router } from 'express'

import { categoriesMatching, isCategory } from '../categories.js'
import { collection } from '../db/index.js'
import { haversineKm } from '../geo.js'
import { clampInt, fail, numberIn, text } from '../http.js'
import { publicWorker } from '../serialize.js'

const router = Router()

const MAX_CANDIDATES = 300

/**
 * Search the directory. Only ACTIVE and VERIFIED listings are public.
 *   ?category=ac-repair       exact trade
 *   ?q=ceiling+fan            free text across name/headline/bio/city/trade keywords
 *   ?lat=&lng=&radius=15      nearby only, sorted by distance
 */
router.get('/', async (req, res, next) => {
  try {
    const q = text(req.query.q, 80)
    const category = text(req.query.category, 40)
    const lat = numberIn(req.query.lat, { min: -90, max: 90 })
    const lng = numberIn(req.query.lng, { min: -180, max: 180 })
    const hasCenter = lat != null && lng != null && !(lat === 0 && lng === 0)
    const radiusKm = numberIn(req.query.radius, { min: 1, max: 500 }) ?? 25
    const limit = clampInt(req.query.limit, { min: 1, max: 60, fallback: 30 })

    const conditions = [{ isActive: true }, { verificationStatus: 'verified' }]

    if (category && isCategory(category)) {
      conditions.push({ category })
    }

    if (q) {
      const like = new RegExp(escapeRegExp(q), 'i')
      const clauses = [
        { displayName: like },
        { headline: like },
        { bio: like },
        { city: like },
      ]
      if (!(category && isCategory(category))) {
        const matchedCategories = categoriesMatching(q)
        if (matchedCategories) clauses.push({ category: { $in: matchedCategories } })
      }
      conditions.push({ $or: clauses })
    }

    const candidates = await collection('workers')
      .find({ $and: conditions })
      .sort({ updatedAt: -1 })
      .limit(MAX_CANDIDATES)
      .toArray()

    let results = candidates
    let skippedWithoutLocation = 0

    if (hasCenter) {
      const nearby = []
      for (const worker of candidates) {
        if (!Number.isFinite(worker.lat) || !Number.isFinite(worker.lng)) {
          skippedWithoutLocation += 1
          continue
        }
        const distanceKm = haversineKm(lat, lng, worker.lat, worker.lng)
        if (distanceKm <= radiusKm) nearby.push({ worker, distanceKm })
      }
      nearby.sort((a, b) => a.distanceKm - b.distanceKm)
      results = nearby.map(({ worker, distanceKm }) => ({ ...worker, __distanceKm: distanceKm }))
    }

    const workers = results
      .slice(0, limit)
      .map((worker) => publicWorker(worker, { distanceKm: worker.__distanceKm ?? null }))

    res.json({
      workers,
      total: results.length,
      center: hasCenter ? { lat, lng } : null,
      radiusKm: hasCenter ? radiusKm : null,
      skippedWithoutLocation,
    })
  } catch (error) {
    next(error)
  }
})

/** One worker. Adds whether it is you and any chat you already have with them. */
router.get('/:id', async (req, res, next) => {
  try {
    const workers = collection('workers')
    const worker = await workers.findOne({ _id: req.params.id })

    const isOwner = Boolean(req.user) && worker?.sub === req.user._id
    // A listing that is hidden or still awaiting review is private to its owner.
    if (!worker || (!isOwner && (!worker.isActive || worker.verificationStatus !== 'verified'))) {
      return fail(res, 404, 'That worker could not be found.')
    }

    let conversationId = null
    if (req.user && !isOwner) {
      const existing = await collection('conversations').findOne({
        customerSub: req.user._id,
        workerId: worker._id,
      })
      conversationId = existing?._id ?? null
    }

    res.json({ worker: publicWorker(worker), isMe: isOwner, conversationId })
  } catch (error) {
    next(error)
  }
})

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export default router

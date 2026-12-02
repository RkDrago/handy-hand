import { Router } from 'express'

import { categoryLabel } from '../categories.js'
import { collection } from '../db/index.js'
import { asyncHandler, clampInt, fail, text } from '../http.js'
import { message as serializeMessage, publicUser, toIso } from '../serialize.js'

const router = Router()

const REVIEW_DECISIONS = new Set(['verified', 'rejected', 'pending'])

/** Dashboard counters for the admin app. */
router.get(
  '/stats',
  asyncHandler(async (req, res) => {
    const [users, workers, conversations, messages, sessions] = await Promise.all([
      collection('users'),
      collection('workers'),
      collection('conversations'),
      collection('messages'),
      collection('sessions'),
    ])

    const [
      totalUsers,
      customers,
      workerAccounts,
      admins,
      unverifiedUsers,
      totalWorkers,
      pendingWorkers,
      verifiedWorkers,
      rejectedWorkers,
      totalConversations,
      totalMessages,
      activeSessions,
      pendingSample,
      recentConversations,
    ] = await Promise.all([
      users.countDocuments({}),
      users.countDocuments({ role: 'customer' }),
      users.countDocuments({ role: 'worker' }),
      users.countDocuments({ role: 'admin' }),
      users.countDocuments({ emailVerified: false }),
      workers.countDocuments({}),
      workers.countDocuments({ verificationStatus: 'pending' }),
      workers.countDocuments({ verificationStatus: 'verified' }),
      workers.countDocuments({ verificationStatus: 'rejected' }),
      conversations.countDocuments({}),
      messages.countDocuments({}),
      sessions.countDocuments({ expiresAt: { $gt: new Date() } }),
      workers.find({ verificationStatus: 'pending' }).sort({ createdAt: 1 }).limit(5).toArray(),
      conversations.find({}).sort({ lastMessageAt: -1 }).limit(5).toArray(),
    ])

    res.json({
      users: {
        total: totalUsers,
        customers,
        workers: workerAccounts,
        admins,
        unverified: unverifiedUsers,
      },
      workers: {
        total: totalWorkers,
        pending: pendingWorkers,
        verified: verifiedWorkers,
        rejected: rejectedWorkers,
      },
      chats: { conversations: totalConversations, messages: totalMessages, activeSessions },
      pendingQueue: pendingSample.map((w) => workerRow(w)),
      recentConversations: await Promise.all(recentConversations.map((c) => conversationRow(c))),
    })
  }),
)

function workerRow(w) {
  return {
    id: w._id,
    sub: w.sub,
    displayName: w.displayName,
    category: w.category,
    categoryLabel: categoryLabel(w.category),
    headline: w.headline ?? null,
    city: w.city ?? null,
    phone: w.phone ?? null,
    hourlyRate: w.hourlyRate ?? null,
    availability: w.availability ?? 'available',
    isActive: Boolean(w.isActive),
    verificationStatus: w.verificationStatus ?? 'pending',
    verificationNote: w.verificationNote ?? null,
    reviewedAt: toIso(w.reviewedAt),
    createdAt: toIso(w.createdAt),
    updatedAt: toIso(w.updatedAt),
  }
}

/** Users list — searchable, filterable. */
router.get(
  '/users',
  asyncHandler(async (req, res) => {
    const q = text(req.query.q, 80)
    const role = text(req.query.role, 20)
    const limit = clampInt(req.query.limit, { min: 1, max: 200, fallback: 100 })

    const query = {}
    if (role && ['customer', 'worker', 'admin'].includes(role)) query.role = role
    if (q) {
      const like = new RegExp(escapeRegExp(q), 'i')
      query.$or = [{ name: like }, { email: like }]
    }

    const [rows, total] = await Promise.all([
      collection('users').find(query).sort({ createdAt: -1 }).limit(limit).toArray(),
      collection('users').countDocuments(query),
    ])

    const workerProfiles = await collection('workers')
      .find({ sub: { $in: rows.map((u) => u._id) } })
      .toArray()
    const bySub = new Map(workerProfiles.map((w) => [w.sub, w]))

    res.json({
      total,
      users: rows.map((u) => ({
        ...publicUser(u),
        worker: bySub.has(u._id)
          ? {
              id: bySub.get(u._id)._id,
              category: bySub.get(u._id).category,
              categoryLabel: categoryLabel(bySub.get(u._id).category),
              verificationStatus: bySub.get(u._id).verificationStatus,
              isActive: Boolean(bySub.get(u._id).isActive),
            }
          : null,
      })),
    })
  }),
)

/** Worker review queue. `?status=pending|verified|rejected|all`. */
router.get(
  '/workers',
  asyncHandler(async (req, res) => {
    const status = text(req.query.status, 20)
    const q = text(req.query.q, 80)
    const limit = clampInt(req.query.limit, { min: 1, max: 200, fallback: 100 })

    const query = {}
    if (status && status !== 'all' && REVIEW_DECISIONS.has(status)) query.verificationStatus = status
    if (q) {
      const like = new RegExp(escapeRegExp(q), 'i')
      query.$or = [{ displayName: like }, { city: like }, { headline: like }]
    }

    const [rows, total] = await Promise.all([
      collection('workers').find(query).sort({ updatedAt: -1 }).limit(limit).toArray(),
      collection('workers').countDocuments(query),
    ])

    const owners = await collection('users')
      .find({ _id: { $in: rows.map((w) => w.sub) } })
      .toArray()
    const ownerById = new Map(owners.map((u) => [u._id, u]))

    res.json({
      total,
      workers: rows.map((w) => ({
        ...workerRow(w),
        bio: w.bio ?? null,
        owner: publicUser(ownerById.get(w.sub)),
      })),
    })
  }),
)

/** Approve, reject or re-open a worker listing. */
router.post(
  '/workers/:id/review',
  asyncHandler(async (req, res) => {
    const decision = text(req.body?.decision, 20)
    if (!decision || !REVIEW_DECISIONS.has(decision)) {
      return fail(res, 400, 'Decision must be "verified", "rejected" or "pending".')
    }
    const note = text(req.body?.note, 500)

    const workers = collection('workers')
    const worker = await workers.findOne({ _id: req.params.id })
    if (!worker) return fail(res, 404, 'Worker not found.')

    await workers.updateOne(
      { _id: worker._id },
      {
        $set: {
          verificationStatus: decision,
          verificationNote: decision === 'rejected' ? note ?? 'Please update your listing.' : null,
          reviewedBy: req.user._id,
          reviewedAt: new Date(),
          updatedAt: new Date(),
        },
      },
    )

    const updated = await workers.findOne({ _id: worker._id })
    res.json({ worker: workerRow(updated) })
  }),
)

async function conversationRow(conversation) {
  const [worker, customer, messages] = await Promise.all([
    collection('workers').findOne({ _id: conversation.workerId }),
    collection('users').findOne({ _id: conversation.customerSub }),
    collection('messages').countDocuments({ conversationId: conversation._id }),
  ])
  return {
    id: conversation._id,
    subject: conversation.subject ?? null,
    createdAt: toIso(conversation.createdAt),
    lastMessageAt: toIso(conversation.lastMessageAt),
    messageCount: messages,
    worker: worker
      ? {
          id: worker._id,
          // `sub` lets the monitor label each message with its sender.
          sub: worker.sub,
          name: worker.displayName,
          category: worker.category,
          categoryLabel: categoryLabel(worker.category),
          verificationStatus: worker.verificationStatus ?? 'pending',
        }
      : null,
    customer: publicUser(customer),
  }
}

/** Every conversation on the platform, newest activity first. */
router.get(
  '/conversations',
  asyncHandler(async (req, res) => {
    const limit = clampInt(req.query.limit, { min: 1, max: 200, fallback: 100 })
    const rows = await collection('conversations')
      .find({})
      .sort({ lastMessageAt: -1 })
      .limit(limit)
      .toArray()
    res.json({ conversations: await Promise.all(rows.map((c) => conversationRow(c))) })
  }),
)

/** Every message in one conversation — the monitor view. */
router.get(
  '/conversations/:id',
  asyncHandler(async (req, res) => {
    const conversation = await collection('conversations').findOne({ _id: req.params.id })
    if (!conversation) return fail(res, 404, 'Conversation not found.')

    const rows = await collection('messages')
      .find({ conversationId: conversation._id })
      .sort({ createdAt: 1, _id: 1 })
      .limit(500)
      .toArray()

    res.json({
      conversation: await conversationRow(conversation),
      messages: rows.map((m) => ({ ...serializeMessage(m, null), mine: false })),
    })
  }),
)

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export default router

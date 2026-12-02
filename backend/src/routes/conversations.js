import crypto from 'node:crypto'

import { Router } from 'express'

import { collection } from '../db/index.js'
import { asyncHandler, clampInt, fail, text } from '../http.js'
import { message as serializeMessage, publicWorker } from '../serialize.js'

const router = Router()

const MAX_MESSAGE_LENGTH = 4000

/** Load a conversation the caller actually takes part in, or null. */
async function loadForViewer(id, sub) {
  const conversation = await collection('conversations').findOne({ _id: id })
  if (!conversation) return null
  const role =
    conversation.customerSub === sub ? 'customer' : conversation.workerSub === sub ? 'worker' : null
  if (!role) return null
  return { conversation, role }
}

function lastMessageQuery(conversationId) {
  return collection('messages').findOne({ conversationId }, { sort: { createdAt: -1, _id: -1 } })
}

/** Full conversation payload for a specific viewer. */
async function detail(conversation, viewerSub) {
  const isCustomer = conversation.customerSub === viewerSub
  const worker = await collection('workers').findOne({ _id: conversation.workerId })
  const customer = await collection('users').findOne({ _id: conversation.customerSub })
  const last = await lastMessageQuery(conversation._id)

  return {
    id: conversation._id,
    subject: conversation.subject ?? null,
    role: isCustomer ? 'customer' : 'worker',
    createdAt: conversation.createdAt,
    lastMessageAt: conversation.lastMessageAt,
    worker: publicWorker(worker),
    // The worker's number is shared with a customer once they are in a chat.
    workerPhone: isCustomer ? worker?.phone ?? null : null,
    counterpart: isCustomer
      ? {
          kind: 'worker',
          name: worker?.displayName ?? 'Worker',
          picture: null,
          workerId: worker?._id ?? null,
          category: worker?.category ?? null,
        }
      : {
          kind: 'customer',
          name: customer?.name ?? 'Customer',
          picture: customer?.picture ?? null,
          workerId: null,
          category: null,
        },
    lastMessage: last ? serializeMessage(last, viewerSub) : null,
  }
}

/** Start (or reopen) a chat with a worker, optionally with a first message. */
router.post(
  '/conversations',
  asyncHandler(async (req, res) => {
    const payload = req.body ?? {}
    const workerId = text(payload.workerId, 64)
    if (!workerId) return fail(res, 400, 'A worker is required.')

    const worker = await collection('workers').findOne({ _id: workerId })
    if (!worker || !worker.isActive || worker.verificationStatus !== 'verified') {
      return fail(res, 404, 'That worker is no longer listed.')
    }
    if (worker.sub === req.user._id) {
      return fail(res, 400, 'You cannot start a chat with your own profile.')
    }

    const firstMessage = text(payload.message, MAX_MESSAGE_LENGTH)
    const subject = text(payload.subject, 120)
    const now = new Date()

    const conversations = collection('conversations')
    let conversation = await conversations.findOne({
      customerSub: req.user._id,
      workerId: worker._id,
    })
    if (!conversation) {
      const id = crypto.randomUUID()
      await conversations.insertOne({
        _id: id,
        customerSub: req.user._id,
        workerId: worker._id,
        workerSub: worker.sub,
        subject,
        createdAt: now,
        lastMessageAt: now,
      })
      conversation = { _id: id }
    }

    if (firstMessage) {
      await collection('messages').insertOne({
        _id: crypto.randomUUID(),
        conversationId: conversation._id,
        senderSub: req.user._id,
        body: firstMessage,
        imageKey: null,
        createdAt: now,
      })
      await conversations.updateOne({ _id: conversation._id }, { $set: { lastMessageAt: now } })
    }

    const full = await conversations.findOne({ _id: conversation._id })
    res.status(201).json({ conversation: await detail(full, req.user._id) })
  }),
)

/** Every chat the caller is part of, newest activity first. */
router.get(
  '/conversations',
  asyncHandler(async (req, res) => {
    const sub = req.user._id
    const rows = await collection('conversations')
      .find({ $or: [{ customerSub: sub }, { workerSub: sub }] })
      .sort({ lastMessageAt: -1 })
      .limit(100)
      .toArray()

    const workerIds = rows.map((r) => r.workerId)
    const customerSubs = rows.map((r) => r.customerSub)
    const [workers, customers, lastMessages] = await Promise.all([
      collection('workers').find({ _id: { $in: workerIds } }).toArray(),
      collection('users').find({ _id: { $in: customerSubs } }).toArray(),
      collection('messages')
        .aggregate([
          { $match: { conversationId: { $in: rows.map((r) => r._id) } } },
          { $sort: { createdAt: -1, _id: -1 } },
          { $group: { _id: '$conversationId', doc: { $first: '$$ROOT' } } },
        ])
        .toArray(),
    ])

    const workerById = new Map(workers.map((w) => [w._id, w]))
    const customerById = new Map(customers.map((c) => [c._id, c]))
    const lastByConversation = new Map(lastMessages.map((m) => [m._id, m.doc]))

    res.json({
      conversations: rows.map((row) =>
        listItem(row, sub, workerById.get(row.workerId), customerById.get(row.customerSub), lastByConversation.get(row._id)),
      ),
    })
  }),
)

function listItem(row, sub, worker, customer, last) {
  const isCustomer = row.customerSub === sub
  return {
    id: row._id,
    subject: row.subject ?? null,
    role: isCustomer ? 'customer' : 'worker',
    createdAt: row.createdAt,
    lastMessageAt: row.lastMessageAt,
    counterpart: isCustomer
      ? {
          kind: 'worker',
          name: worker?.displayName ?? 'Worker',
          picture: null,
          workerId: row.workerId,
          category: worker?.category ?? null,
        }
      : {
          kind: 'customer',
          name: customer?.name ?? 'Customer',
          picture: customer?.picture ?? null,
          workerId: null,
          category: null,
        },
    lastMessage: last ? serializeMessage(last, sub) : null,
  }
}

router.get(
  '/conversations/:id',
  asyncHandler(async (req, res) => {
    const found = await loadForViewer(req.params.id, req.user._id)
    if (!found) return fail(res, 404, 'Conversation not found.')
    res.json({ conversation: await detail(found.conversation, req.user._id) })
  }),
)

/** Messages, oldest first. `?after=<ISO>` returns only newer ones (polling). */
router.get(
  '/conversations/:id/messages',
  asyncHandler(async (req, res) => {
    const found = await loadForViewer(req.params.id, req.user._id)
    if (!found) return fail(res, 404, 'Conversation not found.')

    const limit = clampInt(req.query.limit, { min: 1, max: 500, fallback: 200 })
    const after = text(req.query.after, 40)
    const query = { conversationId: found.conversation._id }
    if (after) {
      const afterDate = new Date(after)
      if (!Number.isNaN(afterDate.getTime())) query.createdAt = { $gt: afterDate }
    }

    const rows = await collection('messages')
      .find(query)
      .sort({ createdAt: 1, _id: 1 })
      .limit(limit)
      .toArray()
    res.json({ messages: rows.map((m) => serializeMessage(m, req.user._id)) })
  }),
)

/** Send a message, an image, or both. Images must be yours and not yet sent. */
router.post(
  '/conversations/:id/messages',
  asyncHandler(async (req, res) => {
    const found = await loadForViewer(req.params.id, req.user._id)
    if (!found) return fail(res, 404, 'Conversation not found.')

    const payload = req.body ?? {}
    const messageBody = text(payload.body, MAX_MESSAGE_LENGTH)
    const imageKey = text(payload.imageKey, 80)
    if (!messageBody && !imageKey) return fail(res, 400, 'Write a message or attach an image.')

    if (imageKey) {
      const upload = await collection('uploads').findOne({ _id: imageKey })
      if (!upload || upload.ownerSub !== req.user._id || upload.conversationId) {
        return fail(res, 400, 'That image is not available.')
      }
      await collection('uploads').updateOne(
        { _id: imageKey },
        { $set: { conversationId: found.conversation._id } },
      )
    }

    const now = new Date()
    const id = crypto.randomUUID()
    await collection('messages').insertOne({
      _id: id,
      conversationId: found.conversation._id,
      senderSub: req.user._id,
      body: messageBody,
      imageKey: imageKey ?? null,
      createdAt: now,
    })
    await collection('conversations').updateOne(
      { _id: found.conversation._id },
      { $set: { lastMessageAt: now } },
    )

    const created = await collection('messages').findOne({ _id: id })
    res.status(201).json({ message: serializeMessage(created, req.user._id) })
  }),
)

export default router

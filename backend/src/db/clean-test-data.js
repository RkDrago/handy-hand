/**
 * Remove throwaway test accounts and everything they own.
 *
 *   npm run db:clean-test      (from backend/)
 *
 * `scripts/verify-e2e.sh` creates accounts with `@example.com` addresses (and
 * the browser walkthroughs use `*.ui@example.com`). They are real, verified
 * accounts, so they would otherwise linger in the search results and the admin
 * console long after the test run. Seeded demo accounts live on
 * `@demo.handyhands.local` and are never touched.
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { config } from '../config.js'
import { closeDb, collection, connectDb } from './index.js'

const TEST_DOMAIN = '@example.com'

export async function cleanTestData() {
  const users = collection('users')
  const matches = await users.find({ email: { $regex: `${TEST_DOMAIN}$`, $options: 'i' } }).toArray()
  const subs = matches.map((u) => u._id)
  const emails = matches.map((u) => u.email)
  if (subs.length === 0) return { users: 0, workers: 0, conversations: 0, messages: 0 }

  const workers = collection('workers')
  const workerIds = (await workers.find({ sub: { $in: subs } }).toArray()).map((w) => w._id)

  const conversations = collection('conversations')
  const conversationIds = (
    await conversations
      .find({ $or: [{ workerId: { $in: workerIds } }, { customerSub: { $in: subs } }] })
      .toArray()
  ).map((c) => c._id)

  const messages = await collection('messages').deleteMany({ conversationId: { $in: conversationIds } })
  await conversations.deleteMany({ _id: { $in: conversationIds } })
  await collection('uploads').deleteMany({ ownerSub: { $in: subs } })
  await collection('sessions').deleteMany({ userSub: { $in: subs } })
  await collection('otps').deleteMany({ email: { $in: emails } })
  await workers.deleteMany({ _id: { $in: workerIds } })
  await users.deleteMany({ _id: { $in: subs } })

  return {
    users: subs.length,
    workers: workerIds.length,
    conversations: conversationIds.length,
    messages: messages.deletedCount ?? 0,
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isMain) {
  await connectDb()
  const removed = await cleanTestData()
  console.log(
    `removed ${removed.users} test account(s), ${removed.workers} listings, ` +
      `${removed.conversations} conversations and ${removed.messages} messages ` +
      `from "${config.mongoDb}"`,
  )
  await closeDb()
}

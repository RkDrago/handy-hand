import { MongoClient } from 'mongodb'

import { config } from '../config.js'

let client = null
let db = null

/**
 * Create every index the app relies on. Idempotent, so it is safe to run on
 * every boot. `expiresAt` TTL indexes let MongoDB clean up sessions and OTPs.
 */
export async function ensureIndexes(database) {
  await Promise.all([
    database.collection('users').createIndex({ email: 1 }, { unique: true }),
    database.collection('workers').createIndex({ sub: 1 }, { unique: true }),
    database.collection('workers').createIndex({ category: 1 }),
    database.collection('workers').createIndex({ isActive: 1, verificationStatus: 1 }),
    database.collection('conversations').createIndex(
      { customerSub: 1, workerId: 1 },
      { unique: true },
    ),
    database.collection('conversations').createIndex({ customerSub: 1 }),
    database.collection('conversations').createIndex({ workerSub: 1 }),
    database.collection('conversations').createIndex({ lastMessageAt: -1 }),
    database.collection('messages').createIndex({ conversationId: 1, createdAt: 1 }),
    database.collection('uploads').createIndex({ conversationId: 1 }),
    database.collection('sessions').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    database.collection('otps').createIndex({ email: 1, purpose: 1 }),
    database.collection('otps').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
  ])
}

/** Connect once per process and ensure indexes. Safe to call repeatedly. */
export async function connectDb({ uri = config.mongoUri, dbName = config.mongoDb } = {}) {
  if (db) return db
  client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 })
  await client.connect()
  const database = client.db(dbName)
  await ensureIndexes(database)
  db = database
  return db
}

export function getDb() {
  if (!db) throw new Error('MongoDB is not connected. Call connectDb() before using the database.')
  return db
}

/** The collection helper every route uses. */
export function collection(name) {
  return getDb().collection(name)
}

export async function closeDb() {
  if (client) {
    await client.close()
    client = null
    db = null
  }
}

export function isConnected() {
  return Boolean(db)
}

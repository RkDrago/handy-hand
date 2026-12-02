/**
 * Demo data — the `APP_ENV=demo` dataset.
 *
 *   npm run db:seed           (from backend/)
 *   npm run db:seed -- --clear
 *
 * Creates one admin, two customers and twelve worker accounts (nine already
 * verified, three waiting for admin review) so search, chat, the admin review
 * queue and the monitor screens all have something to show. Demo mode also runs
 * this automatically on boot (`SEED_DEMO_DATA`).
 *
 * Every seeded account shares the demo password printed at the end, so seeding
 * is refused unless the app origin is local or ALLOW_DEMO_SEED=true.
 */
import crypto from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { hashPassword } from '../auth.js'
import { config } from '../config.js'
import { closeDb, collection, connectDb } from './index.js'

const DEMO_PASSWORD = 'handyhands123'
const DEMO_DOMAIN = 'demo.handyhands.local'

const DEMO_WORKERS = [
  {
    slug: 'ramesh',
    name: 'Ramesh Yadav',
    category: 'cooler-repair',
    headline: 'Desert coolers, water pumps and pads — same-day service',
    city: 'Indore, Vijay Nagar',
    lat: 22.7533,
    lng: 75.8937,
    rate: 350,
    availability: 'available',
    phone: '+91 98220 11001',
    bio: 'Fifteen years of cooler servicing. I carry spare pumps, pads and bushes, and I clean the tank as part of every visit.',
    verified: true,
  },
  {
    slug: 'imran',
    name: 'Imran Sheikh',
    category: 'ac-repair',
    headline: 'Split & window AC service, gas refill, installation',
    city: 'Indore, Palasia',
    lat: 22.7244,
    lng: 75.8832,
    rate: 600,
    availability: 'available',
    phone: '+91 98220 11002',
    bio: 'Certified AC technician. Jet service, gas top-up with leak test, PCB repair and new installation with a 3-month warranty.',
    verified: true,
  },
  {
    slug: 'sunita',
    name: 'Sunita Patel',
    category: 'tutor',
    headline: 'Home tuition for maths and science, classes 6-10',
    city: 'Indore, Sudama Nagar',
    lat: 22.6893,
    lng: 75.8324,
    rate: 300,
    availability: 'busy',
    phone: '+91 98220 11003',
    bio: 'M.Sc. Maths with eight years of tuition experience. Small batches at home, weekly tests and progress notes for parents.',
    verified: true,
  },
  {
    slug: 'mahesh',
    name: 'Mahesh Verma',
    category: 'electrician',
    headline: 'House wiring, MCB, inverter and light fitting',
    city: 'Indore, Rajwada',
    lat: 22.7172,
    lng: 75.8547,
    rate: 450,
    availability: 'available',
    phone: '+91 98220 11004',
    bio: 'Licensed electrician handling rewiring, earthing, inverter installation and emergency fault finding.',
    verified: true,
  },
  {
    slug: 'ganesh',
    name: 'Ganesh Sutar',
    category: 'carpenter',
    headline: 'Wardrobes, modular kitchens and furniture repair',
    city: 'Indore, Bhawarkuan',
    lat: 22.6889,
    lng: 75.8662,
    rate: 500,
    availability: 'available',
    phone: '+91 98220 11005',
    bio: 'Custom woodwork in ply and solid wood, plus repair of hinges, channels and polish touch-ups.',
    verified: true,
  },
  {
    slug: 'farida',
    name: 'Farida Khan',
    category: 'bed-maker',
    headline: 'Cots, sofa-cum-beds and mattress refilling',
    city: 'Indore, Khajrana',
    lat: 22.7306,
    lng: 75.9046,
    rate: 550,
    availability: 'away',
    phone: '+91 98220 11006',
    bio: 'Handmade beds and cots, mattress re-foaming and covering. I also repair broken joints and squeaky frames.',
    verified: true,
  },
  {
    slug: 'arjun',
    name: 'Arjun Mehta',
    category: 'laptop-repair',
    headline: 'Laptop screen, battery, keyboard and OS installs',
    city: 'Indore, Sapna Sangeeta',
    lat: 22.7008,
    lng: 75.8574,
    rate: 700,
    availability: 'available',
    phone: '+91 98220 11007',
    bio: 'Chip-level laptop repair for all major brands. Data recovery, SSD upgrades and OS installation.',
    verified: true,
  },
  {
    slug: 'kavita',
    name: 'Kavita Joshi',
    category: 'beautician',
    headline: 'At-home salon — haircut, facial, bridal makeup',
    city: 'Indore, Vijay Nagar',
    lat: 22.7511,
    lng: 75.8964,
    rate: 800,
    availability: 'available',
    phone: '+91 98220 11008',
    bio: 'Salon-quality service at your home with branded products. Bridal and party packages available on booking.',
    verified: true,
  },
  {
    slug: 'ravi',
    name: 'Ravi Chauhan',
    category: 'plumber',
    headline: 'Leaks, taps, geysers and bathroom fittings',
    city: 'Indore, Annapurna',
    lat: 22.7368,
    lng: 75.8292,
    rate: 400,
    availability: 'available',
    phone: '+91 98220 11009',
    bio: 'All kinds of plumbing work — concealed leaks, drainage blocks, bathroom re-fitting and geyser installation.',
    verified: true,
  },
  // --- awaiting admin review ---
  {
    slug: 'deepak',
    name: 'Deepak Solanki',
    category: 'fan-repair',
    headline: 'Ceiling fans, exhausts and motor rewinding',
    city: 'Indore, Malharganj',
    lat: 22.7119,
    lng: 75.8482,
    rate: 250,
    availability: 'available',
    phone: '+91 98220 11010',
    bio: 'Fan not turning, humming or wobbling? I repair regulators, replace bearings and rewind burnt-out motors.',
    verified: false,
  },
  {
    slug: 'neha',
    name: 'Neha Dubey',
    category: 'painter',
    headline: 'Interior painting, putty and texture finishes',
    city: 'Indore, Bicholi Mardana',
    lat: 22.7649,
    lng: 75.8728,
    rate: 450,
    availability: 'busy',
    phone: '+91 98220 11011',
    bio: 'Clean, masked painting with Asian Paints and Berger ranges. Putty, primer and two coats included in quotes.',
    verified: false,
  },
  {
    slug: 'sohail',
    name: 'Sohail Ansari',
    category: 'appliance-repair',
    headline: 'Washing machines, fridges and microwaves',
    city: 'Indore, Chandan Nagar',
    lat: 22.7426,
    lng: 75.8498,
    rate: 500,
    availability: 'available',
    phone: '+91 98220 11012',
    bio: 'Doorstep repair of front and top load washing machines, refrigerators and microwave ovens.',
    verified: false,
  },
]

const DEMO_CUSTOMERS = [
  { slug: 'priya', name: 'Priya Sharma' },
  { slug: 'vikram', name: 'Vikram Rao' },
]

async function upsertUser({ email, name, role, passwordHash }) {
  const users = collection('users')
  const existing = await users.findOne({ email })
  const now = new Date()
  if (existing) {
    await users.updateOne(
      { _id: existing._id },
      { $set: { name, role, emailVerified: true, passwordHash, updatedAt: now } },
    )
    return existing._id
  }
  const id = crypto.randomUUID()
  await users.insertOne({
    _id: id,
    email,
    name,
    role,
    passwordHash,
    emailVerified: true,
    picture: null,
    createdAt: now,
    updatedAt: now,
  })
  return id
}

export async function seedDemoData() {
  if (!config.canSeedDemoData) {
    throw new Error(
      `demo accounts are disabled for APP_ORIGIN=${config.appOrigin} (set ALLOW_DEMO_SEED=true to override)`,
    )
  }
  const workers = collection('workers')
  const passwordHash = hashPassword(DEMO_PASSWORD)
  const created = { admin: 0, customers: 0, workers: 0 }

  await upsertUser({
    email: config.adminEmail,
    name: 'HandyHands Admin',
    role: 'admin',
    passwordHash: hashPassword(config.adminPassword),
  })
  created.admin = 1

  const customerIds = {}
  for (const customer of DEMO_CUSTOMERS) {
    customerIds[customer.slug] = await upsertUser({
      email: `${customer.slug}@${DEMO_DOMAIN}`,
      name: customer.name,
      role: 'customer',
      passwordHash,
    })
    created.customers += 1
  }

  const workerIds = {}
  for (const worker of DEMO_WORKERS) {
    const sub = await upsertUser({
      email: `${worker.slug}@${DEMO_DOMAIN}`,
      name: worker.name,
      role: 'worker',
      passwordHash,
    })
    const now = new Date()
    const existing = await workers.findOne({ sub })
    const doc = {
      sub,
      displayName: worker.name,
      category: worker.category,
      headline: worker.headline,
      bio: worker.bio,
      phone: worker.phone,
      city: worker.city,
      lat: worker.lat,
      lng: worker.lng,
      hourlyRate: worker.rate,
      currency: 'INR',
      availability: worker.availability,
      isActive: true,
      verificationStatus: worker.verified ? 'verified' : 'pending',
      verificationNote: null,
      reviewedBy: worker.verified ? 'seed' : null,
      reviewedAt: worker.verified ? now : null,
      updatedAt: now,
    }
    if (existing) {
      await workers.updateOne({ _id: existing._id }, { $set: doc })
      workerIds[worker.slug] = existing._id
    } else {
      const id = crypto.randomUUID()
      await workers.insertOne({ _id: id, createdAt: now, ...doc })
      workerIds[worker.slug] = id
      created.workers += 1
    }
  }

  await seedDemoChat({ customerSub: customerIds.priya, workerId: workerIds.ramesh, workerSub: null })
  return created
}

/** One conversation with a couple of messages, so the monitor has content. */
async function seedDemoChat({ customerSub, workerId }) {
  if (!customerSub || !workerId) return
  const conversations = collection('conversations')
  const worker = await collection('workers').findOne({ _id: workerId })
  if (!worker) return
  const existing = await conversations.findOne({ customerSub, workerId })
  if (existing) return

  const now = new Date()
  const conversationId = crypto.randomUUID()
  await conversations.insertOne({
    _id: conversationId,
    customerSub,
    workerId,
    workerSub: worker.sub,
    subject: 'Cooler Repair',
    createdAt: now,
    lastMessageAt: now,
  })
  const messages = collection('messages')
  await messages.insertMany([
    {
      _id: crypto.randomUUID(),
      conversationId,
      senderSub: customerSub,
      body: 'Hi Ramesh, my cooler is leaking from the bottom. Can you come today?',
      imageKey: null,
      createdAt: now,
    },
    {
      _id: crypto.randomUUID(),
      conversationId,
      senderSub: worker.sub,
      body: 'Yes, I can be there by 5pm. Please keep the water connection free.',
      imageKey: null,
      createdAt: new Date(now.getTime() + 60_000),
    },
  ])
}

export async function clearDemoData() {
  const emails = [
    config.adminEmail,
    ...DEMO_CUSTOMERS.map((c) => `${c.slug}@${DEMO_DOMAIN}`),
    ...DEMO_WORKERS.map((w) => `${w.slug}@${DEMO_DOMAIN}`),
  ]
  const users = collection('users')
  const subs = (await users.find({ email: { $in: emails } }).toArray()).map((u) => u._id)

  const workers = await collection('workers').find({ sub: { $in: subs } }).toArray()
  const workerIds = workers.map((w) => w._id)
  const conversations = collection('conversations')
  const conversationIds = (
    await conversations
      .find({ $or: [{ workerId: { $in: workerIds } }, { customerSub: { $in: subs } }] })
      .toArray()
  ).map((c) => c._id)

  await collection('messages').deleteMany({ conversationId: { $in: conversationIds } })
  await conversations.deleteMany({ _id: { $in: conversationIds } })
  await collection('uploads').deleteMany({ ownerSub: { $in: subs } })
  await collection('sessions').deleteMany({ userSub: { $in: subs } })
  await collection('otps').deleteMany({ email: { $in: emails } })
  await collection('workers').deleteMany({ _id: { $in: workerIds } })
  await users.deleteMany({ _id: { $in: subs } })
  return subs.length
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isMain) {
  await connectDb()
  if (process.argv.includes('--clear')) {
    console.log(`removed ${await clearDemoData()} demo accounts and their data`)
  } else if (!config.canSeedDemoData) {
    console.error(
      `refusing to seed demo data: APP_ENV=${config.appEnv} with APP_ORIGIN=${config.appOrigin}.\n` +
        'Demo accounts share a known password, so seeding is limited to local origins.\n' +
        'Set ALLOW_DEMO_SEED=true if you really want them in this database.',
    )
    process.exitCode = 1
  } else {
    const created = await seedDemoData()
    console.log(
      `seeded demo data into MongoDB database "${config.mongoDb}" ` +
        `(admin ${created.admin}, customers ${created.customers}, new workers ${created.workers})`,
    )
    console.log('')
    console.log('Sign in with any of these (password shown):')
    console.log(`  admin     ${config.adminEmail} / ${config.adminPassword}`)
    console.log(`  customer  priya@${DEMO_DOMAIN} / ${DEMO_PASSWORD}`)
    console.log(`  worker    ramesh@${DEMO_DOMAIN} / ${DEMO_PASSWORD}`)
    console.log('  3 seeded workers are PENDING review at /admin/workers.')
  }
  await closeDb()
}

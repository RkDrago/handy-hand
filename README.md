# HandyHands

A neighbourhood services marketplace. Workers list themselves by trade — AC and
cooler repair, electricians, carpenters, bed makers, laptop repair, plumbers,
painters and more — and customers search for them by trade or by **who is
nearby**, then chat and swap photos without leaving the platform.

Accounts are ordinary **email + password** accounts: every customer and worker
confirms a 6-digit code by email before they can sign in. Worker listings are
**reviewed by an admin** before they appear in the directory, and there is a
built-in admin console (at `/admin`) for that review queue plus day-to-day
monitoring.

```
handyhands/
├── backend/     Express API + MongoDB                        (port 4000)
└── frontend/    Next.js App Router — site + /admin console   (port 3000)
```

Those are the only two folders. Each app is a self-contained npm project with its
own `node_modules`, lockfile and scripts; nothing at the top level is shared, so
there is no workspace or root install to maintain.

Each browser app only ever talks to its own Next.js origin: `/api/*` is proxied
to Express by a Next.js rewrite, so the session cookie stays first-party — no
CORS, no `SameSite=None`, and the same setup works deployed as well as locally.

---

## What it does

**For customers**
- Search by trade, by free text ("ceiling fan not working"), or both.
- Tap **📍 Use my location** to see only workers within 2–100 km, sorted by
  distance.
- Open a listing, read the rate and bio, and start a chat with a first message.
- Send photos of the problem and receive photos back; a lightbox opens images
  full size.

**For workers**
- Sign up as a worker, verify the email, then publish a listing: trade,
  one-line pitch, city, hourly rate, availability, bio and an optional pinned
  location.
- While the listing is `pending` it is invisible to the public — the worker sees
  the review state (and any note an admin left) on their own listing page.
- Once verified, appear in nearby searches and get messages in the same UI.
- Contact number is **never** on the public listing — it is shown only to a
  customer already in a chat with that worker.
- Hide the listing at any time without losing chat history.

**For admins** (same app, at `/admin`)
- Dashboard counters: users, unverified emails, pending/verified/rejected
  listings, conversations, messages, live sessions.
- **Verification queue** — read a worker's full profile and approve, reject with
  a note, or send it back to pending.
- Users list with role and worker status, searchable.
- Every conversation on the platform with the complete transcript, including
  images, so support can see exactly what was said.

24 trades ship in the catalogue, including AC repair, cooler repair, fan
repair, electrician, plumber, carpenter/woodcraft, bed maker, laptop & computer,
mobile repair, appliance repair, painter, welder, mason, tailor, locksmith,
deep cleaning, pest control, gardener, CCTV, vehicle mechanic, tutor,
beautician, cook and packers & movers.

---

## Requirements

- **Node.js 22.9+**.
- **A running MongoDB** at `MONGODB_URI` (default `mongodb://127.0.0.1:27017`,
  database `handyhands`). Local install, Docker or Atlas all work.
- Optional: a **Resend** API key for real verification emails. Without one the
  code is printed to the API console in development, so the whole signup flow
  still works out of the box.

## Quick start

```bash
# 1. start MongoDB (any of these)
docker run -d -p 27017:27017 --name handyhands-mongo mongo:7
#   or the mongod service installed on your machine

# 2. install, configure and seed
npm --prefix backend install
npm --prefix frontend install
cp backend/.env.example backend/.env       # defaults work locally as-is (demo mode)
npm --prefix backend run db:seed           # optional — demo mode seeds on boot

# 3. run both apps — one terminal each
cd backend && npm run dev                  # API  :4000
cd frontend && npm run dev                 # site :3000 (admin at /admin)
```

Open <http://localhost:3000> for the site and <http://localhost:3000/admin> for
the admin console.

Seeded accounts (created by demo mode — see
[Demo or production](#demo-or-production-app_env)):

| Who | Email | Password |
| --- | --- | --- |
| Admin | `admin@handyhands.local` | `admin12345` |
| Customer | `priya@demo.handyhands.local` | `handyhands123` |
| Worker | `ramesh@demo.handyhands.local` | `handyhands123` |

Nine seeded listings are already verified; **three are pending** so the review
queue has something to approve. Demo mode seeds these on boot, so a fresh clone
needs no extra step. `npm run db:clear` (from `backend/`) removes the demo
accounts and everything they own; `npm run db:seed` re-creates them.

## Signing up (email + OTP)

1. **Create account** (`/signup`) — name, email, password (8+ characters) and
   *I need a worker* or *I am a worker*.
2. The API stores the account as **unverified** and emails a 6-digit code
   (10-minute TTL, 5 attempts, 45-second resend cooldown). Codes are stored
   hashed, so a database leak cannot be replayed.
3. **`/verify?email=…`** — enter the code. The correct code marks the address
   verified **and signs the user in** in one step. The page has a *Resend code*
   action and, in development, shows the code inline (see `EXPOSE_OTP`).
4. A **worker** then lands on `/become-a-worker` to publish their listing.
   `PUT /api/me/worker` puts a new listing — and any edit to one that is not
   approved yet — into `pending`, so nothing self-publishes; an admin approves it
   from the console. (Publishing also promotes a `customer` account to
   `worker`, so someone who signed up to hire can start offering services.)

Unverified accounts cannot use the platform at all: `POST /api/auth/login`
answers `403 { needsVerification: true }` and sends a fresh code, and protected
routes refuse them with `403`. The signup page links straight to `/verify`, so
this is a supported path rather than a dead end.

### Sending real email

Set a Resend key to deliver codes instead of logging them
([get an API key](https://resend.com/api-keys), then verify your sending domain
or test with their onboarding address):

```bash
# backend/.env
RESEND_API_KEY=re_xxxxxxxx
MAIL_FROM=HandyHands <no-reply@yourdomain.com>
```

`GET /health` reports `"email":"resend"` once a key is present — and
`"email":"console"` when codes are only being printed.

**`EXPOSE_OTP`** (default: on in development while Resend is unset) adds a
`devCode` field to the register/resend responses so tests and the browser
walkthrough can finish signup without a provider. It is never on in production
unless you force it.

## Worker verification

```
worker publishes listing ──▶ pending ──▶ admin approves ──▶ verified  (public)
                                  └────▶ admin rejects  ──▶ rejected  (hidden,
                                                            note shown to worker)
```

- Only `verified` + active listings appear in `/api/workers` search or their
  detail page. A pending or rejected listing returns `404` to the public, so
  nothing leaks before review.
- The owner always sees their own listing, with the current state and the
  admin's note.
- Editing an already-verified listing keeps it verified, so small fixes (rate,
  availability, phone) do not knock a worker out of the directory. Editing a
  pending or rejected one clears the old note and sends it back to the queue.
- Admins can move a verified listing back to `pending` at any time.

## Demo or production (`APP_ENV`)

One switch picks the dataset the API serves:

| `APP_ENV` | Database (default) | Signup codes | Demo accounts |
| --- | --- | --- | --- |
| `demo` (default) | `handyhands_demo` | returned as `devCode` | seeded on boot |
| `production` | `handyhands` | emailed via Resend | never seeded |

`APP_ENV` defaults to `production` when `NODE_ENV=production`, otherwise `demo`.
Demo mode is self-contained: the two dev servers alone give you searchable
workers, an admin review queue and a chat, with no email provider. Seeding is refused when
`APP_ORIGIN` is not a local origin — the demo accounts share a known password —
unless you set `ALLOW_DEMO_SEED=true`; `SEED_DEMO_DATA=false` turns the boot seed
off. `GET /health` reports the active mode as `"env": "demo"` or `"production"`.

## Environment

**`backend/.env`** — see [`backend/.env.example`](backend/.env.example):

| Variable | Default | Notes |
| --- | --- | --- |
| `APP_ENV` | `demo` (or `production` when `NODE_ENV=production`) | Dataset switch — see above. |
| `SEED_DEMO_DATA` | on in demo mode | Seed the demo accounts on boot. |
| `ALLOW_DEMO_SEED` | `false` | Allow demo seeding for a non-local origin. |
| `APP_ORIGIN` | `http://localhost:3000` | Public site origin; also serves `/admin`. Allowed by the same-origin (CSRF) check. |
| `ADMIN_ORIGIN` | `APP_ORIGIN` | Set it only if the console is hosted separately. |
| `PORT` | `4000` | API port. A non-positive value falls back to 4000. |
| `MONGODB_URI` | `mongodb://127.0.0.1:27017` | |
| `MONGODB_DB` | `handyhands_demo` (demo) / `handyhands` (production) | An explicit value wins in both modes. |
| `OTP_TTL_MINUTES` | `10` | |
| `OTP_MAX_ATTEMPTS` | `5` | Wrong codes before the code is burned. |
| `OTP_RESEND_COOLDOWN_SECONDS` | `45` | |
| `EXPOSE_OTP` | on in demo mode | Include `devCode` in API responses. |
| `RESEND_API_KEY` | — | The only secret in the project. |
| `MAIL_FROM` | `HandyHands <onboarding@resend.dev>` | |
| `SESSION_TTL_DAYS` | `30` | Session cookie lifetime. |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | `admin@handyhands.local` / `admin12345` | Used by `db:seed` only. |
| `UPLOADS_DIR` | `backend/data/uploads` | Chat images. |
| `MAX_UPLOAD_BYTES` | `5242880` | Per-image limit (5 MB). |

**`frontend/`** — an optional copy of its `.env.example`: `API_URL` (default
`http://localhost:4000`) sets the rewrite target when the API runs elsewhere.

## API

Read endpoints are public so anyone can browse before signing in. Everything
that touches a person's data requires a verified session, and every write is
same-origin-checked.

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/health` | — | Liveness, MongoDB and email status |
| `GET` | `/api/categories` | — | The 24-trade catalogue |
| `GET` | `/api/workers` | — | Search verified listings: `?q=` `?category=` `?lat=&lng=&radius=` `?limit=` |
| `GET` | `/api/workers/:id` | optional | Listing detail; adds `isMe` / `conversationId` / review state when signed in |
| `POST` | `/api/auth/register` | — | Create or refresh an unverified account, email a code |
| `POST` | `/api/auth/resend-otp` | — | New code (rate-limited) |
| `POST` | `/api/auth/verify-otp` | — | Confirm the code → verified + signed in |
| `POST` | `/api/auth/login` | — | Email + password |
| `POST` | `/api/auth/logout` | ✔ | Revoke this session |
| `GET` | `/api/auth/session` | optional | Who is signed in |
| `GET` | `/api/me` | ✔ | Signed-in user + own worker profile |
| `PUT` | `/api/me/worker` | ✔ | Create/update your listing (→ `pending`) |
| `DELETE` | `/api/me/worker` | ✔ | Hide your listing |
| `POST` | `/api/conversations` | ✔ | Start (or reopen) a chat, optional first message |
| `GET` | `/api/conversations` | ✔ | Chats where you are either side |
| `GET` | `/api/conversations/:id` | ✔ | Conversation + counterpart |
| `GET` | `/api/conversations/:id/messages` | ✔ | Thread, oldest first (`?after=<ISO>` for polling) |
| `POST` | `/api/conversations/:id/messages` | ✔ | Send text, an image, or both |
| `POST` | `/api/uploads` | ✔ | Raw image body → returns a key |
| `GET` | `/api/images/:key` | ✔ | The image, if you uploaded it, share the chat, or are an admin |
| `GET` | `/api/admin/stats` | admin | Dashboard counters + pending queue |
| `GET` | `/api/admin/users` | admin | Users, `?q=` `?role=` |
| `GET` | `/api/admin/workers` | admin | Review queue, `?status=pending\|verified\|rejected\|all` |
| `POST` | `/api/admin/workers/:id/review` | admin | `{ decision, note? }` |
| `GET` | `/api/admin/conversations` | admin | Every chat, newest activity first |
| `GET` | `/api/admin/conversations/:id` | admin | Full transcript for one chat |

Search notes: `radius` is capped at 500 km; when `lat`/`lng` are supplied only
workers with a pinned location inside the radius are returned (the response
reports how many were skipped for having no location). Free text also matches
trade keywords, so "pankha" finds Fan Repair.

## Data model

MongoDB, indexes created on boot by `ensureIndexes()`.

- `users` — `_id` (uuid), `email` (unique), `name`, `role`
  (`customer`/`worker`/`admin`), `passwordHash`, `emailVerified`.
- `workers` — one listing per account: trade, headline, bio, city, lat/lng,
  hourly rate, availability, `isActive`, `verificationStatus`
  (`pending`/`verified`/`rejected`), `verificationNote`, `reviewedBy/At`.
- `conversations` — `customerSub` ↔ `workerId`/`workerSub`, `subject`,
  `lastMessageAt`, unique per pair.
- `messages` — text and/or `imageKey`, `senderSub`, ISO `createdAt`.
- `uploads` — every stored image, its owner and the conversation it was sent to.
- `sessions` — opaque token, `userSub`, `expiresAt` (TTL index — MongoDB expires
  them automatically).
- `otps` — hashed signup code, `attempts`, `consumedAt`, `expiresAt` (TTL index).

Scripts:

```bash
cd backend
npm run db:seed                 # demo admin, customers, workers and one chat
npm run db:clear                # delete the demo accounts and everything they own
npm run db:clean-test           # delete throwaway @example.com test accounts
```

The scripts are idempotent: seeding twice updates rather than duplicates, and
clearing a database that was never seeded is a no-op.

## Security model

- Passwords are scrypt-hashed with a per-user salt; sessions are random opaque
  tokens in an `HttpOnly`, `SameSite=Lax`, `Secure`-in-production cookie.
- Identity is always the session's user id. An id is never accepted from the
  body or the URL to decide whose data is touched.
- `POST`/`PUT`/`PATCH`/`DELETE` pass `requireSameOrigin`, which accepts only the
  site origin, the admin origin and the API's own origin — anything else gets
  `403`.
- Signup codes are stored as salted hashes, are single-use, expire, and stop
  working after 5 wrong attempts.
- Admin data sits behind `requireAdmin`; a signed-in non-admin gets `403`.
- Conversation access is checked on every read and write — a non-participant or
  stranger gets `404`, never a hint that the conversation exists. Admins are the
  only exception, and only through the `/api/admin/*` monitor routes.
- An uploaded image is visible to its uploader, to participants of the
  conversation it was sent to, and to an admin monitoring that chat; it cannot
  be attached by anyone else or re-sent.
- A worker's phone number appears on their listing only for its owner, and in a
  chat only for the customer.
- Personalized API responses are `Cache-Control: private, no-store`.

## Tests and checks

```bash
cd backend && npm test                # 36 API tests (node:test) — needs MongoDB, no email key
cd frontend && npm run build          # production build
bash backend/scripts/verify-e2e.sh    # full browser-path check against running dev servers
```

Run the production builds while `next dev` is **stopped**: the dev server and
`next build` share the `.next` directory, so building underneath a running dev
server leaves it serving chunks that no longer exist (a `Runtime Error: Cannot
find module './NNN.js'` on the next page load). If that happens, delete `.next`
and restart the dev server.

The unit tests cover the public/private boundary, cross-origin rejection,
signup → OTP → session, OTP replay and expiry, unverified-account blocking,
profile validation, worker verification gating, nearby-distance ordering and
radius limits, keyword matching, conversation reuse, per-participant visibility,
message ownership flags, incremental polling, admin-only routes, and image
ownership rules.

`backend/scripts/verify-e2e.sh` drives the **real HTTP interface of the Next.js app**
(same rewrites and cookies the browser uses) through health, public catalogue,
customer signup with a live OTP, cross-origin rejection, worker signup → pending
→ admin reject with a note → admin approve → public listing, chat in both
directions stored in MongoDB, outsider access being refused, admin monitoring of
that same transcript, and sign-out. It prints `PASS`/`FAIL` per step, exits
non-zero on any failure, and removes the accounts it created
(`npm run db:clean-test` in `backend/`) so repeated runs leave the demo database untouched.

## Admin console

The console lives in the same Next.js app at `/admin`, so it shares the session
cookie with the site. Sign in at <http://localhost:3000/admin/login> with an
`admin` account; any other account is bounced back to the login screen, and the
API refuses admin data regardless.

Pages: **Dashboard** (`/admin`), **Review queue** (`/admin/workers`), **Users** (`/admin/users`),
**Conversations** (`/admin/conversations`, with per-chat transcripts). Counters
refresh
every 15 seconds.

## Deploying

Two pieces, deployed separately:

1. **MongoDB** — a managed cluster (Atlas or similar). Set `MONGODB_URI` (and
   `MONGODB_DB`) for the API.
2. **Backend** on any Node 22 host (Render, Railway, Fly, a VPS): set
   `APP_ENV=production`, `APP_ORIGIN=https://<site-domain>`, `MONGODB_URI`,
   `RESEND_API_KEY`, and point `UPLOADS_DIR` at a persistent disk. Production
   never seeds: create the first admin by inserting a `users` document with
   `role: "admin"`, or seed once with `ALLOW_DEMO_SEED=true` and then remove the
   demo accounts with `npm run db:clear` in `backend/`.
3. **Frontend** (the site and `/admin`) on Vercel or similar. Set
   `API_URL=https://<api-domain>` so the rewrites proxy correctly.

Cookies are `Secure` whenever `APP_ORIGIN` is an `https://` origin, so a deployed
site must be served over HTTPS. Note that a static-asset-only host cannot run
this backend: it needs a real Node process for uploads and the API.

## Known limitations

- Chat updates by polling every 4 s (no WebSocket), and there are no read
  receipts or typing indicators.
- No password reset flow yet — a locked-out user must be reset by an admin.
- No booking calendar, payments, or reviews yet.
- Blocking/reporting and chat image deletion are not implemented.

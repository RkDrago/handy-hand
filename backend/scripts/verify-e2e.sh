#!/usr/bin/env bash
# End-to-end check of the HandyHands flow against running dev servers.
#
#   cd backend && npm run dev       # API :4000
#   cd frontend && npm run dev      # site :3000 (admin console at /admin)
#   bash backend/scripts/verify-e2e.sh
#
# Everything goes through THE NEXT.JS origin so it exercises the
# same rewrite + cookie path the browser uses. Prints PASS/FAIL per step and
# exits non-zero if anything failed.
set -uo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"

WEB=http://localhost:3000
ADMIN=$WEB  # the admin console is part of the site app
TMP=$(mktemp -d)
CUSTOMER_JAR="$TMP/customer.jar"
ADMIN_JAR="$TMP/admin.jar"
FAILURES=0
STAMP=$(date +%s)
CUSTOMER_EMAIL="e2e.customer.$STAMP@example.com"
WORKER_EMAIL="e2e.worker.$STAMP@example.com"

pass() { printf '  \033[32mPASS\033[0m %s\n' "$1"; }
fail() { printf '  \033[31mFAIL\033[0m %s\n' "$1"; FAILURES=$((FAILURES + 1)); }

check() { # check <description> <actual> <expected>
  if [ "$2" = "$3" ]; then pass "$1 ($2)"; else fail "$1 — expected $3, got $2"; fi
}

# json <body> — extract from stdin using node (no jq dependency).
json() { node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{try{const j=JSON.parse(s);const v=process.argv[1].split('.').reduce((a,k)=>a==null?a:a[k],j);process.stdout.write(v==null?'':String(v))}catch{process.stdout.write('')}})" "$1"; }

request() { # request <method> <url> <origin> <jar> [json-body] -> "STATUS\nBODY"
  local method=$1 url=$2 origin=$3 jar=$4 body=${5:-}
  if [ -n "$body" ]; then
    curl -sS -X "$method" "$url" -H "Origin: $origin" -H 'Content-Type: application/json' \
      -b "$jar" -c "$jar" -d "$body" -w '\n%{http_code}'
  else
    curl -sS -X "$method" "$url" -H "Origin: $origin" \
      -b "$jar" -c "$jar" -w '\n%{http_code}'
  fi
}

status_of() { echo "${1##*$'\n'}"; }
body_of() { echo "${1%$'\n'*}"; }

echo
echo "== health =="
RES=$(curl -sS "$WEB/api/../health" -w '\n%{http_code}' || true)
BODY=$(curl -sS http://localhost:4000/health)
check "API health" "$(echo "$BODY" | json ok)" "true"

echo
echo "== public catalogue =="
RES=$(request GET "$WEB/api/categories" "$WEB" "$TMP/none.jar")
check "categories reachable through the site proxy" "$(status_of "$RES")" "200"

echo
echo "== customer signup with OTP =="
RES=$(request POST "$WEB/api/auth/register" "$WEB" "$CUSTOMER_JAR" \
  "{\"name\":\"E2E Customer\",\"email\":\"$CUSTOMER_EMAIL\",\"password\":\"e2etestpass\",\"role\":\"customer\"}")
check "register returns 201" "$(status_of "$RES")" "201"
CODE=$(body_of "$RES" | json devCode)
[ -n "$CODE" ] && pass "development OTP returned ($CODE)" || fail "no devCode (set EXPOSE_OTP or check logs)"

RES=$(request POST "$WEB/api/auth/verify-otp" "$WEB" "$CUSTOMER_JAR" "{\"email\":\"$CUSTOMER_EMAIL\",\"code\":\"$CODE\"}")
check "wrong-flow: verify with the emailed code returns 200" "$(status_of "$RES")" "200"
check "session reports the new customer" "$(curl -sS "$WEB/api/auth/session" -b "$CUSTOMER_JAR" | json user.email)" "$CUSTOMER_EMAIL"

RES=$(request POST "$WEB/api/auth/verify-otp" "$WEB" "$TMP/replay.jar" "{\"email\":\"$CUSTOMER_EMAIL\",\"code\":\"$CODE\"}")
check "a used code cannot be replayed" "$(status_of "$RES")" "400"

echo
echo "== unverified accounts are blocked =="
UNVERIFIED_EMAIL="e2e.unverified.$STAMP@example.com"
RES=$(request POST "$WEB/api/auth/register" "$WEB" "$TMP/unverified.jar" \
  "{\"name\":\"Unverified User\",\"email\":\"$UNVERIFIED_EMAIL\",\"password\":\"e2etestpass\"}")
check "register an unverified account" "$(status_of "$RES")" "201"
RES=$(request POST "$WEB/api/auth/login" "$WEB" "$TMP/unverified.jar" \
  "{\"email\":\"$UNVERIFIED_EMAIL\",\"password\":\"e2etestpass\"}")
check "login is refused until the code is confirmed" "$(status_of "$RES")" "403"
check "the API asks for verification" "$(body_of "$RES" | json needsVerification)" "true"
RES=$(request GET "$WEB/api/me" "$WEB" "$TMP/unverified.jar")
check "an unverified account never gets a session" "$(status_of "$RES")" "401"

echo
echo "== cross-origin writes are rejected =="
RES=$(request POST "$WEB/api/auth/login" "http://evil.example" "$TMP/evil.jar" \
  "{\"email\":\"$CUSTOMER_EMAIL\",\"password\":\"e2etestpass\"}")
check "foreign origin gets 403" "$(status_of "$RES")" "403"

echo
echo "== worker signup + listing =="
RES=$(request POST "$WEB/api/auth/register" "$WEB" "$TMP/worker.jar" \
  "{\"name\":\"E2E Worker\",\"email\":\"$WORKER_EMAIL\",\"password\":\"e2etestpass\",\"role\":\"worker\"}")
check "worker register returns 201" "$(status_of "$RES")" "201"
WCODE=$(body_of "$RES" | json devCode)
RES=$(request POST "$WEB/api/auth/verify-otp" "$WEB" "$TMP/worker.jar" "{\"email\":\"$WORKER_EMAIL\",\"code\":\"$WCODE\"}")
check "worker email verified" "$(status_of "$RES")" "200"

RES=$(request PUT "$WEB/api/me/worker" "$WEB" "$TMP/worker.jar" \
  "{\"displayName\":\"E2E Worker\",\"category\":\"ac-repair\",\"headline\":\"E2E-$STAMP AC service\",\"bio\":\"Created by the verification script.\",\"city\":\"Indore, Test Nagar\",\"lat\":22.75,\"lng\":75.89,\"hourlyRate\":499,\"availability\":\"available\",\"phone\":\"+91 90000 00000\"}")
check "listing created" "$(status_of "$RES")" "200"
check "new listing is pending review" "$(body_of "$RES" | json profile.verificationStatus)" "pending"
WORKER_ID=$(body_of "$RES" | json profile.id)

# The stamp makes this run's listing the only match, even if this script ran before.
RES=$(request GET "$WEB/api/workers?q=$STAMP" "$WEB" "$TMP/none.jar")
check "pending listing is hidden from search" "$(body_of "$RES" | json total)" "0"

RES=$(request GET "$WEB/api/workers/$WORKER_ID" "$WEB" "$TMP/none.jar")
check "pending listing detail is 404 for the public" "$(status_of "$RES")" "404"

echo
echo "== admin sign-in and review =="
RES=$(request POST "$ADMIN/api/auth/login" "$ADMIN" "$ADMIN_JAR" '{"email":"admin@handyhands.local","password":"admin12345"}')
check "admin signs in through the admin app" "$(status_of "$RES")" "200"
check "role is admin" "$(body_of "$RES" | json user.role)" "admin"

RES=$(request GET "$ADMIN/api/admin/stats" "$ADMIN" "$ADMIN_JAR")
check "stats reachable" "$(status_of "$RES")" "200"
check "stats show the pending listing" \
  "$(body_of "$RES" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const j=JSON.parse(s);process.stdout.write(j.pendingQueue.some(w=>w.id==='$WORKER_ID')?'yes':'no')})")" "yes"

RES=$(request GET "$ADMIN/api/admin/workers?status=pending" "$ADMIN" "$ADMIN_JAR")
check "review queue lists it" "$(status_of "$RES")" "200"

RES=$(request POST "$ADMIN/api/admin/workers/$WORKER_ID/review" "$ADMIN" "$ADMIN_JAR" '{"decision":"rejected","note":"Please add a photo of your ID."}')
check "admin can reject with a note" "$(body_of "$RES" | json worker.verificationStatus)" "rejected"

RES=$(request GET "$WEB/api/me" "$WEB" "$TMP/worker.jar")
check "worker sees the rejection note" "$(body_of "$RES" | json profile.verificationNote)" "Please add a photo of your ID."

RES=$(request POST "$ADMIN/api/admin/workers/$WORKER_ID/review" "$ADMIN" "$ADMIN_JAR" '{"decision":"verified"}')
check "admin verifies the worker" "$(body_of "$RES" | json worker.verificationStatus)" "verified"

RES=$(request GET "$WEB/api/workers?q=$STAMP" "$WEB" "$TMP/none.jar")
check "verified listing is now public" "$(body_of "$RES" | json total)" "1"
check "listing is flagged verified" "$(body_of "$RES" | json workers.0.verified)" "true"

RES=$(request GET "$WEB/api/workers/$WORKER_ID" "$WEB" "$TMP/none.jar")
check "listing detail is public" "$(status_of "$RES")" "200"

echo
echo "== a non-admin cannot read admin data =="
RES=$(request GET "$WEB/api/admin/stats" "$WEB" "$CUSTOMER_JAR")
check "customer gets 403 from /api/admin/stats" "$(status_of "$RES")" "403"

echo
echo "== chatting, stored in MongoDB =="
RES=$(request POST "$WEB/api/conversations" "$WEB" "$CUSTOMER_JAR" \
  "{\"workerId\":\"$WORKER_ID\",\"subject\":\"AC not cooling\",\"message\":\"Hi, my AC is not cooling at all.\"}")
check "conversation started" "$(status_of "$RES")" "201"
CONV=$(body_of "$RES" | json conversation.id)
check "first message stored" "$(body_of "$RES" | json conversation.lastMessage.body)" "Hi, my AC is not cooling at all."

RES=$(request POST "$WEB/api/conversations/$CONV/messages" "$WEB" "$TMP/worker.jar" '{"body":"I can come by this evening."}')
check "worker replies" "$(status_of "$RES")" "201"
check "reply is marked as the worker's own" "$(body_of "$RES" | json message.mine)" "true"

RES=$(request GET "$WEB/api/conversations/$CONV/messages" "$WEB" "$CUSTOMER_JAR")
check "customer sees both messages" "$(body_of "$RES" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>process.stdout.write(String(JSON.parse(s).messages.length)))")" "2"

RES=$(request GET "$WEB/api/conversations" "$WEB" "$CUSTOMER_JAR")
check "conversation appears in the customer's list" "$(body_of "$RES" | json conversations.0.counterpart.name)" "E2E Worker"

# A second, fully verified customer who is not part of this chat.
OUTSIDER_EMAIL="e2e.outsider.$STAMP@example.com"
RES=$(request POST "$WEB/api/auth/register" "$WEB" "$TMP/other.jar" \
  "{\"name\":\"Nosy Neighbour\",\"email\":\"$OUTSIDER_EMAIL\",\"password\":\"e2etestpass\"}")
OCODE=$(body_of "$RES" | json devCode)
request POST "$WEB/api/auth/verify-otp" "$WEB" "$TMP/other.jar" "{\"email\":\"$OUTSIDER_EMAIL\",\"code\":\"$OCODE\"}" > /dev/null
RES=$(request GET "$WEB/api/conversations/$CONV" "$WEB" "$TMP/other.jar")
check "a signed-in outsider cannot read the thread" "$(status_of "$RES")" "404"
RES=$(request GET "$WEB/api/conversations/$CONV/messages" "$WEB" "$TMP/other.jar")
check "a signed-in outsider cannot read its messages" "$(status_of "$RES")" "404"

echo
echo "== admin monitors the chat =="
RES=$(request GET "$ADMIN/api/admin/conversations" "$ADMIN" "$ADMIN_JAR")
check "conversations list reachable" "$(status_of "$RES")" "200"
check "the new chat is listed" \
  "$(body_of "$RES" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const j=JSON.parse(s);process.stdout.write(j.conversations.some(c=>c.id==='$CONV')?'yes':'no')})")" "yes"

RES=$(request GET "$ADMIN/api/admin/conversations/$CONV" "$ADMIN" "$ADMIN_JAR")
check "transcript loads" "$(status_of "$RES")" "200"
check "transcript has both messages" "$(body_of "$RES" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>process.stdout.write(String(JSON.parse(s).messages.length)))")" "2"
check "senders are distinguishable" \
  "$(body_of "$RES" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const j=JSON.parse(s);const subs=new Set(j.messages.map(m=>m.senderSub));process.stdout.write(String(subs.size))})")" "2"

RES=$(request GET "$ADMIN/api/admin/users?q=e2e.customer.$STAMP" "$ADMIN" "$ADMIN_JAR")
check "admin can search users" "$(body_of "$RES" | json users.0.emailVerified)" "true"

echo
echo "== cleanup =="
RES=$(request POST "$WEB/api/auth/logout" "$WEB" "$CUSTOMER_JAR")
check "logout succeeds" "$(status_of "$RES")" "200"
check "session is gone" "$(curl -sS "$WEB/api/auth/session" -b "$CUSTOMER_JAR" | json user)" ""

# Every account this script made uses an @example.com address. Remove them (and
# their listings, chats and messages) so repeated runs do not fill the demo
# directory or the admin review queue.
echo
echo "== removing the accounts this run created =="
CLEANED=$(npm --prefix "$ROOT" run db:clean-test 2>&1 | tail -1)
if echo "$CLEANED" | grep -q '^removed '; then
  pass "$CLEANED"
else
  fail "test-data cleanup did not run: $CLEANED"
fi
RES=$(request GET "$WEB/api/workers?q=$STAMP" "$WEB" "$TMP/none.jar")
check "this run's listing is gone again" "$(body_of "$RES" | json total)" "0"

rm -rf "$TMP"

echo
if [ "$FAILURES" -eq 0 ]; then
  printf '\033[32mAll end-to-end checks passed.\033[0m\n'
else
  printf '\033[31m%s check(s) failed.\033[0m\n' "$FAILURES"
fi
exit "$FAILURES"

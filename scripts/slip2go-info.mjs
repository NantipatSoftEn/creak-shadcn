// Test call: Slip2Go GET /api/account/info, from your own computer.
// Reads SLIP2GO_API_URL and SLIP2GO_SECRET_KEY from .env (VITE_-prefixed names work too).
// Run: pnpm slip2go:info   (or: node scripts/slip2go-info.mjs)
import { existsSync, readFileSync } from 'node:fs'

function loadEnv(file) {
  if (!existsSync(file)) return
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([\w.]+)\s*=\s*(.*?)\s*$/)
    if (!m || line.trim().startsWith('#')) continue
    const value = m[2].replace(/^(['"])(.*)\1$/, '$2')
    if (process.env[m[1]] === undefined) process.env[m[1]] = value
  }
}
loadEnv('.env')
loadEnv('supabase/functions/.env')

const pick = (name) => process.env[name] || process.env[`VITE_${name}`] || ''
const apiUrl =
  pick('SLIP2GO_API_URL').replace(/\/+$/, '') || 'https://connect.slip2go.com'
const key = pick('SLIP2GO_SECRET_KEY')
if (!key) {
  console.error('ไม่พบ SLIP2GO_SECRET_KEY ใน .env')
  process.exit(1)
}
if (process.env.VITE_SLIP2GO_SECRET_KEY)
  console.warn(
    'คำเตือน: VITE_SLIP2GO_SECRET_KEY จะถูกฝังไปในหน้าเว็บที่ลูกค้าเปิด ให้เปลี่ยนชื่อเป็น SLIP2GO_SECRET_KEY\n'
  )

async function call(authorization) {
  const started = Date.now()
  const res = await fetch(`${apiUrl}/api/account/info`, {
    method: 'GET',
    headers: {
      Authorization: authorization,
      'Content-Type': 'application/json',
    },
  })
  const text = await res.text()
  let body
  try {
    body = JSON.parse(text)
  } catch {
    body = text
  }
  return { status: res.status, ms: Date.now() - started, body }
}

console.log(`GET ${apiUrl}/api/account/info`)
let r = await call(`Bearer ${key}`)
let auth = 'Bearer <key>'
if (String(r.body?.code) === '401001') {
  r = await call(key)
  auth = '<key>'
}
console.log(`HTTP ${r.status} · ${r.ms} ms · Authorization: ${auth}`)
console.log(JSON.stringify(r.body, null, 2))
process.exitCode = String(r.body?.code) === '200001' ? 0 : 1

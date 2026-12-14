import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import type { NextRequest, NextResponse } from 'next/server'
const lifetime = 24 * 60 * 60
function secret() {
  const key = process.env.NOTEBOOK_SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!key) throw new Error('缺少伺服器簽章金鑰')
  return createHash('sha256').update(`YT001:notebook-session:v1:${key}`).digest()
}
export function sessionName(id: string) { return `yt001_notebook_${id}` }
function fingerprint(hash: string) { return createHash('sha256').update(hash).digest('hex') }
export function signSession(id: string, hash: string, now = Date.now()) {
  const payload = Buffer.from(JSON.stringify({ id, hash: fingerprint(hash), exp: Math.floor(now / 1000) + lifetime })).toString('base64url')
  return `${payload}.${createHmac('sha256', secret()).update(payload).digest('base64url')}`
}
export function verifySession(token: string | undefined, id: string, hash: string, now = Date.now()) {
  if (!token || token.length > 2048) return false
  try {
    const parts = token.split('.')
    if (parts.length !== 2) return false
    const expected = createHmac('sha256', secret()).update(parts[0]).digest()
    const signature = Buffer.from(parts[1], 'base64url')
    if (signature.length !== expected.length || !timingSafeEqual(signature, expected)) return false
    const value = JSON.parse(Buffer.from(parts[0], 'base64url').toString())
    return value.id === id && value.hash === fingerprint(hash) && Number.isInteger(value.exp) && value.exp > Math.floor(now / 1000) && value.exp <= Math.floor(now / 1000) + lifetime
  } catch { return false }
}
export function setNotebookSession(response: NextResponse, request: NextRequest, id: string, hash: string) {
  response.cookies.set(sessionName(id), signSession(id, hash), { httpOnly: true, secure: request.nextUrl.protocol === 'https:', sameSite: 'lax', path: '/', maxAge: lifetime })
}
export function rateLimitKey(request: NextRequest) {
  const ip = (request.headers.get('x-forwarded-for')?.split(',')[0] || request.headers.get('x-real-ip') || 'unknown').trim()
  return createHmac('sha256', secret()).update(`unlock-client:${ip}`).digest('hex')
}

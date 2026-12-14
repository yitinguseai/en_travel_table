import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { TABLES } from '@/lib/project'
import { sessionName, verifySession } from '@/lib/notebook-session'
import { z } from 'zod'

// 唯一的伺服器入口：頁面與所有讀寫 API 都先確認所屬記帳本。
export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname
  if (path === '/api/notebooks' || path.startsWith('/api/notebook-access/')) {
    if (!safeOrigin(request)) return NextResponse.json({ error: '不允許跨站操作' }, { status: 403 })
    return NextResponse.next()
  }
  try {
    const db = createClient()
    let id: unknown
    const notebook = path.match(/^\/(?:api\/notebooks|notebook)\/([^/]+)(?:\/|$)/)
    if (notebook) id = notebook[1]
    else {
      const expense = path.match(/^\/api\/expenses\/([^/]+)$/)
      const settlement = path.match(/^\/api\/settlement\/([^/]+)$/)
      if (expense || settlement) {
        const rowId = (expense || settlement)![1]
        if (!z.uuid().safeParse(rowId).success) return invalid()
        const { data, error } = await db.from(expense ? TABLES.expenses : TABLES.settlement_items).select('notebook_id').eq('id', rowId).maybeSingle()
        if (error) return unavailable()
        if (!data) return NextResponse.json({ error: '找不到資料' }, { status: 404 })
        id = data.notebook_id
      } else if (path === '/api/expenses') id = (await request.clone().json()).notebook_id
      else if (path.startsWith('/api/upload/')) id = (await request.clone().formData()).get('notebook_id')
      else return invalid()
    }
    if (!z.uuid().safeParse(id).success) return invalid()
    const notebookId = id as string
    const { data, error } = await db.from(TABLES.notebooks).select('password_hash').eq('id', notebookId).maybeSingle()
    if (error) return unavailable()
    if (!data) return NextResponse.json({ error: '找不到記帳本' }, { status: 404 })
    if (!safeOrigin(request)) return NextResponse.json({ error: '不允許跨站操作' }, { status: 403 })
    if (data.password_hash && !verifySession(request.cookies.get(sessionName(notebookId))?.value, notebookId, data.password_hash)) {
      if (path.startsWith('/api/')) return NextResponse.json({ error: '請先輸入記帳本密碼解鎖', code: 'NOTEBOOK_LOCKED' }, { status: 401, headers: { 'Cache-Control': 'private, no-store' } })
      const target = new URL(`/unlock/${notebookId}`, request.url)
      target.searchParams.set('next', path + request.nextUrl.search)
      return NextResponse.redirect(target)
    }
    const response = NextResponse.next()
    response.headers.set('Cache-Control', 'private, no-store')
    return response
  } catch { return unavailable() }
}
function safeOrigin(request: NextRequest) {
  return ['GET', 'HEAD', 'OPTIONS'].includes(request.method) || !request.headers.get('origin') || request.headers.get('origin') === request.nextUrl.origin
}
function invalid() { return NextResponse.json({ error: '記帳本或資料編號格式不正確' }, { status: 400 }) }
function unavailable() { return NextResponse.json({ error: '暫時無法驗證存取權限，請稍後再試' }, { status: 503 }) }
export const config = { matcher: ['/notebook/:path*', '/api/:path*'] }

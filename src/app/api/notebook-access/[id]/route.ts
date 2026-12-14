import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import bcrypt from 'bcryptjs'
import { createClient } from '@/lib/supabase/server'
import { TABLES } from '@/lib/project'
import { rateLimitKey, setNotebookSession } from '@/lib/notebook-session'
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const body = await request.json().catch(() => null)
    if (!z.uuid().safeParse(id).success || typeof body?.password !== 'string' || !body.password || Buffer.byteLength(body.password) > 72) return NextResponse.json({ error: '請輸入有效的密碼' }, { status: 400 })
    const db = createClient()
    const { data: book, error } = await db.from(TABLES.notebooks).select('password_hash').eq('id', id).maybeSingle()
    if (error) return NextResponse.json({ error: '暫時無法驗證密碼' }, { status: 503 })
    if (!book) return NextResponse.json({ error: '找不到記帳本' }, { status: 404 })
    if (!book.password_hash) return NextResponse.json({ success: true })
    const clientKey = rateLimitKey(request)
    const { data: allowed, error: limitError } = await db.rpc('yt001_allow_unlock_attempt', { book_id: id, client_key: clientKey })
    if (limitError) return NextResponse.json({ error: '密碼驗證尚未完成設定，請聯絡管理者' }, { status: 503 })
    if (!allowed) return NextResponse.json({ error: '嘗試次數過多，請在 15 分鐘後再試' }, { status: 429, headers: { 'Retry-After': '900' } })
    if (!(await bcrypt.compare(body.password, book.password_hash))) return NextResponse.json({ error: '密碼不正確，請重新輸入' }, { status: 401 })
    await db.from('yt001_unlock_attempts').delete().eq('notebook_id', id).eq('client_key', clientKey)
    const response = NextResponse.json({ success: true }, { headers: { 'Cache-Control': 'private, no-store' } })
    setNotebookSession(response, request, id, book.password_hash)
    return response
  } catch { return NextResponse.json({ error: '暫時無法解鎖，請稍後再試' }, { status: 503 }) }
}

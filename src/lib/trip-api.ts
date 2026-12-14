import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { TABLES } from '@/lib/project'

export async function tripContext(id: string, writing: boolean) {
  if (!z.uuid().safeParse(id).success) return { response: NextResponse.json({ error: '記帳本編號格式不正確' }, { status: 400 }) }
  const db = createClient()
  const { data, error } = await db.from(TABLES.notebooks).select('title,is_closed').eq('id', id).single()
  if (error || !data) return { response: NextResponse.json({ error: '找不到記帳本' }, { status: 404 }) }
  if (writing && data.is_closed) return { response: NextResponse.json({ error: '記帳本已關閉，無法修改' }, { status: 409 }) }
  if (!writing) await db.from(TABLES.notebooks).update({ last_accessed_at: new Date().toISOString() }).eq('id', id)
  return { db, notebook: data }
}
export function tripError() {
  return NextResponse.json({ error: '操作失敗，請稍後再試；若為首次使用，請確認已執行航班與清單資料表 SQL。' }, { status: 500 })
}

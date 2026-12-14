import { TABLES } from '@/lib/project'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { canChangeRemittance } from '@/lib/remittance-status'
import { z } from 'zod'
const status = z.enum(['unpaid', 'paid', 'confirmed'])
const input = z.object({
  notebook_id: z.uuid(), actor: z.string().trim().min(1),
  status, expected_status: status,
  proof_url: z.url().refine(value => value.startsWith('https://')).optional(),
})

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const parsed = input.safeParse(await request.json().catch(() => null))
    const { id } = await params
    if (!parsed.success || !z.uuid().safeParse(id).success) return NextResponse.json({ error: '操作資料不完整，請重新整理後再試' }, { status: 400 })
    const body = parsed.data
    const supabase = createClient()
    const { data: item, error: readError } = await supabase.from(TABLES.settlement_items).select('*').eq('id', id).eq('notebook_id', body.notebook_id).maybeSingle()
    if (readError) return NextResponse.json({ error: '讀取付款狀態失敗，請稍後重試' }, { status: 500 })
    if (!item) return NextResponse.json({ error: '找不到這筆款項' }, { status: 404 })
    if (item.status !== body.expected_status) return NextResponse.json({ error: '這筆款項的狀態已變更，請重新整理後再操作' }, { status: 409 })
    if (!canChangeRemittance(item, body.actor, body.status)) return NextResponse.json({ error: '此操作不屬於目前身分，或款項不在可操作的步驟' }, { status: 403 })
    const updates: { status: string; proof_url?: string } = { status: body.status }
    if (body.proof_url !== undefined) {
      if (item.status !== 'unpaid' || body.actor !== item.from_member) return NextResponse.json({ error: '只有付款人能在付款時提供憑證' }, { status: 400 })
      updates.proof_url = body.proof_url
    }
    const { data, error } = await supabase.from(TABLES.settlement_items).update(updates).eq('id', id).eq('notebook_id', body.notebook_id).eq('status', body.expected_status).select().maybeSingle()
    if (error) return NextResponse.json({ error: '更新失敗，請稍後重試' }, { status: 500 })
    if (!data) return NextResponse.json({ error: '款項已由其他人更新，請重新整理後再操作' }, { status: 409 })
    return NextResponse.json(data)
  } catch { return NextResponse.json({ error: '網路或伺服器錯誤，請稍後重試' }, { status: 500 }) }
}

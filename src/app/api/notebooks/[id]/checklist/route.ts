import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { TABLES } from '@/lib/project'
import { checklistInput, checklistUpdate } from '@/lib/trip-planning'
import { tripContext, tripError } from '@/lib/trip-api'
type Context = { params: Promise<{ id: string }> }

export async function GET(_request: NextRequest, { params }: Context) {
  try {
    const { id } = await params
    const ctx = await tripContext(id, false)
    if (ctx.response) return ctx.response
    const { data, error } = await ctx.db.from(TABLES.checklist_items).select('*').eq('notebook_id', id).order('created_at').order('sort_order').order('id')
    if (error) return tripError()
    return NextResponse.json({ items: data ?? [], notebook: ctx.notebook })
  } catch { return tripError() }
}
export async function POST(request: NextRequest, context: Context) { return mutate(request, context, 'POST') }
export async function PATCH(request: NextRequest, context: Context) { return mutate(request, context, 'PATCH') }
export async function DELETE(request: NextRequest, context: Context) { return mutate(request, context, 'DELETE') }
async function mutate(request: NextRequest, { params }: Context, method: string) {
  try {
    const schema = method === 'POST' ? checklistInput : method === 'PATCH' ? checklistUpdate : z.object({ item_id: z.uuid() })
    const raw = await request.json().catch(() => null)
    const parsed = schema.safeParse(raw)
    if (!parsed.success) return NextResponse.json({ error: '清單內容或項目編號格式不正確' }, { status: 400 })
    const { id } = await params
    const ctx = await tripContext(id, true)
    if (ctx.response) return ctx.response
    const query = method === 'POST'
      ? ctx.db.from(TABLES.checklist_items).insert({ notebook_id: id, title: checklistInput.parse(raw).title })
      : method === 'PATCH'
        ? ctx.db.from(TABLES.checklist_items).update({ is_completed: raw.is_completed }).eq('id', raw.item_id).eq('notebook_id', id)
        : ctx.db.from(TABLES.checklist_items).delete().eq('id', raw.item_id).eq('notebook_id', id)
    const { data, error } = await query.select().maybeSingle()
    if (error) return tripError()
    if (!data) return NextResponse.json({ error: '找不到這個清單項目' }, { status: 404 })
    return NextResponse.json(data, { status: method === 'POST' ? 201 : 200 })
  } catch { return tripError() }
}

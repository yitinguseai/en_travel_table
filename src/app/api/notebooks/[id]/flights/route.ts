import { NextRequest, NextResponse } from 'next/server'
import { TABLES } from '@/lib/project'
import { flightInput, flightUpdate } from '@/lib/trip-planning'
import { tripContext, tripError } from '@/lib/trip-api'
type Context = { params: Promise<{ id: string }> }

export async function GET(_request: NextRequest, { params }: Context) {
  try {
    const { id } = await params
    const ctx = await tripContext(id, false)
    if (ctx.response) return ctx.response
    const { data, error } = await ctx.db.from(TABLES.flights).select('*').eq('notebook_id', id).order('created_at').order('id')
    if (error) return tripError()
    return NextResponse.json({ items: data ?? [], notebook: ctx.notebook })
  } catch { return tripError() }
}
export async function POST(request: NextRequest, context: Context) { return save(request, context, false) }
export async function PUT(request: NextRequest, context: Context) { return save(request, context, true) }
async function save(request: NextRequest, { params }: Context, editing: boolean) {
  try {
    const raw = await request.json().catch(() => null)
    const parsed = (editing ? flightUpdate : flightInput).safeParse(raw)
    if (!parsed.success) return NextResponse.json({ error: '請確認姓名、機場與日期時間格式；回程日期時間與機場需一起填寫。' }, { status: 400 })
    const { id } = await params
    const ctx = await tripContext(id, true)
    if (ctx.response) return ctx.response
    const values = flightInput.parse(parsed.data)
    const query = editing
      ? ctx.db.from(TABLES.flights).update(values).eq('id', raw.item_id).eq('notebook_id', id)
      : ctx.db.from(TABLES.flights).insert({ ...values, notebook_id: id })
    const { data, error } = await query.select().maybeSingle()
    if (error) return tripError()
    if (!data) return NextResponse.json({ error: '找不到這筆航班資料' }, { status: 404 })
    return NextResponse.json(data, { status: editing ? 200 : 201 })
  } catch { return tripError() }
}

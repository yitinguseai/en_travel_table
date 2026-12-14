import { TABLES } from '@/lib/project'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const supabase = createClient()
    const { id } = await params

    const [notebookRes, membersRes, currenciesRes] = await Promise.all([
      supabase.from(TABLES.notebooks).select('id,title,creator_email,is_closed,created_at,last_accessed_at').eq('id', id).single(),
      supabase.from(TABLES.members).select('*').eq('notebook_id', id),
      supabase.from(TABLES.currencies).select('*').eq('notebook_id', id),
    ])

    if (notebookRes.error) {
      return NextResponse.json({ error: 'Notebook not found' }, { status: 404 })
    }

    // Update last_accessed_at (fire-and-forget, don't block response)
    supabase.from(TABLES.notebooks).update({ last_accessed_at: new Date().toISOString() }).eq('id', id).then(() => {})

    return NextResponse.json({
      notebook: notebookRes.data,
      members: membersRes.data ?? [],
      currencies: currenciesRes.data ?? [],
    })
  } catch (err) {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

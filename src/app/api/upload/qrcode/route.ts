import { validateImageUpload } from '@/lib/upload'
import { BUCKETS } from '@/lib/project'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData()
    const file = formData.get('file') as File | null
    const notebookId = formData.get('notebook_id') as string | null
    const memberName = formData.get('member_name') as string | null

    if (!file || !notebookId || !memberName) {
      return NextResponse.json({ error: 'file, notebook_id, member_name required' }, { status: 400 })
    }
    const uploadError = validateImageUpload(file)
    if (uploadError) {
      return NextResponse.json({ error: uploadError }, { status: 400 })
    }

    const suffix = file.name.split('.').pop() ?? 'png'
    const ext = /^[a-z0-9]{1,8}$/i.test(suffix) ? suffix : 'png'
    const path = `${notebookId}/${crypto.randomUUID()}.${ext}`

    const supabase = createClient()
    const { data, error } = await supabase.storage
      .from(BUCKETS.qrcodes)
      .upload(path, file, { upsert: true, contentType: file.type })

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    const { data: urlData } = supabase.storage.from(BUCKETS.qrcodes).getPublicUrl(data.path)

    return NextResponse.json({ url: urlData.publicUrl })
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

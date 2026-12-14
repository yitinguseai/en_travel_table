import { TABLES } from '@/lib/project'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { calculateBalances, generateTransferList } from '@/lib/settlement'
import type { Expense, ExpenseSplit } from '@/types'

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const supabase = createClient()
    const { id } = await params

    const { data, error } = await supabase
      .from(TABLES.expenses)
      .select(`*, splits:${TABLES.expense_splits}(*)`)
      .eq('notebook_id', id)
      .eq('visibility', 'shared')

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    const expenses = (data ?? []) as (Expense & { splits: ExpenseSplit[] })[]
    const balances = calculateBalances(expenses)
    const { data: currencies, error: currencyError } = await supabase.from(TABLES.currencies).select('code,decimal_places').eq('notebook_id', id)
    if (currencyError) return NextResponse.json({ error: '讀取幣別小數位失敗' }, { status: 500 })
    const decimalMap = Object.fromEntries((currencies ?? []).map(c => [c.code, c.decimal_places]))
    const transfers = generateTransferList(balances, decimalMap)

    return NextResponse.json({ balances, transfers })
  } catch (err) {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const supabase = createClient()
    // 不採用瀏覽器送來的付款金額；以當下資料庫帳目重新計算。
    const { data: source, error: sourceError } = await supabase.rpc('yt001_settlement_source', { book_id: id })
    if (sourceError || !source) return NextResponse.json({ error: '結算儲存尚未完成設定，請確認已執行最新資料庫更新檔' }, { status: 503 })
    const balances = calculateBalances(source.expenses as (Expense & { splits: ExpenseSplit[] })[])
    const decimalMap = Object.fromEntries(source.currencies.map((c: { code: string; decimal_places: number }) => [c.code, c.decimal_places])) as Record<string, number>
    const transfers = generateTransferList(balances, decimalMap).map(({ from_member, to_member, amount, currency }) => ({ from_member, to_member, amount, currency }))
    const { data, error } = await supabase.rpc('yt001_save_settlement', { book_id: id, proposed: transfers, expected_source: source })
    if (error) {
      const messages: Record<string, string> = {
        YT001_PAYMENTS_PROTECTED: '已有付款、收款確認或憑證，不能覆寫結算。請先核對既有款項。',
        YT001_EXISTING_DUPLICATES: '既有結算有重複款項，需要人工核對；系統未刪除或更改原紀錄。',
        YT001_SOURCE_CHANGED: '費用剛被更新，請重新整理結算後再儲存。',
      }
      const key = Object.keys(messages).find(key => error.message.includes(key))
      return NextResponse.json({ error: key ? messages[key] : '儲存失敗，原付款紀錄未變更，請稍後重試' }, { status: key ? 409 : 500 })
    }
    return NextResponse.json(data ?? [])
  } catch { return NextResponse.json({ error: '儲存結算失敗，請稍後重試' }, { status: 500 }) }
}

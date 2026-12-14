import { z } from 'zod'

// API 僅接受固定資料值，不能把翻譯後的標籤當成 enum 寫入資料庫。
export const expenseInputSchema = z.object({
  title: z.string().trim().min(1),
  date: z.iso.date(),
  amount: z.number().finite().positive(),
  currency: z.string().trim().min(1),
  payer: z.string().trim().min(1),
  split_method: z.enum(['equal', 'custom', 'ratio']),
  visibility: z.enum(['shared', 'private']),
  splits: z.array(z.object({
    member_name: z.string().trim().min(1),
    amount: z.number().finite().nonnegative(),
    ratio: z.number().finite().nonnegative().nullable().optional(),
  })),
})

export const EXPENSE_INPUT_ERROR = '選項或金額格式不正確，請重新選擇付款人、幣別與分攤方式後再送出。'

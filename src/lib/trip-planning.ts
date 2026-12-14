import { z } from 'zod'

const localTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/).refine(value => z.iso.date().safeParse(value.slice(0, 10)).success && !Number.isNaN(Date.parse(value)))
export const flightInput = z.object({
  person_name: z.string().trim().min(1).max(80),
  departure_at: localTime,
  departure_airport: z.string().trim().min(1).max(120),
  return_at: localTime.nullable(),
  return_airport: z.string().trim().max(120),
  hotel: z.string().trim().max(200),
}).refine(value => Boolean(value.return_at) === Boolean(value.return_airport), { message: '回程日期時間與機場請一起填寫' })
export const checklistInput = z.object({ title: z.string().trim().min(1).max(200) })
export const checklistUpdate = z.object({ item_id: z.uuid(), is_completed: z.boolean() })
export const flightUpdate = flightInput.and(z.object({ item_id: z.uuid() }))

export interface Flight {
  id: string
  person_name: string
  departure_at: string
  departure_airport: string
  return_at: string | null
  return_airport: string
  hotel: string
}
export interface ChecklistItem { id: string; title: string; is_completed: boolean }

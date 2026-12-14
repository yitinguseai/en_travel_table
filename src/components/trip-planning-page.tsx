'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { Flight, ChecklistItem } from '@/lib/trip-planning'

type FlightDraft = Omit<Flight, 'id'>
const blank: FlightDraft = { person_name: '', departure_at: '', departure_airport: '', return_at: '', return_airport: '', hotel: '' }
const fieldClass = 'text-sm text-zinc-600 flex flex-col gap-1.5'

export function TripPlanningPage({ mode }: { mode: 'flights' | 'checklist' }) {
  const { id } = useParams<{ id: string }>()
  const [flights, setFlights] = useState<Flight[]>([])
  const [checks, setChecks] = useState<ChecklistItem[]>([])
  const [title, setTitle] = useState('')
  const [closed, setClosed] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState<FlightDraft>(blank)
  const [formOpen, setFormOpen] = useState(false)
  const [task, setTask] = useState('')
  const [removing, setRemoving] = useState<ChecklistItem | null>(null)
  const endpoint = `/api/notebooks/${id}/${mode}`

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch(endpoint, { cache: 'no-store' })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || '載入失敗')
      if (mode === 'flights') setFlights(result.items)
      else setChecks(result.items)
      setTitle(result.notebook.title)
      setClosed(result.notebook.is_closed)
    } catch (e) { setError(e instanceof Error ? e.message : '網路錯誤，請稍後重試') }
    finally { setLoading(false) }
  }, [endpoint, mode])
  useEffect(() => { void load() }, [load])

  async function mutate(method: string, body: object): Promise<Record<string, unknown> | null> {
    if (busy || closed) return null
    setBusy(true)
    setError('')
    try {
      const response = await fetch(endpoint, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || '儲存失敗')
      return result
    } catch (e) {
      setError(e instanceof Error ? e.message : '網路錯誤，未儲存變更，請稍後重試')
      return null
    } finally { setBusy(false) }
  }
  async function saveFlight(event: React.FormEvent) {
    event.preventDefault()
    if (Boolean(draft.return_at) !== Boolean(draft.return_airport.trim())) { setError('回程日期時間與機場請一起填寫'); return }
    const result = await mutate(editing ? 'PUT' : 'POST', { ...draft, return_at: draft.return_at || null, ...(editing ? { item_id: editing } : {}) })
    if (result) {
      const flight = result as unknown as Flight
      setFlights(previous => editing ? previous.map(item => item.id === editing ? flight : item) : [...previous, flight])
      setFormOpen(false)
      setDraft(blank)
      setEditing(null)
    }
  }
  async function addTask(event: React.FormEvent) {
    event.preventDefault()
    if (!task.trim()) return
    const result = await mutate('POST', { title: task.trim() })
    if (result) { setChecks(previous => [...previous, result as unknown as ChecklistItem]); setTask('') }
  }
  async function toggle(item: ChecklistItem) {
    const result = await mutate('PATCH', { item_id: item.id, is_completed: !item.is_completed })
    if (result) setChecks(previous => previous.map(row => row.id === item.id ? result as unknown as ChecklistItem : row))
  }
  async function removeTask() {
    if (!removing) return
    const result = await mutate('DELETE', { item_id: removing.id })
    if (result) { setChecks(previous => previous.filter(row => row.id !== removing.id)); setRemoving(null) }
  }
  function editFlight(flight: Flight) {
    setError('')
    setEditing(flight.id)
    setDraft({ person_name: flight.person_name, departure_at: flight.departure_at.slice(0, 16), departure_airport: flight.departure_airport, return_at: flight.return_at?.slice(0, 16) || '', return_airport: flight.return_airport, hotel: flight.hotel })
    setFormOpen(true)
  }
  const completed = checks.filter(item => item.is_completed).length
  const percentage = checks.length ? Math.round(completed / checks.length * 100) : 0
  function datetime(value: string | null) { return value ? <span translate="no" className="whitespace-nowrap tabular-nums">{value.slice(0, 10)}<br />{value.slice(11, 16)}</span> : <span className="text-zinc-400">尚未填寫</span> }

  return <div className="min-h-screen bg-zinc-50 text-zinc-900">
    <header className="border-b border-zinc-200 bg-white"><div className="max-w-5xl mx-auto px-4 py-4 flex flex-wrap gap-4 items-center">
      <Link href={`/notebook/${id}`} className="text-sm text-zinc-600">← 記帳本</Link><h1 className="font-semibold">{title || '旅行規劃'}</h1>
    </div><nav aria-label="旅行規劃頁面" className="max-w-5xl mx-auto px-4 flex gap-4">
      {(['flights', 'checklist'] as const).map(page => <Link key={page} translate="no" aria-current={mode === page ? 'page' : undefined} href={`/notebook/${id}/${page}`} className={`px-2 py-3 text-sm border-b-2 ${mode === page ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-zinc-500'}`}>{page === 'flights' ? '航班資訊' : 'Checklist 清單'}</Link>)}
    </nav></header>
    <main className="max-w-5xl mx-auto px-4 py-6 flex flex-col gap-5">
      {error && <div role="alert" className="rounded-lg bg-red-50 text-red-700 p-3 text-sm"><p translate="no">{error}</p>{loading === false && <button type="button" className="underline mt-2" onClick={() => void load()}>重新載入</button>}</div>}
      {closed && <p className="text-sm bg-amber-50 text-amber-900 p-3 rounded-lg">記帳本已關閉，目前僅供查看。</p>}
      {loading ? <p role="status" className="text-sm text-zinc-500 py-8">載入中…</p> : mode === 'flights' ? <>
        <div className="flex flex-wrap gap-3 justify-between items-center"><div><h2 className="text-xl font-semibold">成員航班資訊</h2><p className="text-sm text-zinc-500">航班與居住飯店一次對照</p></div><Button disabled={closed || busy} onClick={() => { setDraft(blank); setEditing(null); setError(''); setFormOpen(true) }}>＋ 新增航班資料</Button></div>
        <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white"><table className="w-full min-w-[860px] text-sm"><thead className="bg-zinc-100 text-zinc-600"><tr><th rowSpan={2} scope="col" className="sticky left-0 bg-zinc-100 p-3 text-left">人員姓名</th><th colSpan={2} scope="colgroup" className="p-3 text-left">去程</th><th colSpan={2} scope="colgroup" className="p-3 text-left">回程</th><th rowSpan={2} scope="col" className="p-3 text-left">居住飯店</th><th rowSpan={2} scope="col" className="p-3">操作</th></tr><tr>{['日期時間', '機場', '日期時間', '機場'].map((label, i) => <th key={i} scope="col" className="p-3 text-left font-medium">{label}</th>)}</tr></thead><tbody>{flights.map(flight => <tr key={flight.id} className="border-t border-zinc-200"><th scope="row" translate="no" className="sticky left-0 bg-white p-3 text-left font-medium">{flight.person_name}</th><td className="p-3">{datetime(flight.departure_at)}</td><td translate="no" className="p-3">{flight.departure_airport}</td><td className="p-3">{datetime(flight.return_at)}</td><td translate="no" className="p-3">{flight.return_airport || '尚未填寫'}</td><td translate="no" className="p-3">{flight.hotel || '尚未填寫'}</td><td className="p-3"><Button variant="ghost" size="sm" disabled={closed || busy} onClick={() => editFlight(flight)}>編輯</Button></td></tr>)}{flights.length === 0 && <tr><td colSpan={7} className="p-8 text-center text-zinc-500">尚無航班資料，請新增第一位成員的資訊。</td></tr>}</tbody></table></div>
        <p className="text-xs text-zinc-500">時間以所填機場當地時間為準。手機可左右滑動表格，姓名欄固定。</p>
        {formOpen && <form onSubmit={saveFlight} aria-label="航班資料" className="p-5 border border-zinc-200 rounded-xl bg-white flex flex-col gap-4"><h3 className="font-semibold">{editing ? '編輯航班資料' : '新增航班資料'}</h3><fieldset disabled={busy || closed} className="grid sm:grid-cols-2 gap-4">
          <label className={fieldClass}>人員姓名<Input required maxLength={80} value={draft.person_name} onChange={event => setDraft({ ...draft, person_name: event.target.value })} /></label>
          <label className={fieldClass}>居住飯店（選填）<Input maxLength={200} value={draft.hotel} onChange={event => setDraft({ ...draft, hotel: event.target.value })} /></label>
          <label className={fieldClass}>去程日期時間<Input required type="datetime-local" value={draft.departure_at} onChange={event => setDraft({ ...draft, departure_at: event.target.value })} /></label>
          <label className={fieldClass}>去程機場<Input required maxLength={120} placeholder="例如：桃園 TPE" value={draft.departure_airport} onChange={event => setDraft({ ...draft, departure_airport: event.target.value })} /></label>
          <label className={fieldClass}>回程日期時間（選填）<Input type="datetime-local" value={draft.return_at || ''} onChange={event => setDraft({ ...draft, return_at: event.target.value })} /></label>
          <label className={fieldClass}>回程機場（選填）<Input maxLength={120} placeholder="例如：成田 NRT" value={draft.return_airport} onChange={event => setDraft({ ...draft, return_airport: event.target.value })} /></label>
        </fieldset><div className="flex gap-2 justify-end"><Button type="button" variant="outline" disabled={busy} onClick={() => setFormOpen(false)}>取消</Button><Button type="submit" disabled={busy || closed}>{busy ? '儲存中…' : '儲存資料'}</Button></div></form>}
      </> : <>
        <div><h2 className="text-xl font-semibold">行前 Checklist</h2><p className="text-sm text-zinc-500">此記帳本的共用清單，可自行新增或刪除項目。</p></div>
        <div><p className="text-sm" aria-live="polite">已完成 {completed} / {checks.length}（{percentage}%）</p><div role="progressbar" aria-label="Checklist 完成比例" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percentage} className="mt-2 h-1.5 bg-zinc-200 rounded-full overflow-hidden"><div style={{ width: `${percentage}%` }} className="h-full bg-emerald-600" /></div></div>
        <form onSubmit={addTask} className="flex gap-2 items-end"><label className={`${fieldClass} flex-1`}>新增清單項目<Input maxLength={200} required disabled={closed || busy} placeholder="例如：確認機場接送" value={task} onChange={event => setTask(event.target.value)} /></label><Button type="submit" disabled={closed || busy || !task.trim()}>＋ 新增</Button></form>
        <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden"><table className="w-full text-sm"><thead className="bg-zinc-100 text-zinc-500"><tr><th scope="col" className="p-3 text-left">清單項目</th><th scope="col" className="p-3 text-left whitespace-nowrap">狀態</th><th scope="col" className="p-3">操作</th></tr></thead><tbody>{checks.map(item => <tr key={item.id} className="border-t border-zinc-200"><td className="px-3 py-2"><label className="flex gap-3 items-center min-h-11 cursor-pointer"><input type="checkbox" translate="no" disabled={busy || closed} checked={item.is_completed} onChange={() => void toggle(item)} className="w-5 h-5 shrink-0 accent-emerald-600" /><span translate="no" className={item.is_completed ? 'line-through text-zinc-400' : ''}>{item.title}</span></label></td><td translate="no" className={`p-2 whitespace-nowrap text-xs ${item.is_completed ? 'text-emerald-700' : 'text-zinc-500'}`}>{item.is_completed ? '已完成' : '待完成'}</td><td className="p-1 text-center"><Button variant="ghost" size="sm" aria-label={`刪除${item.title}`} disabled={busy || closed} onClick={() => setRemoving(item)}>×</Button></td></tr>)}{checks.length === 0 && <tr><td colSpan={3} className="p-8 text-center text-zinc-500">清單目前沒有項目，可從上方新增。</td></tr>}</tbody></table></div>
        {removing && <section role="alertdialog" aria-label="確認刪除清單項目" className="p-4 border border-zinc-200 rounded-xl bg-white"><p translate="no">確定刪除「{removing.title}」？</p><div className="flex gap-2 justify-end mt-3"><Button variant="outline" disabled={busy} onClick={() => setRemoving(null)}>取消</Button><Button variant="destructive" disabled={busy || closed} onClick={() => void removeTask()}>確認刪除</Button></div></section>}
      </>}
    </main>
  </div>
}

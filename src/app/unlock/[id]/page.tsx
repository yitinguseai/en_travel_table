'use client'
import { useState } from 'react'
import { useParams } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
export default function UnlockPage() {
  const { id } = useParams<{ id: string }>()
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function unlock(event: React.FormEvent) {
    event.preventDefault(); if (busy) return; setBusy(true); setError('')
    try {
      const response = await fetch(`/api/notebook-access/${id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || '解鎖失敗')
      const next = new URLSearchParams(window.location.search).get('next') || ''
      const base = `/notebook/${id}`
      window.location.assign(next === base || next.startsWith(`${base}/`) || next.startsWith(`${base}?`) ? next : base)
    } catch (e) { setError(e instanceof Error ? e.message : '網路錯誤，請稍後重試'); setBusy(false) }
  }
  return <main className="min-h-screen bg-zinc-50 flex items-center justify-center px-4"><form onSubmit={unlock} className="w-full max-w-sm bg-white border border-zinc-200 rounded-xl p-6 flex flex-col gap-4"><h1 className="text-xl font-semibold">解鎖記帳本</h1><p className="text-sm text-zinc-500">這本記帳本已設定密碼，解鎖後才能查看或修改資料。</p><label className="text-sm flex flex-col gap-2">記帳本密碼<Input type="password" required autoComplete="current-password" disabled={busy} value={password} onChange={event => setPassword(event.target.value)} /></label>{error && <p role="alert" translate="no" className="text-sm text-red-700">{error}</p>}<Button type="submit" disabled={busy || !password}>{busy ? '驗證中…' : '解鎖記帳本'}</Button></form></main>
}

'use client'

import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { NotebookNav } from '@/components/notebook-nav'
import { IMAGE_UPLOAD_ACCEPT, IMAGE_UPLOAD_HINT, validateImageUpload } from '@/lib/upload'
import { canChangeRemittance, REMITTANCE_LABELS, REMITTANCE_STEP } from '@/lib/remittance-status'
import type { SettlementItem, CollectionInfo, Currency, RemittanceStatus, Member } from '@/types'

type Confirmation = { id: string; target: RemittanceStatus; expected: RemittanceStatus }
export default function RemittancePage() {
  const { id } = useParams<{ id: string }>()
  const [transfers, setTransfers] = useState<SettlementItem[]>([])
  const [collections, setCollections] = useState<CollectionInfo[]>([])
  const [currencies, setCurrencies] = useState<Currency[]>([])
  const [identity, setIdentity] = useState('')
  const [title, setTitle] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [unsaved, setUnsaved] = useState(false)
  const [tab, setTab] = useState<'out' | 'in'>('out')
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null)
  const [proof, setProof] = useState<File | null>(null)

  const load = useCallback(async () => {
    setLoading(true); setError(''); setConfirmation(null); setProof(null)
    try {
      const [savedRes, collectionRes, notebookRes] = await Promise.all([
        fetch(`/api/notebooks/${id}/settlement-items`, { cache: 'no-store' }),
        fetch(`/api/notebooks/${id}/collection`, { cache: 'no-store' }),
        fetch(`/api/notebooks/${id}`, { cache: 'no-store' }),
      ])
      if (!savedRes.ok || !collectionRes.ok || !notebookRes.ok) throw new Error('載入失敗，請稍後重新載入')
      const saved: SettlementItem[] = await savedRes.json()
      const notebook = await notebookRes.json()
      setCollections(await collectionRes.json()); setCurrencies(notebook.currencies ?? []); setTitle(notebook.notebook.title)
      const stored = sessionStorage.getItem(`notebook_identity_${id}`) || ''
      setIdentity((notebook.members as Member[]).some(member => member.name === stored) ? stored : '')
      if (saved.length) { setTransfers(saved); setUnsaved(false) }
      else {
        const response = await fetch(`/api/notebooks/${id}/settlement`, { cache: 'no-store' })
        if (!response.ok) throw new Error('結算資料載入失敗')
        setTransfers((await response.json()).transfers ?? []); setUnsaved(true)
      }
    } catch (e) { setError(e instanceof Error ? e.message : '網路錯誤，請稍後再試') }
    finally { setLoading(false) }
  }, [id])
  useEffect(() => { void load() }, [load])

  function decimals(code: string) { return currencies.find(c => c.code === code)?.decimal_places ?? 2 }
  function money(item: SettlementItem) { return `${item.currency} ${item.amount.toLocaleString('zh-TW', { minimumFractionDigits: decimals(item.currency), maximumFractionDigits: decimals(item.currency) })}` }
  function exchange(item: SettlementItem) {
    const currency = currencies.find(c => c.code === item.currency)
    return currency?.exchange_rate && currency.base_currency ? `≈ ${currency.base_currency} ${(item.amount * currency.exchange_rate).toFixed(decimals(currency.base_currency))}` : null
  }
  function open(item: SettlementItem, target: RemittanceStatus) {
    if (busy || unsaved || !canChangeRemittance(item, identity, target)) return
    setProof(null); setError(''); setNotice('')
    setConfirmation({ id: item.id, target, expected: item.status })
  }
  async function commit(item: SettlementItem) {
    if (!confirmation || confirmation.id !== item.id || busy || unsaved || !canChangeRemittance(item, identity, confirmation.target)) return
    const pending = confirmation
    setBusy(true); setError(''); setNotice('')
    try {
      let proofUrl: string | undefined
      if (proof && item.status === 'unpaid') {
        const problem = validateImageUpload(proof)
        if (problem) throw new Error(problem)
        const form = new FormData()
        form.append('file', proof); form.append('notebook_id', id); form.append('settlement_item_id', item.id)
        const uploaded = await fetch('/api/upload/proof', { method: 'POST', body: form })
        const result = await uploaded.json()
        if (!uploaded.ok) throw new Error(result.error || '憑證上傳失敗，付款狀態尚未變更')
        proofUrl = result.url
      }
      const response = await fetch(`/api/settlement/${item.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notebook_id: id, actor: identity, expected_status: pending.expected, status: pending.target, ...(proofUrl ? { proof_url: proofUrl } : {}) }),
      })
      const updated = await response.json()
      if (!response.ok) throw new Error(updated.error || '更新失敗，請稍後再試')
      setTransfers(previous => previous.map(row => row.id === item.id ? updated : row))
      setConfirmation(null); setProof(null)
      setNotice(`${item.from_member} → ${item.to_member} ${money(item)}：${REMITTANCE_LABELS[pending.target]}`)
    } catch (e) { setError(e instanceof Error ? e.message : '網路錯誤，請核對最新狀態後重試') }
    finally { setBusy(false) }
  }

  function actions(item: SettlementItem) {
    const disabled = busy || unsaved || !identity
    if (item.status === 'confirmed') return <div><span className="text-emerald-700 text-sm">✓ 已確認收款</span>{item.to_member === identity && <button type="button" translate="no" disabled={disabled} className="block text-xs text-zinc-500 underline underline-offset-4 py-3 disabled:opacity-50" onClick={() => open(item, 'paid')}>↶ 退回待確認</button>}</div>
    if (item.status === 'unpaid' && item.from_member === identity) return <Button disabled={disabled} className="bg-orange-100 text-orange-900 hover:bg-orange-200" onClick={() => open(item, 'paid')}>我已付款給{item.to_member}</Button>
    if (item.status === 'paid' && item.to_member === identity) return <Button disabled={disabled} className="bg-blue-100 text-blue-900 hover:bg-blue-200" onClick={() => open(item, 'confirmed')}>我已收到{item.from_member}的款項</Button>
    return <span translate="no" className="text-xs text-zinc-500">等待{item.status === 'unpaid' ? `${item.from_member}付款` : `${item.to_member}確認收款`}</span>
  }
  function details(item: SettlementItem) {
    const collection = collections.find(c => c.member_name === item.to_member)
    return <div className="flex flex-col gap-2">
      {identity === item.from_member && collection && <details className="text-sm"><summary className="cursor-pointer text-zinc-600 py-2">查看{item.to_member}的收款資訊</summary><div className="p-3 bg-zinc-50 rounded-lg">
        <p translate="no" className="whitespace-pre-wrap">{collection.account_info || '尚未填寫收款帳號'}</p>
        {collection.notes && <p translate="no" className="text-xs text-zinc-500 mt-2">{collection.notes}</p>}
        {collection.qr_code_url && /* eslint-disable-next-line @next/next/no-img-element */ <img src={collection.qr_code_url} alt="收款 QR Code" className="w-28 h-28 object-contain mt-2" />}
      </div></details>}
      {item.proof_url && <a href={item.proof_url} target="_blank" rel="noopener noreferrer" className="text-blue-700 text-sm underline py-2">查看付款憑證 ↗</a>}
    </div>
  }
  function confirmPanel(item: SettlementItem) {
    if (!confirmation || confirmation.id !== item.id) return null
    const undo = item.status === 'confirmed'
    return <section role="region" aria-label={`確認${item.from_member}付給${item.to_member}的款項`} className="border-2 border-blue-300 bg-blue-50/40 rounded-xl p-4 flex flex-col gap-3">
      <h3 className="font-semibold">{undo ? '退回「待收款確認」？' : item.status === 'unpaid' ? '確認你已完成實際付款？' : '確認你的帳戶已收到款項？'}</h3>
      <p translate="no" className="text-sm">付款人：<strong>{item.from_member}{item.from_member === identity ? '（你）' : ''}</strong><br />收款人：<strong>{item.to_member}{item.to_member === identity ? '（你）' : ''}</strong><br /><span className="font-semibold tabular-nums">{money(item)}</span></p>
      <p className="text-xs text-zinc-500">{undo ? '只撤回收款確認，保留付款紀錄與憑證。' : '請先核對實際轉帳或入帳紀錄，再更新狀態。'}</p>
      {item.status === 'unpaid' && <label className="text-sm flex flex-col gap-2">付款憑證（選填）<input translate="no" disabled={busy} type="file" accept={IMAGE_UPLOAD_ACCEPT} onChange={event => {
        const file = event.target.files?.[0] || null
        const problem = file ? validateImageUpload(file) : null
        if (problem) { setError(problem); setProof(null); event.target.value = ''; return }
        setError(''); setProof(file)
      }} /><span className="text-xs text-zinc-500">{IMAGE_UPLOAD_HINT}</span>{proof && <span translate="no" className="text-xs break-all">已選擇：{proof.name}</span>}</label>}
      {error && <p role="alert" translate="no" className="text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2"><Button variant="outline" disabled={busy} onClick={() => { setConfirmation(null); setProof(null); setError('') }}>取消</Button><Button disabled={busy} className="bg-blue-100 text-blue-900 hover:bg-blue-200" onClick={() => void commit(item)}>{busy ? '更新中…' : undo ? '確認退回' : item.status === 'unpaid' ? '確認已付款' : '確認已收款'}</Button></div>
    </section>
  }
  const selected = transfers.filter(item => tab === 'out' ? item.from_member === identity : item.to_member === identity)
  const outgoing = transfers.filter(item => item.from_member === identity && item.status === 'unpaid').length
  const incoming = transfers.filter(item => item.to_member === identity && item.status === 'paid').length

  return <div className="min-h-screen bg-zinc-50 text-zinc-900">
    <header className="border-b border-zinc-200 bg-white"><div className="max-w-5xl mx-auto px-4 py-4 flex flex-wrap items-center gap-4"><Link href={`/notebook/${id}`} className="text-sm text-zinc-500">← {title || '記帳本'}</Link><h1 className="font-semibold">分攤確認</h1></div></header>
    <NotebookNav notebookId={id} active="remittance" wide />
    <main className="max-w-5xl mx-auto p-4 sm:p-6 flex flex-col gap-5">
      {loading ? <p role="status" className="text-zinc-500 py-10 text-center">載入中…</p> : <>
        <section className="p-4 bg-white rounded-xl border border-zinc-200 flex flex-wrap gap-3 items-center justify-between"><div><p className="text-xs text-zinc-500">目前操作身分</p><p translate="no" className="text-xl font-semibold">{identity ? `${identity}（你）` : '尚未選擇身分'}</p></div><Link href={`/notebook/${id}`} className="text-sm text-zinc-500 underline">{identity ? '不是你？返回切換身分' : '返回記帳本選擇身分'}</Link></section>
        {error && !confirmation && <div role="alert" className="text-red-700 text-sm bg-red-50 p-3 rounded-lg"><p translate="no">{error}</p><button type="button" disabled={busy} className="underline py-2" onClick={() => void load()}>重新載入</button></div>}
        {unsaved && transfers.length > 0 && <p className="text-sm bg-amber-50 text-amber-900 rounded-lg p-4">尚未儲存結算，僅供預覽，無法更新狀態。<Link className="underline ml-2" href={`/notebook/${id}/settlement`}>前往儲存結算</Link></p>}
        <div className="flex justify-between items-center gap-3"><h2 className="font-semibold">全員轉帳一覽</h2><span className="text-xs text-zinc-500">唯讀；請至下方個人區操作</span></div>
        <div className="overflow-x-auto border border-zinc-200 rounded-xl bg-white"><table className="w-full text-xs sm:text-sm"><thead className="text-zinc-500 bg-zinc-100"><tr>{['付款人', '收款人', '金額', '進度', '進度條'].map(label => <th key={label} scope="col" className="p-2 sm:p-3 text-left whitespace-nowrap font-medium">{label}</th>)}</tr></thead><tbody>{transfers.map(item => <tr key={item.id} className="border-t border-zinc-200"><td translate="no" className="p-2 sm:p-3 break-all">{item.from_member}</td><td translate="no" className="p-2 sm:p-3 break-all">{item.to_member}</td><td translate="no" className="p-2 sm:p-3 font-medium tabular-nums">{item.amount.toFixed(decimals(item.currency))}<br /><span className="font-normal text-zinc-500">{item.currency}</span></td><td className="p-2 sm:p-3"><Status item={item} compact /></td><td className="p-2 sm:p-3"><Progress item={item} /></td></tr>)}{!transfers.length && <tr><td colSpan={5} className="p-8 text-center text-zinc-500">尚無結算記錄。<Link href={`/notebook/${id}/settlement`} className="underline ml-2">前往結算</Link></td></tr>}</tbody></table></div>
        <p className="text-xs text-zinc-500">進度條：① 待付款 → ② 待收款確認 → ③ 已完成</p>
        <div className="flex gap-3" role="tablist" aria-label="個人收付款"><button id="pay-tab" type="button" translate="no" disabled={busy} role="tab" aria-selected={tab === 'out'} aria-controls="personal-transfers" onClick={() => { setTab('out'); setConfirmation(null); setProof(null); setError('') }} className={`flex-1 text-left p-3 sm:p-4 rounded-xl border-2 bg-orange-50 text-orange-900 ${tab === 'out' ? 'border-orange-500' : 'border-transparent'}`}><span className="font-semibold block">我要付款 →</span><span className="text-xs">你轉出給對方 · <strong className="text-red-600">{outgoing} 筆</strong>待處理</span></button><button id="receive-tab" type="button" translate="no" disabled={busy} role="tab" aria-selected={tab === 'in'} aria-controls="personal-transfers" onClick={() => { setTab('in'); setConfirmation(null); setProof(null); setError('') }} className={`flex-1 text-left p-3 sm:p-4 rounded-xl border-2 bg-blue-50 text-blue-900 ${tab === 'in' ? 'border-blue-500' : 'border-transparent'}`}><span className="font-semibold block">← 我要收款</span><span className="text-xs">對方轉入給你 · <strong className="text-red-600">{incoming} 筆</strong>待確認</span></button></div>
        <section id="personal-transfers" role="tabpanel" aria-labelledby={tab === 'out' ? 'pay-tab' : 'receive-tab'}>
          {!identity ? <p className="text-sm text-zinc-500 py-6">請先選擇自己的身分，再操作付款或收款確認。</p> : !selected.length ? <p className="text-sm text-zinc-500 py-6">目前沒有{tab === 'out' ? '要付款' : '要收款'}的項目。</p> : <>
            <div className="hidden md:block border border-zinc-200 rounded-xl bg-white overflow-hidden"><table className="w-full text-sm"><thead className="bg-zinc-100 text-zinc-500"><tr>{['付款人', '收款人', '應付金額', '目前進度', '你的操作'].map(label => <th key={label} className="p-3 text-left font-medium" scope="col">{label}</th>)}</tr></thead><tbody>{selected.map(item => <TransferRows key={item.id} item={item} identity={identity} money={money(item)} exchange={exchange(item)} actions={actions(item)} details={details(item)} confirmation={confirmPanel(item)} />)}</tbody></table></div>
            <div className="md:hidden flex flex-col gap-4">{selected.map(item => <article key={item.id} className="bg-white border border-zinc-200 rounded-xl p-4 flex flex-col gap-4"><div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3"><div><p className="text-xs text-zinc-500">付款人</p><p translate="no" className="font-semibold break-all">{item.from_member}{item.from_member === identity && <span className="ml-1 text-xs bg-zinc-100 px-1 rounded">你</span>}</p></div><span aria-hidden="true" className="text-zinc-400">→</span><div className="text-right"><p className="text-xs text-zinc-500">收款人</p><p translate="no" className="font-semibold break-all">{item.to_member}{item.to_member === identity && <span className="ml-1 text-xs bg-zinc-100 px-1 rounded">你</span>}</p></div></div><div className="flex flex-wrap items-center justify-between gap-2"><div><p translate="no" className="text-xl font-semibold tabular-nums">{money(item)}</p>{exchange(item) && <p translate="no" className="text-xs text-zinc-400">{exchange(item)}</p>}</div><Status item={item} /></div>{details(item)}<div>{actions(item)}</div>{confirmPanel(item)}</article>)}</div>
          </>}
        </section>
        <p role="status" translate="no" aria-live="polite" className="text-sm text-emerald-700">{notice}</p>
      </>}
    </main>
  </div>
}
function Status({ item, compact = false }: { item: SettlementItem; compact?: boolean }) {
  return <span translate="no" className={`inline-block rounded px-1.5 py-1 text-xs whitespace-nowrap ${item.status === 'confirmed' ? 'bg-emerald-50 text-emerald-700' : item.status === 'paid' ? 'bg-blue-50 text-blue-700' : 'bg-zinc-100 text-zinc-500'}`}>{compact ? { unpaid: '待付款', paid: '待確認', confirmed: '已完成' }[item.status] : REMITTANCE_LABELS[item.status]}</span>
}
function Progress({ item }: { item: SettlementItem }) {
  const step = REMITTANCE_STEP[item.status]
  return <div><div role="progressbar" aria-label={`${item.from_member}付給${item.to_member}的進度`} aria-valuemin={0} aria-valuemax={3} aria-valuenow={step} aria-valuetext={REMITTANCE_LABELS[item.status]} className="flex gap-0.5 min-w-14">{[1, 2, 3].map(n => <span key={n} className={`h-1.5 flex-1 rounded ${n <= step ? item.status === 'confirmed' ? 'bg-emerald-600' : 'bg-blue-500' : 'bg-zinc-200'}`} />)}</div><p translate="no" className="text-[11px] text-zinc-500 whitespace-nowrap mt-1">{REMITTANCE_LABELS[item.status]}</p></div>
}
function TransferRows({ item, identity, money, exchange, actions, details, confirmation }: { item: SettlementItem; identity: string; money: string; exchange: string | null; actions: React.ReactNode; details: React.ReactNode; confirmation: React.ReactNode }) {
  return <><tr className="border-t border-zinc-200"><td translate="no" className="p-3">{item.from_member}{item.from_member === identity ? '（你）' : ''}</td><td translate="no" className="p-3">{item.to_member}{item.to_member === identity ? '（你）' : ''}</td><td translate="no" className="p-3 font-semibold tabular-nums">{money}{exchange && <p className="text-xs text-zinc-400 font-normal">{exchange}</p>}</td><td className="p-3"><Status item={item} /></td><td className="p-3">{actions}</td></tr><tr><td colSpan={5} className="px-3 pb-3">{details}</td></tr>{confirmation && <tr><td colSpan={5} className="p-3">{confirmation}</td></tr>}</>
}

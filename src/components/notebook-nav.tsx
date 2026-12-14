'use client'

import { useEffect, useRef } from 'react'
import Link from 'next/link'

const tabs = [
  { key: 'expenses', label: '費用', suffix: '' },
  { key: 'settlement', label: '結算', suffix: '/settlement' },
  { key: 'remittance', label: '分攤確認', suffix: '/remittance' },
  { key: 'collection', label: '收款資訊', suffix: '?tab=collection' },
  { key: 'flights', label: '航班資訊', suffix: '/flights' },
  { key: 'checklist', label: 'Checklist', suffix: '/checklist' },
] as const

type NotebookTab = typeof tabs[number]['key']

export function NotebookNav({ notebookId, active, wide = false }: {
  notebookId: string
  active: NotebookTab
  wide?: boolean
}) {
  const navigation = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const container = navigation.current
    const selected = container?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!container || !selected) return
    // Scroll only the tab strip so the selected tab is visible on phones.
    container.scrollLeft = selected.offsetLeft - container.offsetLeft
      - (container.clientWidth - selected.clientWidth) / 2
  }, [active])

  return <nav aria-label="記帳本分頁" className="bg-white border-b border-zinc-200 px-4">
    <div ref={navigation} className={`${wide ? 'max-w-5xl' : 'max-w-2xl'} mx-auto flex gap-1 overflow-x-auto`}>
      {tabs.map(tab => <Link
        key={tab.key}
        translate="no"
        href={`/notebook/${notebookId}${tab.suffix}`}
        aria-current={active === tab.key ? 'page' : undefined}
        className={`shrink-0 px-4 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${active === tab.key
          ? 'border-indigo-600 text-indigo-600'
          : 'border-transparent text-zinc-500 hover:text-zinc-800'}`}
      >{tab.label}</Link>)}
    </div>
  </nav>
}

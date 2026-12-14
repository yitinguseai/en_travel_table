import type { RemittanceStatus, SettlementItem } from '@/types'
export const REMITTANCE_LABELS: Record<RemittanceStatus, string> = {
  unpaid: '① 待付款', paid: '② 待收款確認', confirmed: '③ 已完成',
}
export const REMITTANCE_STEP: Record<RemittanceStatus, number> = { unpaid: 1, paid: 2, confirmed: 3 }
export function canChangeRemittance(item: Pick<SettlementItem, 'from_member' | 'to_member' | 'status'>, actor: string, target: RemittanceStatus) {
  if (!actor) return false
  return (item.status === 'unpaid' && target === 'paid' && actor === item.from_member)
    || (item.status === 'paid' && target === 'confirmed' && actor === item.to_member)
    || (item.status === 'confirmed' && target === 'paid' && actor === item.to_member)
}

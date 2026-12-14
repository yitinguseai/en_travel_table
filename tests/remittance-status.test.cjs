const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')
function load(file, mocks = {}) {
  const compiled = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
  const context = { exports: {}, require: name => name in mocks ? mocks[name] : require(name) }
  vm.runInNewContext(compiled, context)
  return context.exports
}
const policy = load('src/lib/remittance-status.ts')
const notebookId = '058d2f96-f572-4a21-99ad-c04ef777a9f1'
const itemId = '058d2f96-f572-4a21-99ad-c04ef777a9f2'
const original = { id: itemId, notebook_id: notebookId, from_member: '小安', to_member: '小美', status: 'unpaid', proof_url: 'https://example.com/proof.png' }
const params = { params: Promise.resolve({ id: itemId }) }

test('狀態矩陣：限付款、確認收款、撤回收款確認三種操作', () => {
  const allowed = new Set(['unpaid/paid/小安', 'paid/confirmed/小美', 'confirmed/paid/小美'])
  for (const from of ['unpaid', 'paid', 'confirmed']) for (const target of ['unpaid', 'paid', 'confirmed']) for (const actor of ['', '小安', '小美', '旁觀者']) {
    assert.equal(policy.canChangeRemittance({ ...original, status: from }, actor, target), allowed.has(`${from}/${target}/${actor}`), `${from}/${target}/${actor}`)
  }
})
function setup(item = original, race = false) {
  const calls = []; let queries = 0
  const db = { from(table) {
    const index = queries++
    const chain = {}
    for (const method of ['select', 'eq', 'update']) chain[method] = (...args) => { calls.push({ index, method, args }); return chain }
    chain.maybeSingle = async () => ({ error: null, data: index === 0 ? item : race ? null : { ...item, status: 'paid' } })
    return chain
  } }
  const route = load('src/app/api/settlement/[id]/route.ts', { '@/lib/project': { TABLES: { settlement_items: 'yt001_settlement_items' } }, '@/lib/remittance-status': policy, '@/lib/supabase/server': { createClient: () => db } })
  return { patch: body => route.PATCH({ json: async () => body }, params), calls }
}
const request = { notebook_id: notebookId, actor: '小安', expected_status: 'unpaid', status: 'paid' }
test('付款更新以記帳本及原始狀態限制，保留原有憑證', async () => {
  const { patch, calls } = setup()
  assert.equal((await patch(request)).status, 200)
  const update = calls.find(c => c.method === 'update').args[0]
  assert.equal(update.status, 'paid')
  assert.equal('proof_url' in update, false)
  assert(calls.some(c => c.index === 1 && c.method === 'eq' && c.args[0] === 'status' && c.args[1] === 'unpaid'))
  assert(calls.some(c => c.index === 1 && c.method === 'eq' && c.args[0] === 'notebook_id' && c.args[1] === notebookId))
})
test('誤按收款只退回 paid，不清除憑證', async () => {
  const { patch, calls } = setup({ ...original, status: 'confirmed' })
  assert.equal((await patch({ ...request, actor: '小美', expected_status: 'confirmed', status: 'paid' })).status, 200)
  assert.equal('proof_url' in calls.find(c => c.method === 'update').args[0], false)
})
test('他人及錯誤步驟被拒絕，沒有更新', async () => {
  for (const body of [{ ...request, actor: '旁觀者' }, { ...request, actor: '小美', status: 'confirmed' }]) {
    const { patch, calls } = setup()
    assert.equal((await patch(body)).status, 403)
    assert.equal(calls.some(c => c.method === 'update'), false)
  }
})
test('過期畫面、競態更新回傳 409', async () => {
  const stale = setup({ ...original, status: 'paid' })
  assert.equal((await stale.patch(request)).status, 409)
  assert.equal(stale.calls.some(c => c.method === 'update'), false)
  assert.equal((await setup(original, true).patch(request)).status, 409)
})
test('翻譯後的狀態值回傳 400，查無款項回傳 404', async () => {
  const invalid = setup()
  assert.equal((await invalid.patch({ ...request, status: '已付款' })).status, 400)
  assert.equal(invalid.calls.length, 0)
  assert.equal((await setup(null).patch(request)).status, 404)
})

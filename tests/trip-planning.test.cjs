const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')
function load(file, mocks = {}) {
  const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
  const context = { exports: {}, require: name => name in mocks ? mocks[name] : require(name) }
  vm.runInNewContext(source, context)
  return context.exports
}
const schemas = load('src/lib/trip-planning.ts')
const valid = { person_name: ' 小安 ', departure_at: '2027-01-15T08:50', departure_airport: 'TPE', return_at: null, return_airport: '', hotel: '東京上野飯店' }
const uuid = '058d2f96-f572-4a21-99ad-c04ef777a9f1'
const itemId = '058d2f96-f572-4a21-99ad-c04ef777a9f2'
const context = { params: Promise.resolve({ id: uuid }) }

test('航班輸入：姓名去空白；回程成對；日期及長度驗證', () => {
  assert.equal(schemas.flightInput.parse(valid).person_name, '小安')
  for (const input of [{ ...valid, person_name: ' ' }, { ...valid, return_at: '2027-01-19T08:50' }, { ...valid, departure_at: '錯誤日期' }, { ...valid, departure_at: '2027-02-30T08:50' }, { ...valid, hotel: 'a'.repeat(201) }]) assert.equal(schemas.flightInput.safeParse(input).success, false)
  assert.equal(schemas.checklistInput.safeParse({ title: ' ' }).success, false)
  assert.equal(schemas.checklistUpdate.safeParse({ item_id: itemId, is_completed: 'true' }).success, false)
})
function setup(route, blocked = false) {
  const calls = []
  const chain = { then(resolve) { return Promise.resolve({ data: { id: itemId }, error: null }).then(resolve) } }
  for (const method of ['from', 'update', 'insert', 'delete', 'eq', 'select', 'maybeSingle']) chain[method] = (...args) => { calls.push([method, ...args]); return chain }
  const routes = load(route, {
    '@/lib/project': { TABLES: { flights: 'yt001_flights', checklist_items: 'yt001_checklist_items' } },
    '@/lib/trip-planning': schemas,
    '@/lib/trip-api': { tripContext: async () => blocked ? { response: new Response('{}', { status: 409 }) } : { db: chain }, tripError: () => new Response('{}', { status: 500 }) },
  })
  return { routes, calls }
}
test('航班更新依 item_id + notebook_id 篩選，並保留飯店', async () => {
  const { routes, calls } = setup('src/app/api/notebooks/[id]/flights/route.ts')
  const response = await routes.PUT({ json: async () => ({ ...valid, item_id: itemId }) }, context)
  assert.equal(response.status, 200)
  assert(calls.some(c => c[0] === 'eq' && c[1] === 'notebook_id' && c[2] === uuid))
  assert(calls.some(c => c[0] === 'eq' && c[1] === 'id' && c[2] === itemId))
  assert.equal(calls.find(c => c[0] === 'update')[1].hotel, valid.hotel)
})
test('Checklist 切換及刪除限定記帳本', async () => {
  for (const method of ['PATCH', 'DELETE']) {
    const { routes, calls } = setup('src/app/api/notebooks/[id]/checklist/route.ts')
    const response = await routes[method]({ json: async () => ({ item_id: itemId, is_completed: true }) }, context)
    assert.equal(response.status, 200)
    assert(calls.some(c => c[0] === 'eq' && c[1] === 'notebook_id' && c[2] === uuid))
  }
})
test('關閉記帳本拒絕寫入，不呼叫資料表修改', async () => {
  const { routes, calls } = setup('src/app/api/notebooks/[id]/flights/route.ts', true)
  assert.equal((await routes.POST({ json: async () => valid }, context)).status, 409)
  assert.equal(calls.length, 0)
})
test('無效輸入在接觸資料庫前回傳 400', async () => {
  const { routes, calls } = setup('src/app/api/notebooks/[id]/checklist/route.ts')
  assert.equal((await routes.PATCH({ json: async () => ({ item_id: itemId, is_completed: '已完成' }) }, context)).status, 400)
  assert.equal(calls.length, 0)
})

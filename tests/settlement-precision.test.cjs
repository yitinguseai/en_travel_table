const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm'), ts = require('typescript')
const code = ts.transpileModule(fs.readFileSync('src/lib/settlement.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
const context = { exports: {}, crypto: require('node:crypto') }; vm.runInNewContext(code, context)
const { generateTransferList } = context.exports
function balance(member, net, currency = 'RMB') { return { member, net, currency, paid: Math.max(0, net), owed: Math.max(0, -net) } }
test('三位小數的人民幣結算與截圖相符', () => {
  const rows = generateTransferList([balance('湲湲', -119.849), balance('Ting', 240.388), balance('恩', -120.539)], { RMB: 3 })
  assert.equal(rows.length, 2)
  assert.equal(rows.find(r => r.from_member === '湲湲').amount, 119.849)
  assert.equal(rows.find(r => r.from_member === '恩').amount, 120.539)
  assert.equal(Math.round(rows.reduce((s,r) => s+r.amount,0)*1000), 240388)
})
test('保留最小單位，不遺漏 0.01；台幣零位小數', () => {
  assert.equal(generateTransferList([balance('A', -.01), balance('B', .01)])[0].amount, .01)
  assert.equal(generateTransferList([balance('A', -1804, 'TWD'), balance('B', 1804, 'TWD')], { TWD: 0 })[0].amount, 1804)
})
test('浮點殘差不產生幽靈轉帳', () => {
  assert.equal(generateTransferList([balance('A', 1e-12), balance('B', -1e-12)], { RMB: 3 }).length, 0)
})

const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript')
const source=ts.transpileModule(fs.readFileSync('src/lib/notebook-session.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const ctx={exports:{},require,Buffer,process:{env:{NOTEBOOK_SESSION_SECRET:'test-key-for-notebook-session-only'}}};vm.runInNewContext(source,ctx)
const {signSession,verifySession,setNotebookSession}=ctx.exports
const now=1700000000000
 test('解鎖簽章僅對指定記帳本與密碼有效',()=>{const t=signSession('bookA','hashA',now);assert(verifySession(t,'bookA','hashA',now));assert(!verifySession(t,'bookB','hashA',now));assert(!verifySession(t,'bookA','hashB',now));assert(!verifySession(t+'x','bookA','hashA',now));assert(!verifySession(t,'bookA','hashA',now+86400001));assert(!verifySession(undefined,'bookA','hashA',now));assert(!Buffer.from(t.split('.')[0],'base64url').toString().includes('hashA'))})
 test('解鎖 Cookie 為 HttpOnly／SameSite，HTTPS 加 Secure',()=>{let cookie;setNotebookSession({cookies:{set:(...args)=>cookie=args}},{nextUrl:{protocol:'https:'}},'bookA','hashA');assert(cookie[2].httpOnly);assert(cookie[2].secure);assert.equal(cookie[2].sameSite,'lax');assert.equal(cookie[2].maxAge,86400)})

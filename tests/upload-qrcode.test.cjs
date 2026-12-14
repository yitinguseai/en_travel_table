const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm'), ts = require('typescript')
function load(file,mocks={}){const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;const ctx={exports:{},crypto:require('node:crypto'),require:name=>name in mocks?mocks[name]:require(name)};vm.runInNewContext(code,ctx);return ctx.exports;}
test('中文姓名與副檔名不會產生無效 Storage key',async()=>{
 const paths=[];const bucket={upload:async(path)=>{paths.push(path);return {data:{path},error:null}},getPublicUrl:path=>({data:{publicUrl:'https://example.com/'+path}})};
 const route=load('src/app/api/upload/qrcode/route.ts',{'@/lib/upload':load('src/lib/upload.ts'),'@/lib/project':{BUCKETS:{qrcodes:'yt001-qrcodes'}},'@/lib/supabase/server':{createClient:()=>({storage:{from:()=>bucket}})}});
 const form=new FormData();form.set('notebook_id','test-notebook');form.set('member_name','中文測試');form.set('file',new File(['test'],'測試.圖片',{type:'image/png'}));
 const r=await route.POST({formData:async()=>form});assert.equal(r.status,200);assert.match(paths[0],/^test-notebook\/[a-f0-9-]+\.png$/);assert(!paths[0].includes('中文'));
});

import { pathToFileURL } from 'node:url'

export async function checkSupabaseHealth({ url, key, fetchImpl = fetch }) {
  if (!url || !key) throw new Error('缺少 SUPABASE_URL 或 SUPABASE_ANON_KEY。')
  const endpoint = new URL(url)
  if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password) {
    throw new Error('SUPABASE_URL 必須為不含登入資訊的 HTTPS 網址。')
  }
  endpoint.pathname = '/rest/v1/yt001_health_check'
  endpoint.search = '?select=project_code,status&project_code=eq.YT001&limit=1'
  endpoint.hash = ''
  const response = await fetchImpl(endpoint, {
    headers: { apikey: key, Accept: 'application/json' },
    signal: AbortSignal.timeout(15_000),
    redirect: 'error',
  })
  if (!response.ok) throw new Error(`健康檢查失敗：HTTP ${response.status}。`)
  const rows = await response.json()
  if (!Array.isArray(rows) || rows.length !== 1 ||
      rows[0].project_code !== 'YT001' || rows[0].status !== 'ok') {
    throw new Error('健康檢查資料缺少 YT001 / ok，請確認已執行健康檢查 SQL。')
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let success = false
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      await checkSupabaseHealth({
        url: process.env.SUPABASE_URL,
        key: process.env.SUPABASE_ANON_KEY,
      })
      console.log('YT001 Supabase 健康檢查成功。')
      success = true
      break
    } catch {
      // 不輸出請求資訊、金鑰或伺服器回應內容。
      console.error(`健康檢查第 ${attempt} 次失敗；請檢查服務狀態、Secrets 與健康檢查 SQL。`)
      if (attempt < 3) await new Promise(resolve => setTimeout(resolve, 5000))
    }
  }
  if (!success) process.exitCode = 1
}

// 上課前/部署前煙霧測試(零相依,Node 24 友善)。
//   npm test            內容(旅程資料齊備、分類有效、網址合法)+ 檔案接線
//   npm test -- --offline  再加:build → site/ 內 PWA app shell 齊備(可離線)
// 失敗會列出問題並 exit 1。
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { spawnSync } from 'node:child_process'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const errors = []
const fail = (m) => errors.push(m)
const read = (rel) => readFileSync(join(root, rel), 'utf8')

// —— 1. 旅程資料 ——
const { CATEGORIES, JOURNEYS, COLLECTIONS } = await import('../src/data.js').catch(
  (e) => {
    fail('src/data.js 無法載入(語法錯誤?):' + e.message)
    return { CATEGORIES: [], JOURNEYS: [], COLLECTIONS: {} }
  }
)

const catIds = new Set(CATEGORIES.map((c) => c.id))
if (CATEGORIES.length === 0) fail('CATEGORIES 是空的')
const collections = COLLECTIONS || {}

// 共用:檢一張卡片(直達 / 合輯 / 敬請期待)。soon 可省略 url;合輯卡片要指到存在的合輯。
function checkCard(j, where, seen) {
  if (!j || typeof j !== 'object') {
    fail(`${where} 不是物件`)
    return
  }
  if (!j.id) fail(`${where} 缺 id`)
  else if (seen.has(j.id)) fail(`${where} id 重複:${j.id}`)
  else seen.add(j.id)
  if (!j.name) fail(`${where} 缺 name`)
  if (!j.color) fail(`${where} 缺 color`)
  if (j.collection) {
    if (!collections[j.collection])
      fail(`${where} 指向不存在的合輯 collection "${j.collection}"`)
  } else if (j.route) {
    // 大廳內頁卡片(hash 路由,如金句複習 #/verses)——不連外部遊戲,不需要 http url。
    if (!/^[\w-]+$/.test(j.route))
      fail(`${where} 的 route "${j.route}" 不是合法的 hash 路由代號`)
  } else if (!j.soon) {
    if (!j.url) fail(`${where} 不是 soon、也不是合輯/內頁,卻沒有 url`)
    else if (!/^https?:\/\//.test(j.url))
      fail(`${where} 的 url 不是 http(s) 開頭:${j.url}`)
  }
}

const seen = new Set()
for (const [i, j] of JOURNEYS.entries()) {
  const where = `JOURNEYS[${i}] (${j && j.id ? j.id : '無 id'})`
  checkCard(j, where, seen)
  if (j && j.category && !catIds.has(j.category))
    fail(`${where} 的 category "${j.category}" 不在 CATEGORIES`)
  else if (j && !j.category) fail(`${where} 缺 category`)
}

// 每個合輯卡片都要有對應 COLLECTIONS;每個合輯的關卡各自檢查(id 在合輯內唯一)。
const referenced = new Set(JOURNEYS.filter((j) => j.collection).map((j) => j.collection))
for (const [key, col] of Object.entries(collections)) {
  const where = `COLLECTIONS["${key}"]`
  if (!col || typeof col !== 'object') {
    fail(`${where} 不是物件`)
    continue
  }
  if (!col.title) fail(`${where} 缺 title`)
  if (!Array.isArray(col.items) || col.items.length === 0)
    fail(`${where} 沒有 items`)
  const seenItem = new Set()
  for (const [i, it] of (col.items || []).entries())
    checkCard(it, `${where}.items[${i}] (${it && it.id ? it.id : '無 id'})`, seenItem)
  if (!referenced.has(key))
    fail(`${where} 沒有任何 JOURNEYS 卡片連到它(孤兒合輯)`)
}

// —— 2. 檔案接線(referenced assets 真的存在) ——
const mustExist = [
  'index.html',
  'styles.css',
  'src/main.js',
  'src/data.js',
  'src/scoreboard.js',
  'public/sw.js',
  'public/season.js',
  'public/manifest.webmanifest',
  'public/icon.svg',
  'public/favicon.svg',
]
for (const f of mustExist) if (!existsSync(join(root, f))) fail(`缺檔案:${f}`)

const html = existsSync(join(root, 'index.html')) ? read('index.html') : ''
if (!/manifest\.webmanifest/.test(html)) fail('index.html 沒有連結 manifest')
if (!/src\/main\.js/.test(html)) fail('index.html 沒有載入 src/main.js')

// —— 3. Service Worker app shell 清單 ——
const sw = existsSync(join(root, 'public/sw.js')) ? read('public/sw.js') : ''
if (!/const\s+CACHE\s*=/.test(sw)) fail('sw.js 沒有 CACHE 版本號')
for (const need of ['/', '/styles.css', '/src/main.js', '/src/data.js', '/src/scoreboard.js', '/src/verses.js', '/src/verseData.js', '/season.js'])
  if (!sw.includes(`'${need}'`))
    fail(`sw.js 的預快取清單 CORE 漏了 ${need}(離線會缺檔)`)

// —— 4.(可選)--offline:build 後檢查 site/ 齊備 ——
if (process.argv.includes('--offline')) {
  const r = spawnSync('node', ['scripts/bundle-static.mjs'], {
    cwd: root,
    encoding: 'utf8',
  })
  if (r.status !== 0) fail('build 失敗:' + (r.stderr || r.stdout))
  else {
    for (const f of [
      'index.html',
      'styles.css',
      'src/main.js',
      'src/data.js',
      'sw.js',
      'season.js',
      'manifest.webmanifest',
      'icon.svg',
      'favicon.svg',
      'icons/pwa-192x192.png',
      'icons/pwa-512x512.png',
      'icons/maskable-512x512.png',
    ]) {
      if (!existsSync(join(root, 'site', f)))
        fail(`build 後 site/ 缺 ${f}(離線會缺檔)`)
    }
  }
}

// —— kind 玩法欄位守門(2026-07-07 新規矩進 CI:可玩卡必標 kind,值必在 bytype.js 家族表) ——
//    沒標=不會出現在 #/bytype 玩法索引(隱形關卡);打錯字=索引碎裂。以前只靠人記得,現在 push 必驗。
const { GROUPS } = await import('../src/bytype.js').catch(() => ({ GROUPS: [] }))
const validKinds = new Set((GROUPS || []).flatMap((g) => g.kinds.map(([k]) => k)))
if (!validKinds.size) fail('bytype.js 的 GROUPS 載入失敗(kind 守門沒得驗)')
const usedKinds = new Set()
const checkKind = (item, where) => {
  if (!item || !item.url || item.soon) return // route 卡/敬請期待不強制
  if (!item.kind) return fail(`${where} 有 url 但沒標 kind(隱形關卡:不會出現在依玩法瀏覽)`)
  if (!validKinds.has(item.kind)) return fail(`${where} 的 kind "${item.kind}" 不在 bytype.js 家族表(打錯字?或忘了補家族表)`)
  usedKinds.add(item.kind)
}
JOURNEYS.forEach((j, i) => checkKind(j, `JOURNEYS[${i}](${(j && j.id) || '無 id'})`))
for (const [key, c] of Object.entries(collections))
  (c.items || []).forEach((it, i) => checkKind(it, `COLLECTIONS["${key}"].items[${i}](${(it && it.id) || (it && it.name) || '無 id'})`))
const deadKinds = [...validKinds].filter((k) => !usedKinds.has(k) && !['versepuzzle', 'versequiz'].includes(k)) // 這兩個是 #/verses 內頁固定收錄
if (deadKinds.length) console.log(`  (提醒:家族表有 ${deadKinds.length} 個沒卡片使用的 kind:${deadKinds.join('、')}——死分類或關卡還沒上)`)

// —— 🏷 版號一致(1113):畫面版號唯一來源 = index.html 的 APP_VERSIONS[0];它必須等於 public/sw.js 的快取名 ——
//    不一致的後果:頁尾說 v134、手機實際跑的是 v133 的快取(或反過來),而且沒有任何紅燈。
//    改版 SOP:APP_VERSIONS 最前面插一筆(今天日期)+ sw.js 的 CACHE 一起 +1。
const swVer = (/['"]hfpc-hub-(v\d+)['"]/.exec(sw) || [])[1]
if (!swVer) fail('public/sw.js 找不到 hfpc-hub-vN 形式的 CACHE 名(巡檢工具在讀這個格式,不要改)')
let appVersions = null
{
  const m = /var\s+APP_VERSIONS\s*=\s*(\[[\s\S]*?\n\s*\]);/.exec(html)
  if (!m) fail('index.html 找不到 var APP_VERSIONS = [ … ];(更新紀錄陣列)')
  else {
    try { appVersions = JSON.parse(m[1]) } catch (e) { fail('index.html 的 APP_VERSIONS 不是合法 JSON(要雙引號、最後一筆後面不加逗號):' + e.message) }
  }
}
if (appVersions) {
  const top = appVersions[0] || {}
  if (swVer && top.v !== swVer)
    fail(`版號不一致:更新紀錄第一筆是 ${top.v},public/sw.js 是 hfpc-hub-${swVer}(改版要兩處一起改)`)
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(top.d || '')
  const real = dm && (() => {
    const dt = new Date(Date.UTC(+dm[1], +dm[2] - 1, +dm[3]))
    return dt.getUTCFullYear() === +dm[1] && dt.getUTCMonth() === +dm[2] - 1 && dt.getUTCDate() === +dm[3]
  })()
  if (!real) fail(`更新紀錄第一筆的日期「${top.d}」不是真的日期(格式 YYYY-MM-DD)`)
  else {
    const now = new Date()
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    if (top.d > today) fail(`更新紀錄第一筆的日期 ${top.d} 晚於今天 ${today}(寫成未來日期了)`)
  }
  if (!top.t || !String(top.t).trim()) fail('更新紀錄第一筆沒有白話說明 t')
  for (const [i, r] of appVersions.entries())
    if (!r || !r.v || !r.d || !r.t) fail(`更新紀錄第 ${i + 1} 筆缺 v / d / t`)
}
// 頁尾常駐列要在,而且畫面上不准手寫第二份版號(字樣一律由 APP_VERSIONS[0] 產生)
if (!/id="appVerFoot"/.test(html)) fail('index.html 頁尾缺常駐的「版本 vN(日期)· 更新紀錄」那一列(#appVerFoot)')
const handWritten = html.match(/版本\s*v\d+/g)
if (handWritten) fail(`index.html 有手寫的版號字樣 ${handWritten.join('、')}——版號只能從 APP_VERSIONS[0] 產生`)
for (const id of ['appVerOpen', 'appVerTitle']) {
  const label = (new RegExp(`id="${id}"[^>]*>([^<]*)<`).exec(html) || [])[1] || ''
  if (!/更新紀錄/.test(label)) fail(`index.html #${id} 的字是「${label.trim()}」——1113 起統一叫「更新紀錄」(不叫改版簡歷)`)
}

// —— 🎄 聖誕季自動換裝(1127):season.js 日期邊界 + 網頁 <head> 有載入它(放 body 尾巴會先閃一下平常的樣子) ——
{
  const { runInNewContext } = await import('node:vm')
  const sandbox = { location: { search: '' }, document: null }
  sandbox.window = sandbox
  runInNewContext(read('public/season.js'), sandbox)
  const on = (y, m, d) => sandbox.isXmasSeason(new Date(y, m - 1, d, 12))
  const cases = [
    [2026, 11, 28, false], [2026, 11, 29, true], // 2026 聖誕在週五 => 將臨期 11/29 開始
    [2026, 12, 25, true], [2026, 12, 31, true], [2027, 1, 6, true], [2027, 1, 7, false],
    [2022, 11, 26, false], [2022, 11, 27, true], // 2022 聖誕在週日 => 11/27 開始
    [2027, 11, 27, false], [2027, 11, 28, true], // 2027 聖誕在週六 => 11/28 開始
    [2026, 7, 1, false], [2026, 10, 31, false], [2027, 2, 1, false],
  ]
  for (const [y, m, d, want] of cases)
    if (on(y, m, d) !== want) fail(`聖誕季日期錯:${y}/${m}/${d} 應該${want ? '' : '不'}是聖誕季`)
  const at = html.indexOf('src="/season.js"')
  if (at < 0 || at > html.indexOf('</head>')) fail('index.html 要在 <head> 載入 season.js(放後面會先閃一下平常的樣子)')
  if (html.indexOf('src="/season.js"') > html.indexOf('href="/styles.css"')) fail('season.js 要放在 styles.css 前面')
  if (!/html\.xmas\s/.test(read('styles.css'))) fail('styles.css 缺 html.xmas 聖誕季裝飾段')
  // v138(1130 /peer-review 抓到):頁面開著跨過 1/6 要換回;?xmas= 只認 0 與 1;列印四樣裝飾都要藏
  // v139(1201 /peer-review 第 2 次抓到):視窗與文件的事件表分開(pageshow 只會在視窗上來、visibilitychange 只會在文件上來,
  //   綁錯對象真瀏覽器不會動,共用一張表的假環境卻會綠);整夜開在最前面沒動 ⇒ 靠每分鐘那一次;列印要驗「真的藏了」不只驗選擇器在不在。
  const boot = (search, now) => {
    const cls = new Set(), W = {}, Dc = {}, ticks = []
    let t = now
    const reg = L => (e, f) => { (L[e] ||= []).push(f) }
    class FakeDate extends Date { constructor(...a) { if (a.length) super(...a); else super(t) } }
    const doc = { hidden: false, addEventListener: reg(Dc),
      documentElement: { classList: { add(c) { cls.add(c) },
        toggle(c, v) { if (v === undefined) v = !cls.has(c); if (v) cls.add(c); else cls.delete(c); return v } } } }
    const s = { location: { search }, document: doc, addEventListener: reg(W), Date: FakeDate, URLSearchParams,
      setInterval: (f, ms) => { ticks.push({ f, ms }); return ticks.length } }
    s.window = s
    runInNewContext(read('public/season.js'), s)
    return { has: () => cls.has('xmas'), at: v => { t = v }, doc, ticks,
      win: e => (W[e] || []).forEach(f => f()), docFire: e => (Dc[e] || []).forEach(f => f()), nW: e => (W[e] || []).length, nD: e => (Dc[e] || []).length }
  }
  const D = (y, m, d) => new Date(y, m - 1, d, 12).getTime()
  const b = boot('', D(2027, 1, 6))
  if (!b.has()) fail('season.js:1/6 開頁應該有聖誕裝飾(不然後面「跨到 1/7 拿掉」是空測)')
  if (b.nW('pageshow') !== 1 || b.nD('pageshow') !== 0) fail('season.js:pageshow 要綁在視窗上(綁在文件上瀏覽器不會通知)')
  if (b.nD('visibilitychange') !== 1 || b.nW('visibilitychange') !== 0) fail('season.js:visibilitychange 要綁在文件上')
  b.at(D(2027, 1, 7)); b.doc.hidden = true; b.docFire('visibilitychange')
  if (!b.has()) fail('season.js:頁面被切到背景(hidden)時不該重判,回到前景才判')
  b.doc.hidden = false; b.docFire('visibilitychange')
  if (b.has()) fail('season.js:頁面開著跨到 1/7、叫回前景時沒拿掉聖誕裝飾')
  b.at(D(2027, 11, 28)); b.win('pageshow')
  if (!b.has()) fail('season.js:pageshow 遇到將臨期沒換上聖誕裝飾')
  const n = boot('', D(2027, 1, 6))   // 整夜開在最前面沒動:pageshow 與 visibilitychange 都不會來
  if (n.ticks.length !== 1 || !(n.ticks[0].ms > 0 && n.ticks[0].ms <= 600000)) fail('season.js:要有一個定時重判(十分鐘內一次),整夜開在最前面才換得回來')
  else { n.at(D(2027, 1, 7)); n.ticks[0].f(); if (n.has()) fail('season.js:整夜開在最前面跨到 1/7,定時重判沒拿掉聖誕裝飾') }
  const f1 = boot('?xmas=1', D(2026, 7, 1))
  if (!f1.has()) fail('season.js:?xmas=1 沒強制打開')
  f1.win('pageshow'); f1.docFire('visibilitychange'); f1.ticks.forEach(k => k.f())
  if (!f1.has()) fail('season.js:?xmas=1 強制打開後,重判把裝飾拿掉了')
  if (boot('?a=b&xmas=0', D(2026, 12, 25)).has()) fail('season.js:?xmas=0 沒強制關掉')
  for (const q of ['?xmas=1x', '?xmas=1.5', '?xmas=1-']) if (boot(q, D(2026, 7, 1)).has()) fail(`season.js:${q} 不該算強制打開`)
  // 列印:把樣式表裡每一個 @media print 區塊拆成「選擇器 → 宣告」,逐樣驗宣告真的把裝飾藏掉(註解先拿掉,免得註解裡的字被當成規則)
  const printRules = cssText => {
    const css = cssText.replace(/\/\*[\s\S]*?\*\//g, ''), out = []
    for (let i = css.indexOf('@media print'); i >= 0; i = css.indexOf('@media print', i + 1)) {
      const open = css.indexOf('{', i)
      let depth = 1, j = open + 1
      for (; j < css.length && depth > 0; j++) { if (css[j] === '{') depth++; else if (css[j] === '}') depth-- }
      for (const m of css.slice(open + 1, j - 1).matchAll(/([^{}]+)\{([^{}]*)\}/g))
        for (const sel of m[1].split(',')) out.push({ sel: sel.trim().replace(/\s+/g, ' '), decl: m[2].replace(/\s+/g, '') })
    }
    return out
  }
  const pr = printRules(read('styles.css'))
  for (const [sel, want] of [['html.xmas body::before', 'display:none'], ['html.xmas .hero::before', 'background-image:none'],
    ['html.xmas .grid > .card::after', 'display:none'], ['html.xmas .foot p:first-child::before', 'display:none']])
    if (!pr.some(r => r.sel === sel && r.decl.split(';').includes(want)))
      fail(`styles.css 列印規則沒把聖誕裝飾「${sel}」藏掉(@media print 裡要有 ${want})`)
}

// —— 結果 ——
if (errors.length) {
  console.error(`✗ 煙霧測試失敗(${errors.length}):`)
  for (const e of errors) console.error('  - ' + e)
  process.exit(1)
}
const colItems = Object.values(collections).reduce(
  (n, c) => n + ((c && c.items && c.items.length) || 0),
  0
)
console.log(
  `✓ 煙霧測試通過:${JOURNEYS.length} 張首頁卡片、${CATEGORIES.length} 個分類、` +
    `${Object.keys(collections).length} 個合輯(共 ${colItems} 關),接線與離線清單齊備。`
)

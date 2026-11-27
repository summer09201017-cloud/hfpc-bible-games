// 進入點:把 data.js 的旅程清單畫成「分類 + 卡片牆」。
// 純讀資料、不含遊戲邏輯;點直達卡片就連到各遊戲網址,點合輯卡片就就地展開那組關卡。
import { CATEGORIES, JOURNEYS, COLLECTIONS, EGG } from './data.js'
import { renderScoreboard } from './scoreboard.js'
import { renderVerses, dailyStrip } from './verses.js'
import { renderByType, GROUPS } from './bytype.js'

// 視覺語言 A(1007):卡片角標(.card__eyebrow)顯示玩法名稱——從 bytype 家族表查 kind,不另寫一份。
const KIND_NAME = Object.fromEntries(GROUPS.flatMap((g) => g.kinds.map(([id, name]) => [id, name])))

const app = document.getElementById('app')

// —— 換色外皮:9 種背景皮,localStorage 記住;沒選過的新訪客預設「聖誕金」(xmas,見下面 savedTheme;1127 起,之前是墨綠夜)。
//    cream 暖米白 = :root(不設 data-theme)。(1113 更正:這行舊註解寫「預設淺天藍」,與程式不符) ——
const THEMES = [
  { id: 'xmas', name: '聖誕金', sw: 'linear-gradient(135deg,#166534 0%,#f5c542 50%,#b91c1c 100%)' },
  { id: 'cream', name: '暖米白', sw: 'linear-gradient(135deg,#fdfaf3,#f4ead6)' },
  { id: 'sky', name: '淺天藍', sw: 'linear-gradient(135deg,#f0f7fd,#dbeafe)' },
  { id: 'mint', name: '淺薄荷綠', sw: 'linear-gradient(135deg,#f1f8f2,#e0f0e6)' },
  { id: 'apricot', name: '暖杏橘', sw: 'linear-gradient(135deg,#fdf3ea,#fbe6d2)' },
  { id: 'night', name: '深藍夜間', sw: 'linear-gradient(135deg,#1d4a73,#0a1b2e)' },
  { id: 'purple', name: '深紫夜', sw: 'linear-gradient(135deg,#4a1a2a,#140d1c)' },
  { id: 'deepgreen', name: '墨綠夜', sw: 'linear-gradient(135deg,#0e3b2e,#07211a)' },
  { id: 'navy', name: '奧運深藍', sw: 'linear-gradient(135deg,#15426b,#09131d)' },
]
const THEME_KEY = 'hub-theme'
function applyTheme(id) {
  // 預設皮(cream 暖米白)沒有對應的 [data-theme] 規則 → 清掉 data-theme,直接用 :root 預設。
  if (id && id !== 'cream') document.documentElement.dataset.theme = id
  else delete document.documentElement.dataset.theme
  try { localStorage.setItem(THEME_KEY, id) } catch {}
  document.querySelectorAll('.theme-pick__dot').forEach((d) =>
    d.setAttribute('aria-pressed', String(d.dataset.theme === id)),
  )
}
function renderThemePick() {
  const slot = document.getElementById('theme-slot')
  if (!slot) return
  slot.innerHTML = ''
  for (const t of THEMES) {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'theme-pick__dot'
    b.dataset.theme = t.id
    b.style.background = t.sw
    b.title = `背景:${t.name}`
    b.setAttribute('aria-label', `背景顏色:${t.name}`)
    b.addEventListener('click', () => applyTheme(t.id))
    slot.appendChild(b)
  }
}
// 1127 一次性遷移:以前每個新訪客第一次進站就被自動存成 deepgreen,分不出誰真選過 ⇒ 還沒遷移過且存的是 deepgreen,改存 xmas;
// 不管有沒有改都寫入記號,之後使用者再選回墨綠夜就照他的選擇。存別款(主動選的)不動。
const THEME_MIG_KEY = 'hub-theme-mig-1127' // backup-chain:ok —— 一次性主題遷移記號,裝置偏好
function migrateTheme1127() {
  try {
    if (localStorage.getItem(THEME_MIG_KEY)) return
    if (localStorage.getItem(THEME_KEY) === 'deepgreen') localStorage.setItem(THEME_KEY, 'xmas')
    localStorage.setItem(THEME_MIG_KEY, '1')
  } catch {}
}
migrateTheme1127()
const savedTheme =
  (() => { try { return localStorage.getItem(THEME_KEY) } catch { return null } })() || 'xmas'
renderThemePick()
applyTheme(savedTheme)

// —— 一張卡片(直達 / 合輯 / 敬請期待 共用) ——
//   有 collection → 合輯卡片(href=#/<id>,點了走 hash 路由、不離開大廳)。
//   有 url 且非 soon → 直達卡片(連到該遊戲網址)。
//   soon → 不可點的「敬請期待」。
function makeCard(j) {
  const isCollection = !!j.collection
  const isRoute = !!j.route // 大廳內頁(hash 路由,如金句複習 #/verses);不是外部遊戲網址
  const clickable = isCollection || isRoute || (!j.soon && j.url)
  const card = clickable ? document.createElement('a') : document.createElement('div')
  card.className = 'card' + (j.soon ? ' card--soon' : '') + (j.flag ? ' card--flag' : '')
  card.style.setProperty('--accent', j.color || '#3b6ea5')
  if (j.id) card.dataset.gid = j.id // play-rank 對照 beacon g=

  let cta = '敬請期待'
  // 合輯卡片標題自動帶關數「(有N關)」——從 COLLECTIONS items 動態算,加關卡不必手改數字。
  let nameSuffix = ''
  if (isCollection) {
    card.href = `#/${j.collection}`
    const n = (COLLECTIONS[j.collection]?.items || []).length
    if (n > 0) nameSuffix = `<span class="card__count">(有${n}關)</span>`
    card.setAttribute('aria-label', `展開 ${j.name}(有 ${(COLLECTIONS[j.collection]?.items || []).length} 關)`)
    cta = '展開 →'
  } else if (isRoute) {
    card.href = `#/${j.route}`
    card.setAttribute('aria-label', `開啟 ${j.name}`)
    cta = '開啟 →'
  } else if (clickable) {
    card.href = j.url
    // 同分頁開啟:大廳是「門口」,點了就走進該遊戲。
    card.setAttribute('aria-label', `進入 ${j.name}`)
    cta = '進入 →'
  }

  // 角標:合輯/大廳工具/玩法名(data.js 的 kind);都沒有就不印。旗艦卡(flag)與旗子徽章(badge)由 data.js 選填
  const eyebrow = isCollection ? '闖關合輯' : isRoute ? '大廳工具' : KIND_NAME[j.kind] || ''
  card.innerHTML = `
    ${j.badge ? `<span class="card__badge">${j.badge}</span>` : ''}
    <div class="card__emoji" aria-hidden="true">${j.emoji || '✦'}</div>
    <div class="card__text">
      ${eyebrow ? `<div class="card__eyebrow">${eyebrow}</div>` : ''}
      <div class="card__name">${j.name}${nameSuffix}</div>
      <div class="card__sub">${j.subtitle || ''}</div>
      ${j.credit ? `<div class="card__credit">${j.credit}</div>` : ''}
    </div>
    <div class="card__cta">${cta}</div>
  `
  return card
}

// —— 首頁(大廳):分類 + 卡片牆。只渲染「有卡片」的分類。 ——
function renderHome() {
  app.innerHTML = ''
  app.appendChild(dailyStrip()) // 📖 今日金句(daily-verse)橫條
  for (const cat of CATEGORIES) {
    const items = JOURNEYS.filter((j) => j.category === cat.id)
    if (items.length === 0) continue

    const section = document.createElement('section')
    section.className = 'cat'
    section.innerHTML = `<div class="cat__head"><h2 class="cat__name">${cat.name}</h2>${
      cat.desc ? `<p class="cat__desc">${cat.desc}</p>` : ''
    }</div>`

    const grid = document.createElement('div')
    grid.className = 'grid'
    for (const j of items) grid.appendChild(makeCard(j))
    section.appendChild(grid)
    app.appendChild(section)
  }
  if (eggFound()) app.appendChild(makeEggSection())
}

// —— 🎁 隱藏彩蛋:連點大廳大標題 7 下,浮出「爸爸作品集」卡片(localStorage 記住) ——
const EGG_KEY = 'hub-egg-found'
function eggFound() {
  try { return localStorage.getItem(EGG_KEY) === '1' } catch { return false }
}
function makeEggSection() {
  const section = document.createElement('section')
  section.className = 'cat egg'
  section.innerHTML = `<div class="cat__head"><h2 class="cat__name">🎁 隱藏彩蛋</h2></div>`
  const grid = document.createElement('div')
  grid.className = 'grid'
  const card = makeCard(EGG)
  card.classList.add('card--egg')
  grid.appendChild(card)
  section.appendChild(grid)
  return section
}
function eggConfetti() {
  const box = document.createElement('div')
  box.className = 'egg-confetti'
  box.setAttribute('aria-hidden', 'true')
  const colors = ['#f5c518', '#e8a33d', '#b8860b', '#fff3c4', '#d94f4f', '#3b6ea5']
  for (let i = 0; i < 60; i++) {
    const p = document.createElement('span')
    p.style.left = Math.random() * 100 + 'vw'
    p.style.background = colors[i % colors.length]
    p.style.animationDelay = Math.random() * 0.5 + 's'
    p.style.animationDuration = 1.4 + Math.random() * 1.2 + 's'
    box.appendChild(p)
  }
  document.body.appendChild(box)
  setTimeout(() => box.remove(), 3000)
}
;(() => {
  const title = document.querySelector('.hero__title')
  if (!title) return
  let taps = 0
  let timer = null
  title.addEventListener('pointerdown', () => {
    if (eggFound()) return
    taps++
    clearTimeout(timer)
    timer = setTimeout(() => { taps = 0 }, 1200) // 停 1.2 秒就重數
    if (taps < 7) return
    taps = 0
    try { localStorage.setItem(EGG_KEY, '1') } catch {}
    // 在大廳首頁才就地重畫並捲到彩蛋;在內頁就等下次回大廳自然出現。
    const onHome = !location.hash || location.hash === '#/' || location.hash === '#'
    if (onHome) {
      renderHome()
      document.querySelector('.card--egg')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
    eggConfetti()
  })
})()

// —— 合輯內頁:標題 + 返回鈕 + 該組關卡卡片牆 ——
function renderCollection(col) {
  app.innerHTML = ''
  const section = document.createElement('section')
  section.className = 'cat'
  section.style.setProperty('--accent', col.color || '#3b6ea5')
  section.innerHTML = `
    <a class="backlink" href="#/" aria-label="返回大廳">← 返回大廳</a>
    <div class="cat__head subhub__head">
      <h2 class="cat__name">${col.emoji || ''} ${col.title}</h2>
      ${col.desc ? `<p class="cat__desc">${col.desc}</p>` : ''}
    </div>`

  const items = col.items || []
  // 逆轉奇兵:5 列 2 欄(col.paired)——左欄=前半「卡片版」、右欄=後半「動作版」,
  //   靠 grid-auto-flow:column 先填滿左欄再填右欄;data.js 內前 5 筆=卡片版、後 5 筆=動作版,
  //   且兩半奇兵順序一致(福音/盼望/大光/聖歌/反轉),所以每一橫列剛好是同一個奇兵。
  if (col.paired && items.length >= 2) {
    const head = document.createElement('div')
    head.className = 'pairhead'
    head.innerHTML = `<span>📖 卡片版</span><span>🎮 動作版</span>`
    section.appendChild(head)
    const grid = document.createElement('div')
    grid.className = 'grid grid--paired'
    grid.style.gridTemplateRows = `repeat(${Math.ceil(items.length / 2)}, auto)`
    for (const item of items) grid.appendChild(makeCard(item))
    section.appendChild(grid)
  } else {
    const grid = document.createElement('div')
    grid.className = 'grid'
    for (const item of items) grid.appendChild(makeCard(item))
    section.appendChild(grid)
  }
  app.appendChild(section)
}

// —— hash 路由:#/scoreboard → 計分板;#/<合輯id> → 合輯內頁;其餘 → 大廳。 ——
function route() {
  const m = (location.hash || '').match(/^#\/([\w-]+)$/)
  const key = m && m[1]
  if (key === 'scoreboard') renderScoreboard(app)
  else if (key === 'verses') renderVerses(app)
  else if (key === 'bytype') renderByType(app)
  else if (key && COLLECTIONS[key]) renderCollection(COLLECTIONS[key])
  else renderHome()
  // 1114:hero 三行說明(1113 加的)只在大廳首頁出現——它在 360 寬約 330px 高,
  //   留在金句/計分板/合輯內頁會把內頁的「返回大廳」和內容整個推到第一屏外(改前在第一屏內)
  const isSub = key === 'scoreboard' || key === 'verses' || key === 'bytype' || !!(key && COLLECTIONS[key])
  document.body.classList.toggle('route-sub', isSub)
  window.scrollTo(0, 0)
}
window.addEventListener('hashchange', route)
route()

// —— 「安裝到手機/主畫面」按鈕(vanilla 版,邏輯同 pwa-install-button skill) ——
// listener 必須在模組最上層、越早越好:beforeinstallprompt 只觸發一次且很早,
// 等使用者點了才掛就拿不到事件了。
let deferredPrompt = null
const slot = document.getElementById('install-slot')
const ua = navigator.userAgent || ''
const isIosSafari = /iphone|ipad|ipod/i.test(ua) && !/crios|fxios|edgios/i.test(ua)
const isStandalone =
  window.matchMedia?.('(display-mode: standalone)')?.matches ||
  window.navigator.standalone === true

function renderInstallButton() {
  if (!slot) return
  // 已安裝就不顯示;既沒有可程式化安裝、又不是 iOS Safari 也不顯示(免得點了沒反應)。
  if (isStandalone) return
  if (!deferredPrompt && !isIosSafari) return
  if (slot.querySelector('.install-btn')) return

  const btn = document.createElement('button')
  btn.type = 'button'
  btn.className = 'install-btn'
  btn.textContent = '📲 安裝到手機(離線也能玩)'
  btn.addEventListener('click', onInstallClick)
  slot.appendChild(btn)
}

async function onInstallClick() {
  if (deferredPrompt) {
    deferredPrompt.prompt()
    try {
      const { outcome } = await deferredPrompt.userChoice
      if (outcome === 'accepted') slot.innerHTML = ''
    } catch {}
    deferredPrompt = null // 同一事件不能 prompt 第二次
  } else if (isIosSafari) {
    showIosHelp()
  }
}

function showIosHelp() {
  const back = document.createElement('div')
  back.className = 'install-ios'
  back.innerHTML = `
    <div class="install-ios__card">
      <h3>安裝到 iPhone / iPad</h3>
      <ol>
        <li>點下方工具列的「分享」按鈕(方框內一個向上箭頭 ⬆️)。</li>
        <li>往下捲,選「加入主畫面」。</li>
        <li>右上角按「加入」。</li>
      </ol>
      <button type="button" class="install-ios__ok">知道了</button>
    </div>`
  const close = () => back.remove()
  back.addEventListener('click', (e) => {
    if (e.target === back || e.target.classList.contains('install-ios__ok')) close()
  })
  document.body.appendChild(back)
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault() // 攔下 Chrome 自己的迷你提示,改由我們的按鈕觸發
  deferredPrompt = e
  renderInstallButton()
})
window.addEventListener('appinstalled', () => {
  deferredPrompt = null
  if (slot) slot.innerHTML = ''
})
// iOS Safari 不會發 beforeinstallprompt,要主動顯示「分享→加入主畫面」引導鈕。
renderInstallButton()

// Service Worker 策略(與約拿一致):
//   開發(localhost):移除 SW + 清快取,確保改了碼馬上看得到。
//   正式(Netlify):註冊 SW → 可安裝 / 大廳本身可離線。
const isLocalhost = ['localhost', '127.0.0.1', '::1'].includes(location.hostname)
if ('serviceWorker' in navigator) {
  if (isLocalhost) {
    navigator.serviceWorker
      .getRegistrations()
      .then((regs) => regs.forEach((r) => r.unregister()))
  } else {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {})
    })
  }
}

// 全站關卡數(07-13 使用者點名要顯示):「不重複」口徑=合輯去重(同關多合輯只算一次)
// +首頁獨立直達卡(不在任何合輯的關);動態算,加關自動更新
try {
  const ids = new Set()
  for (const col of Object.values(COLLECTIONS)) for (const it of (col.items || [])) ids.add(it.id)
  let extra = 0
  for (const j of JOURNEYS) {
    if (!j.collection && !j.portal && !(j.url || '').startsWith('#/') && !ids.has(j.id)) extra += 1
  }
  const totalLevels = ids.size + extra
  const foot = document.getElementById('footCount')
  if (foot) foot.textContent = `HFPC 聖經遊戲 ・ 全站共 ${totalLevels} 個不重複關卡 ・ 點任一張卡片進入該旅程`
} catch { /* 靜默 */ }


// ── 🔥 play-stats 排行 v2(每個分區 grid 自己的完整排行,區內 No.1..n 不跳號;
//    v1 全頁排序會因分區而看似缺名次——奧運頁「沒有第2名」實戰)——規格=skill lobby-play-rank。
//    每卡標 No.x+▶次數(前三 🥇🥈🥉);no-store 每次開頁必拉最新(無上限累加);離線靜默照舊。
let __playCounts = null
function annotatePlayRank() {
  if (!__playCounts) return
  const cards = Array.from(document.querySelectorAll('.card[data-gid]'))
  const groups = new Map()
  for (const c of cards) {
    c.querySelector('.playrank')?.remove()
    const n = __playCounts[c.dataset.gid]
    if (typeof n === 'number' && n > 0) {
      c.__plays = n
      const p = c.parentElement
      if (!groups.has(p)) groups.set(p, [])
      groups.get(p).push({ c, n })
    } else c.__plays = -1
  }
  const medals = ['🥇', '🥈', '🥉']
  for (const [p, list] of groups) {
    list.sort((a, b) => b.n - a.n)
    list.forEach((r, i) => {
      const b = document.createElement('em')
      b.className = 'playrank'
      b.style.cssText = 'display:block;margin-top:6px;font-size:12px;font-style:normal'
      b.textContent = (i < 3 ? medals[i] + ' ' : '') + 'No.' + (i + 1) + '・▶ 被開啟 ' + r.n + ' 次'
      ;(r.c.querySelector('.card__text') || r.c).appendChild(b)
    })
    Array.from(p.children)
      .map((el, i) => ({ el, i, n: el.__plays ?? -1 }))
      .sort((a, b) => (b.n - a.n) || (a.i - b.i))
      .forEach((o) => p.appendChild(o.el))
  }
}
fetch('https://hfpc-play-stats.summer09201017.workers.dev/stats?bust=' + Date.now(), { cache: 'no-store' })
  .then((r) => r.text())
  .then((html) => {
    const doc = new DOMParser().parseFromString(html, 'text/html')
    const map = {}
    for (const tr of doc.querySelectorAll('table tr')) {
      const td = tr.querySelectorAll('td')
      if (td.length >= 4) map[td[0].textContent.trim()] = parseInt(td[3].textContent, 10) || 0
    }
    delete map.lobby
    __playCounts = map
    annotatePlayRank()
  })
  .catch(() => {})
window.addEventListener('hashchange', () => setTimeout(annotatePlayRank, 0))

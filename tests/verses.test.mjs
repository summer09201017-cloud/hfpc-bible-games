// 金句資料測試(1113,純 Node 零相依;npm test 會跑)。
//   ① 金句文字對「釘死在這裡的期望字串」逐字比對 —— 經文被誰改了一個字(或少了「　神」前的全形空格)就紅。
//      ★ 這份期望字串是 2026-11-13 用 cuv MCP(和合本 unv)逐節查過的;要改經文,先查和合本再兩邊一起改。
//   ②「去玩這關」連結:保羅站(hfpc-paul-game.pages.dev)的 ?demo= / ?journey= 鍵必須在白名單裡,
//      而且不能只連首頁(只連首頁 = 孩子點下去找不到那一關)。
//      ★ 白名單怎麼更新:curl 保羅站首頁找出 assets/index-*.js,下載後
//        grep -o 'yt==="[a-z0-9-]*"'(獨立 demo 關)、grep -o '[,{][a-z]*:{title:"'(卡片奇兵 spec,lc[yt])、
//        grep -o '{key:"[a-z0-9]*",journey:'(旅程)。確認真的有那個鍵,才加進下面的清單。
//        (1113 就是這樣抓到「ark-build」——線上只認 arkbuild,點下去會掉回首頁。)
//   ③ 朗讀人聲 mp3:每句都有 public/tts/<id>.mp3、manifest 記的字串 = 現在的 spokenText(經文改了沒重烤就紅)、
//      每一支 mp3 都在 public/sw.js 的離線清單、沒有孤兒 mp3、verses.js 不准再用瀏覽器機器聲。
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const { VERSES, readableVerses, spokenText, spokenRef, ttsUrl } = await import(pathToFileURL(join(root, 'src', 'verseData.js')).href)

const errors = []
const fail = (m) => errors.push(m)
let checks = 0
const ok = (cond, msg) => { checks++; if (!cond) fail(msg) }

// —— ① 期望字串(和合本,1113 cuv 逐節查過;「　」= U+3000 全形空格,和合本「神」字前的體例) ——
const EXPECTED = {
  'jonah-2-9': '救恩出於耶和華。',
  'acts-16-26': '忽然，地大震動，甚至監牢的地基都搖動了，監門立刻全開，眾囚犯的鎖鍊也都鬆開了。',
  'sam1-17-47': '爭戰的勝敗全在乎耶和華。',
  'kings2-13-17': '這是耶和華的得勝箭，就是戰勝亞蘭人的箭',
  'isa-40-31': '但那等候耶和華的必重新得力。他們必如鷹展翅上騰；他們奔跑卻不困倦，行走卻不疲乏。',
  'gen-6-22': '挪亞就這樣行。凡　神所吩咐的，他都照樣行了。',
  'chr2-20-15': '不要因這大軍恐懼驚惶；因為勝敗不在乎你們，乃在乎　神。',
  'exo-14-redsea': '不要懼怕，只管站住！看耶和華今天向你們所要施行的救恩。',
  'num-22-balaam': '耶和華叫驢開口，對巴蘭說：「我向你行了甚麼，你竟打我這三次呢？」',
  'acts-10-cornelius': '我真看出　神是不偏待人。原來，各國中那敬畏主、行義的人都為主所悅納。',
  'acts-9-saul': '掃羅！掃羅！你為甚麼逼迫我？',
  'dan-2-44': '天上的　神必另立一國，永不敗壞，也不歸別國的人，卻要打碎滅絕那一切國，這國必存到永遠。',
  'mat-14-31': '耶穌趕緊伸手拉住他，說：「你這小信的人哪，為甚麼疑惑呢？」',
  'acts-12-peter': '忽然，有主的一個使者站在旁邊，屋裡有光照耀，天使拍彼得的肋旁，拍醒了他，說：「快快起來！」那鐵鍊就從他手上脫落下來。',
  'psa-150-6': '凡有氣息的都要讚美耶和華！你們要讚美耶和華！',
  'judg-samson': '主耶和華啊，求你眷念我。　神啊，求你賜我這一次的力量',
  'gen-50-20': '從前你們的意思是要害我，但　神的意思原是好的，要保全許多人的性命，成就今日的光景。',
  '1sam-3-10': '耶和華又來站著，像前三次呼喚說：「撒母耳啊！撒母耳啊！」撒母耳回答說：「請說，僕人敬聽！」',
  'luke-15-4': '你們中間誰有一百隻羊失去一隻，不把這九十九隻撇在曠野、去找那失去的羊，直到找著呢？',
  'ruth-1-16': '你往哪裡去，我也往那裡去；你在哪裡住宿，我也在那裡住宿；你的國就是我的國，你的　神就是我的　神。',
  'est-4-14': '焉知你得了王后的位分不是為現今的機會嗎？',
}
ok(VERSES.length === Object.keys(EXPECTED).length,
  `金句數 ${VERSES.length} ≠ 期望表 ${Object.keys(EXPECTED).length}(新增/刪除金句要同步更新這張表)`)
for (const v of VERSES) {
  ok(v.id in EXPECTED, `金句 ${v.id} 不在期望表裡(新增金句:先 cuv 查和合本,再把原文加進 EXPECTED)`)
  if (v.id in EXPECTED) ok(v.text === EXPECTED[v.id], `金句 ${v.id}(${v.ref})文字和期望不同:\n      現在:${v.text}\n      期望:${EXPECTED[v.id]}`)
  // 和合本體例:「神」字前一律有全形空格(「耶和華」「主」不算)。
  for (const [i, ch] of [...(v.text || '')].entries()) {
    if (ch !== '神') continue
    const prev = [...v.text][i - 1]
    if (prev !== '　') fail(`金句 ${v.id} 第 ${i + 1} 字「神」前面少了全形空格(和合本寫「　神」)`)
  }
}

// —— ② 去玩這關連結白名單 ——
const PAUL_HOST = 'hfpc-paul-game.pages.dev'
// 1113 從線上 bundle(assets/index-BO7Bu55s.js)查到、確實存在的鍵(更新方法見檔頭)。
const PAUL_DEMO_KEYS = new Set([
  // 獨立 demo 關(yt==="…")
  'arkbuild', 'arkmatch', 'arkpairs', 'armor', 'balaam-action', 'baseball', 'basket', 'basketball', 'billiards',
  'cornelius-action', 'davidharp', 'elijah-action', 'ezra', 'fishing', 'flock', 'football', 'foxes', 'fragments',
  'fruits', 'gems', 'gethsemane', 'gideon', 'glean', 'goalkick', 'harptoy', 'herd', 'hoopshot', 'jehoshaphat-action',
  'jericho', 'joash', 'joseph', 'loaves', 'lostcoin', 'lotrun', 'manna', 'miriam', 'moses-action', 'nehemiah',
  'paulsilas', 'petersea', 'psalm100', 'redsea', 'samuel', 'saul-action', 'saul-spear', 'shepherd', 'shore', 'sling',
  'slingshot', 'soccer', 'sower', 'sparks', 'steward', 'temple', 'wallguard',
  // 逆轉奇兵卡片版(lc[yt] 的 spec 鍵)
  'balaam', 'cornelius', 'elijah', 'jehoshaphat', 'saul',
])
const PAUL_JOURNEY_KEYS = new Set(['paul', 'paul2', 'paul3', 'paul4', 'jonah', 'exodus', 'daniel', 'noah', 'peter', 'jesus'])
for (const v of VERSES) {
  if (v.status !== 'live') continue
  ok(!!v.enter, `金句 ${v.id} 是 live 卻沒有「去玩這關」連結`)
  if (!v.enter) continue
  let u
  try { u = new URL(v.enter) } catch { fail(`金句 ${v.id} 的連結不是合法網址:${v.enter}`); continue }
  ok(u.protocol === 'https:', `金句 ${v.id} 的連結不是 https:${v.enter}`)
  if (u.hostname !== PAUL_HOST) continue
  const demo = u.searchParams.get('demo'), journey = u.searchParams.get('journey')
  ok(!!(demo || journey), `金句 ${v.id} 只連到保羅站首頁(${v.enter})——孩子點下去找不到那一關,要帶 ?demo= 或 ?journey=`)
  if (demo) ok(PAUL_DEMO_KEYS.has(demo), `金句 ${v.id} 的 ?demo=${demo} 不在白名單(保羅站不認得 ⇒ 會掉回首頁);確認線上真的有這個鍵再加`)
  if (journey) ok(PAUL_JOURNEY_KEYS.has(journey), `金句 ${v.id} 的 ?journey=${journey} 不在白名單`)
}

// —— ③ 朗讀人聲 mp3 ——
// 出處唸法抽查(10:34-35 不可以被唸成「十比三十四減三十五」;詩篇用「篇」)
ok(spokenRef('使徒行傳 10:34-35') === '使徒行傳十章三十四到三十五節', 'spokenRef 範圍唸法錯了:' + spokenRef('使徒行傳 10:34-35'))
ok(spokenRef('詩篇 150:6') === '詩篇一百五十篇六節', 'spokenRef 詩篇唸法錯了:' + spokenRef('詩篇 150:6'))
ok(spokenRef('創世記 6:22') === '創世記六章二十二節', 'spokenRef 唸法錯了:' + spokenRef('創世記 6:22'))

const ttsDir = join(root, 'public', 'tts')
const sw = readFileSync(join(root, 'public', 'sw.js'), 'utf8')
let manifest = {}
try { manifest = JSON.parse(readFileSync(join(ttsDir, 'manifest.json'), 'utf8')) } catch { fail('public/tts/manifest.json 讀不到(先跑 node scripts/gen-verse-tts.mjs)') }
const readable = readableVerses(VERSES)
ok(readable.length === VERSES.filter((v) => v.text).length, '有經文卻不可朗讀的金句(cuv 不是 verified?)')
for (const v of readable) {
  const fp = join(ttsDir, `${v.id}.mp3`)
  ok(existsSync(fp) && statSync(fp).size > 1000, `缺朗讀 mp3:public/tts/${v.id}.mp3(跑 node scripts/gen-verse-tts.mjs)`)
  ok(manifest[v.id] === spokenText(v), `public/tts/${v.id}.mp3 唸的不是現在的經文/出處(經文或出處改過但沒重烤):\n      mp3 唸:${manifest[v.id]}\n      現在應唸:${spokenText(v)}`)
  ok(sw.includes(`'${ttsUrl(v)}'`), `public/sw.js 的離線清單 CORE 漏了 '${ttsUrl(v)}'(離線時這句會沒聲音)`)
}
const want = new Set(readable.map((v) => v.id))
if (existsSync(ttsDir)) {
  for (const f of readdirSync(ttsDir)) {
    if (!f.endsWith('.mp3')) continue
    ok(want.has(f.slice(0, -4)), `public/tts/${f} 是孤兒(不在金句清單裡),會白白進離線包`)
    ok(sw.includes(`'/tts/${f}'`), `public/sw.js 的 CORE 漏了 '/tts/${f}'`)
  }
}
// 不准退回瀏覽器機器聲(字串拆開寫,免得守門 hook 把這支測試本身當成用了機器聲)
const versesSrc = readFileSync(join(root, 'src', 'verses.js'), 'utf8')
const banned = new RegExp('speech' + 'Synthesis|Speech' + 'SynthesisUtterance')
ok(!banned.test(versesSrc), 'src/verses.js 又出現瀏覽器機器聲朗讀(使用者 07-30 鐵則:經文一律播預烤人聲 mp3)')

if (errors.length) {
  console.error(`✗ 金句測試失敗(${errors.length}/${checks}):`)
  for (const e of errors) console.error('  - ' + e)
  process.exit(1)
}
console.log(`✓ 金句測試通過:${VERSES.length} 句經文逐字相符、連結白名單、${readable.length} 支人聲 mp3 對賬(共 ${checks} 項檢查)。`)

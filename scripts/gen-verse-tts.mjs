// 金句朗讀人聲烤製(1113):把 src/verseData.js 每一句「經文 + 出處」烤成曉臻 mp3 → public/tts/<id>.mp3。
//
//   用法:node scripts/gen-verse-tts.mjs        (要網路;重跑到印「新產 0、失敗 0」為止)
//   ★ 字串一律用 verseData.js 的 spokenText() 組(測試也用同一支),不要手拼。
//   ★ public/tts/manifest.json 記「這支 mp3 唸的是哪一串」:經文或出處改了,這支會自動重烤;
//     tests/verses.test.mjs 會比對 manifest 與現在的 spokenText,mp3 沒跟上就紅。
//   ★ 累加式 + 逐句落盤:烤到一半當掉不丟進度,重跑只補缺的。不在金句清單裡的舊 mp3 會被清掉(孤兒)。
//   ★ 烤製工具 = Python 的 edge-tts(`pip install edge-tts`;本 repo 刻意零 node_modules,
//     wrangler 部署資料夾也不該出現它)。1113 實測:node 的 msedge-tts 2.0.8 回「WebSocket 403」,
//     Python edge-tts 7.3.1 同一台機正常 ⇒ 用它。
//   ★ 新增金句後:跑這支 → 把新的 '/tts/<id>.mp3' 加進 public/sw.js 的 CORE → SW 版號 +1 → npm test。
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, unlinkSync, statSync, copyFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dirname, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const { VERSES, readableVerses, spokenText } = await import(pathToFileURL(join(root, 'src', 'verseData.js')).href)

const VOICE = 'zh-TW-HsiaoChenNeural' // 曉臻(HFPC 系列經文朗讀慣例)
const OUT = join(root, 'public', 'tts')
mkdirSync(OUT, { recursive: true })
const manifestPath = join(OUT, 'manifest.json')
let manifest = {}
try { manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) } catch { /* 第一次 */ }
const saveManifest = () => {
  const sorted = Object.fromEntries(Object.keys(manifest).sort().map((k) => [k, manifest[k]]))
  writeFileSync(manifestPath, JSON.stringify(sorted, null, 1) + '\n', 'utf8')
}

const PY = ['python', 'py'].find((cmd) => spawnSync(cmd, ['-m', 'edge_tts', '--version'], { encoding: 'utf8' }).status === 0)
if (!PY) {
  console.error('✗ 找不到 Python 的 edge-tts(python -m edge_tts)。先 pip install edge-tts 再跑。')
  process.exit(2)
}

const list = readableVerses(VERSES)
const want = new Set(list.map((v) => v.id))
let made = 0, skipped = 0, failed = 0
for (const v of list) {
  const said = spokenText(v)
  const fp = join(OUT, `${v.id}.mp3`)
  if (existsSync(fp) && statSync(fp).size > 1000 && manifest[v.id] === said) { skipped++; continue }
  const tmp = join(tmpdir(), `hub-tts-${v.id}-${Date.now()}.mp3`)
  const r = spawnSync(PY, ['-m', 'edge_tts', '--voice', VOICE, '--text', said, '--write-media', tmp], {
    encoding: 'utf8',
    env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
    timeout: 90000,
  })
  if (r.status === 0 && existsSync(tmp) && statSync(tmp).size > 1000) {
    copyFileSync(tmp, fp)
    try { unlinkSync(tmp) } catch { /* noop */ }
    manifest[v.id] = said
    saveManifest() // 逐句落盤
    made++
    console.log('✓', v.id, said)
  } else {
    failed++
    try { unlinkSync(tmp) } catch { /* noop */ }
    console.error('✗', v.id, String(r.stderr || r.error || '').trim().split('\n').pop().slice(0, 200))
  }
}

// 修剪孤兒:不在金句清單裡的 mp3 與 manifest 鍵
let pruned = 0
for (const f of readdirSync(OUT)) {
  if (f.endsWith('.mp3') && !want.has(f.slice(0, -4))) { unlinkSync(join(OUT, f)); pruned++ }
}
for (const k of Object.keys(manifest)) if (!want.has(k)) { delete manifest[k]; pruned++ }
saveManifest()

const total = readdirSync(OUT).filter((f) => f.endsWith('.mp3')).length
console.log(`新產 ${made}、沿用 ${skipped}、失敗 ${failed}、清掉孤兒 ${pruned};目前 ${total}/${list.length} 句有 mp3`)
process.exit(failed ? 1 : 0)

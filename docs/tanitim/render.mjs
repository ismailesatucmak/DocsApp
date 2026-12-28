// node docs/tanitim/render.mjs <headless chrome> <out.mp4> [stills: 1.5,3,…]
// Draws tanitim.html frame by frame in several browsers at once and joins the parts with ffmpeg.
import { spawn } from 'node:child_process'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const [, , chrome, target, stills] = process.argv
const FPS = 60, DURATION = 26, WORKERS = 8
const here = dirname(fileURLToPath(import.meta.url))
const url = pathToFileURL(join(here, 'tanitim.html')).href + '#render'
const temp = mkdtempSync(join(tmpdir(), 'tanitim-'))
const done = (child) => new Promise((ok, fail) => child.on('close', (c) => (c ? fail(new Error('exit ' + c)) : ok())))

async function openPage(n) {
  const child = spawn(chrome, ['--remote-debugging-port=0', `--user-data-dir=${join(temp, 'p' + n)}`, '--allow-file-access-from-files', '--hide-scrollbars', '--force-color-profile=srgb', 'about:blank'])
  const port = await new Promise((ok) => { let s = ''; child.stderr.on('data', (d) => { s += d; const m = s.match(/127\.0\.0\.1:(\d+)/); if (m) ok(m[1]) }) })
  const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((p) => p.type === 'page')
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((ok) => (ws.onopen = ok))
  let id = 0
  const waiting = new Map()
  ws.onmessage = (m) => { const d = JSON.parse(m.data); waiting.get(d.id)?.(d); waiting.delete(d.id) }
  const send = (method, params = {}) => new Promise((ok, fail) => { waiting.set(++id, (d) => (d.error ? fail(new Error(d.error.message)) : ok(d.result))); ws.send(JSON.stringify({ id, method, params })) })
  const run = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails)) }
  await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
  await send('Page.navigate', { url })
  await new Promise((ok) => setTimeout(ok, 800))
  await run('window.ready.then(() => 1)')
  return {
    shot: async (t) => { await run(`seek(${t}); new Promise(r => requestAnimationFrame(() => r(1)))`); return Buffer.from((await send('Page.captureScreenshot', { format: 'jpeg', quality: 97 })).data, 'base64') },
    close: async () => { ws.close(); const gone = done(child).catch(() => {}); child.kill(); await gone },
  }
}

async function part(n, from, to) {
  const page = await openPage(n)
  const file = join(temp, `${n}.mp4`)
  const ff = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', FPS, '-i', '-', '-vf', 'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p', '-c:v', 'libx264', '-crf', '17', '-preset', 'medium', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', file], { stdio: ['pipe', 'inherit', 'inherit'] })
  for (let i = from; i < to; i++) if (!ff.stdin.write(await page.shot(i / FPS))) await new Promise((ok) => ff.stdin.once('drain', ok))
  ff.stdin.end()
  await Promise.all([done(ff), page.close()])
  return file
}

if (stills) {
  const page = await openPage(0)
  for (const t of stills.split(',')) writeFileSync(join(target, `s${t.padStart(5, '0')}.jpg`), await page.shot(+t))
  await page.close()
} else {
  const total = FPS * DURATION
  const files = await Promise.all(Array.from({ length: WORKERS }, (_, n) => part(n, Math.round(total * n / WORKERS), Math.round(total * (n + 1) / WORKERS))))
  const list = join(temp, 'list.txt')
  writeFileSync(list, files.map((f) => `file '${f.replaceAll('\\', '/')}'`).join('\n'))
  await done(spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', target], { stdio: 'inherit' }))
}
rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })

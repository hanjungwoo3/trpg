/** 몬스터와 사건의 모델을 이미지로 만든다. node art/render.mjs [id...] (생략하면 전부) */
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { EVENTS } from './events.js'
import { MONSTERS } from './monsters.js'
import { fragmentShader } from './shader.js'

const SIZE = 512
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const PORT = 9391
const MODELS = { ...MONSTERS, ...EVENTS }
const outOf = id => process.env.OUT ?? new URL(`../src/assets/${id in EVENTS ? 'events' : 'monsters'}`, import.meta.url).pathname
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

/** 브라우저 안에서 실행된다. 네 배 크기로 그린 뒤 줄여 가장자리를 매끄럽게 한다. */
async function draw(source, size) {
  const canvas = new OffscreenCanvas(size * 2, size * 2)
  const gl = canvas.getContext('webgl2', { premultipliedAlpha: false, preserveDrawingBuffer: true })
  const program = gl.createProgram()
  const shaders = [[gl.VERTEX_SHADER, '#version 300 es\nvoid main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0,1);}'], [gl.FRAGMENT_SHADER, source]]
  for (const [type, text] of shaders) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, text)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return 'ERROR ' + gl.getShaderInfoLog(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  gl.useProgram(program)
  gl.viewport(0, 0, size * 2, size * 2)
  gl.uniform2f(gl.getUniformLocation(program, 'size'), size * 2, size * 2)
  gl.enable(gl.SCISSOR_TEST) // 한 번에 너무 오래 그려 GPU가 멈추지 않게 나눠 그린다.
  for (let y = 0; y < size * 2; y += 128) {
    gl.scissor(0, y, size * 2, 128)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.finish()
  }
  const small = new OffscreenCanvas(size, size)
  const context = small.getContext('2d')
  context.imageSmoothingQuality = 'high'
  context.drawImage(canvas, 0, 0, size, size)
  const bytes = new Uint8Array(await (await small.convertToBlob({ type: 'image/webp', quality: 0.9 })).arrayBuffer())
  return btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''))
}

const ids = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(MODELS)
const profile = mkdtempSync(join(tmpdir(), 'monster-art-'))
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' })
try {
  let page
  for (let i = 0; i < 40 && !page; i++) {
    await wait(250)
    page = await fetch(`http://127.0.0.1:${PORT}/json`).then(r => r.json()).then(list => list.find(t => t.type === 'page')).catch(() => null)
  }
  const socket = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise(resolve => { socket.onopen = resolve })
  const pending = new Map()
  socket.onmessage = ({ data }) => { const message = JSON.parse(data); pending.get(message.id)?.(message.result) }
  let count = 0
  const run = expression => new Promise(resolve => {
    pending.set(++count, resolve)
    socket.send(JSON.stringify({ id: count, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }))
  })
  for (const id of ids) {
    const { result, exceptionDetails } = await run(`(${draw})(${JSON.stringify(fragmentShader(MODELS[id]))}, ${SIZE})`)
    if (exceptionDetails || result.value.startsWith('ERROR')) {
      console.error(id, result.value ?? exceptionDetails.exception.description)
      process.exitCode = 1
      continue
    }
    const image = Buffer.from(result.value, 'base64')
    writeFileSync(join(outOf(id), `${id}.webp`), image)
    console.log(id, `${Math.round(image.length / 1024)}KB`)
  }
  socket.close()
} finally {
  chrome.kill()
  await new Promise(resolve => chrome.once('exit', resolve))
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}

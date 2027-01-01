// Speech recognition on the visitor's own device: tinyasr (Telegram, Apache 2.0) compiled to WebAssembly.
// This worker only moves bytes and JSON; the recognition, the pause detection and the end-of-turn
// detection are all inside the library. Adapted from the library's own web demo (web/index.html in
// github.com/dkaraush/tinyasr), one thread only, so the page needs no special headers.
//
// Messages in:  {type:'init', wasm, vad}  {type:'model', buf}  {type:'start', lang}  {type:'audio', x}  {type:'stop'}
// Messages out: {type:'ready'} {type:'loaded'} {type:'events', ev} {type:'stopped'} {type:'error', text, during}

let x = null // the library's exports
let vad = null
let models = 0
let session = 0

const mem = () => new Uint8Array(x.memory.buffer)
const str = (p) => {
  if (!p) return null
  const m = mem()
  let e = p
  while (m[e]) e++
  return new TextDecoder().decode(m.slice(p, e))
}
const put = (bytes) => {
  const p = x.tinyasr_alloc(bytes.length)
  mem().set(bytes, p)
  return [p, bytes.length]
}
const free = ([p, n]) => x.tinyasr_dealloc(p, n)
const events = (p) => JSON.parse(str(p) || '[]')

function load(buf) {
  const a = put(new Uint8Array(buf))
  const v = put(vad)
  const err = x.tinyasr_alloc(256)
  mem()[err] = 0
  const m = x.tinyasr_load(a[0], a[1], v[0], v[1], err, 256)
  free(a)
  free(v)
  const why = str(err)
  x.tinyasr_dealloc(err, 256)
  if (!m) throw new Error(why || 'could not load the speech model')
  models = m
}

function start(lang) {
  finish(false)
  const l = put(new TextEncoder().encode(`${lang}\0`))
  const err = x.tinyasr_alloc(512)
  mem()[err] = 0
  // beam 1 (greedy): the fastest, and a spoken question is short
  session = x.tinyasr_session_new(models, l[0], x.tinyasr_clock(), 1, 0, err, 512)
  const why = str(err)
  free(l)
  x.tinyasr_dealloc(err, 512)
  if (!session) throw new Error(why || 'could not start listening')
}

function finish(tell) {
  if (!session) return
  const ev = events(x.tinyasr_session_finish(session))
  x.tinyasr_session_free(session)
  session = 0
  if (tell) postMessage({ type: 'events', ev })
}

onmessage = (e) => {
  const m = e.data
  try {
    if (m.type === 'init') {
      vad = new Uint8Array(m.vad)
      x = new WebAssembly.Instance(new WebAssembly.Module(m.wasm), { env: { now: () => performance.now() / 1000 } }).exports
      postMessage({ type: 'ready' })
    } else if (m.type === 'model') {
      load(m.buf)
      postMessage({ type: 'loaded' })
    } else if (m.type === 'start') {
      start(m.lang)
    } else if (m.type === 'audio') {
      if (!session) return
      const p = x.tinyasr_alloc(m.x.length * 4)
      new Float32Array(x.memory.buffer, p, m.x.length).set(m.x)
      let ev
      try {
        ev = events(x.tinyasr_session_push(session, p, m.x.length))
      } finally {
        x.tinyasr_dealloc(p, m.x.length * 4)
      }
      if (ev.length) postMessage({ type: 'events', ev })
    } else if (m.type === 'stop') {
      finish(true)
      postMessage({ type: 'stopped' })
    }
  } catch (err) {
    postMessage({ type: 'error', text: String(err?.message || err), during: m.type })
  }
}

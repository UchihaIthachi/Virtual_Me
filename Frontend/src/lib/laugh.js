// Real laugh sounds for the laugh gesture (Kokoro can't laugh). Drop short
// recordings (own voice or CC0) at public/audio/laugh-1.mp3, laugh-2.mp3, ...
// Missing files are skipped silently, so the gesture still works without them.

const FILES = ['/audio/laugh-1.mp3', '/audio/laugh-2.mp3', '/audio/laugh-3.mp3']
const missing = new Set()
let current = null

export function playLaugh({ muted = false } = {}) {
  if (muted || typeof Audio === 'undefined') return
  const options = FILES.filter((f) => !missing.has(f))
  if (!options.length) return
  const src = options[Math.floor(Math.random() * options.length)]
  try {
    current?.pause()
    const a = new Audio(src)
    a.volume = 0.8
    a.onerror = () => missing.add(src)
    a.play().catch(() => missing.add(src))
    current = a
  } catch {
    missing.add(src)
  }
}

export function stopLaugh() {
  try {
    current?.pause()
  } catch {
    /* ignore */
  }
  current = null
}

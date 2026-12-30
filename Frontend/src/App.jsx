import { useProgress } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { Leva } from 'leva'
import { Suspense, useEffect, useRef, useState } from 'react'
import { useChat } from './hooks/useChat'
import { Experience } from './components/Experience'
import { DebugStats } from './components/DebugStats'
import { UI } from './components/UI'
import ErrorBoundary from './components/ErrorBoundary'
import { RoomHud, Veil } from './components/RoomHud'

// The first page load. The cover itself is plain HTML in index.html (#boot), so it is there before
// this script; here its bar follows the real 3D download, and it goes once the scene is ready.
// Moving between the studio and the room has its own art (components/PlaceLoader.jsx).
const FirstLoad = () => {
  const { active, loaded, progress } = useProgress()
  const [done, setDone] = useState(false)
  const best = useRef(0.04)

  useEffect(() => {
    if (done) return
    // files are found as others arrive, so the raw figure can drop; the bar only moves forward
    best.current = Math.max(best.current, 0.12 + (progress / 100) * 0.88)
    const bar = document.getElementById('boot-bar')
    const what = document.getElementById('boot-what')
    if (bar) bar.style.transform = `scaleX(${best.current})`
    if (what) what.textContent = 'Loading the 3D assistant…'
  }, [progress, done])

  // ready: nothing left to download for a moment
  useEffect(() => {
    if (done || active || !loaded) return undefined
    const t = setTimeout(() => setDone(true), 500)
    return () => clearTimeout(t)
  }, [active, loaded, done])

  // the chat works without the 3D, so on a slow connection you don't have to wait for it
  useEffect(() => {
    const skip = document.getElementById('boot-skip')
    if (!skip) return undefined
    const go = () => setDone(true)
    skip.addEventListener('click', go)
    window.addEventListener('boot:done', go)
    const show = setTimeout(() => skip.classList.add('on'), 4000)
    const stop = setTimeout(go, 45000)
    return () => {
      skip.removeEventListener('click', go)
      window.removeEventListener('boot:done', go)
      clearTimeout(show)
      clearTimeout(stop)
    }
  }, [])

  useEffect(() => {
    const boot = document.getElementById('boot')
    if (!done || !boot) return undefined
    boot.classList.add('done')
    const t = setTimeout(() => boot.remove(), 400)
    return () => clearTimeout(t)
  }, [done])
  return null
}

function App() {
  // full-screen panel: the 3D avatar shrinks into a round bubble in the corner (face view)
  const { stageFull, view, setView } = useChat()
  const before = useRef(null)
  useEffect(() => {
    if (stageFull) {
      before.current = view
      setView('face')
    } else if (before.current) {
      setView(before.current)
      before.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stageFull])
  return (
    <>
      <FirstLoad />
      <Leva hidden />
      <UI />
      <RoomHud />
      <Veil />
      {typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('debug') && <DebugStats />}
      <ErrorBoundary
        fallback={
          <div className='fixed inset-0 grid place-items-center p-6 text-center text-white/80'>
            The 3D avatar couldn&apos;t load on this device, but you can still ask me questions below.
          </div>
        }
      >
        <div
          data-testid='avatar-stage'
          className={stageFull ? 'fixed bottom-28 right-5 z-50 h-36 w-36 overflow-hidden rounded-full shadow-2xl ring-2 ring-white/25 sm:h-44 sm:w-44' : 'absolute inset-0'}
          style={{ transition: 'all .35s ease' }}
        >
          <Canvas shadows camera={{ position: [0, 0, 1], fov: 40 }}>
            <Suspense fallback={null}>
              <Experience />
            </Suspense>
          </Canvas>
        </div>
      </ErrorBoundary>
    </>
  )
}

export default App

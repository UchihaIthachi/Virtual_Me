import { Loader } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { Leva } from 'leva'
import { Suspense, useEffect, useRef } from 'react'
import { useChat } from './hooks/useChat'
import { Experience } from './components/Experience'
import { DebugStats } from './components/DebugStats'
import { UI } from './components/UI'
import ErrorBoundary from './components/ErrorBoundary'
import { RoomHud, Veil } from './components/RoomHud'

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
      <Loader />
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

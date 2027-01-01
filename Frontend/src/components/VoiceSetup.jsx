// The question before the download: on-device voice costs 33 to 39 MB once, so the visitor decides.
// Shown from the settings panel, or from the mic button in browsers that have no voice input of their own.
import { useEffect, useRef } from 'react'
import { VOICES, voiceFor } from '../lib/localVoice'

const GAINS = [
  ['Private', 'Your voice is turned into text on this device. No audio is sent anywhere.'],
  ['Works in every browser', 'Firefox and others have no voice input of their own. This gives them one.'],
  ['Sinhala and Tamil (beta)', 'Ask in English, or try සිංහල or தமிழ். Punctuation is added for you.'],
  ['No button to finish', 'It hears the end of your sentence and sends the question.'],
]

/**
 * state: 'asking' | 'loading' | 'ready' | 'failed'
 * progress: { step: 'download' | 'load', got, total }
 */
export default function VoiceSetup({ state, lang, setLang, cached, progress, error, hasBrowserVoice, onYes, onNo, onRemove }) {
  const v = voiceFor(lang)
  const first = useRef(null)
  useEffect(() => {
    first.current?.focus()
    const key = (e) => e.key === 'Escape' && state !== 'loading' && onNo()
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [state, onNo])

  const pct = progress?.step === 'download' && progress.total ? Math.round((100 * progress.got) / progress.total) : null
  const mb = (n) => (n / 1048576).toFixed(0)

  return (
    <div className='pointer-events-auto fixed inset-0 z-[60] grid place-items-center bg-slate-950/70 p-4 backdrop-blur-sm' onClick={() => state !== 'loading' && onNo()}>
      <div
        role='dialog'
        aria-modal='true'
        aria-labelledby='voice-setup-title'
        onClick={(e) => e.stopPropagation()}
        className='glass glass-edge max-h-full w-full max-w-md overflow-y-auto rounded-3xl p-5 text-white shadow-2xl sm:p-6'
      >
        <p className='text-[11px] font-semibold uppercase tracking-widest text-emerald-300/90'>Optional</p>
        <h2 id='voice-setup-title' className='mt-1 text-xl font-semibold'>
          Voice input on your device
        </h2>
        <p className='mt-2 text-sm text-white/70'>
          A small speech model runs in this tab instead of a server. It needs one download of about{' '}
          <b className='text-white'>{v.mb} MB</b>
          {cached ? ' (already on this device)' : ''}; after that it opens in a second or two.
        </p>

        <ul className='mt-4 grid gap-2 sm:grid-cols-2'>
          {GAINS.map(([t, d]) => (
            <li key={t} className='rounded-xl bg-white/5 p-3'>
              <p className='text-sm font-semibold'>{t}</p>
              <p className='mt-0.5 text-xs text-white/60'>{d}</p>
            </li>
          ))}
        </ul>

        <fieldset className='mt-4' disabled={state === 'loading'}>
          <legend className='text-[11px] font-semibold uppercase tracking-widest text-white/50'>I will speak in</legend>
          <div className='mt-1.5 grid grid-cols-3 gap-1'>
            {VOICES.map((x) => (
              <button
                key={x.id}
                type='button'
                aria-pressed={lang === x.id}
                onClick={() => setLang(x.id)}
                className={`rounded-lg px-1 py-2 text-xs font-semibold transition ${lang === x.id ? 'bg-white text-slate-900' : 'bg-white/5 text-white/70 hover:bg-white/10'}`}
              >
                {x.name}
                <span className={`block text-[10px] font-normal ${lang === x.id ? 'text-slate-600' : 'text-white/40'}`}>
                  {x.mb} MB{x.beta ? ' · beta' : ''}
                </span>
              </button>
            ))}
          </div>
          {lang !== 'en' && <p className='mt-1.5 text-xs text-white/50'>Beta: less accurate than English, and my answers are still in English.</p>}
        </fieldset>

        {state === 'loading' && (
          <div className='mt-4' role='status' aria-live='polite'>
            <div className='h-2 overflow-hidden rounded-full bg-white/10'>
              <div className={`h-full rounded-full bg-emerald-400 transition-[width] duration-200 ${pct == null ? 'w-full animate-pulse' : ''}`} style={pct == null ? undefined : { width: `${pct}%` }} />
            </div>
            <p className='mt-1.5 text-xs text-white/60'>
              {progress?.step === 'download' ? `Downloading ${mb(progress.got)} of ${mb(progress.total)} MB. You can keep typing meanwhile.` : 'Starting the speech model…'}
            </p>
          </div>
        )}
        {state === 'failed' && (
          <p className='mt-4 rounded-xl bg-rose-500/15 p-3 text-xs text-rose-100' role='alert'>
            It could not start here{error ? ` (${error})` : ''}. {hasBrowserVoice ? 'The mic still works the usual way.' : 'You can still type your question.'}
          </p>
        )}

        <div className='mt-5 flex flex-wrap items-center gap-2'>
          {state === 'ready' ? (
            <>
              <button ref={first} onClick={onNo} className='rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-white/90'>
                It is on. Close
              </button>
              <button onClick={onRemove} className='rounded-xl bg-white/5 px-4 py-2.5 text-sm font-semibold text-white/80 transition hover:bg-white/10'>
                Turn off and delete the download
              </button>
            </>
          ) : (
            <>
              <button
                ref={first}
                onClick={onYes}
                disabled={state === 'loading'}
                className='rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-white/90 disabled:opacity-50'
              >
                {state === 'loading' ? 'Getting it ready…' : state === 'failed' ? 'Try again' : cached ? 'Turn it on' : `Download ${v.mb} MB and turn on`}
              </button>
              <button onClick={onNo} className='rounded-xl bg-white/5 px-4 py-2.5 text-sm font-semibold text-white/80 transition hover:bg-white/10'>
                {state === 'loading' ? 'Hide (it keeps loading)' : 'Not now'}
              </button>
            </>
          )}
        </div>
        <p className='mt-4 text-[11px] text-white/40'>
          Speech model: TinyASR by Telegram, open source (Apache 2.0). On a phone's mobile data, {v.mb} MB may cost money.
        </p>
      </div>
    </div>
  )
}

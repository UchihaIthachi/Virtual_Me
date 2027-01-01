// What was heard so far, from the recogniser's events (lib/localVoice.js). Plain functions, so they can be tested.

/** words to a sentence: a space before each word, except where the recogniser says it joins the one before */
export const sentence = (words) =>
  words
    .map((w, i) => (i && !w.join ? ' ' : '') + w.text)
    .join('')
    .replace(/\s+/g, ' ')
    .trim()

export const newHearing = () => ({ done: [], open: [], tail: [], ended: false })

/**
 * Take in a batch of events. `done` are final words; `open` and `tail` may still change.
 * `ended` turns true when the speaker has finished a sentence (the end-of-turn head is more than half sure).
 */
export function hear(h, events) {
  let { done, open, tail, ended } = h
  for (const e of events) {
    if (e.type === 'commit') {
      done = [...done, ...e.words]
      open = []
      tail = []
    } else if (e.type === 'replace') {
      done = [...e.words]
      open = []
      tail = []
    } else if (e.type === 'partial') {
      open = e.open || []
      tail = e.tail || []
    } else if (e.type === 'eou' && e.p > 0.5) ended = true
  }
  return { done, open, tail, ended }
}

/** everything heard, final or not */
export const heardText = (h) => sentence([...h.done, ...h.open, ...h.tail])
/** a question is worth sending when it has at least one real word */
export const worthSending = (text) => /[\p{L}\p{M}\p{N}]{2,}/u.test(text)

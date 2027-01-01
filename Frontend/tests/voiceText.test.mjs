// node --test tests/voiceText.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { hear, heardText, newHearing, sentence, worthSending } from '../src/lib/voiceText.js'

const w = (...t) => t.map((text) => ({ text }))

test('words become a sentence, joined where the recogniser says so', () => {
  assert.equal(sentence(w('Tell', 'me', 'more.')), 'Tell me more.')
  assert.equal(sentence([{ text: 'open' }, { text: '-source', join: true }, { text: 'work' }]), 'open-source work')
  assert.equal(sentence([]), '')
})

test('partial words are replaced, final words are kept', () => {
  let h = newHearing()
  h = hear(h, [{ type: 'partial', open: w('Tell', 'me', 'a'), tail: [] }])
  assert.equal(heardText(h), 'Tell me a')
  h = hear(h, [{ type: 'partial', open: w('Tell', 'me', 'about'), tail: w('your') }])
  assert.equal(heardText(h), 'Tell me about your')
  h = hear(h, [{ type: 'commit', words: w('Tell', 'me', 'about', 'your', 'work.') }])
  assert.equal(heardText(h), 'Tell me about your work.')
  h = hear(h, [{ type: 'partial', open: w('And'), tail: [] }])
  assert.equal(heardText(h), 'Tell me about your work. And')
})

test('replace swaps everything said so far', () => {
  let h = hear(newHearing(), [{ type: 'commit', words: w('helo', 'ther') }])
  h = hear(h, [{ type: 'replace', words: w('Hello', 'there.') }])
  assert.equal(heardText(h), 'Hello there.')
})

test('the turn ends only when the end-of-turn head is more than half sure', () => {
  let h = hear(newHearing(), [{ type: 'eou', at: 1, p: 0.39 }])
  assert.equal(h.ended, false)
  h = hear(h, [{ type: 'eou', at: 2, p: 0.93 }])
  assert.equal(h.ended, true)
})

test('noise and single letters are not sent as a question', () => {
  assert.equal(worthSending(''), false)
  assert.equal(worthSending('...'), false)
  assert.equal(worthSending('a'), false)
  assert.equal(worthSending('Hi'), true)
  assert.equal(worthSending('ඔබ කවුද'), true)
  assert.equal(worthSending('நீங்கள் யார்'), true)
})

test('events it does not know are ignored', () => {
  const h = hear(newHearing(), [{ type: 'something-new' }, { type: 'partial' }])
  assert.equal(heardText(h), '')
})

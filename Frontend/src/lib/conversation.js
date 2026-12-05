// Conversation turns. Every question (or emote, or stop) starts a new turn; work
// that belongs to an older turn (a late reply, a speech promise that resolves
// after Stop) is ignored. States, for the UI and later the Director:
//   idle → listening → thinking → speaking → idle      (interrupted → listening/thinking)

let turn = 0
export const newTurn = () => ++turn
export const currentTurn = () => turn
export const isCurrent = (id) => id === turn

// The mic is open and the visitor is talking (set by the UI, read by the avatar
// so it can look attentive). Kept here so there is one place for "what is going on".
let listening = false
export const setListening = (v) => (listening = !!v)
export const isListening = () => listening

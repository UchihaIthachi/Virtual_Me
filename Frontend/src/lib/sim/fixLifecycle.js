// Lab simulation: the life of one order in a FIX trading gateway, with an
// optional exchange outage. Deterministic and pure (no timers, no randomness):
// the UI plays the steps; tests check them.
//
// Generic, textbook FIX 4.4/5.0 behaviour only (NewOrderSingle, ExecutionReport,
// Heartbeat/TestRequest, Logon, ResendRequest). It's an illustration labelled
// "Simulation", not a model of any real firm's system or its numbers.

export const NODES = ['Client', 'Gateway', 'Exchange']

// every step: who talks to whom, the (simplified) FIX message, what changes, and
// one spoken sentence for the avatar
const S = (id, from, to, msg, narration, set = {}) => ({ id, from, to, msg, narration, set })

const PREFIX = [
  S('new', 'Client', 'Gateway', '35=D NewOrderSingle 11=ORD-1 55=DEMO 54=1 38=500 44=74.10', 'A client sends a buy order for 500 shares to the gateway.', { order: 'Received' }),
  S('risk', 'Gateway', 'Gateway', 'Pre-trade checks: limits, price band, duplicate ClOrdID', 'The gateway runs its risk checks before anything reaches the exchange.', { order: 'Checked' }),
  S('journal', 'Gateway', 'Gateway', 'Journal: ORD-1 written (seq 41)', 'It writes the order to its journal first, so nothing is lost if something fails.', { order: 'Journaled', journal: 1 }),
  S('send', 'Gateway', 'Exchange', '35=D NewOrderSingle 11=ORD-1 34=41', 'Then it forwards the order to the exchange on the FIX session.', { order: 'Sent' }),
]

const NORMAL = [
  S('ack', 'Exchange', 'Gateway', '35=8 ExecutionReport 150=0 39=0 NEW', 'The exchange accepts the order.', { order: 'New' }),
  S('ack-client', 'Gateway', 'Client', '35=8 150=0 NEW', 'The gateway passes the acknowledgement back to the client.'),
  S('partial', 'Exchange', 'Gateway', '35=8 150=F 39=1 32=200 31=74.10 PARTIALLY FILLED', 'Two hundred shares trade first.', { order: 'Partially filled', filled: 200 }),
  S('fill', 'Exchange', 'Gateway', '35=8 150=F 39=2 32=300 31=74.10 FILLED', 'The remaining three hundred fill, and the order is complete.', { order: 'Filled', filled: 500 }),
  S('done', 'Gateway', 'Client', '35=8 39=2 FILLED, journal entry closed', 'The client sees the fill, and the journal marks the order done.', { journal: 0 }),
]

const OUTAGE = [
  S('down', 'Exchange', 'Gateway', '(silence: no heartbeat 35=0 for 30 s)', 'Now the exchange goes quiet: no heartbeat, no reply.', { exchange: 'down' }),
  S('test', 'Gateway', 'Exchange', '35=1 TestRequest', 'The gateway sends a test request to check if the session is alive.'),
  S('disconnect', 'Gateway', 'Gateway', 'No reply: session marked DISCONNECTED, new orders held', 'No answer, so it marks the session down and holds new orders instead of losing them.', { session: 'down', order: 'Held' }),
  S('notify', 'Gateway', 'Client', 'Status: exchange unavailable, order ORD-1 pending', 'The client is told the exchange is unavailable and the order is pending.'),
  S('back', 'Exchange', 'Gateway', '35=A Logon (exchange back)', 'The exchange comes back and the gateway logs on again.', { exchange: 'up', session: 'up' }),
  S('resend', 'Gateway', 'Exchange', '35=2 ResendRequest, gap 41–41 replayed from the journal', 'Sequence numbers show a gap, so the order is replayed from the journal.', { order: 'Re-sent' }),
  ...NORMAL,
]

/** The steps for a scenario: "normal" or "outage". */
export function scenario(name = 'normal') {
  return [...PREFIX, ...(name === 'outage' ? OUTAGE : NORMAL)]
}

/** Switch to the outage path mid-run. Only possible before the exchange has acknowledged. */
export function canInjectOutage(steps, index) {
  const ackAt = steps.findIndex((s) => s.id === 'ack')
  return steps.every((s) => s.id !== 'down') && index < ackAt
}
export function injectOutage(steps, index) {
  if (!canInjectOutage(steps, index)) return steps
  const done = steps.slice(0, index + 1)
  const rest = scenario('outage').slice(done.length)
  // if the order wasn't sent yet, finish the prefix first, then the outage
  return [...done, ...rest]
}

const INITIAL = { order: 'None', exchange: 'up', session: 'up', filled: 0, journal: 0 }

/** State after the first `count` steps have run. */
export function stateAfter(steps, count) {
  return steps.slice(0, count).reduce((st, s) => ({ ...st, ...s.set }), { ...INITIAL })
}

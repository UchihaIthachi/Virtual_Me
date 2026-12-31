// The terminal on the room's computer. Same idea as the journey shell on the
// portfolio: a small set of commands, every line of output can be clickable,
// a mistyped command gets a suggestion, and Tab completes. Pure: it returns
// lines and at most one action, and the window (components/Desk.jsx) carries
// the action out.
import { LINKS, MERGED, PROJECTS, projectUrl, RESUMES, resumeUrl } from './roomData.js'

export const COMMANDS = ['help', 'whoami', 'neofetch', 'ls', 'cat', 'projects', 'oss', 'git', 'resume', 'contact', 'open', 'status', 'lights', 'night', 'day', 'clear', 'history', 'date', 'echo', 'sudo', 'exit']
// whole phrases, for the grey completion that appears while typing
export const PHRASES = ['help', 'whoami', 'neofetch', 'ls', 'projects', 'oss', 'git log', 'resume', ...RESUMES.map(([id]) => `resume ${id}`), 'contact', 'open github', 'open linkedin', 'open portfolio', 'open journey', 'status', 'lights off', 'lights on', 'night', 'day', 'cat resume.pdf', 'cat contact.txt', 'cat projects.txt', 'clear', 'history', 'date', 'sudo hire-harshana', 'exit']
export const TRY = ['help', 'projects', 'oss', 'resume', 'lights off', 'status', 'sudo hire-harshana']
const FILES = ['projects.txt', 'open-source.txt', 'contact.txt', 'resume.pdf']

const L = (t, c = 'text') => ({ t, c })
const C = (t, cmd, c = 'link') => ({ t, c, cmd })
const A = (t, href, c = 'link') => ({ t, c, href })

/** how many single-letter edits apart two words are (for "did you mean") */
export function typoDistance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
    }
  return d[a.length][b.length]
}

/** The grey completion for what has been typed so far ('' when there is none). */
export function ghostFor(input, history = []) {
  if (!input.trim()) return ''
  const hit = [...[...history].reverse(), ...PHRASES].find((p) => p.startsWith(input) && p !== input)
  return hit ? hit.slice(input.length) : ''
}

const projects = () => [L('Projects (click one to see it on the portfolio):', 'head'), ...PROJECTS.map((p, i) => A(`  ${String(i + 1).padStart(2, '0')}  ${p}`, projectUrl(p))), L('The full list, with code and write-ups, is on the portfolio.', 'dim')]
const oss = () => [L('Merged open-source work:', 'head'), ...MERGED.map(([p, what]) => A(`  ${p.padEnd(10)} ${what}`, LINKS.oss)), C('`open oss` for the story behind each one.', 'open oss', 'dim')]
const contact = () => [L('Get in touch:', 'head'), A('  GitHub    github.com/UchihaIthachi', LINKS.github), A('  LinkedIn  linkedin.com/in/harshana-lakshara', LINKS.linkedin), A('  Site      harshanalf.netlify.app', LINKS.portfolio)]

/**
 * Run one line. `ctx.room` is the room's state (lights, day or night), `ctx.history` the lines typed so far.
 * Returns { lines, action? } where action is one of
 *   { clear: true } | { open: url } | { app: 'resume'|'status'|'projects'|'oss', arg? } | { room: [action, value] } | { exit: true }
 */
export function runShell(raw, ctx = {}) {
  const line = String(raw || '').trim().slice(0, 200)
  if (!line) return { lines: [] }
  const args = line.split(/\s+/)
  const cmd = args[0].toLowerCase()
  const rest = args.slice(1).join(' ')
  const room = ctx.room || {}
  switch (cmd) {
    case 'help':
      return {
        lines: [
          L('Available commands (click one to run it):', 'head'),
          C('  whoami | neofetch       who this is', 'whoami'),
          C('  projects                what he has built', 'projects'),
          C('  oss | git log           merged open-source work', 'oss'),
          C('  resume [name]           open a resume PDF', 'resume'),
          C('  contact                 where to reach him', 'contact'),
          C('  ls | cat <file>         look around', 'ls'),
          C('  open <name>             github, linkedin, portfolio, journey, oss', 'open portfolio'),
          C('  lights on|off, night, day   the room obeys', room.lighting === 'off' ? 'lights on' : 'lights off'),
          C('  status                  the monitoring dashboard', 'status'),
          L('  clear | history | date | echo | exit', 'dim'),
        ],
      }
    case 'whoami':
      return { lines: [L('Harshana Fernando: software engineer. Trading systems, backend and open source.')] }
    case 'neofetch':
      return {
        lines: [
          L('  harshana@room', 'head'),
          L('  -------------', 'dim'),
          L('  role      Software Engineer · Trading Systems'),
          L('  shell     room-sh (click or type)'),
          L(`  lights    ${room.lighting || 'on'}`),
          L(`  outside   ${room.environment || 'day'}`),
          C('  projects  run `projects`', 'projects'),
          C('  source    run `oss`', 'oss'),
        ],
      }
    case 'ls':
      return { lines: [L(FILES.join('   ')), ...FILES.map((f) => C(`  ${f}`, `cat ${f}`, 'dim'))] }
    case 'cat': {
      const f = rest.toLowerCase()
      if (f === 'projects.txt') return { lines: projects() }
      if (f === 'open-source.txt') return { lines: oss() }
      if (f === 'contact.txt') return { lines: contact() }
      if (f === 'resume.pdf') return { lines: [L('resume.pdf: a PDF, not text.', 'dim'), C('Run `resume` to open it.', 'resume')] }
      return { lines: [L(rest ? `cat: ${rest}: no such file. Try: ${FILES.join(', ')}` : 'usage: cat <file>', 'bad')] }
    }
    case 'projects':
      return { lines: projects() }
    case 'oss':
      return { lines: oss() }
    case 'git':
      if (args[1] === 'log') return { lines: [...MERGED.map(([p, what]) => A(`* ${p}: ${what}`, LINKS.oss)), C('The whole career as a commit graph: `open journey`.', 'open journey', 'dim')] }
      return { lines: [L('usage: git log', 'bad')] }
    case 'resume': {
      if (!rest) return { lines: [L('Opening the resume viewer.', 'dim'), ...RESUMES.map(([id, name]) => C(`  resume ${id.padEnd(10)} ${name}`, `resume ${id}`))], action: { app: 'resume' } }
      const hit = RESUMES.find(([id]) => id === rest.toLowerCase())
      if (!hit) return { lines: [L(`resume: no version '${rest}'. Try: ${RESUMES.map(([id]) => id).join(', ')}`, 'bad')] }
      return { lines: [A(`Opening ${hit[1]} resume`, resumeUrl(hit[0]))], action: { app: 'resume', arg: hit[0] } }
    }
    case 'contact':
      return { lines: contact() }
    case 'open': {
      const key = rest.toLowerCase().replace('open-source', 'oss').replace('opensource', 'oss').replace('cv', 'resume')
      if (Object.hasOwn(LINKS, key)) return { lines: [A(`Opening ${key}`, LINKS[key])], action: { open: LINKS[key] } }
      return { lines: [L(`usage: open ${Object.keys(LINKS).join('|')}`, 'bad')] }
    }
    case 'status':
      return { lines: [L('Opening the monitor.', 'dim')], action: { app: 'status' } }
    case 'lights': {
      const v = (args[1] || '').toLowerCase()
      if (v !== 'on' && v !== 'off') return { lines: [L('usage: lights on|off', 'bad')] }
      return { lines: [L(v === 'off' ? 'Lights off. Look around the monitor.' : 'Lights on.', 'good')], action: { room: ['setLighting', v] } }
    }
    case 'night':
      return { lines: [L("It's night outside now.", 'good')], action: { room: ['setEnvironment', 'night'] } }
    case 'day':
      return { lines: [L('Back to daytime.', 'good')], action: { room: ['setEnvironment', 'day'] } }
    case 'clear':
      return { lines: [], action: { clear: true } }
    case 'history':
      return { lines: (ctx.history || []).map((h, i) => C(`  ${String(i + 1).padStart(3)}  ${h}`, h, 'dim')) }
    case 'date':
      return { lines: [L(new Date().toString())] }
    case 'echo':
      return { lines: [L(rest)] }
    case 'sudo':
      if (rest === 'hire-harshana') return { lines: [L('Permission granted.', 'good'), ...contact()] }
      return { lines: [L('Nice try. This room has no root password.', 'dim')] }
    case 'exit':
      return { lines: [L('Closing the terminal.', 'dim')], action: { exit: true } }
    default: {
      const near = COMMANDS.map((c) => [typoDistance(cmd, c), c]).sort((a, b) => a[0] - b[0])[0]
      const fixed = near[0] <= 2 ? [near[1], ...args.slice(1)].join(' ') : null
      return { lines: [L(`command not found: ${cmd}`, 'bad'), fixed ? C(`Did you mean \`${fixed}\`? Click to run it.`, fixed, 'warn') : C('Type `help`, or click here, to see what works.', 'help', 'dim')] }
    }
  }
}

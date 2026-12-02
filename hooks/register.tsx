import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Letter, News, Order, PetMode, Ping, Tip, Weather, WeatherNow } from '../types'
import type { Props } from './clawd'
import { chunks, EVERGREEN, ownTips, releasesOf } from './tips'
import { lastExchange, nearLimit, parseIdeas, promptFor, type Row, SYSTEM } from './ideas'

// Whether Clawd is out, hidden, or asleep. Kept across sessions in $.store.
const mode = atom({ plugin: 'clawd-pet', key: 'mode' } as const, 'on' as PetMode)
// One letter from the prompt, for Clawd to "borrow". Only the letter is kept.
const letter = atom({ plugin: 'clawd-pet', key: 'letter' } as const, { ch: '', n: 0 } as Letter, { shape: 'letter-2' })
// What Clawd calls the person.
const name = atom({ plugin: 'clawd-pet', key: 'name' } as const, '')
// The theme behind the chat, read as weather.
const weather = atom({ plugin: 'clawd-pet', key: 'weather' } as const, { w: 'none', n: 0 } as WeatherNow, { shape: 'weather-1' })
// A prompt sent or a turn done, so Clawd can react.
const event = atom({ plugin: 'clawd-pet', key: 'event' } as const, { kind: '', n: 0 } as Ping, { shape: 'event-1' })
// The last /clawd command that asks him to do something.
const cmd = atom({ plugin: 'clawd-pet', key: 'cmd' } as const, { kind: '', n: 0, at: 0 } as Order, { shape: 'cmd-2' })
// Whether he already greeted this session. Session only: a new session greets again.
const greeted = atom({ plugin: 'clawd-pet', key: 'greeted' } as const, false)
// The tip he's sharing now, cut into bubble lines.
const tip = atom({ plugin: 'clawd-pet', key: 'tip' } as const, { lines: [], n: 0 } as Tip, { shape: 'tip-1' })
// A Claude Code version he hasn't announced yet.
const news = atom({ plugin: 'clawd-pet', key: 'news' } as const, { version: '', said: true } as News, { shape: 'news-1' })

// /clawd motion on: keep moving when the system asks for less motion. Kept in $.store.
const motion = atom({ plugin: 'clawd-pet', key: 'motion' } as const, false)

// Times he found himself in a different session than the last one he was in.
const visit = atom({ plugin: 'clawd-pet', key: 'visit' } as const, 0)

/**
 * Notes that Clawd is here, in this session. Every session shares $.store, so if
 * the last session he was seen in is another one, he's been moved: he says so.
 */
const arrive = async ($: EngineInterface) => {
  const here = await $.session.id()
  const last = await $.store.get('here').catch(() => undefined)
  if (last === here) return
  await $.store.set('here', here)
  if (typeof last === 'string' && last) await update($, visit, v => v + 1)
}

// Tips still to share this session: the new version's first, then the rest shuffled.
let deck: string[] = []
let pool: string[] = [...EVERGREEN]

const shuffle = <T,>(xs: T[]): T[] => {
  const a = [...xs]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j] as T, a[i] as T]
  }
  return a
}

const nextTip = (): string => {
  if (deck.length === 0) deck = shuffle(pool)
  return deck.shift() ?? ''
}

const homeDir = async ($: EngineInterface) => (await $.env.get('USERPROFILE')) ?? (await $.env.get('HOME'))

/** Reads the changelog and the person's own tips; finds a version not announced yet. */
const loadTips = async ($: EngineInterface) => {
  const home = await homeDir($).catch(() => undefined)
  if (!home) return
  const text = async (path: string) => {
    const raw = await $.fs.read(path).catch(() => undefined)
    return typeof raw === 'string' ? raw : ''
  }
  const releases = releasesOf(await text(`${home}/.claude/cache/changelog.md`))
  const own = ownTips(await text(`${home}/.claude/clawd-tips.txt`))
  pool = [...EVERGREEN, ...own, ...releases.flatMap(r => r.tips)]
  deck = shuffle(pool)
  const newest = releases[0]
  if (!newest) return
  const told = await $.store.get('tipsVersion').catch(() => undefined)
  if (told !== newest.version) {
    deck = [...shuffle(newest.tips), ...deck.filter(t => !newest.tips.includes(t))]
    await update($, news, () => ({ version: newest.version, said: false }))
  }
}

const tipsOn = async ($: EngineInterface) => (await $.store.get('tips').catch(() => undefined)) !== 'off'

const handOut = async ($: EngineInterface) => {
  const t = nextTip()
  if (t) await update($, tip, v => ({ lines: chunks(t), n: v.n + 1, kind: 'tip' as const }))
  return t
}

// ---- follow-up question ideas ----------------------------------------------------------------
// After a reply, now and then, Clawd suggests follow-up questions. One small Haiku call on the last
// question and answer (no tools, no history). Never near a plan limit, so it can't run into extra usage.

const IDEAS_EVERY_MS = 10 * 60 * 1000
let lastIdeasAt = 0
let ideasBusy = false

const ideasOn = async ($: EngineInterface) => (await $.store.get('ideas').catch(() => undefined)) !== 'off'

/** Why there are no ideas now, or the ideas. */
const makeIdeas = async ($: EngineInterface): Promise<string[] | string> => {
  try {
    const usage = await $.session.usage()
    if (nearLimit(usage.rateLimits)) return "You're close to a usage limit, so I'm saving it for you."
  } catch {
    return "I can't see your usage limits right now, so I'm skipping it to be safe."
  }
  const rows = (await $.session.messages({ last: 30 }).catch(() => [])) as readonly Row[]
  const x = lastExchange(rows)
  if (!x) return 'Ask me again after a question and an answer.'
  const r = await $.model.complete({ model: 'haiku', system: SYSTEM, prompt: promptFor(x), effort: 'low', maxTokens: 300, timeoutMs: 20000 })
  if (!r.isAnswered) return "Hmm, my idea machine didn't answer. Try again in a bit."
  const ideas = parseIdeas(r.text)
  return ideas.length ? ideas : "I couldn't think of good ones this time."
}

/** Hands Clawd the ideas to say: an opener, then each question (cut to bubble size). */
const sayIdeas = async ($: EngineInterface, ideas: readonly string[]) => {
  const who = (await read($, name)) || 'boss'
  const lines = [`Psst, ${who}! You could ask:`, ...ideas.flatMap(q => chunks(`→ ${q}`))]
  await update($, tip, v => ({ lines, n: v.n + 1, kind: 'idea' as const }))
}

/** Now and then after a reply: ideas in his bubble. Runs on its own, so the turn never waits for it. */
const maybeIdeas = ($: EngineInterface) => {
  const now = Date.now()
  if (ideasBusy || now - lastIdeasAt < IDEAS_EVERY_MS) return
  ideasBusy = true
  lastIdeasAt = now
  void (async () => {
    try {
      if ((await read($, mode)) !== 'on' || !(await ideasOn($))) return
      const ideas = await makeIdeas($)
      if (typeof ideas !== 'string') await sayIdeas($, ideas)
    } catch {
      // Ideas are a nicety: never an error for the person.
    } finally {
      ideasBusy = false
    }
  })()
}

const MODES: readonly PetMode[] = ['on', 'off', 'nap']
const ACTS = ['friend', 'sword', 'jam', 'karaoke', 'tag', 'catch', 'dance', 'leapfrog', 'flirt', 'dig', 'steal', 'snowman', 'hi'] as const
const ALIASES: Record<string, (typeof ACTS)[number]> = {
  guitar: 'jam',
  play: 'friend',
  ball: 'catch',
  swords: 'sword',
  fight: 'sword',
  sing: 'karaoke',
  hello: 'hi',
  greet: 'hi',
  date: 'flirt',
  love: 'flirt',
  crush: 'flirt',
  clawdette: 'flirt',
}

const HELP = [
  '/clawd on | off | nap',
  '/clawd friend: a friend visits and they play something',
  '/clawd sword | jam | karaoke | tag | catch | dance | leapfrog: a friend visits for that',
  '/clawd flirt: Clawdette drops by, and the two of them get a little sweet on each other',
  '/clawd dig | steal | snowman | hi',
  '/clawd tip: a Claude Code tip now | /clawd tips on | off: tips in his chatter',
  '/clawd ideas: follow-up questions for this chat | /clawd ideas on | off: now and then after a reply (one small Haiku call; never near a usage limit)',
  '/clawd motion on: keep moving even when Windows Animation effects are off (auto: stand still then)',
  'Your own tips: ~/.claude/clawd-tips.txt, one per line',
  '/clawd name <your name>: what Clawd calls you (/clawd name auto to go back to your account name)',
].join('\n')

const pickLetter = (text: string): string => {
  const letters = text.match(/[A-Za-z]/g)
  if (!letters || letters.length === 0) return ''
  return letters[Math.floor(Math.random() * letters.length)] ?? ''
}

/** The theme's scene id (e.g. "snowdrift", "duck-pond-night") read as weather. */
export const weatherOf = (scene: string): Weather => {
  const s = scene.toLowerCase().slice(0, 4000)
  if (/snow|frost|ice/.test(s)) return 'snow'
  if (/aurora/.test(s)) return 'aurora'
  if (/rain|storm/.test(s)) return 'rain'
  if (/night|star|moon|braille/.test(s)) return 'night'
  if (/ember|fire|lava/.test(s)) return 'ember'
  if (/dune|sand|desert/.test(s)) return 'sand'
  if (/reef|lagoon|water|tide|sea|ripple|koi|pond|honu|ocean|beach/.test(s)) return 'water'
  if (/garden|beetle|flower|meadow/.test(s)) return 'garden'
  if (/cloud|fog|mist|teletext/.test(s)) return 'cloud'
  if (/dawn|sunrise/.test(s)) return 'dawn'
  if (/dusk|sunset/.test(s)) return 'dusk'
  return 'code'
}

const WEATHERS: readonly Weather[] = ['snow', 'rain', 'night', 'aurora', 'water', 'sand', 'ember', 'garden', 'cloud', 'dawn', 'dusk', 'code', 'none']

const firstName = (full: string): string => full.trim().split(/\s+/)[0] ?? ''

/** The person's first name: what they told Clawd, else their account's display name. */
const findName = async ($: EngineInterface): Promise<string> => {
  const saved = await $.store.get('name').catch(() => undefined)
  if (typeof saved === 'string' && saved.trim()) return saved.trim().slice(0, 40)
  try {
    const home = (await $.env.get('USERPROFILE')) ?? (await $.env.get('HOME'))
    if (home) {
      const raw = await $.fs.read(`${home}/.claude.json`)
      if (typeof raw === 'string') {
        const account = (JSON.parse(raw) as { oauthAccount?: { displayName?: unknown } }).oauthAccount
        if (typeof account?.displayName === 'string' && account.displayName.trim()) {
          return firstName(account.displayName).slice(0, 40)
        }
      }
    }
  } catch {
    // Not readable here: try the next way.
  }
  try {
    const id = await $.session.identity()
    const local = id.email?.split('@')[0]?.split(/[._-]/)[0]
    if (local) return local.charAt(0).toUpperCase() + local.slice(1).toLowerCase()
  } catch {
    // No account: Clawd says "boss".
  }
  return ''
}

const noteWeather = async ($: EngineInterface, w: Weather) => {
  const now = await read($, weather)
  if (now.w === w) return
  await update($, weather, v => ({ w, n: v.n + 1 }))
  await $.store.set('weather', w)
}

const ping = ($: EngineInterface, kind: string) => update($, event, v => ({ kind, n: v.n + 1 }))

// What the last drawing handed the yard, for answering a letter request.
let lastProps: Props | null = null

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'clawd',
      description: 'Clawd the pet: on, off, nap, friend, sword, jam, karaoke, tag, catch, dance, leapfrog, flirt, dig, steal, snowman, hi, tip, tips, name',
      argumentHint: 'on|off|nap|friend|sword|jam|karaoke|...',
    })
    const saved = await $.store.get('mode').catch(() => undefined)
    if (typeof saved === 'string' && MODES.includes(saved as PetMode)) {
      await update($, mode, () => saved as PetMode)
    }
    const lastWeather = await $.store.get('weather').catch(() => undefined)
    if (typeof lastWeather === 'string' && WEATHERS.includes(lastWeather as Weather)) {
      // No reaction for this one: it's in the greeting.
      await update($, weather, v => (v.w === 'none' ? { w: lastWeather as Weather, n: v.n } : v))
    }
    const found = await findName($)
    if ((await $.store.get('motion').catch(() => undefined)) === 'on') await update($, motion, () => true)
    if (found) await update($, name, () => found)
    await loadTips($).catch(() => undefined)

    return next(e)
  })

  on('command.run', { command: 'clawd' }, async ($, e) => {
    const [first = '', ...rest] = e.args.trim().split(/\s+/)
    const arg = first.toLowerCase()

    if (arg === 'help' || arg === '?') return { text: HELP }

    if (arg === 'name') {
      const wanted = rest.join(' ').trim().slice(0, 40)
      if (!wanted) return { text: `Clawd calls you ${(await read($, name)) || 'boss'}. /clawd name <name> to change it.` }
      if (wanted.toLowerCase() === 'auto') {
        await $.store.set('name', '')
        const found = await findName($)
        await update($, name, () => found)
        return { text: `Clawd will call you ${found || 'boss'}.` }
      }
      await $.store.set('name', wanted)
      await update($, name, () => wanted)
      return { text: `Clawd will call you ${wanted}.` }
    }

    if (arg === 'motion') {
      const want = (rest[0] ?? '').toLowerCase()
      if (want === 'on' || want === 'auto') {
        await $.store.set('motion', want)
        await update($, motion, () => want === 'on')
        return {
          text:
            want === 'on'
              ? 'Clawd keeps moving even when Windows asks apps for less motion.'
              : 'Clawd stands still when your system asks for less motion (Windows: Animation effects off).',
        }
      }
      return { text: `Motion is ${(await read($, motion)) ? 'on' : 'auto'}. /clawd motion on | auto` }
    }

    if (arg === 'ideas' || arg === 'idea' || arg === 'next') {
      const want = (rest[0] ?? '').toLowerCase()
      if (want === 'on' || want === 'off') {
        await $.store.set('ideas', want)
        return {
          text:
            want === 'on'
              ? 'Clawd will suggest follow-up questions now and then after a reply (at most every 10 minutes).'
              : 'No more follow-up ideas on his own. /clawd ideas still asks for some.',
          isTextDisplayOnly: true,
        }
      }
      if ((await read($, mode)) !== 'on') {
        await update($, mode, () => 'on')
        await $.store.set('mode', 'on')
      }
      const ideas = await makeIdeas($).catch(() => "Hmm, that didn't work. Try again in a bit.")
      if (typeof ideas === 'string') return { text: `Clawd: ${ideas}`, isTextDisplayOnly: true }
      lastIdeasAt = Date.now()
      await sayIdeas($, ideas)
      return { text: `Clawd's follow-up ideas:\n${ideas.map((q, i) => `${i + 1}. ${q}`).join('\n')}`, isTextDisplayOnly: true }
    }

    if (arg === 'tips') {
      const want = (rest[0] ?? '').toLowerCase()
      if (want === 'on' || want === 'off') {
        await $.store.set('tips', want)
        return { text: want === 'on' ? 'Clawd will share Claude Code tips now and then.' : 'No more tips in his chatter. /clawd tip still asks for one.' }
      }
      return { text: `Tips are ${(await tipsOn($)) ? 'on' : 'off'}. /clawd tips on | off` }
    }

    if (arg === 'tip' || arg === 'hint') {
      if ((await read($, mode)) !== 'on') {
        await update($, mode, () => 'on')
        await $.store.set('mode', 'on')
      }
      const t = await handOut($)
      return { text: t ? `Clawd: ${t}` : 'Clawd is out of tips.' }
    }

    const act = ALIASES[arg] ?? (ACTS as readonly string[]).find(a => a === arg)
    if (act) {
      if ((await read($, mode)) !== 'on') {
        await update($, mode, () => 'on')
        await $.store.set('mode', 'on')
      }
      await update($, cmd, v => ({ kind: act, n: v.n + 1, at: Date.now() }))
      return { text: act === 'hi' ? 'Clawd says hi.' : `Clawd: ${act}!` }
    }

    const current = await read($, mode)
    const wanted: PetMode = MODES.includes(arg as PetMode) ? (arg as PetMode) : current === 'off' ? 'on' : 'off'
    await update($, mode, () => wanted)
    await $.store.set('mode', wanted)
    const text =
      wanted === 'off'
        ? 'Clawd went home. /clawd on brings him back.'
        : wanted === 'nap'
          ? 'Clawd is napping. /clawd on wakes him up.'
          : 'Clawd is out to play. /clawd help lists what he can do.'
    return { text }
  })

  on('prompt.submit', async ($, e, next) => {
    if (!e.command && !e.isMeta) {
      const ch = pickLetter(e.text)
      await Promise.all([ch ? update($, letter, v => ({ ch, n: v.n + 1 })) : undefined, ping($, 'submit'), arrive($)]).catch(() => undefined)
    }
    return next(e)
  }).catch(($, e, next) => next(e))

  // Only the main conversation's turns: a cheer when it answered, nothing to cheer otherwise.
  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    if (e.agentId === undefined) {
      const kind = e.isAborted || e.reason === 'refusal' ? 'stopped' : 'done'
      await ping($, kind).catch(() => undefined)
      if (kind === 'done') maybeIdeas($)
    }
    return result
  }).catch(($, e, next) => next(e))

  // Clawd watches the theme (theme-shuffle's, or anyone's) to know the weather.
  // He only looks: the set goes on exactly as asked.
  on('theme.set', async ($, e, next) => {
    const result = await next(e)
    // A set stands even when no window draws it yet (isDrawn false with a requestId).
    const set = 'value' in result ? result.value : undefined
    if (set && (set.isDrawn || set.requestId !== undefined)) {
      const bd = e.backdrop
      const scene = bd && 'scene' in bd && typeof bd.scene === 'string' ? bd.scene : undefined
      await noteWeather($, scene === undefined ? 'code' : weatherOf(scene)).catch(() => undefined)
      // theme-shuffle's Pixel Meadow re-sets its backdrop with an id ending "-clawd" when a click on a star block
      // pops a little Clawd out of it: this Clawd sees his double and gets a fright.
      const id = bd && 'id' in bd && typeof bd.id === 'string' ? bd.id : ''
      // "-clawd-2" also says which star block (0-3), so his eyes can follow the little Clawd's walk from there.
      const block = /-clawd(?:-(\d))?$/.exec(id)
      if (block !== null) await ping($, block[1] === undefined ? 'shock' : `shock:${block[1]}`).catch(() => undefined)
    }
    return result
  }).catch(($, e, next) => next(e))

  on('theme.clear', async ($, e, next) => {
    const result = await next(e)
    await noteWeather($, 'none').catch(() => undefined)
    return result
  }).catch(($, e, next) => next(e))

  // The yard asks for a letter when Clawd goes to borrow one: from what's
  // typed in the prompt right now, else from the last prompt sent. Read only.
  on('ui.message', async ($, e, next) => {
    const data = e.data as { want?: unknown; greeted?: unknown; newsSaid?: unknown; here?: unknown } | null
    if (data && typeof data === 'object' && data.here === true) {
      await arrive($).catch(() => undefined)
      return next(e)
    }
    if (data && typeof data === 'object' && data.greeted === true) {
      await update($, greeted, () => true).catch(() => undefined)
      return next(e)
    }
    if (data && typeof data === 'object' && data.newsSaid === true) {
      const n = await read($, news)
      if (n.version) await $.store.set('tipsVersion', n.version).catch(() => undefined)
      await update($, news, v => ({ ...v, said: true })).catch(() => undefined)
    }
    if (data && typeof data === 'object' && data.want === 'tip') {
      if (!(await tipsOn($)) && data.newsSaid !== true) return next(e)
      await handOut($)
      const [t, nw] = await Promise.all([read($, tip), read($, news)])
      if (lastProps) return { props: { ...lastProps, tip: t.lines, tipN: t.n, tipKind: t.kind ?? 'tip', news: nw.said ? '' : nw.version } }
      return next(e)
    }
    if (data && typeof data === 'object' && data.want === 'letter') {
      const box = await $.prompt.read().catch(() => ({ text: '' }))
      const ch = pickLetter(box.text)
      if (ch) {
        await update($, letter, v => ({ ch, n: v.n + 1 }))
        if (lastProps) return { props: { ...lastProps, letter: ch, letterN: lastProps.letterN + 1 } }
      }
    }
    return next(e)
  })

  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    if (e.surface !== 'terminal' && e.surface !== 'desktop') return next(e)
    const current = await read($, mode)
    const rows = Math.min(12, e.props.floatRows)
    // The whole width of the chat, so its left edge is where the sidebar's edge lands
    // (a cap here hid most of the sidebar's push). 400 only guards absurd widths.
    const cols = Math.min(400, e.props.floatColumns)
    if (current === 'off' || rows < 6 || cols < 24) return next(e)

    const [l, who, w, ev, order, g, t, nw, on_, vis, moving] = await Promise.all([
      read($, letter),
      read($, name),
      read($, weather),
      read($, event),
      read($, cmd),
      read($, greeted),
      read($, tip),
      read($, news),
      tipsOn($),
      read($, visit),
      read($, motion),
    ])
    const now = new Date()
    const props: Props = {
      working: e.props.isWorking,
      nap: current === 'nap',
      name: who,
      letter: l.ch || 'C',
      letterN: l.n,
      weather: w.w,
      weatherN: w.n,
      event: ev.kind,
      eventN: ev.n,
      cmd: order.kind,
      cmdN: order.n,
      cmdAge: order.at ? Math.max(0, Date.now() - order.at) : 1e9,
      greeted: g,
      tip: t.lines,
      tipKind: t.kind ?? 'tip',
      tipN: t.n,
      tipsOn: on_,
      news: nw.said ? '' : nw.version,
      visitN: vis,
      moveAnyway: moving,
      tz: now.getTimezoneOffset(),
      hour: now.getHours(),
    }
    lastProps = props
    const { Box, Client } = $.ui.resolve(e)

    // A zero-width cell takes no room beside the prompt; the floating Box
    // above it is Clawd's yard. Its blank parts show what is under them.
    return (
      <Box width={0}>
        <Box position="absolute" anchor="above" right={0} width={cols} height={rows}>
          <Client key="clawd" module="./clawd.ts" width="100%" height={rows} props={props} />
        </Box>
      </Box>
    )
  })
}

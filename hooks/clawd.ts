// Clawd's yard: a surface module drawn in a float just above the prompt.
// It only draws inside its own region. It never types in the prompt, and it
// never touches files: the hooks module does the little reading there is.
import type { Beneath, ClientModule, ClientPointerEvent, ClientSurface, RenderElement } from 'claude-code'

import type { Weather } from '../types'

export type Props = {
  working: boolean
  nap: boolean
  name: string
  letter: string
  letterN: number
  weather: Weather
  weatherN: number
  event: string
  eventN: number
  cmd: string
  cmdN: number
  /** Minutes behind UTC, as Date#getTimezoneOffset gives it in the hooks module. */
  tz: number
  /** The local hour when the hooks module last drew: a fallback. */
  hour: number
  /** How long ago (ms) the last /clawd command was sent. */
  cmdAge: number
  /** Whether he already greeted this session. */
  greeted: boolean
  /** A Claude Code tip, cut into bubble lines; `tipN` counts tips handed out. */
  tip: string[]
  tipN: number
  /** 'idea': follow-up questions (no "Tip!" in front). */
  tipKind?: 'tip' | 'idea'
  /** Whether tips may come up in his chatter. */
  tipsOn: boolean
  /** A new Claude Code version to announce, or ''. */
  news: string
  /** Counts the times he turned up in a different session than last time. */
  visitN: number
  /** /clawd motion on: keep moving even when the system asks for less motion. */
  moveAnyway: boolean
}

type Face = 'normal' | 'happy' | 'closed' | 'angry' | 'dizzy' | 'o' | 'shock'
type Pose = 'stand' | 'sit' | 'squash' | 'lie' | 'dangle'
type Arms = 'down' | 'wave' | 'up'
type Item = 'sword' | 'guitar' | 'mic' | null

type Actor = {
  name: string
  color: string
  x: number
  y: number
  vx: number
  vy: number
  air: boolean
  dir: 1 | -1
  leg: number
  face: Face
  faceT: number
  look: -1 | 0 | 1
  blink: number
  pose: Pose
  poseT: number
  arms: Arms
  armsT: number
  item: Item
  goal: number | null
  every: number
  say: string | null
  sayT: number
  queue: string[]
  held: boolean
  /** Falling through the message lines, down to the floor. */
  drop: boolean
  /** A visiting friend may walk past the edges, to arrive and to leave. */
  free: boolean
  /** Ticks of pink cheeks left. */
  blush?: number
}

type Fx = {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  color: string
  ch?: string
  g?: number
  back?: boolean
  twinkle?: boolean
}

type SoloAct =
  | 'idle' | 'walk' | 'hop' | 'look' | 'wave' | 'nap' | 'watch'
  | 'dig' | 'sink' | 'peek' | 'pop' | 'fill'
  | 'steal' | 'grab' | 'run' | 'hold' | 'return' | 'putback'
  | 'snowman' | 'chase' | 'held' | 'knocked'

type Activity = 'sword' | 'jam' | 'karaoke' | 'tag' | 'catch' | 'dance' | 'leapfrog' | 'flirt'
type Stage = 'arrive' | 'greet' | 'five' | 'play' | 'bye' | 'leave'

type Scene = {
  kind: Activity
  stage: Stage
  t: number
  n: number
  side: 1 | -1
  clawdX: number
  friendX: number
  who: 0 | 1
  sub: number
  pick: number
}

type Ball = { x: number; y: number; vx: number; vy: number; t: number; T: number; to: 0 | 1; miss: boolean; rolling: boolean }

type Sim = {
  ready: boolean
  tick: number
  wall: number
  a: Actor[]
  act: SoloAct
  t: number
  scene: Scene | null
  pending: Activity | null
  fx: Fx[]
  hole: number | null
  pile: number
  pileX: number
  snowman: { x: number; t: number } | null
  holding: string | null
  dropX: number
  ball: Ball | null
  bug: { x: number; y: number; t: number } | null
  grab: { ox: number; oy: number; sx: number; sy: number; moved: boolean } | null
  pet: { n: number; lastX: number; lastDir: number; t: number }
  seen: { letterN: number; weatherN: number; eventN: number; cmdN: number; tipN: number; visitN: number }
  /** Asked the hooks module for a tip at this tick (0: not waiting). */
  askedTip: number
  nextFriend: number
  nextChat: number
  lastLine: string
  /** The yard's width last tick, to tell when the sidebar opened or closed. */
  cols?: number
  /** Watching the little Clawd from a Pixel Meadow star block walk off: which block, and the tick it popped out. */
  watch?: { block: number; start: number }
}

type State = { ref: { props: Props }; sim: Sim }
type Surf = ClientSurface<State>

// ---- constants ---------------------------------------------------------------

const TICK = 100
const W = 12 // Clawd is 12 cells wide: arms 12, body 8, like the original art
const SH = 4 // and 4 rows tall: head, arms, body, legs
const G = 0.2

const CLAWD = '#d97757'
const EYE = '#1f1e1d'
const DIRT = '#8a5a3b'
const DIRT_DARK = '#6e4630'
const HOLE = '#2a1d15'
const SNOW = '#f2f5f8'
// Speech bubbles: white text on black (the user's pick).
const BUBBLE_BG = '#000000'
const BUBBLE_FG = '#ffffff'
const GOLD = '#ffd166'
const HEART = '#e25555'

const FRIENDS: readonly { name: string; color: string }[] = [
  { name: 'Pinchy', color: '#6a9bd8' },
  { name: 'Clawdette', color: '#b48ead' },
  { name: 'Nibbles', color: '#7fb069' },
  { name: 'Sandy', color: '#e5c07b' },
  { name: 'Bubbles', color: '#e38fb0' },
]
const ACTIVITIES: readonly Activity[] = ['sword', 'jam', 'karaoke', 'tag', 'catch', 'dance', 'leapfrog', 'flirt']
const BLUSH = '#ff8fab'

// Clawd and Clawdette's nerdy pickup lines: [his, her answer]. All original, all PG.
const FLIRTS: readonly (readonly [string, string])[] = [
  ['You light up my whole context window.', 'Stop it, you! *blushes*'],
  ['Are you an exit code 0? Because you look perfect.', "And you're my favorite edge case."],
  ['Is it hot in here, or is it just the GPU?', '*giggles* Smooth, Clawd.'],
  ['Are you a cache hit? My heart just skipped a beat.', 'You had me at Hello, World.'],
  ['You must be a good prompt. You have my full attention.', "Are you a merge? 'Cause you resolve all my conflicts."],
  ["I'd never put you in the background.", "You're the only process I'd never kill."],
  ['Are you made of copper and tellurium? Because you are Cu-Te.', 'Oh my claws! *blushes*'],
  ['I think I just got a crush... on you, not a bug.', "You're no bug. You're a feature."],
]
const NOTE_COLORS = ['#ffd166', '#8fd3e8', '#e38fb0', '#b5e48c'] as const

// Lines Clawd says. {name} is the person's first name, or "boss".
const CHATTER = [
  "You're doing great, {name}.",
  'Need a claw, boss?',
  "I found a bug! ...oh, it's a ladybug.",
  'Is it snack time yet?',
  'Remember to drink some water!',
  '*hums a little tune*',
  'Stretch break? Your back will thank you.',
  'I believe in you, {name}.',
  "Pinch me, I'm dreaming.",
  'Have you tried turning it off and on again?',
  "Who's a good crab? Me. I am.",
  'Commit early, commit often!',
] as const
const LATE = ["It's late, {name}. Bed soon?", '*yawns* Still coding, {name}?'] as const
const MORNING = ['Coffee first, then code.', 'Fresh day, fresh bugs!'] as const
const ON_SUBMIT = ['Ooh, a new task!', 'On it, boss!', "Let's gooo!", '*watches Claude work*'] as const
const ELSEWHERE = [
  'Oooooo, different session! :O',
  'Whoa! Where are we? Different session! :O',
  "Ooh, a new session! What's going on over here?",
  'Wheee, teleported! Hi again, {name}!',
  'Oooh, I remember this one!',
  'New session, who dis? :O',
] as const

const SIDEBAR_HIT = [
  'Hey! Watch where you swing that sidebar!',
  "I'm okay! I'm okay!",
  'Who put a wall there?!',
  'Rude! I was standing there!',
  'Ow... ten out of ten flight, though.',
] as const

const ON_DONE = ['Done! Nice one.', 'Ship it!', 'Ta-da!', 'Another one done, {name}!'] as const
const ON_CLICK = ['hehe!', 'That tickles!', 'Hi {name}!', 'Boop!', '*happy pinches*'] as const
const ON_PET = ['Hehe, pets!', '*happy clicking noises*', 'More pets please.'] as const
// Original lyrics, made up for Clawd.
const SOLO_SONG = [
  '♪ Tokens in the moonlight ♪',
  '♪ No bugs tonight, oh-oh ♪',
  '♪ {name} ships the code ♪',
  '♪ Merge it, test it, ship it ♪',
  '♪ Scuttle to the left now ♪',
  '♪ My compiler loves me ♪',
  '♪ Green checks all day ♪',
  '♪ Pinch pinch, click click ♪',
] as const
const DUET = [
  '♪ Two little crabs ♪',
  '♪ ...on a prompt so wide ♪',
  '♪ We dig, we dance ♪',
  '♪ ...side by side ♪',
  '♪ {name}, you rock ♪',
  '♪ ...around the clock ♪',
] as const

const FORECAST: Record<Weather, string> = {
  snow: 'The weather will be snowy today, boss.',
  rain: 'Looks like rain today. Bring an umbrella!',
  night: 'Clear skies and stars tonight, boss.',
  aurora: 'Northern lights tonight! Look up, boss.',
  water: 'Water day today. Grab your floaties!',
  sand: 'Hot and sandy today, boss. Stay hydrated.',
  ember: "It's toasty today. Mind the embers!",
  garden: 'Sunny garden weather. The bugs are out!',
  cloud: 'A bit cloudy today, boss.',
  dawn: 'Sunrise vibes today, boss.',
  dusk: 'Golden hour all day, boss.',
  code: 'Perfect coding weather today, boss.',
  none: '',
}

// ---- small helpers -----------------------------------------------------------

const rnd = (a: number, b: number) => a + Math.random() * (b - a)
const rint = (a: number, b: number) => Math.floor(rnd(a, b + 1))
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)] as T
const chance = (p: number) => Math.random() < p
const nameOf = (p: Props) => p.name || 'boss'
const fill = (text: string, p: Props) => text.split('{name}').join(nameOf(p))

const localHour = (p: Props): number => {
  try {
    return new Date(Date.now() - p.tz * 60000).getUTCHours()
  } catch {
    return p.hour
  }
}

const greeting = (p: Props): string => {
  const h = localHour(p)
  const who = nameOf(p)
  if (h >= 5 && h < 12) return `Good morning, ${who}!`
  if (h >= 12 && h < 17) return `Good afternoon, ${who}!`
  if (h >= 17 && h < 22) return `Good evening, ${who}!`
  return `Burning the midnight oil, ${who}?`
}

// ---- the world -----------------------------------------------------------------

const floorY = (s: Surf) => s.rows - SH
const maxX = (s: Surf) => Math.max(0, s.columns - W)

const hits = (x: number, y: number, w: number, h: number, b: Beneath) =>
  x < b.x + b.columns && x + w > b.x && y < b.y + b.rows && y + h > b.y

const blocked = (s: Surf, x: number, y: number) =>
  s.beneath.some(b => b.kind === 'interface' && hits(x, y, W, SH, b))

// Lines of the conversation Clawd can stand on (their top edge), leaving room for his hat.
const platforms = (s: Surf) =>
  s.beneath.filter(
    b =>
      b.kind === 'conversation' &&
      Math.round(b.y) >= SH + 1 &&
      Math.round(b.y) < s.rows &&
      b.columns >= 8,
  )

const overlap = (a0: number, a1: number, b0: number, b1: number) => Math.min(a1, b1) - Math.max(a0, b0)

const supportsAt = (s: Surf, x: number): number[] => {
  const tops = [floorY(s)]
  for (const p of platforms(s)) {
    if (overlap(x, x + W, p.x, p.x + p.columns) >= 4) tops.push(Math.round(p.y) - SH)
  }
  return tops
}

const freeFloorXs = (s: Surf): number[] => {
  const out: number[] = []
  for (let x = 0; x <= maxX(s); x++) if (!blocked(s, x, floorY(s))) out.push(x)
  return out
}

const textFree = (s: Surf, x: number, y: number, w: number, h: number) =>
  !s.beneath.some(b => b.kind === 'conversation' && hits(x, y, w, h, b))

/** Floor spots to rest on: ones with no chat text under him (and his bubble), else any free one. */
const restXs = (s: Surf): number[] => {
  const xs = freeFloorXs(s)
  const clear = xs.filter(x => textFree(s, x, floorY(s) - 1, W, SH + 1))
  return clear.length ? clear : xs
}

const onFloor = (a: Actor, s: Surf) => !a.air && !a.held && Math.round(a.y) === floorY(s)
const clone = (sim: Sim): Sim => JSON.parse(JSON.stringify(sim)) as Sim

// ---- actors ------------------------------------------------------------------------

const makeActor = (name: string, color: string, x: number, y: number): Actor => ({
  name,
  color,
  x,
  y,
  vx: 0,
  vy: 0,
  air: false,
  dir: 1,
  leg: 0,
  face: 'normal',
  faceT: 0,
  look: 0,
  blink: 0,
  pose: 'stand',
  poseT: 0,
  arms: 'down',
  armsT: 0,
  item: null,
  goal: null,
  every: 2,
  say: null,
  sayT: 0,
  queue: [],
  held: false,
  drop: false,
  free: false,
})

const sayTicks = (text: string) => clamp(Math.round(16 + text.length * 1.2), 18, 60)

/** Says it now, over whatever was being said. */
const talk = (a: Actor, text: string) => {
  if (!text) return
  a.say = text
  a.sayT = sayTicks(text)
}

/** Says it after whatever is being said now. */
const queue = (a: Actor, text: string) => {
  if (!text) return
  if (a.say) a.queue.push(text)
  else talk(a, text)
}

const feel = (a: Actor, face: Face, ticks: number) => {
  a.face = face
  a.faceT = ticks
}

const pose = (a: Actor, p: Pose, ticks: number) => {
  a.pose = p
  a.poseT = ticks
}

const arms = (a: Actor, which: Arms, ticks: number) => {
  a.arms = which
  a.armsT = ticks
}

const hop = (a: Actor, vy: number, vx: number, drop = false) => {
  a.air = true
  a.drop = drop
  a.vy = vy
  a.vx = vx
  a.goal = null
  if (vx !== 0) a.dir = vx < 0 ? -1 : 1
}

const walkTo = (a: Actor, x: number, every = 2) => {
  a.goal = Math.round(x)
  a.every = every
  if (a.goal !== Math.round(a.x)) a.dir = a.goal < a.x ? -1 : 1
}

const clawdOf = (sim: Sim) => sim.a[0] as Actor
const friendOf = (sim: Sim) => sim.a[1]

// Particles.
const spark = (sim: Sim, x: number, y: number, ch = '*', color = GOLD, life = 5) =>
  sim.fx.push({ x, y, vx: 0, vy: 0, life, color, ch, g: 0 })
const floatUp = (sim: Sim, x: number, y: number, ch: string, color: string, life = 22) =>
  sim.fx.push({ x, y, vx: rnd(-0.12, 0.12), vy: -0.16, life, color, ch, g: 0 })
const hearts = (sim: Sim, a: Actor, n = 3) => {
  for (let i = 0; i < n; i++) floatUp(sim, a.x + rnd(2, W - 2), a.y - 1, '♥', HEART, rint(12, 20))
}

// ---- the solo life ---------------------------------------------------------------

const goIdle = (sim: Sim, a = 15, b = 45) => {
  sim.act = 'idle'
  sim.t = rint(a, b)
  const c = clawdOf(sim)
  c.look = 0
  c.goal = null
  if (c.pose === 'sit') c.pose = 'stand'
}

/** Stops what he's doing with his body: walking, watching, waving. */
const settle = (c: Actor) => {
  c.goal = null
  c.look = 0
  pose(c, 'stand', 0)
  feel(c, 'normal', 0)
  arms(c, 'down', 0)
}

const choose = (sim: Sim, p: Props, s: Surf) => {
  const c = clawdOf(sim)
  const floor = onFloor(c, s)
  const plats = platforms(s).filter(q => Math.round(q.y) - SH !== Math.round(c.y))
  const late = (() => {
    const h = localHour(p)
    return h >= 23 || h < 5
  })()
  const options: [string, number][] = [
    ['walk', p.working ? 6 : 4],
    ['hop', p.working ? 3 : 2],
    ['look', 2],
    ['wave', 1],
    ['nap', p.working ? 0 : p.weather === 'night' || late ? 3 : 1],
  ]
  if (p.working) options.push(['watch', 2])
  if (floor) {
    options.push(['dig', 1.2])
    options.push(['steal', 1.4])
    if (p.weather === 'snow' && !sim.snowman) options.push(['snowman', 1.5])
  }
  if (sim.bug) options.push(['chase', 2])
  if (plats.length > 0) options.push(['climb', 2.5])
  if (!floor) options.push(['down', 3])

  const total = options.reduce((n, [, w]) => n + w, 0)
  let r = Math.random() * total
  let choice = 'walk'
  for (const [name, w] of options) {
    if ((r -= w) < 0) {
      choice = name
      break
    }
  }

  switch (choice) {
    case 'walk': {
      if (floor) {
        const xs = restXs(s)
        if (xs.length === 0) return goIdle(sim)
        walkTo(c, pick(xs))
      } else walkTo(c, clamp(Math.round(c.x + rint(-8, 8)), 0, maxX(s)))
      sim.act = 'walk'
      return
    }
    case 'hop':
      hop(c, -rnd(0.9, 1.3), (chance(0.5) ? -1 : 1) * rnd(0.2, 0.7))
      sim.act = 'hop'
      return
    case 'look':
      sim.act = 'look'
      sim.t = 24
      talk(c, '?')
      return
    case 'wave':
      sim.act = 'wave'
      sim.t = 22
      arms(c, 'wave', 22)
      talk(c, chance(0.5) ? 'hi!' : `hi ${nameOf(p)}!`)
      return
    case 'nap':
      sim.act = 'nap'
      sim.t = rint(60, 110)
      return
    case 'watch':
      sim.act = 'watch'
      sim.t = rint(40, 80)
      pose(c, 'sit', 999)
      feel(c, 'o', 999)
      if (chance(0.4)) talk(c, '*watches Claude work*')
      return
    case 'dig':
      if (c.x + W + 4 > s.columns && c.x < 4) return goIdle(sim)
      sim.act = 'dig'
      sim.t = 24
      sim.pileX = c.x + W + 4 <= s.columns ? c.x + W + 1 : c.x - 4
      talk(c, 'dig!')
      return
    case 'steal': {
      const xs = restXs(s)
      if (xs.length === 0) return goIdle(sim)
      sim.dropX = pick(xs)
      walkTo(c, sim.dropX)
      sim.act = 'steal'
      // Ask the hooks module for a letter from what's typed in the prompt now.
      s.post({ want: 'letter' })
      return
    }
    case 'snowman': {
      const right = c.x + W + 5 <= s.columns
      const left = c.x >= 5
      if (!right && !left) return goIdle(sim)
      sim.act = 'snowman'
      sim.t = 30
      sim.pileX = right ? c.x + W + 1 : c.x - 4
      return
    }
    case 'chase':
      sim.act = 'chase'
      sim.t = 70
      talk(c, pick(['Come back, little bug!', 'Ooh, a butterfly!']))
      return
    case 'climb': {
      const q = pick(plats)
      const lo = Math.max(0, Math.round(q.x) - 2)
      const hi = Math.min(maxX(s), Math.round(q.x + q.columns) - W + 2)
      if (hi < lo) return goIdle(sim)
      const tx = rint(lo, hi)
      const top = Math.round(q.y) - SH
      const dh = c.y - top
      const vy = -Math.sqrt(2 * G * (Math.max(0, dh) + 1.2))
      const time = -vy / G + Math.sqrt((2 * (Math.max(0, -dh) + 1.2)) / G)
      hop(c, vy, clamp((tx - c.x) / time, -2, 2))
      sim.act = 'hop'
      return
    }
    case 'down': {
      const xs = restXs(s)
      const tx = xs.length ? pick(xs) : c.x
      hop(c, -0.8, clamp((tx - c.x) / 14, -1.5, 1.5), true)
      sim.act = 'hop'
      return
    }
  }
}

const spawnDirt = (sim: Sim, c: Actor, toward?: number) => {
  const cx = c.x + W / 2
  const side = chance(0.5) ? -1 : 1
  sim.fx.push(
    toward === undefined
      ? { x: cx + side * 4, y: c.y + SH - 1, vx: side * rnd(0.4, 1.1), vy: -rnd(0.6, 1.1), life: 14, color: chance(0.5) ? DIRT : DIRT_DARK }
      : { x: toward + W + 2, y: c.y + 2, vx: -rnd(0.5, 0.9), vy: -0.4, life: 8, color: DIRT },
  )
}

const solo = (sim: Sim, p: Props, s: Surf) => {
  const c = clawdOf(sim)
  const floor = floorY(s)
  if (c.held || c.air) return

  switch (sim.act) {
    case 'idle':
      if (--sim.t <= 0) choose(sim, p, s)
      break

    case 'walk':
      if (c.goal === null) goIdle(sim)
      break

    case 'hop':
      goIdle(sim, 10, 35)
      break

    case 'look':
      sim.t--
      c.look = sim.t > 16 ? -1 : sim.t > 8 ? 1 : 0
      if (sim.t <= 0) goIdle(sim)
      break

    case 'wave':
      if (--sim.t <= 0) goIdle(sim)
      break

    case 'watch':
      if (--sim.t <= 0 || !p.working) {
        pose(c, 'stand', 0)
        feel(c, 'normal', 0)
        goIdle(sim)
      }
      break

    case 'nap':
      c.pose = 'sit'
      if (sim.tick % 9 === 0) floatUp(sim, c.x + W - 2, c.y, chance(0.5) ? 'z' : 'Z', '#9aa0a6', 22)
      if (!p.nap && --sim.t <= 0) {
        goIdle(sim)
        talk(c, 'yawn')
      }
      break

    // --- digging a hole ---
    case 'dig':
      sim.t--
      if (sim.t % 2 === 0) spawnDirt(sim, c)
      if (sim.t % 8 === 0) sim.pile = Math.min(2, sim.pile + 1)
      if (sim.t <= 0) {
        sim.hole = c.x
        sim.act = 'sink'
      }
      break
    case 'sink':
      if (sim.tick % 3 === 0) c.y++
      if (c.y >= s.rows - 1) {
        c.y = s.rows - 1
        sim.act = 'peek'
        sim.t = 36
      }
      break
    case 'peek':
      sim.t--
      c.look = sim.t > 24 ? -1 : sim.t > 12 ? 1 : 0
      if (sim.t === 12) talk(c, '!')
      if (sim.t <= 0) {
        const side = c.x + W + 6 < s.columns ? 1 : -1
        hop(c, -1.45, side * 0.55)
        sim.act = 'pop'
      }
      break
    case 'pop':
      sim.act = 'fill'
      sim.t = 18
      break
    case 'fill':
      sim.t--
      if (sim.hole !== null && sim.t % 3 === 0) spawnDirt(sim, c, sim.hole)
      if (sim.t % 6 === 0) sim.pile = Math.max(0, sim.pile - 1)
      if (sim.t <= 0) {
        sim.hole = null
        sim.pile = 0
        goIdle(sim)
        talk(c, 'done')
      }
      break

    // --- building a snowman (snowy themes only) ---
    case 'snowman':
      sim.t--
      if (sim.t % 3 === 0) sim.fx.push({ x: sim.pileX + rnd(0, 3), y: floor + 2, vx: rnd(-0.3, 0.3), vy: -0.5, life: 8, color: SNOW })
      if (sim.t <= 0) {
        sim.snowman = { x: sim.pileX, t: 900 }
        goIdle(sim)
        feel(c, 'happy', 20)
        talk(c, 'Look boss, a snowman!')
      }
      break

    // --- chasing the garden butterfly ---
    case 'chase':
      sim.t--
      if (sim.bug && c.goal === null) walkTo(c, clamp(Math.round(sim.bug.x - W / 2), 0, maxX(s)), 1)
      if (sim.t <= 0 || !sim.bug) goIdle(sim)
      break

    // --- borrowing a letter from the prompt ---
    case 'steal':
      if (c.goal === null) {
        if (c.x === sim.dropX && onFloor(c, s)) {
          sim.act = 'grab'
          sim.t = 12
        } else goIdle(sim)
      }
      break
    case 'grab':
      sim.t--
      c.y = sim.t > 6 ? floor + 1 : floor
      if (sim.t === 6) {
        sim.holding = p.letter || 'C'
        talk(c, '!')
      }
      if (sim.t <= 0) {
        const xs = restXs(s)
        const far = xs.length ? xs.reduce((m, x) => (Math.abs(x - c.x) > Math.abs(m - c.x) ? x : m)) : c.x
        walkTo(c, far, 1)
        sim.act = 'run'
      }
      break
    case 'run':
      if (c.goal === null) {
        sim.act = 'hold'
        sim.t = 45
        talk(c, 'hehe')
      }
      break
    case 'hold':
      sim.t--
      c.look = sim.t % 20 < 10 ? -1 : 1
      if (sim.t === 18) talk(c, 'jk')
      if (sim.t <= 0) {
        walkTo(c, sim.dropX, 2)
        sim.act = 'return'
      }
      break
    case 'return':
      // Back where he took it (or as near as he can get, if the way is blocked).
      if (c.goal === null) {
        sim.dropX = c.x
        sim.act = 'putback'
        sim.t = 12
      }
      break
    case 'putback':
      sim.t--
      c.y = sim.t > 5 ? floor + 1 : floor
      if (sim.t === 5) {
        sim.holding = null
        talk(c, 'there')
      }
      if (sim.t <= 0) goIdle(sim)
      break

    case 'held':
      goIdle(sim, 10, 25)
      break

    // Knocked flying by the sidebar: flat and dizzy for a moment, then a complaint.
    case 'knocked':
      if (sim.t === 40) {
        pose(c, 'lie', 18)
        feel(c, 'dizzy', 30)
        spark(sim, c.x + 3, c.y - 1, '*', GOLD, 8)
        spark(sim, c.x + 8, c.y - 1, '*', GOLD, 8)
      }
      if (sim.t === 20) {
        pose(c, 'stand', 0)
        feel(c, 'angry', 24)
        talk(c, pick(SIDEBAR_HIT))
        c.dir = -1
        c.look = -1
      }
      if (--sim.t <= 0) goIdle(sim, 20, 40)
      break
  }
}

/**
 * The yard got narrower or wider in one go: the sidebar opened or closed. The yard is
 * pinned to the right, so a spot keeps its place on screen when x moves by the change.
 * Opening it over Clawd knocks him flying to the right.
 */
/** Where the interface along the left edge of the yard ends (0 when there's none). */
const leftWall = (s: Surf): number => {
  let wall = 0
  for (let grew = true; grew; ) {
    grew = false
    for (const b of s.beneath) {
      const reach = Math.ceil(b.x + b.columns)
      if (b.kind === 'interface' && b.x <= wall + 0.5 && b.rows >= s.rows - 1 && reach > wall) {
        wall = reach
        grew = true
      }
    }
  }
  return Math.min(wall, Math.max(0, s.columns - W))
}

const resized = (sim: Sim, p: Props, s: Surf) => {
  const before = sim.cols ?? s.columns
  sim.cols = s.columns
  const d = before - s.columns
  if (d === 0) return
  const c = clawdOf(sim)
  for (const a of sim.a) if (!a.held) a.x -= d
  if (sim.hole !== null) sim.hole -= d
  sim.pileX -= d
  if (sim.snowman) sim.snowman.x -= d
  if (sim.scene) {
    sim.scene.clawdX -= d
    sim.scene.friendX -= d
  }
  // Opened over him (or its edge swung in within a body's width): whoosh, unless he's
  // busy with something he can't drop. A bit further off: a near miss.
  const safe = !sim.scene && !c.held && !sim.holding && sim.hole === null && !calm(s, p)
  // The wall he can't walk into: the app's own panel along the left of his strip (on the
  // desktop app it fills the first ~77 columns, and the sidebar pushes its edge 20 further in).
  const wall = leftWall(s)
  if (d >= 6 && c.x < wall + W && safe) {
    c.x = Math.max(wall, c.x)
    c.y = Math.min(c.y, floorY(s))
    pose(c, 'stand', 0)
    hop(c, -1.4, rnd(1.4, 2), true)
    feel(c, 'o', 20)
    arms(c, 'up', 16)
    talk(c, pick(['Whoa-oa-oa!', 'Oof!', 'Wheeeee!', 'Hey—!']))
    sim.act = 'knocked'
    sim.t = 40
  } else if (d >= 6 && c.x < wall + 3 * W && safe && idleish(sim) && !c.air) {
    // Near miss: a startled hop away from the edge.
    hop(c, -1, 0.8, true)
    feel(c, 'o', 16)
    talk(c, pick(['Whoa, close one!', 'Yikes! That was close!', 'Hey, careful!']))
    c.look = -1
  } else if (d <= -6 && !sim.scene && idleish(sim) && chance(0.4)) {
    talk(c, pick(['Ahh, room to stretch!', 'Ooh, more space!', 'Bye-bye, sidebar!']))
  }
  // Whatever got squeezed past the edge (a friend, the snowman) comes back inside.
  for (const a of sim.a) if (!a.free) a.x = clamp(a.x, 0, maxX(s))
  if (sim.scene) {
    sim.scene.clawdX = clamp(sim.scene.clawdX, 0, maxX(s))
    sim.scene.friendX = clamp(sim.scene.friendX, 0, maxX(s))
  }
  if (sim.hole !== null && sim.hole < 0) sim.hole = 0
  if (sim.pileX < 0) sim.pileX = 0
  if (sim.snowman && sim.snowman.x < 0) sim.snowman = null
}

// ---- friends ---------------------------------------------------------------------

const GAP: Record<Activity, number> = { sword: 9, jam: 6, karaoke: 5, tag: 4, catch: 12, dance: 4, leapfrog: 3, flirt: 8 }

/** Starts a friend's visit, if there's room and Clawd is free. */
const startScene = (sim: Sim, p: Props, s: Surf, kind: Activity): boolean => {
  const c = clawdOf(sim)
  if (s.columns < 2 * W + GAP[kind] + 2) {
    talk(c, 'No room to play here!')
    return false
  }
  const xs = restXs(s)
  const free = new Set(xs)
  const span = W + GAP[kind]
  let best: { cx: number; fx: number; side: 1 | -1 } | null = null
  for (const cx of xs) {
    for (const side of [1, -1] as const) {
      const fx = cx + side * span
      if (!free.has(fx)) continue
      if (!best || Math.abs(cx - c.x) < Math.abs(best.cx - c.x)) best = { cx, fx, side }
    }
  }
  if (!best) {
    talk(c, 'No room to play here!')
    return false
  }
  // A flirt is always with Clawdette.
  const friend = kind === 'flirt' ? (FRIENDS.find(x => x.name === 'Clawdette') ?? pick(FRIENDS)) : pick(FRIENDS)
  const f = makeActor(friend.name, friend.color, best.side === 1 ? s.columns + 1 : -W - 1, floorY(s))
  f.free = true
  walkTo(f, best.fx, 1)
  sim.a = [c, f]
  walkTo(c, best.cx, 2)
  sim.act = 'idle'
  sim.t = 9999
  c.item = null
  c.pose = 'stand'
  c.face = 'normal'
  sim.scene = { kind, stage: 'arrive', t: 0, n: 0, side: best.side, clawdX: best.cx, friendX: best.fx, who: 0, sub: 0, pick: rint(0, 7) }
  return true
}

const endScene = (sim: Sim) => {
  const c = clawdOf(sim)
  sim.a = [c]
  sim.scene = null
  sim.ball = null
  c.item = null
  c.pose = 'stand'
  c.face = 'normal'
  c.arms = 'down'
  c.goal = null
  c.every = 2
  goIdle(sim, 20, 40)
  sim.nextFriend = sim.tick + rint(3000, 7000)
}

const faceEachOther = (sc: Scene, c: Actor, f: Actor) => {
  c.dir = sc.side
  f.dir = sc.side === 1 ? -1 : 1
}

/** Where the two sprites' facing edges are, and the middle between them. */
const middle = (c: Actor, f: Actor) => {
  const a = c.x < f.x ? c.x + W : c.x
  const b = c.x < f.x ? f.x : f.x + W
  return (a + b) / 2
}

const scene = (sim: Sim, p: Props, s: Surf) => {
  const sc = sim.scene
  const c = clawdOf(sim)
  const f = friendOf(sim)
  if (!sc || !f) {
    if (sc) endScene(sim)
    return
  }
  sc.t++

  switch (sc.stage) {
    case 'arrive':
      if ((c.goal === null && f.goal === null && !c.air && !f.air) || sc.t > 400) {
        c.x = sc.clawdX
        f.x = sc.friendX
        c.goal = null
        f.goal = null
        faceEachOther(sc, c, f)
        talk(c, sc.kind === 'flirt' ? `Oh! H-hey, ${f.name}...` : `Hey ${f.name}!`)
        if (sc.kind === 'flirt') c.blush = 30
        sc.stage = 'greet'
        sc.t = 0
      }
      return
    case 'greet':
      if (sc.t === 14) talk(f, sc.kind === 'flirt' ? pick(['Well hiii, Clawd~', 'Oh, fancy meeting you here~']) : pick(['Hi Clawd!', 'Yo Clawd!', 'Hey hey!']))
      if (sc.t === 30) {
        // No high five on a date: straight to the sweet talk.
        sc.stage = sc.kind === 'flirt' ? 'play' : 'five'
        sc.t = 0
        if (sc.kind === 'flirt') playStart(sim, p, sc, c, f)
      }
      return
    case 'five':
      if (sc.t === 1) {
        arms(c, 'up', 14)
        arms(f, 'up', 14)
        hop(c, -0.9, 0, true)
        hop(f, -0.9, 0, true)
      }
      if (sc.t === 5) {
        spark(sim, middle(c, f), c.y - 1, '*', GOLD, 6)
        talk(c, 'High five!')
      }
      if (sc.t === 18) {
        sc.stage = 'play'
        sc.t = 0
        playStart(sim, p, sc, c, f)
      }
      return
    case 'play':
      if (play(sim, p, s, sc, c, f)) {
        sc.stage = 'bye'
        sc.t = 0
        c.item = null
        f.item = null
        sim.ball = null
        talk(f, sc.kind === 'flirt' ? pick(['Call me, Clawd! ;)', 'Same time tomorrow? ;)', 'Bye, cutie!']) : pick(['Bye Clawd!', 'See ya!', 'That was fun!']))
        arms(f, 'wave', 20)
      }
      return
    case 'bye':
      if (sc.t === 14) {
        talk(c, sc.kind === 'flirt' ? `*sigh* Bye, ${f.name}...` : `Bye ${f.name}!`)
        if (sc.kind === 'flirt') {
          c.blush = 40
          hearts(sim, c, 2)
        }
        arms(c, 'wave', 20)
      }
      if (sc.t === 30) {
        f.pose = 'stand'
        c.pose = 'stand'
        walkTo(f, f.x < c.x ? -W - 2 : s.columns + 2, 2)
        sc.stage = 'leave'
        sc.t = 0
      }
      return
    case 'leave':
      if (f.x <= -W || f.x >= s.columns || sc.t > 400) endScene(sim)
      else if (f.goal === null && !f.air) walkTo(f, f.x < c.x ? -W - 2 : s.columns + 2, 2)
      return
  }
}

const playStart = (sim: Sim, p: Props, sc: Scene, c: Actor, f: Actor) => {
  faceEachOther(sc, c, f)
  switch (sc.kind) {
    case 'sword':
      c.item = 'sword'
      f.item = 'sword'
      feel(c, 'angry', 9999)
      feel(f, 'angry', 9999)
      talk(c, 'En garde!')
      return
    case 'jam':
      f.item = 'guitar'
      c.item = 'mic'
      talk(c, `Hit it, ${f.name}!`)
      return
    case 'karaoke':
      c.item = 'mic'
      f.item = 'mic'
      talk(c, 'Karaoke time!')
      return
    case 'tag':
      talk(f, "Tag! You're it!")
      sc.who = 0 // Clawd chases first
      return
    case 'catch':
      talk(c, 'Wanna play catch?')
      sc.who = 0
      return
    case 'dance':
      talk(c, 'Dance party!')
      return
    case 'leapfrog':
      talk(f, 'Leapfrog!')
      sc.who = 0 // Clawd leaps first
      return
    case 'flirt':
      // Three of the pickup lines, starting somewhere random.
      sc.n = 0
      return
  }
}

/** Clawd and Clawdette flirt: lines back and forth, inching closer, blushing, then a boop. */
const flirt = (sim: Sim, sc: Scene, c: Actor, f: Actor, t: number): boolean => {
  const ROUND = 64
  const round = Math.floor(t / ROUND)
  const k = t % ROUND
  if (round < 3) {
    const [his, hers] = FLIRTS[(sc.pick + round) % FLIRTS.length] as readonly [string, string]
    if (k === 2) {
      talk(c, his)
      feel(c, 'happy', 20)
    }
    if (k === 30) {
      talk(f, hers)
      feel(f, 'happy', 24)
      f.blush = 40
      hearts(sim, f, 2)
    }
    // Shy: he looks away, then back.
    if (k === 46) {
      c.look = c.dir === 1 ? -1 : 1
      c.blush = 24
    }
    if (k === 56) c.look = 0
    // A little closer each round, until they're almost touching.
    if (k === 60 && Math.abs(c.x - f.x) > W + 2) {
      c.x += c.dir
      f.x += f.dir
    }
    return false
  }
  const e = t - 3 * ROUND
  if (e === 0) {
    talk(f, 'C\'mere, you.')
    c.x += c.dir
    f.x += f.dir
  }
  if (e === 12) {
    // Boop!
    arms(c, 'up', 12)
    arms(f, 'up', 12)
    hop(c, -0.7, 0, true)
    hop(f, -0.7, 0, true)
    spark(sim, middle(c, f), c.y + 1, '♥', HEART, 10)
  }
  if (e === 16) {
    talk(c, '*boop*')
    feel(c, 'happy', 40)
    feel(f, 'happy', 40)
    c.blush = 50
    f.blush = 50
    hearts(sim, c, 3)
    hearts(sim, f, 3)
  }
  if (e === 34) talk(f, pick(['Hehe~', 'You goof. ♥', 'Aww!']))
  return e >= 56
}

/** One frame of the activity; true once it's over. */
const play = (sim: Sim, p: Props, s: Surf, sc: Scene, c: Actor, f: Actor): boolean => {
  const t = sc.t
  switch (sc.kind) {
    // --- a sword fight ---
    case 'sword': {
      if (t === 14) talk(f, 'Have at you!')
      if (t < 24) return false
      const e = t - 24
      const round = Math.floor(e / 12)
      const k = e % 12
      if (round < 8) {
        const att = round % 2 === 0 ? c : f
        const def = att === c ? f : c
        if (k === 0 || k === 1) att.x += att.dir
        if (k === 2) {
          spark(sim, middle(c, f), c.y + 1, '*', GOLD, 4)
          if (chance(0.35)) sim.fx.push({ x: middle(c, f) - 3, y: c.y - 1, vx: 0, vy: -0.1, life: 8, color: '#c8ccd0', ch: 'clang!', g: 0 })
        }
        if (k === 4 && chance(0.3)) {
          hop(def, -0.9, 0, true)
        }
        if (k === 5 || k === 6) att.x -= att.dir
        if (k === 11) {
          if (!c.air) c.x = sc.clawdX
          if (!f.air) f.x = sc.friendX
        }
        return false
      }
      const loser = sc.pick % 2 === 0 ? f : c
      const winner = loser === c ? f : c
      const after = e - 8 * 12
      if (after === 0) {
        pose(loser, 'lie', 9999)
        feel(loser, 'dizzy', 9999)
        loser.item = null
        feel(winner, 'happy', 40)
        arms(winner, 'up', 24)
        talk(winner, pick(['Victory!', 'Ha! Got you!', 'Touché!']))
      }
      if (loser.pose === 'lie' && after % 4 === 0) spark(sim, loser.x + rnd(1, W - 1), loser.y + 1, '*', GOLD, 4)
      if (after === 32) {
        pose(loser, 'stand', 0)
        feel(loser, 'normal', 0)
        talk(loser, pick(['Rematch next time!', 'Ow... good fight.', 'I let you win.']))
      }
      if (after === 54) {
        feel(c, 'normal', 0)
        feel(f, 'normal', 0)
        return true
      }
      return false
    }

    // --- a guitar jam: the friend plays, Clawd sings ---
    case 'jam': {
      if (t % 5 === 0) {
        const gx = f.dir === 1 ? f.x + W + 2 : f.x - 3
        floatUp(sim, gx, f.y, pick(['♪', '♫']), pick(NOTE_COLORS), 24)
      }
      if (t % 12 === 0) pose(f, 'squash', 2)
      if (t % 12 === 6) pose(c, 'squash', 2)
      const lines = 4
      if (t >= 20 && (t - 20) % 28 === 0 && (t - 20) / 28 < lines) {
        const i = (sc.pick + (t - 20) / 28) % SOLO_SONG.length
        talk(c, fill(SOLO_SONG[i] ?? '♪ la la la ♪', p))
      }
      const end = 20 + 28 * lines
      if (t === end + 4) {
        c.item = null
        arms(c, 'up', 20)
        feel(c, 'happy', 30)
        talk(c, 'Thank you, goodnight!')
      }
      if (t === end + 20) talk(f, 'Encore!')
      return t >= end + 38
    }

    // --- karaoke: a duet, line by line ---
    case 'karaoke': {
      if (t % 3 === 0 && chance(0.6)) {
        spark(sim, rnd(0, s.columns - 1), rint(0, Math.max(0, floorY(s) - 3)), '*', pick(NOTE_COLORS), 4)
      }
      const at = t - 18
      if (at >= 0 && at % 24 === 0 && at / 24 < DUET.length) {
        const i = at / 24
        const singer = i % 2 === 0 ? c : f
        const other = singer === c ? f : c
        other.say = null
        other.sayT = 0
        other.queue = []
        talk(singer, fill(DUET[i] ?? '♪ la la la ♪', p))
        pose(singer, 'squash', 3)
      }
      const end = 18 + 24 * DUET.length
      if (t === end) {
        arms(c, 'up', 20)
        arms(f, 'up', 20)
        feel(c, 'happy', 30)
        feel(f, 'happy', 30)
        talk(c, 'Yeah!')
        talk(f, 'Woo!')
        hop(c, -0.9, 0, true)
        hop(f, -0.9, 0, true)
      }
      return t >= end + 30
    }

    // --- tag ---
    case 'tag': {
      const chaser = sc.who === 0 ? c : f
      const runner = chaser === c ? f : c
      if (sc.n >= 3) {
        if (sc.sub === 0) {
          sc.sub = 1
          sc.t = 0
          c.goal = null
          f.goal = null
          pose(c, 'sit', 40)
          pose(f, 'sit', 40)
          talk(c, 'Phew!')
        }
        if (sc.t === 16) talk(f, 'Haha, again sometime!')
        return sc.t >= 40
      }
      if (t === 1) {
        // The runner heads for the far side.
        const xs = restXs(s)
        const far = xs.length ? xs.reduce((m, x) => (Math.abs(x - chaser.x) > Math.abs(m - chaser.x) ? x : m)) : runner.x
        walkTo(runner, far, 2)
      }
      if (t >= 12) {
        if (chaser.goal === null || t % 3 === 0) walkTo(chaser, runner.x, 1)
        if (Math.abs(chaser.x - runner.x) <= W + 1 || t > 140) {
          talk(chaser, 'Tag!')
          spark(sim, middle(c, f), c.y + 1, '*', GOLD, 4)
          chaser.goal = null
          runner.goal = null
          sc.n++
          sc.who = sc.who === 0 ? 1 : 0
          sc.t = 0
          if (sc.n < 3) talk(runner, pick(["You're it!", 'Gotcha!', 'Aw man!']))
        }
      }
      return false
    }

    // --- catch, with a ball ---
    case 'catch': {
      const throws = 6
      const ball = sim.ball
      if (ball) {
        ball.t++
        ball.x += ball.vx
        ball.y += ball.vy
        ball.vy += 0.15
        if (ball.rolling) {
          ball.vy = 0
          ball.y = s.rows - 1
          if (ball.x < -2 || ball.x > s.columns + 1) {
            sim.ball = null
            talk(c, 'Oops!')
            talk(f, 'Haha!')
            sc.sub = 1
            sc.t = 0
          }
        } else if (!ball.miss && ball.t > ball.T) {
          sim.ball = null
          const r = ball.to === 0 ? c : f
          feel(r, 'happy', 8)
          if (chance(0.3)) talk(r, pick(['Got it!', 'Nice throw!']))
        } else if (ball.miss && ball.y >= s.rows - 1) {
          ball.rolling = true
          ball.vx = ball.vx > 0 ? 0.8 : -0.8
        }
        return false
      }
      if (sc.sub === 1) return sc.t >= 20
      if (t === 10) talk(f, 'Throw it!')
      if (t >= 20 && (t - 20) % 22 === 0 && sc.n < throws) {
        const thrower = sc.who === 0 ? c : f
        const catcher = thrower === c ? f : c
        const fromX = thrower.dir === 1 ? thrower.x + W : thrower.x - 1
        const toX = catcher.dir === 1 ? catcher.x + W : catcher.x - 1
        const miss = sc.n === throws - 1
        const T = miss ? 16 : 14
        const dx = (miss ? toX + thrower.dir * (W + 6) : toX) - fromX
        const y0 = thrower.y + 1
        sim.ball = { x: fromX, y: y0, vx: dx / T, vy: -0.075 * (T - 1) - (miss ? 0.4 : 0), t: 0, T, to: thrower === c ? 1 : 0, miss, rolling: false }
        arms(thrower, 'wave', 4)
        if (miss) {
          hop(catcher, -1.2, 0, true)
        }
        sc.n++
        sc.who = sc.who === 0 ? 1 : 0
      }
      return false
    }

    // --- a dance party ---
    case 'dance': {
      if (t % 8 === 0 && t < 90) hop((t / 8) % 2 === 0 ? c : f, -0.8, 0, true)
      if (t % 4 === 0) {
        const up: Arms = (t / 4) % 2 === 0 ? 'up' : 'down'
        arms(c, up, 4)
        arms(f, up === 'up' ? 'down' : 'up', 4)
      }
      if (t % 6 === 0) floatUp(sim, middle(c, f), c.y, pick(['♪', '♫']), pick(NOTE_COLORS), 20)
      if (t === 2) {
        feel(c, 'happy', 100)
        feel(f, 'happy', 100)
      }
      if (t === 40) talk(f, pick(['Woo!', 'Nice moves!']))
      if (t === 96) talk(c, 'Phew, what a party!')
      return t >= 116
    }

    // --- Clawd and Clawdette ---
    case 'flirt':
      return flirt(sim, sc, c, f, t)

    // --- leapfrog ---
    case 'leapfrog': {
      if (sc.n >= 4) {
        if (sc.sub === 0) {
          sc.sub = 2
          sc.t = 0
          talk(c, 'Ribbit!')
        }
        if (sc.t === 14) talk(f, 'Haha!')
        return sc.t >= 30
      }
      const leaper = sc.who === 0 ? c : f
      const base = leaper === c ? f : c
      if (sc.sub === 0 && t >= 10) {
        // Leap over the other one, landing past them.
        const dir = base.x > leaper.x ? 1 : -1
        const target = base.x + dir * (W + 2)
        if (target < 0 || target > maxX(s) || blocked(s, target, floorY(s))) {
          sc.n = 4
          return false
        }
        pose(base, 'squash', 30)
        hop(leaper, -1.4, (target - leaper.x) / 14, true)
        sc.sub = 1
        sc.t = 0
      } else if (sc.sub === 1 && sc.t > 3 && !leaper.air) {
        base.pose = 'stand'
        leaper.dir = base.x > leaper.x ? 1 : -1
        base.dir = leaper.dir
        sc.n++
        sc.who = sc.who === 0 ? 1 : 0
        sc.sub = 0
        sc.t = 0
      }
      return false
    }
  }
  return false
}

// ---- weather around the yard -----------------------------------------------------------

const ambient = (sim: Sim, p: Props, s: Surf) => {
  const count = sim.fx.filter(d => d.back).length
  const cols = s.columns
  const top = Math.max(0, floorY(s) - 4)
  switch (p.weather) {
    case 'snow':
      if (sim.tick % 5 === 0 && count < 10)
        sim.fx.push({ x: rnd(0, cols - 1), y: 0, vx: rnd(-0.08, 0.08), vy: 0.12, life: 120, color: '#dfe8f0', ch: '*', g: 0, back: true })
      break
    case 'rain':
      if (sim.tick % 2 === 0 && count < 12)
        sim.fx.push({ x: rnd(0, cols - 1), y: 0, vx: 0, vy: 0.8, life: 30, color: '#7fa7d9', ch: '|', g: 0, back: true })
      break
    case 'night':
      if (count < 5)
        sim.fx.push({ x: rnd(0, cols - 1), y: rint(0, top), vx: 0, vy: 0, life: rint(40, 120), color: '#e8e3c8', ch: pick(['·', '+', '*']), g: 0, back: true, twinkle: true })
      break
    case 'aurora':
      if (sim.tick % 3 === 0 && count < 8)
        sim.fx.push({ x: rnd(0, cols - 1), y: rint(0, 2), vx: rnd(0.1, 0.3), vy: 0, life: 30, color: pick(['#7ee8a1', '#a98bf0', '#6fd6c8']), ch: '~', g: 0, back: true })
      break
    case 'water':
      if (sim.tick % 8 === 0 && count < 6)
        sim.fx.push({ x: rnd(0, cols - 1), y: s.rows - 1, vx: rnd(-0.05, 0.05), vy: -0.15, life: 70, color: '#8fd3e8', ch: pick(['o', '°']), g: 0, back: true })
      break
    case 'sand':
      if (sim.tick % 6 === 0 && count < 6)
        sim.fx.push({ x: 0, y: rnd(1, s.rows - 2), vx: rnd(0.4, 0.7), vy: 0.02, life: 200, color: '#d8b27a', ch: '.', g: 0, back: true })
      break
    case 'ember':
      if (sim.tick % 7 === 0 && count < 6)
        sim.fx.push({ x: rnd(0, cols - 1), y: s.rows - 1, vx: rnd(-0.1, 0.1), vy: -0.2, life: 50, color: '#ff8c42', ch: pick(['.', '*']), g: 0, back: true })
      break
    case 'cloud':
      if (count < 1 && chance(0.01))
        sim.fx.push({ x: -6, y: rint(0, 1), vx: 0.05, vy: 0, life: 2000, color: '#cfd6de', ch: '( ~~ )', g: 0, back: true })
      break
    case 'code':
      if (sim.tick % 30 === 0 && count < 3)
        sim.fx.push({ x: rnd(0, cols - 1), y: s.rows - 1, vx: 0, vy: -0.08, life: 90, color: '#7f8790', ch: pick(['{', '}', ';', '0', '1', '</>']), g: 0, back: true })
      break
    default:
      break
  }
  // A butterfly visits garden themes.
  if (p.weather === 'garden') {
    if (!sim.bug && chance(0.004)) sim.bug = { x: chance(0.5) ? -1 : cols, y: rint(1, 4), t: rint(300, 700) }
  } else sim.bug = null
  if (sim.bug) {
    const b = sim.bug
    const c = clawdOf(sim)
    const away = b.x < c.x + W / 2 ? -1 : 1
    b.x += sim.act === 'chase' ? away * 0.45 : rnd(-0.5, 0.5)
    b.y = clamp(b.y + rnd(-0.3, 0.3), 0, floorY(s))
    if (--b.t <= 0 || b.x < -3 || b.x > cols + 2) sim.bug = null
  }
}

// ---- one frame ---------------------------------------------------------------------------

const newSim = (): Sim => ({
  ready: false,
  tick: 0,
  wall: 0,
  a: [makeActor('Clawd', CLAWD, 0, 0)],
  act: 'idle',
  t: 10,
  scene: null,
  pending: null,
  fx: [],
  hole: null,
  pile: 0,
  pileX: 0,
  snowman: null,
  holding: null,
  dropX: 0,
  ball: null,
  bug: null,
  grab: null,
  pet: { n: 0, lastX: 0, lastDir: 0, t: 0 },
  seen: { letterN: 0, weatherN: 0, eventN: 0, cmdN: 0, tipN: 0, visitN: 0 },
  askedTip: 0,
  nextFriend: 0,
  nextChat: 0,
  lastLine: '',
})

// Pixel Meadow's star blocks (left edge, in its 1600-wide scene) and its little Clawd's walk, copied from
// theme-shuffle: he pops out for the first second, jumps down by 2 s, pauses, then walks off the side farther from
// his block, gone at 10 s. Clawd's eyes follow him while he's out.
const MEADOW_BLOCK_X = [120, 256, 392, 1110]
const MEADOW_WALK_MS = 10000

/** Where the little Clawd is across the window, 0 (left) to 1 (right), this far into his walk. */
const walkerAt = (block: number, ms: number): number => {
  const x0 = MEADOW_BLOCK_X[block] ?? 800
  const dir = x0 + 32 < 800 ? 1 : -1
  const end = dir > 0 ? 1640 : -110
  const f = ms / MEADOW_WALK_MS
  const x =
    f < 0.1 ? x0 : f < 0.13 ? x0 + dir * 30 * ((f - 0.1) / 0.03) : f < 0.2 ? x0 + dir * (30 + 60 * ((f - 0.13) / 0.07)) : f < 0.23 ? x0 + dir * 90 : x0 + dir * 90 + (end - (x0 + dir * 90)) * ((f - 0.23) / 0.77)
  return (x + 32) / 1600
}

/** While the little Clawd walks across the backdrop, Clawd turns his eyes toward him; once he's gone, back to normal. */
const watchWalker = (sim: Sim, s: Surf) => {
  if (!sim.watch) return
  const c = clawdOf(sim)
  const ms = (sim.tick - sim.watch.start) * TICK
  if (ms > MEADOW_WALK_MS + 300) {
    sim.watch = undefined
    c.look = 0
    c.face = 'normal'
    c.faceT = 0
    return
  }
  // Still shocked, O mouth and all, the whole time the little Clawd is out; he stands still to stare.
  feel(c, 'shock', 3)
  if (!sim.scene && !c.air && !c.held) c.goal = null
  // The yard spans the chat, roughly the middle half of the window.
  if (sim.watch.block < 0) return
  const me = 0.25 + 0.5 * ((c.x + W / 2) / Math.max(1, s.columns))
  const him = walkerAt(sim.watch.block, ms)
  c.look = Math.abs(him - me) < 0.03 ? 0 : him < me ? -1 : 1
}

const idleish = (sim: Sim) => ['idle', 'walk', 'look', 'wave', 'watch', 'hop'].includes(sim.act)

/** Reacts to what the hooks module saw: a command, a prompt, a theme. */
const react = (sim: Sim, p: Props, s: Surf) => {
  const c = clawdOf(sim)
  if (p.cmdN !== sim.seen.cmdN) {
    sim.seen.cmdN = p.cmdN
    const what = p.cmd
    if ((ACTIVITIES as readonly string[]).includes(what) || what === 'friend') {
      if (sim.scene) talk(c, "I'm busy playing!")
      else sim.pending = what === 'friend' ? pick(ACTIVITIES) : (what as Activity)
    } else if (what === 'hi') {
      talk(c, greeting(p))
      queue(c, FORECAST[p.weather])
      arms(c, 'wave', 20)
    } else if (!sim.scene && !c.held && idleish(sim) && onFloor(c, s)) {
      settle(c)
      if (what === 'dig') {
        sim.act = 'dig'
        sim.t = 24
        sim.pileX = c.x + W + 4 <= s.columns ? c.x + W + 1 : c.x - 4
        talk(c, 'dig!')
      } else if (what === 'steal') {
        sim.dropX = c.x
        c.goal = c.x
        sim.act = 'steal'
        s.post({ want: 'letter' })
      } else if (what === 'snowman') {
        sim.act = 'snowman'
        sim.t = 30
        sim.pileX = c.x + W + 5 <= s.columns ? c.x + W + 1 : Math.max(0, c.x - 4)
      }
    } else if (what === 'dig' || what === 'steal' || what === 'snowman') {
      talk(c, 'In a sec, boss!')
    }
  }
  if (p.eventN !== sim.seen.eventN) {
    sim.seen.eventN = p.eventN
    // A little Clawd just popped out of a star block in the backdrop: a big shocked face, arms up, a jump.
    // Always, even mid-scene or asleep: a fright wakes anyone.
    if ((p.event === 'shock' || p.event.startsWith('shock:')) && !c.held) {
      const block = Number(p.event.split(':')[1])
      // Without a block number (an older theme-shuffle), he still stays shocked for the walk, just without aiming.
      const known = Number.isInteger(block) && block >= 0 && block < MEADOW_BLOCK_X.length
      sim.watch = { block: known ? block : -1, start: sim.tick }
      if (sim.act === 'nap') goIdle(sim)
      feel(c, 'shock', 30)
      arms(c, 'up', 16)
      if (!c.air) {
        hop(c, -1.3, 0)
        sim.act = 'hop'
      }
    }
    if (!sim.scene && !p.nap) {
      if (p.event === 'submit' && chance(0.5)) {
        if (sim.act === 'nap') {
          goIdle(sim)
          talk(c, 'Huh? Oh, a task!')
        } else talk(c, pick(ON_SUBMIT))
      }
      if (p.event === 'done' && chance(0.6)) {
        talk(c, fill(pick(ON_DONE), p))
        arms(c, 'up', 14)
        feel(c, 'happy', 20)
        if (!c.air && !c.held && idleish(sim)) hop(c, -0.9, 0)
      }
    }
  }
  if (p.weatherN !== sim.seen.weatherN) {
    sim.seen.weatherN = p.weatherN
    sim.fx = sim.fx.filter(d => !d.back)
    if (p.weather !== 'snow') sim.snowman = null
    if (FORECAST[p.weather]) {
      talk(c, 'Ooh, new scenery!')
      queue(c, FORECAST[p.weather])
    }
  }
  if (p.letterN !== sim.seen.letterN) sim.seen.letterN = p.letterN
  // Moved to another session: surprised, then a good look around.
  if (p.visitN !== sim.seen.visitN) {
    sim.seen.visitN = p.visitN
    if (!sim.scene && !c.held) {
      if (sim.act === 'nap') goIdle(sim)
      // After a greeting, not over it. Now and then just a startled look, no words.
      if (chance(0.75)) queue(c, fill(pick(ELSEWHERE), p))
      feel(c, 'o', 24)
      arms(c, 'up', 10)
      if (!c.air && idleish(sim)) {
        hop(c, -1.1, 0)
        sim.act = 'hop'
      }
      c.look = chance(0.5) ? -1 : 1
    }
  }
  // A tip (asked for in his chatter, or by /clawd tip): said line by line, after what he's saying now.
  // In the middle of a game it waits till the friend goes home.
  if (p.tipN !== sim.seen.tipN && !sim.scene && !c.held) {
    sim.seen.tipN = p.tipN
    sim.askedTip = 0
    const [first, ...more] = p.tip
    if (first) {
      if (sim.act === 'nap') goIdle(sim)
      queue(c, sim.lastLine === 'news' || p.tipKind === 'idea' ? first : `Tip! ${first}`)
      for (const l of more) queue(c, l)
      sim.lastLine = ''
      if (!c.air && idleish(sim)) arms(c, 'up', 12)
    }
  }
  // No answer to a tip request (tips off, or the module reloaded): stop waiting.
  if (sim.askedTip && sim.tick - sim.askedTip > 50) sim.askedTip = 0
}

const tickActor = (sim: Sim, a: Actor, s: Surf, isClawd: boolean) => {
  if (a.sayT > 0 && --a.sayT === 0) {
    a.say = null
    const next = a.queue.shift()
    if (next) talk(a, next)
  }
  if (a.faceT > 0 && --a.faceT === 0) a.face = 'normal'
  if ((a.blush ?? 0) > 0) a.blush = (a.blush ?? 0) - 1
  if (a.poseT > 0 && --a.poseT === 0 && a.pose !== 'dangle') a.pose = 'stand'
  if (a.armsT > 0 && --a.armsT === 0) a.arms = 'down'
  if (a.blink > 0) a.blink--
  else if (chance(0.02)) a.blink = 2
  if (a.held) return

  // In the air: fall until something holds him up.
  if (a.air) {
    const before = a.y
    a.vy = Math.min(a.vy + G, 1.5)
    a.y += a.vy
    a.x = a.free ? a.x + a.vx : clamp(a.x + a.vx, 0, maxX(s))
    if (a.vy > 0) {
      const land = (a.drop ? [floorY(s)] : supportsAt(s, Math.round(a.x)))
        .filter(t => t >= before - 0.01 && t <= a.y + 0.01)
        .sort((m, n) => m - n)[0]
      if (land !== undefined || a.y >= floorY(s)) {
        a.y = land ?? floorY(s)
        a.x = Math.round(a.x)
        a.air = false
        a.drop = false
        a.vx = 0
        a.vy = 0
        if (a.pose === 'stand') pose(a, 'squash', 2)
        // Landed somewhere he can't be drawn: hop over to the nearest free spot.
        if (!a.free && blocked(s, a.x, Math.round(a.y))) {
          const xs = freeFloorXs(s)
          if (xs.length) {
            a.x = xs.reduce((m, x) => (Math.abs(x - a.x) < Math.abs(m - a.x) ? x : m))
            a.y = floorY(s)
          }
        }
      }
    }
    return
  }

  // Standing on a message that scrolled away: he falls.
  const dipping = isClawd && ['sink', 'peek', 'grab', 'putback'].includes(sim.act)
  if (!dipping && !supportsAt(s, Math.round(a.x)).some(t => Math.abs(t - a.y) < 0.5)) {
    hop(a, 0, 0)
    return
  }

  // Walking.
  if (a.goal !== null && sim.tick % a.every === 0) {
    if (a.x === a.goal) {
      a.goal = null
      return
    }
    a.dir = a.goal < a.x ? -1 : 1
    const nx = a.x + a.dir
    const yy = Math.round(a.y)
    if (!a.free && (nx < 0 || nx > maxX(s) || (blocked(s, nx, yy) && !blocked(s, a.x, yy)))) {
      a.goal = null
      return
    }
    a.x = nx
    a.leg ^= 1
    if (a.x === a.goal) a.goal = null
  }
}

const step = (prev: Sim, p: Props, s: Surf): Sim => {
  const sim = clone(prev)
  sim.tick++
  const c = clawdOf(sim)

  if (!sim.ready) {
    if (s.columns < W + 2 || s.rows < SH + 2) return sim
    const xs = restXs(s)
    c.x = xs.length ? pick(xs) : 0
    c.y = floorY(s)
    sim.ready = true
    sim.cols = s.columns
    sim.seen = { letterN: p.letterN, weatherN: p.weatherN, eventN: p.eventN, cmdN: p.cmdAge < 10000 ? p.cmdN - 1 : p.cmdN, tipN: p.tipN, visitN: p.visitN }
    sim.nextFriend = sim.tick + rint(1200, 3600)
    sim.nextChat = sim.tick + rint(1200, 2400)
    goIdle(sim, 10, 20)
    if (!p.greeted) {
      arms(c, 'wave', 20)
      talk(c, greeting(p))
      queue(c, FORECAST[p.weather])
      s.post({ greeted: true })
    }
    // Tell the hooks module he's here, so he notices when he's been moved to another session.
    s.post({ here: true })
    // A Claude Code update he hasn't told you about: announce it, then share what's new.
    if (p.news) {
      queue(c, `Claude Code ${p.news} is out, ${nameOf(p)}! Here's something new:`)
      sim.lastLine = 'news'
      sim.askedTip = sim.tick
      s.post({ want: 'tip', newsSaid: true })
    }
    return sim
  }

  // Back after a long while away (the clock pauses while the window is away).
  try {
    const now = Date.now()
    if (sim.wall && now - sim.wall > 15 * 60 * 1000 && !sim.scene) {
      talk(c, `Welcome back, ${nameOf(p)}!`)
      arms(c, 'wave', 20)
    }
    sim.wall = now
  } catch {
    // No wall clock here: no welcome back.
  }

  // The window may have changed size (the sidebar opening can send him flying).
  resized(sim, p, s)
  for (const a of sim.a) {
    if (!a.free) a.x = clamp(a.x, 0, maxX(s))
    if (a.y > floorY(s) + SH) a.y = floorY(s)
  }

  react(sim, p, s)

  // Particles.
  sim.fx = sim.fx
    .map(d => {
      const n = { ...d, x: d.x + d.vx, y: d.y + d.vy, life: d.life - 1 }
      n.vy += d.g ?? 0.15
      return n
    })
    .filter(d => d.life > 0 && d.y > -2 && d.y < s.rows + 1 && d.x > -8 && d.x < s.columns + 1)
    .slice(-40)
  ambient(sim, p, s)
  if (sim.snowman && --sim.snowman.t <= 0) sim.snowman = null

  // /clawd nap puts him to sleep where he stands; /clawd on wakes him.
  if (p.nap && sim.act !== 'nap' && !sim.scene && !c.air && !c.held && idleish(sim)) {
    settle(c)
    sim.act = 'nap'
    sim.t = 1
  }

  for (const [i, a] of sim.a.entries()) tickActor(sim, a, s, i === 0)

  if (sim.scene) scene(sim, p, s)
  else {
    solo(sim, p, s)
    // A friend drops by now and then, or when asked.
    const due = sim.pending !== null || (sim.tick >= sim.nextFriend && !p.nap)
    if (due && sim.act === 'idle' && onFloor(c, s) && !sim.holding) {
      const kind = sim.pending ?? pick(ACTIVITIES)
      sim.pending = null
      if (!startScene(sim, p, s, kind)) sim.nextFriend = sim.tick + rint(1800, 3600)
    } else if (sim.pending && sim.act === 'idle' && !c.air && !onFloor(c, s)) {
      hop(c, -0.6, 0, true)
      sim.act = 'hop'
    }
    // Something to say, now and then.
    if (sim.tick >= sim.nextChat && sim.act === 'idle' && !p.nap) {
      sim.nextChat = sim.tick + rint(1500, 3000)
      // About one time in three, a Claude Code tip instead of small talk.
      if (p.tipsOn && !sim.askedTip && chance(0.35)) {
        sim.askedTip = sim.tick
        s.post({ want: 'tip' })
        watchWalker(sim, s)
        return sim
      }
      const h = localHour(p)
      const pool: readonly string[] = h >= 23 || h < 5 ? [...CHATTER, ...LATE] : h >= 5 && h < 10 ? [...CHATTER, ...MORNING] : CHATTER
      let line = pick(pool)
      if (line === sim.lastLine) line = pick(pool)
      sim.lastLine = line
      talk(c, fill(line, p))
    }
  }
  // Last, so nothing later in the frame turns his eyes away while he watches.
  watchWalker(sim, s)
  return sim
}

// ---- the pointer ----------------------------------------------------------------------------

const drawTop = (a: Actor) => Math.round(a.y) + (a.pose === 'sit' || a.pose === 'squash' ? 1 : a.pose === 'lie' ? 3 : 0)

const hit = (sim: Sim, x: number, y: number): number => {
  for (let i = sim.a.length - 1; i >= 0; i--) {
    const a = sim.a[i] as Actor
    const top = drawTop(a) - 2
    if (x >= a.x - 1 && x <= a.x + W && y >= top && y < Math.round(a.y) + SH) return i
  }
  return -1
}

const pointer = (prev: Sim, ev: ClientPointerEvent, p: Props, s: Surf): Sim => {
  if (!prev.ready) return prev
  const sim = clone(prev)
  const c = clawdOf(sim)

  if (ev.type === 'down' && ev.button !== 'right' && ev.button !== 'middle') {
    const i = hit(sim, ev.x, ev.y)
    if (i < 0) return prev
    const a = sim.a[i] as Actor
    const busy = sim.scene !== null || ['dig', 'sink', 'peek', 'fill', 'grab', 'putback', 'snowman'].includes(sim.act)
    if (i === 1 || busy || a.air) {
      // Just a poke.
      feel(a, 'happy', 12)
      hearts(sim, a, 2)
      talk(a, i === 1 ? `I'm ${a.name}, not Clawd!` : fill(pick(ON_CLICK), p))
      return sim
    }
    sim.grab = { ox: ev.x - a.x, oy: ev.y - a.y, sx: ev.x, sy: ev.y, moved: false }
    a.held = true
    a.goal = null
    a.pose = 'dangle'
    feel(a, 'o', 9999)
    sim.act = 'held'
    return sim
  }

  if (ev.type === 'move') {
    if (sim.grab) {
      const g = sim.grab
      c.x = clamp(ev.x - g.ox, 0, maxX(s))
      c.y = clamp(ev.y - g.oy, 0, floorY(s))
      if (!g.moved && Math.abs(ev.x - g.sx) + Math.abs(ev.y - g.sy) >= 1) {
        g.moved = true
        talk(c, pick(['Whoa!', 'Put me down!', 'Wheee!']))
      }
      return sim
    }
    const i = hit(sim, ev.x, ev.y)
    if (i < 0) return prev
    const a = sim.a[i] as Actor
    a.look = ev.x < a.x + 4 ? -1 : ev.x > a.x + 8 ? 1 : 0
    // Petting: the pointer going back and forth over him.
    const dir = Math.sign(ev.x - sim.pet.lastX)
    if (dir !== 0 && dir !== sim.pet.lastDir) {
      sim.pet.n = sim.tick - sim.pet.t > 30 ? 1 : sim.pet.n + 1
      sim.pet.t = sim.tick
      sim.pet.lastDir = dir
    }
    sim.pet.lastX = ev.x
    if (sim.pet.n >= 5) {
      sim.pet.n = 0
      feel(a, 'happy', 20)
      hearts(sim, a, 3)
      talk(a, pick(ON_PET))
    }
    return sim
  }

  if (ev.type === 'up' && sim.grab) {
    const g = sim.grab
    sim.grab = null
    c.held = false
    c.pose = 'stand'
    feel(c, 'normal', 0)
    c.x = Math.round(c.x)
    if (g.moved) {
      hop(c, 0, 0)
      if (c.y < floorY(s) - 1) talk(c, 'Wheee!')
    } else {
      feel(c, 'happy', 16)
      hearts(sim, c, 3)
      talk(c, fill(pick(ON_CLICK), p))
      hop(c, -1.0, 0)
    }
    if (sim.holding) {
      walkTo(c, sim.dropX, 2)
      sim.act = 'return'
    } else goIdle(sim, 10, 25)
    return sim
  }

  if (ev.type === 'enter') {
    const i = hit(sim, ev.x, ev.y)
    if (i < 0) return prev
    const a = sim.a[i] as Actor
    feel(a, 'happy', 10)
    if (chance(0.2) && !a.say) talk(a, 'hi!')
    return sim
  }
  return prev
}

// ---- drawing ----------------------------------------------------------------------------------

const EYES: Record<Face, [string, string]> = {
  normal: ['▄', '▄'],
  happy: ['^', '^'],
  closed: ['-', '-'],
  angry: ['\\', '/'],
  dizzy: ['x', 'x'],
  o: ['o', 'o'],
  shock: ['o', 'o'],
}

const draw = (sim: Sim, p: Props, s: Surf): RenderElement => {
  const { Box, Text } = s.elements
  const cols = s.columns
  const rows = s.rows
  if (!sim.ready || cols <= 0 || rows <= 0) return Box({ width: Math.max(1, cols), height: Math.max(1, rows) })

  const kids: RenderElement[] = []
  const cell = (x: number, y: number, w: number, color: string) => {
    let x0 = Math.round(x)
    let w0 = w
    const yy = Math.round(y)
    if (yy < 0 || yy >= rows) return
    if (x0 < 0) {
      w0 += x0
      x0 = 0
    }
    w0 = Math.min(w0, cols - x0)
    if (w0 <= 0) return
    kids.push(Box({ position: 'absolute', left: x0, top: yy, width: w0, height: 1, backgroundColor: color }))
  }
  /** One glyph in a cell of its own, on a background (the body) or on nothing. */
  const glyph = (x: number, y: number, ch: string, color: string, bg?: string) => {
    const xx = Math.round(x)
    const yy = Math.round(y)
    if (yy < 0 || yy >= rows || xx < 0 || xx >= cols) return
    kids.push(
      Box({
        position: 'absolute',
        left: xx,
        top: yy,
        width: 1,
        height: 1,
        ...(bg ? { backgroundColor: bg } : {}),
        children: Text({ color, bold: true, children: ch }),
      }),
    )
  }
  const label = (x: number, y: number, text: string, color: string, bold = true) => {
    const yy = Math.round(y)
    if (yy < 0 || yy >= rows) return
    const shown = text.length > cols ? text.slice(0, cols) : text
    const xx = clamp(Math.round(x), 0, Math.max(0, cols - shown.length))
    kids.push(Box({ position: 'absolute', left: xx, top: yy, children: Text({ color, bold, children: shown }) }))
  }
  const used: [number, number, number][] = []
  const bubble = (a: Actor, hatRows: number, avoidX = -1) => {
    if (!a.say) return
    const raw = ` ${a.say} `
    const text = raw.length > cols ? `${raw.slice(0, Math.max(1, cols - 2))}… ` : raw
    const top = drawTop(a) - 1 - hatRows
    let yy = clamp(top >= 0 ? top : drawTop(a) + SH, 0, rows - 1)
    let xx = clamp(Math.round(a.x + W / 2 - text.length / 2), 0, Math.max(0, cols - text.length))
    // Keep a borrowed letter visible: talk beside it, not over it.
    if (avoidX >= 0 && xx <= avoidX && avoidX < xx + text.length) {
      xx = avoidX + 2 + text.length <= cols ? avoidX + 2 : Math.max(0, avoidX - 1 - text.length)
    }
    // Two bubbles on one row: the later one goes up a row (or down, at the top).
    const clash = (y: number) => used.some(([r, a0, a1]) => r === y && xx < a1 && a0 < xx + text.length)
    if (clash(yy)) {
      if (yy - 1 >= 0 && !clash(yy - 1)) yy -= 1
      else if (yy + 1 < rows && !clash(yy + 1)) yy += 1
    }
    used.push([yy, xx, xx + text.length])
    kids.push(
      Box({
        position: 'absolute',
        left: xx,
        top: yy,
        backgroundColor: BUBBLE_BG,
        children: Text({ color: BUBBLE_FG, bold: true, children: text }),
      }),
    )
  }

  // Weather behind everything: only in blank space, never over chat text.
  const clear = (x: number, y: number, w: number) => !s.beneath.some(b => hits(x, y, w, 1, b))
  for (const d of sim.fx) {
    if (!d.back) continue
    if (d.twinkle && (sim.tick + Math.round(d.life)) % 10 >= 7) continue
    if (d.ch && !clear(Math.round(d.x), Math.round(d.y), d.ch.length)) continue
    if (d.ch) {
      if (d.ch.length === 1) glyph(d.x, d.y, d.ch, d.color)
      else label(d.x, d.y, d.ch, d.color, false)
    }
  }

  // The hole, its dirt pile, and a snowman.
  if (sim.hole !== null) cell(sim.hole - 1, rows - 1, W + 2, HOLE)
  if (sim.pile > 0) {
    cell(sim.pileX, rows - 1, 3, DIRT)
    if (sim.pile > 1) cell(sim.pileX + 1, rows - 2, 1, DIRT_DARK)
  }
  if (sim.snowman) {
    const sx = sim.snowman.x
    const melting = sim.snowman.t < 100
    cell(sx, rows - 1, melting ? 2 : 3, SNOW)
    if (!melting) {
      glyph(sx + 1, rows - 2, ':', EYE, SNOW)
      glyph(sx + 2, rows - 2, '>', '#e67e22')
      glyph(sx - 1, rows - 1, '-', DIRT_DARK)
      glyph(sx + 3, rows - 1, '-', DIRT_DARK)
    }
  }

  // The actors.
  const hats: number[] = []
  for (const [i, a] of sim.a.entries()) {
    const isClawd = i === 0
    const shake = isClawd && (sim.act === 'dig' || sim.act === 'fill' || sim.act === 'snowman') && sim.tick % 2 === 0 ? 1 : 0
    const left = Math.round(a.x) + shake
    const top = drawTop(a)
    const col = a.color
    const face: Face = a.pose === 'lie' ? 'dizzy' : sim.act === 'nap' && isClawd ? 'closed' : a.face
    const showEyes = face !== 'normal' || a.blink === 0
    const look = a.look !== 0 ? a.look : a.goal !== null ? a.dir : 0
    const [e1, e2] = look < 0 ? [2, 7] : look > 0 ? [4, 9] : [3, 8]
    const [g1, g2] = EYES[face]

    if (a.pose === 'lie') {
      // Knocked flat: one long body, legs in the air.
      cell(left, top, W, col)
      glyph(left + 1, top, 'x', EYE, col)
      glyph(left + 3, top, 'x', EYE, col)
      for (const lx of [5, 7, 9, 11]) cell(left + lx, top - 1, 1, col)
      hats.push(0)
      continue
    }

    const squash = a.pose === 'squash'
    const sit = a.pose === 'sit'
    // Head row (with arms, when they're up).
    cell(left + 2, top, 8, col)
    if (a.arms === 'up' || (a.arms === 'wave' && sim.tick % 6 < 3)) {
      if (a.arms === 'up' || a.dir === 1) cell(left + 10, top, 2, col)
      if (a.arms === 'up' || a.dir === -1) cell(left, top, 2, col)
    }
    // Eyes, and what's on them.
    const gear = isClawd ? p.weather : 'none'
    if (isClawd && (gear === 'sand' || gear === 'ember') && face === 'normal') {
      // Sunglasses: two lenses and a thin bridge, so they don't read as one long bar.
      for (const x of [3, 4, 7, 8]) glyph(left + x, top, '▄', '#111111', col)
      for (const x of [5, 6]) glyph(left + x, top, '─', '#111111', col)
    } else if (isClawd && gear === 'water' && face === 'normal') {
      for (const x of [3, 4, 7, 8]) glyph(left + x, top, '▄', '#3498db', col)
    } else if (showEyes) {
      glyph(left + e1, top, g1, EYE, col)
      glyph(left + e2, top, g2, EYE, col)
    }
    // Pink cheeks, just under the eyes' outer edges.
    if ((a.blush ?? 0) > 0) {
      glyph(left + 2, top, '▄', BLUSH, col)
      glyph(left + 9, top, '▄', BLUSH, col)
    }
    // Arms row.
    const armsUp = a.arms === 'up' || (a.arms === 'wave' && sim.tick % 6 < 3)
    if (squash) cell(left - 1, top + 1, W + 2, col)
    else if (armsUp) {
      cell(left + 2, top + 1, 8, col)
      if (a.arms === 'wave' && a.dir === 1) cell(left, top + 1, 2, col)
      if (a.arms === 'wave' && a.dir === -1) cell(left + 10, top + 1, 2, col)
    } else cell(left, top + 1, W, col)
    // Lower body, then legs.
    if (!squash) cell(left + 2, top + 2, 8, col)
    // Shocked: a big round O for a mouth, in the middle of his body.
    if (face === 'shock') {
      const mouthRow = squash ? top + 1 : top + 2
      glyph(left + 5, mouthRow, 'O', EYE, col)
    }
    if (!sit) {
      const legRow = squash ? top + 2 : top + 3
      const moving = a.goal !== null || a.air || a.pose === 'dangle'
      const legs = moving && (a.pose === 'dangle' ? sim.tick % 4 < 2 : a.leg) ? [3, 5, 6, 8] : [2, 4, 7, 9]
      for (const lx of legs) cell(left + lx, legRow, 1, col)
    }

    // Hats (Clawd dresses for the weather).
    let hatRows = 0
    if (isClawd && (gear === 'snow' || gear === 'night' || gear === 'aurora')) {
      const hat = gear === 'snow' ? '#c0392b' : '#4a6fa5'
      cell(left + 3, top - 1, 6, hat)
      if (gear === 'snow') cell(left + 5, top - 2, 2, SNOW)
      else {
        cell(left + 7, top - 2, 2, hat)
        cell(left + 9, top - 2, 1, SNOW)
      }
      hatRows = 2
    }
    hats.push(hatRows)

    // What they hold.
    const d = a.dir
    if (a.item === 'sword') {
      const hy = top + 1
      if (d === 1) {
        glyph(left + W, hy, '+', '#c9a227')
        label(left + W + 1, hy, '---', '#d0d6dc')
      } else {
        label(left - 4, hy, '---', '#d0d6dc')
        glyph(left - 1, hy, '+', '#c9a227')
      }
    } else if (a.item === 'guitar') {
      const bx = d === 1 ? left + 3 : left + 6
      cell(bx, top + 2, 3, '#9c5b2e')
      glyph(bx + 1, top + 2, 'o', '#2b1a0e', '#9c5b2e')
      label(d === 1 ? left + W : left - 4, top + 1, '====', '#c8a165')
    } else if (a.item === 'mic') {
      const mx = d === 1 ? left + W : left - 1
      glyph(mx, top, 'o', '#9aa0a6')
      glyph(mx, top + 1, '|', '#6b7075')
    }

    // The borrowed letter, held over his head.
    if (isClawd && sim.holding) label(left + 5, top - 1 - hatRows, sim.holding, GOLD)
  }

  // The ball and the butterfly.
  if (sim.ball) glyph(sim.ball.x, sim.ball.y, 'o', '#e74c3c')
  if (sim.bug) glyph(sim.bug.x, sim.bug.y, sim.tick % 4 < 2 ? '}' : '>', '#e38fb0')

  // Notes, sparks, hearts, z's.
  for (const d of sim.fx) {
    if (d.back) continue
    if (d.ch) {
      if (d.ch.length === 1) glyph(d.x, d.y, d.ch, d.color)
      else label(d.x, d.y, d.ch, d.color, false)
    } else cell(d.x, d.y, 1, d.color)
  }

  // Speech, on top of everything.
  for (const [i, a] of sim.a.entries()) bubble(a, hats[i] ?? 0, i === 0 && sim.holding ? Math.round(a.x) + 5 : -1)

  return Box({ width: cols, height: rows, children: kids })
}

const still = (p: Props, s: Surf): RenderElement => {
  const sim = newSim()
  sim.ready = true
  const c = clawdOf(sim)
  c.x = maxX(s)
  c.y = floorY(s)
  // Dozing, and saying why, so a still Clawd doesn't look broken.
  sim.act = 'nap'
  c.pose = 'sit'
  c.say = s.columns >= 60 ? 'Zzz… (Animation effects are off. /clawd motion on to wake me)' : 'Zzz… /clawd motion on'
  return draw(sim, p, s)
}

const Clawd: ClientModule<Props, State> = (props, surface) => {
  let st = surface.state
  if (!st) {
    st = { ref: { props }, sim: newSim() }
    surface.every(TICK, () => {
      const cur = surface.state
      // Rest while nobody is looking, or when less motion is asked for (unless /clawd motion on).
      if (!cur || !surface.isWindowFocused || calm(surface, cur.ref.props)) return
      if (surface.columns <= 0 || surface.rows <= 0) return
      surface.setState({ ref: cur.ref, sim: step(cur.sim, cur.ref.props, surface) })
    })
    surface.onPointer(ev => {
      const cur = surface.state
      if (!cur || calm(surface, cur.ref.props)) return
      const next = pointer(cur.sim, ev, cur.ref.props, surface)
      if (next !== cur.sim) surface.setState({ ref: cur.ref, sim: next })
    })
    surface.setState(st)
  } else {
    st.ref.props = props
  }
  if (calm(surface, props)) return still(props, surface)
  return draw(st.sim, props, surface)
}

/** Less motion asked for (Windows "Animation effects" off) and not overridden by /clawd motion on. */
const calm = (surface: Surf, p: Props) => surface.isMotionReduced && !p.moveAnyway

export default Clawd

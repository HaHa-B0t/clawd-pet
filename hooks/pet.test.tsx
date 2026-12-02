import { expect, test } from 'claude-code/testing'
import type { On, Register } from 'claude-code'
import type { Engine } from 'claude-code/testing'

import { weatherOf } from './register'
import { chunks, releasesOf } from './tips'
import { lastExchange, nearLimit, parseIdeas } from './ideas'

const CELL = {
  plugin: 'clawd-pet',
  component: 'BesidePrompt',
  requestId: 'beside',
  props: {
    maxColumns: 20,
    floatRows: 12,
    floatColumns: 80,
    isWorking: false,
    view: {},
  },
} as const

type Run = Engine

/** A stand-in engine. `kv` is $.store, shared by every session, seeded as a test needs. */
const engine = (on: On, drawn = true, changelog?: { told?: string }, kv = new Map<string, unknown>()) => {
  on('command.register', () => ({ value: { command: 'clawd' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  if (changelog) {
    if (changelog.told) kv.set('tipsVersion', changelog.told)
    withChangelog(on)
  } else on('env.get', () => ({ value: undefined }))
  on('store.get', (_, e) => ({ value: kv.get(e.key) as never }))
  on('store.set', (_, e) => {
    kv.set(e.key, e.value)
    return { value: undefined }
  })
  on('session.identity', () => ({ value: { kind: 'none', isVerified: false } }))
  on('session.id', () => ({ value: 'this-session' }))
  on('theme.set', () =>
    drawn
      ? { value: { isDrawn: true as const, requestId: 'backdrop' } }
      : { value: { isDrawn: false as const, requestId: 'backdrop', reason: 'no client yet' } },
  )
}

const clawd = async ($: Run, args: string) =>
  $.command.run({ command: 'clawd', args } as Parameters<typeof $.command.run>[0])

const yardProps = async ($: Run) => {
  const ui = await $.ui.mount({ ...CELL, surface: 'desktop' })
  const node = await ui.find({ type: 'Client' })
  await ui.unmount()
  return (node?.props as { props?: Record<string, unknown> } | undefined)?.props
}

test('Clawd draws above the prompt, and /clawd off hides him', async ($, on) => {
  engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  expect(await yardProps($)).toBeTruthy()

  const off = await clawd($, 'off')
  expect(off.text).toContain('went home')
  expect(await yardProps($)).toBeFalsy()

  await clawd($, 'on')
  expect(await yardProps($)).toBeTruthy()
})

test('no room, no Clawd', async ($, on) => {
  engine(on)
  const ui = await $.ui.mount({ ...CELL, surface: 'terminal', props: { ...CELL.props, floatRows: 2 } })
  expect(await ui.find({ type: 'Client' })).toBeFalsy()
  await ui.unmount()
})

// A stand-in for theme-shuffle: it sets a snowy theme as the session starts.
const snowy: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.theme.set({ backdrop: { scene: 'snowdrift' } })
    return next(e)
  })
}
const shuffle = { name: 'theme-shuffle', register: snowy }

test('a snowy theme reaches Clawd as snow', { plugins: [shuffle] }, async ($, on) => {
  engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const props = await yardProps($)
  expect(props?.weather).toBe('snow')
  expect(props?.weatherN).toBe(1)
})

test('a theme set before the window attaches still counts', { plugins: [shuffle] }, async ($, on) => {
  engine(on, false)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect((await yardProps($))?.weather).toBe('snow')
})

test('the yard reports its greeting, so a remount stays quiet', async ($, on) => {
  engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect((await yardProps($))?.greeted).toBe(false)
  const ui = await $.ui.mount({ ...CELL, surface: 'desktop' })
  await ui.post({ greeted: true })
  await ui.unmount()
  expect((await yardProps($))?.greeted).toBe(true)
})

test('/clawd name sets what he calls you', async ($, on) => {
  engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const said = await clawd($, 'name Sam')
  expect(said.text).toContain('Sam')
  expect((await yardProps($))?.name).toBe('Sam')
})

test('/clawd sword asks the yard for a sword fight', async ($, on) => {
  engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clawd($, 'fight')
  const props = await yardProps($)
  expect(props?.cmd).toBe('sword')
  expect(props?.cmdN).toBe(1)
})

const CHANGELOG = [
  '# Changelog',
  '',
  '## 9.9.9',
  '',
  '- Added `/party` to throw a party for your subagents',
  '- Added the `CLAUDE_CODE_PARTY` environment variable for gateways',
  '- Fixed a bug',
  '',
  '## 9.9.8',
  '',
  '- Added [a link](https://example.com) to the help screen',
].join('\n')

// A home folder whose cached changelog has version 9.9.9.
const withChangelog = (on: On) => {
  on('env.get', (_, e) => ({ value: e.name === 'USERPROFILE' ? 'C:/home' : undefined }))
  on('fs.read', (_, e) => (e.path.endsWith('changelog.md') ? { value: CHANGELOG } : { deny: 'no file' }))
}

test('Clawd notices when he turns up in a different session', async ($, on) => {
  const kv = new Map<string, unknown>([['here', 'some-other-session']])
  engine(on, true, undefined, kv)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect((await yardProps($))?.visitN).toBe(0)
  const ui = await $.ui.mount({ ...CELL, surface: 'desktop' })
  await ui.post({ here: true })
  await ui.post({ here: true })
  await ui.unmount()
  // Once for the move; the same session again is no news.
  expect((await yardProps($))?.visitN).toBe(1)
  expect(kv.get('here')).not.toBe('some-other-session')
})

test('a first-ever session is not a move', async ($, on) => {
  engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...CELL, surface: 'desktop' })
  await ui.post({ here: true })
  await ui.unmount()
  expect((await yardProps($))?.visitN).toBe(0)
})

test('changelog lines become tips; admin and gateway lines are left out', () => {
  const [newest, older] = releasesOf(CHANGELOG)
  expect(newest?.version).toBe('9.9.9')
  expect(newest?.tips).toEqual(['9.9.9 added /party to throw a party for your subagents'])
  expect(older?.tips).toEqual(['9.9.8 added a link to the help screen'])
  expect(chunks('one two three four five six', 10)).toEqual(['one two …', 'three four …', 'five six'])
})

test('a new Claude Code version is announced once', async ($, on) => {
  engine(on, true, {})
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect((await yardProps($))?.news).toBe('9.9.9')
  const ui = await $.ui.mount({ ...CELL, surface: 'desktop' })
  await ui.post({ want: 'tip', newsSaid: true })
  await ui.unmount()
  const after = await yardProps($)
  expect(after?.news).toBe('')
  expect(after?.tip).toEqual(['9.9.9 added /party to throw a party for your subagents'])
})

test('a version already announced stays quiet', async ($, on) => {
  engine(on, true, { told: '9.9.9' })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect((await yardProps($))?.news).toBe('')
})

test('/clawd tip hands Clawd a tip', async ($, on) => {
  engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const said = await clawd($, 'tip')
  expect(said.text).toContain('Clawd: ')
  const props = await yardProps($)
  expect(props?.tipN).toBe(1)
  expect((props?.tip as string[]).length).toBeGreaterThan(0)
})

test('theme ids read as weather', () => {
  expect(weatherOf('snowdrift')).toBe('snow')
  expect(weatherOf('snow-pines')).toBe('snow')
  expect(weatherOf('duck-pond-night')).toBe('night')
  expect(weatherOf('deep-water')).toBe('water')
  expect(weatherOf('dither-dunes')).toBe('sand')
  expect(weatherOf('ember')).toBe('ember')
  expect(weatherOf('aurora')).toBe('aurora')
  expect(weatherOf('paper-garden')).toBe('garden')
  expect(weatherOf('teletext-clouds')).toBe('cloud')
  expect(weatherOf('blueprint')).toBe('code')
})

test('/clawd date sends for Clawdette', async ($, on) => {
  engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clawd($, 'date')
  expect((await yardProps($))?.cmd).toBe('flirt')
})

test('/clawd motion on keeps him moving when less motion is asked for', async ($, on) => {
  engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect((await yardProps($))?.moveAnyway).toBe(false)
  const said = await clawd($, 'motion on')
  expect(said.text).toContain('keeps moving')
  expect((await yardProps($))?.moveAnyway).toBe(true)
  await clawd($, 'motion auto')
  expect((await yardProps($))?.moveAnyway).toBe(false)
})

test('ideas: the last exchange, the model lines read as questions, and the limit guard', () => {
  const rows = [
    { role: 'user' as const, text: 'How do I add a column?' },
    { role: 'assistant' as const, text: 'Use ALTER TABLE.' },
    { role: 'user' as const, text: '', toolResults: [{}] },
  ]
  expect(lastExchange(rows)).toEqual({ asked: 'How do I add a column?', answer: 'Use ALTER TABLE.' })
  expect(lastExchange([{ role: 'user' as const, text: 'hi' }])).toBeUndefined()
  expect(parseIdeas('Here are some:\n1. Can you add a default value?\n- What if the table is big?\n3) How do I undo it?\n4. Extra one?')).toEqual([
    'Can you add a default value?',
    'What if the table is big?',
    'How do I undo it?',
  ])
  expect(nearLimit([{ kind: 'seven_day', percentUsed: 91 }])).toBe(true)
  expect(nearLimit([{ kind: 'five_hour', percentUsed: 40 }, { kind: 'seven_day', percentUsed: 26 }])).toBe(false)
})

/** Stand-ins for the conversation, the usage limits and the model. */
const withSession = (on: On, percentUsed: number, calls: { n: number }) => {
  on('session.usage', () => ({ value: { startedAt: 0, context: {}, rateLimits: [{ kind: 'seven_day', percentUsed }] } as never }))
  on('session.messages', () => ({
    value: [
      { role: 'user', text: 'Make Clawd walk across the meadow', toolUses: [] },
      { role: 'assistant', text: 'Done: he jumps down and walks off the far side.', toolUses: [] },
    ] as never,
  }))
  on('model.complete', () => {
    calls.n++
    return { value: { isAnswered: true, text: '1. Can he walk back too?\n2. What if I click twice?\n3. Can friends join him?', usage: {} } as never }
  })
}

test('/clawd ideas suggests follow-up questions from the chat', async ($, on) => {
  const calls = { n: 0 }
  engine(on)
  withSession(on, 26, calls)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const said = await clawd($, 'ideas')
  expect(calls.n).toBe(1)
  expect(said.text).toContain('1. Can he walk back too?')
  const props = await yardProps($)
  expect(props?.tipKind).toBe('idea')
  expect((props?.tip as string[])[0]).toContain('You could ask')
  expect((props?.tip as string[]).join(' ')).toContain('→ Can friends join him?')
})

test('/clawd ideas makes no model call near a usage limit', async ($, on) => {
  const calls = { n: 0 }
  engine(on)
  withSession(on, 95, calls)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const said = await clawd($, 'ideas')
  expect(calls.n).toBe(0)
  expect(said.text).toContain('close to a usage limit')
})

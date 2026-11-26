// Tips Clawd shares now and then. Three sources, all read locally (no model calls):
// 1. EVERGREEN: tips that hold in any version.
// 2. The changelog Claude Code keeps on disk (~/.claude/cache/changelog.md): "Added …" lines.
// 3. The person's own list, ~/.claude/clawd-tips.txt, one tip per line (e.g. tips from newsletters).

export const EVERGREEN: readonly string[] = [
  'Type @ and a file name to put that file in your prompt.',
  'Start a prompt with ! to run a shell command right in the chat (terminal).',
  'Press Esc twice to go back and edit an earlier message.',
  'Shift+Tab switches permission modes, plan mode included.',
  'Plan mode: Claude plans first and changes nothing until you say go.',
  '/compact shrinks a long chat so you can keep going.',
  '/clear starts fresh when you switch to a new topic.',
  "/context shows what's filling up the context window.",
  "/usage shows how much of your plan you've used.",
  '/model switches models in the middle of a chat.',
  '/resume picks up an earlier conversation.',
  '/rewind rolls the code back to an earlier checkpoint.',
  '/diff shows what changed in this session.',
  '/tasks lists background tasks and finished subagents.',
  '/loop 10m <prompt> runs a prompt again on a timer.',
  '/code-review checks your current changes for bugs.',
  "/fewer-permission-prompts allowlists read-only commands you run a lot.",
  'Put project rules in CLAUDE.md. Claude reads it every session.',
  '/init writes a starter CLAUDE.md for a project.',
  'Say "ultrathink" when you want Claude to think extra hard.',
  'Paste a screenshot into the prompt. Claude can see images.',
  'Skills in .claude/skills become your own slash commands.',
  'Hooks in settings.json can run a script before or after any tool.',
  'Ctrl+G opens your prompt in an external editor.',
  'Ask Claude to make a mod. That is how I got here!',
]

/** Lines that are for admins, gateways or the SDK: not tips for a person at the prompt. */
const NOT_FOR_YOU =
  /gateway|bedrock|vertex|foundry|\bsdk\b|console organization|operator|admin\.|managed settings|telemetry|feature flag|_[A-Z]+_|\bAPI\b|stderr|claude -p|\s--[a-z]|\$\.|runner|warning|notice|a record of/i

/** Short enough for a few bubbles: cut at the first clause break, then at a word. */
const trim = (s: string, max = 110): string => {
  if (s.length <= max) return s
  const cut = /(: |; | — |, so |, which |, with |, and )/.exec(s.slice(24))
  if (cut && cut.index + 24 <= max) return s.slice(0, cut.index + 24).replace(/[,:;]$/, '')
  return `${s.slice(0, s.lastIndexOf(' ', max))}…`
}

/** Plain text: no backticks or markdown links, one line, no trailing period doubling. */
const plain = (s: string) =>
  s
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[`*_]/g, '')
    .replace(/\s+/g, ' ')
    .trim()

export type Release = { version: string; tips: string[] }

/** The newest few releases in a changelog, each with its "Added …" lines as tips. */
export const releasesOf = (md: string, max = 8): Release[] => {
  const out: Release[] = []
  let cur: Release | null = null
  for (const line of md.slice(0, 400_000).split(/\r?\n/)) {
    const head = /^##\s+v?(\d+\.\d+\.\d+)/.exec(line)
    if (head) {
      if (out.length >= max) break
      cur = { version: head[1] as string, tips: [] }
      out.push(cur)
      continue
    }
    const added = /^\s*[-*]\s+Added\s+(.+)$/.exec(line)
    if (cur && added) {
      const text = plain(added[1] as string)
      if (text.length < 12 || text.length > 200 || NOT_FOR_YOU.test(added[1] as string)) continue
      cur.tips.push(`${cur.version} added ${trim(text)}`)
    }
  }
  return out
}

/** The person's own tips file: one per line; blank lines and # comments skipped. */
export const ownTips = (txt: string): string[] =>
  txt
    .slice(0, 100_000)
    .split(/\r?\n/)
    .map(l => plain(l.replace(/^\s*[-*]\s+/, '')))
    .filter(l => l && !l.startsWith('#') && l.length <= 200)

/** Splits a tip into bubble-sized pieces at word breaks. */
export const chunks = (text: string, width = 64): string[] => {
  const words = text.split(' ')
  const out: string[] = []
  let line = ''
  for (const w of words) {
    if (line && line.length + 1 + w.length > width) {
      out.push(line)
      line = w
    } else line = line ? `${line} ${w}` : w
  }
  if (line) out.push(line)
  return out.length > 1 ? out.map((l, i) => (i < out.length - 1 ? `${l} …` : l)) : out
}

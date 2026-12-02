// Follow-up questions Clawd suggests from the conversation: the prompt for a small model, and reading its answer.
// The model call itself is in register.tsx; nothing here talks to anything.

/** A row of the conversation, as $.session.messages gives it (only what's used here). */
export type Row = { role: 'user' | 'assistant'; text: string; toolResults?: readonly unknown[] }

const clip = (s: string, n: number) => {
  const t = s.replace(/\s+/g, ' ').trim()
  return t.length > n ? `${t.slice(0, n)}…` : t
}

/** The last thing the person asked and the last answer, from the newest rows. Undefined when there's no exchange yet. */
export const lastExchange = (rows: readonly Row[]): { asked: string; answer: string } | undefined => {
  const newest = [...rows].reverse()
  const answer = newest.find(r => r.role === 'assistant' && r.text.trim())
  const asked = newest.find(r => r.role === 'user' && r.text.trim() && !(r.toolResults && r.toolResults.length) && !r.text.startsWith('<'))
  if (!answer || !asked) return undefined
  return { asked: clip(asked.text, 2500), answer: clip(answer.text, 5000) }
}

export const SYSTEM =
  'You suggest follow-up questions for a person working with Claude Code (an AI coding and work assistant). ' +
  'Read their last question and the answer they got. Suggest exactly 3 short follow-up questions THEY could ask next ' +
  'that would move their work forward: dig into a risk the answer skipped, check or test the result, take the next ' +
  'practical step, or learn the why. Each question: one line, under 100 characters, plain words, written as the person ' +
  'asking ("Can you…", "What if…", "How do I…"). No numbering explanations, no preamble, no quotes: just the 3 lines.'

export const promptFor = (x: { asked: string; answer: string }) =>
  `<their_question>\n${x.asked}\n</their_question>\n<the_answer>\n${x.answer}\n</the_answer>\n\nThe 3 follow-up questions:`

/** The model's lines as questions: numbering and bullets dropped, sensible length, at most 3. */
export const parseIdeas = (text: string): string[] =>
  text
    .split(/\r?\n/)
    .map(l => l.replace(/^\s*(?:\d+[.)]|[-*•→])\s*/, '').replace(/^["“]|["”]$/g, '').trim())
    .filter(l => l.length >= 8 && l.length <= 140 && !/^(here are|sure|follow-up)/i.test(l))
    .slice(0, 3)

/** Near a plan limit, where more calls could run into extra usage: no suggestions then. */
export const nearLimit = (limits: readonly { kind: string; percentUsed: number }[], at = 90) =>
  limits.some(l => (l.kind === 'five_hour' || l.kind === 'seven_day' || l.kind === 'spend_limit') && l.percentUsed >= at)

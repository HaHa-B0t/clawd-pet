# Clawd pet

Clawd, the Claude Code mascot, lives in a small strip just above your prompt and does pet things while you work. He never types in your prompt, never touches your files and never takes keyboard focus.

## What he does

- Walks around, hops onto messages, naps, digs a hole and climbs back out, and borrows a letter from your prompt before putting it back.
- Greets you by first name (from your Claude account) and by time of day, once per session.
- Dresses for the weather of your theme: a beanie and snowflakes for snowy themes, a nightcap for night, sunglasses for sand and ember, goggles for water. Works with any theme, including theme-shuffle.
- Cheers when Claude finishes a reply and perks up when you send one.
- Notices when you switch sessions: "Oooooo, different session! :O"
- Gets knocked flying when the desktop app's sidebar opens on top of him, and has a few words about it.
- Has friends over every so often to sword fight, jam on guitar, sing karaoke (original lyrics), play tag or catch, dance or play leapfrog.
- Sometimes Clawdette drops by and the two of them flirt: nerdy pickup lines, blushing, hearts and a boop (`/clawd flirt`).
- Click him for hearts, drag him around, or move the pointer back and forth over him to pet him.
- Suggests follow-up questions for your chat: now and then after a reply (at most every 10 minutes), or right away with `/clawd ideas`. One small Haiku call on your last question and its answer; it stops near your 5-hour or weekly limit so it never runs into extra usage. `/clawd ideas off` turns the automatic ones off.
- Shares Claude Code tips now and then. When Claude Code updates, he announces the new version once and shares what it added, read from the changelog Claude Code keeps on your computer (`~/.claude/cache/changelog.md`). No model calls, so tips use none of your usage.

## Commands

- `/clawd on` | `off` | `nap`
- `/clawd friend`, or a game by name: `sword`, `jam`, `karaoke`, `tag`, `catch`, `dance`, `leapfrog`, `flirt`
- `/clawd dig` | `steal` | `snowman` | `hi`
- `/clawd motion on`: keep him moving when Windows "Animation effects" (reduced motion) is off. By default he stands still then. `/clawd motion auto` goes back to that.
- `/clawd tip`: a tip right now. `/clawd tips off` keeps tips out of his chatter (`on` brings them back).
- `/clawd name <name>`: what he calls you. `/clawd name auto` goes back to your account name.
- `/clawd help`

## Your own tips

Put tips in `~/.claude/clawd-tips.txt`, one per line (lines starting with `#` are skipped). He mixes them in from the next session.

## Install

In a Claude Code session, type:

```
/plugin install clawd-pet --marketplace HaHa-B0t/clawd-pet
```

Answer `y` to add the marketplace, pick a scope (user scope puts him in every project), then restart the Claude app. He draws in the desktop app's Code tab and in the terminal, on Claude Code 2.1.331 or later.

## Develop

`claude plugin validate .` and `claude plugin test .` from this folder. The sprite and animation are in `hooks/clawd.ts`, the hooks in `hooks/register.tsx`, the tips in `hooks/tips.ts`.

## If Clawd doesn't move

- **Windows "Animation effects" is off** (Settings → Accessibility → Visual effects). Apps read that as a request for less motion, so Clawd dozes and says so. Turn Animation effects on, or type `/clawd motion on` to keep him moving anyway (remembered across sessions; `/clawd motion auto` undoes it). On a Mac the same comes from "Reduce motion" in Accessibility → Display.
- **The Claude window isn't focused.** He rests while you're in another app and carries on when you come back.
- **You just installed or updated him.** Restart the Claude app.

export type PetMode = 'on' | 'off' | 'nap'

/** What the theme behind the chat looks like, as Clawd reads it. */
export type Weather =
  | 'snow'
  | 'rain'
  | 'night'
  | 'aurora'
  | 'water'
  | 'sand'
  | 'ember'
  | 'garden'
  | 'cloud'
  | 'dawn'
  | 'dusk'
  | 'code'
  | 'none'

/** One letter borrowed from the prompt; `n` counts fresh letters. */
export type Letter = { ch: string; n: number }
/** The weather now; `n` counts changes, so Clawd can react to a new one. */
export type WeatherNow = { w: Weather; n: number }
/** Something that happened (a prompt sent, a turn done, a command); `n` counts them. */
export type Ping = { kind: string; n: number }
/** A /clawd command; `at` is when it was sent (ms), so a yard that mounts later can tell a fresh one. */
export type Order = { kind: string; n: number; at: number }
/** A tip to share, already cut into bubble-sized lines; `n` counts tips handed out. */
export type Tip = { lines: string[]; n: number; kind?: 'tip' | 'idea' }
/** A Claude Code version Clawd hasn't announced yet ('' when there's none). */
export type News = { version: string; said: boolean }

declare module 'claude-code' {
  interface PluginState {
    'clawd-pet': {
      mode: PetMode
      letter: Shaped<Letter>
      name: string
      weather: Shaped<WeatherNow>
      event: Shaped<Ping>
      cmd: Shaped<Order>
      /** Whether Clawd said his greeting this session (the yard remounts after every prompt). */
      greeted: boolean
      tip: Shaped<Tip>
      news: Shaped<News>
      /** Counts the times he noticed he's in a different session than last time. */
      visit: number
      /** /clawd motion on: move even when the system asks for less motion. */
      motion: boolean
    }
  }
}

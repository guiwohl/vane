import { EDGE, CLAUDE, GLYPH, COLORS, lookOf } from './look'
import { mix, seg, took, widthOf } from './row'
import type { Ink, Live } from './row'

type Motion = 'breathe' | 'spin' | 'flash'

export const sign = (key: string, glyph: string, color: Ink, motion: Motion = 'breathe'): Live => ({
  live: 'sign',
  key: `sign-${key}`,
  width: 1,
  props: { glyph: motion === 'spin' ? GLYPH.spinner : glyph, color, motion, look: lookOf() },
  still: [seg(glyph, color)],
})

export const clock = (key: string, since: number, now: number, width: number, color: Ink): Live => ({
  live: 'clock',
  key: `clock-${key}`,
  width,
  props: { since, now, width, color, look: lookOf() },
  still: [seg(took(now - since).padStart(width), color)],
})

/** The way round a frame: `width` cells along the top and the bottom, `rows` between them, each as long as two cells. */
export type Ring = { width: number; rows: number }

export type Edge = 'top' | 'right' | 'bottom' | 'left'

export const roundOf = (ring: Ring) => 2 * ring.width + 4 * ring.rows

export const placeOf = (edge: Edge, cell: number, ring: Ring): { at: number; step: number } => {
  switch (edge) {
    case 'top':
      return { at: cell, step: 1 }
    case 'right':
      return { at: ring.width + 2 * cell, step: 2 }
    case 'bottom':
      return { at: 2 * ring.width + 2 * ring.rows - 1 - cell, step: -1 }
    case 'left':
      return { at: roundOf(ring) - 2 - 2 * cell, step: -2 }
  }
}

/**
 * Each light goes round at its own speed, in cells a second, and breathes at its own pace, in seconds. All are Claude's own
 * hue towards white: a yellow or pink light on the frame read as a warning or an error.
 */
const lights = () => [
  { color: mix(CLAUDE, COLORS.glint, 0.45), speed: 8, length: 26, breath: 4.3, start: 0 },
  { color: mix(CLAUDE, COLORS.glint, 0.2), speed: -6, length: 30, breath: 5.3, start: 0.35 },
  { color: COLORS.glint, speed: 5, length: 22, breath: 3.7, start: 0.7 },
]

const LIGHT_SPACING = 130

/** The light on the frame at a place: how bright it is, 0 to 1, and its colour. A light is 0 at both ends and brightest in its middle;
 * where two meet their colours blend and the brighter one counts. */
export const lightAt = (at: number, seconds: number, round: number): { level: number; color: Ink } => {
  let level = 0
  let weight = 0
  let color: Ink = COLORS.glint
  for (const light of lights()) {
    const gap = round / Math.max(1, Math.round(round / LIGHT_SPACING))
    const behind = (((at - light.speed * seconds - light.start * gap) % gap) + gap) % gap
    const phase = behind / Math.min(light.length, gap)
    if (phase >= 1) continue
    const peak = 0.9 + 0.1 * Math.sin((seconds / light.breath + light.start) * 2 * Math.PI)
    const brightness = peak * Math.sin(Math.PI * phase) ** 2
    weight += brightness
    if (weight > 0) color = mix(color, light.color, brightness / weight)
    level = Math.max(level, brightness)
  }
  return { level, color }
}

export type Corner = '' | 'first' | 'last'

const CORNERS: Record<string, string> = { 'top first': '╭', 'top last': '╮', 'bottom first': '╰', 'bottom last': '╯' }

export const lineOf = (edge: Edge, corner: Corner = '', isJoint = false) => {
  const turned = CORNERS[`${edge} ${corner}`]
  if (turned) return turned
  if (edge === 'top' || edge === 'bottom') return '─'
  if (!isJoint) return '│'
  return edge === 'left' ? '├' : '┤'
}

type WaveOptions = { words?: string; corner?: Corner; joints?: number[] }

export const waveOf = (
  edge: Edge,
  start: number,
  length: number,
  ring: Ring,
  own: Ink,
  { words = '', corner = '', joints = [] }: WaveOptions = {},
): Live => {
  // On white the frame darkens when Claude works, as it brightens on black: it never fades below the resting edge.
  const calm = lookOf().palette === 'light' ? mix(EDGE, CLAUDE, 0.3) : mix(CLAUDE, EDGE, 0.72)
  return {
    live: 'wave',
    key: `wave-${edge}-${start}`,
    width: edge === 'top' || edge === 'bottom' ? length : 1,
    props: { edge, length, ...placeOf(edge, start, ring), round: roundOf(ring), calm, own, lead: words, corner, joints, look: lookOf() },
    still: [seg(words, own, true), seg('─'.repeat(Math.max(0, length - widthOf(words))), EDGE)],
  }
}


import type { OutsideRun, Snap } from './types'
import { redact } from './core'
import { TEXT, LABEL, QUIET, COMPUTER, ICON, COLORS } from './look'
import { barOf, load, pairOf } from './bars'
import { chart, cpuMore, gpuMore, gpuNotes, heatOf } from './charts'
import type { Grid } from './grid'
import {
  cut,
  DETAILS_WIDTH,
  dotted,
  moreOf,
  fact,
  lead,
  lengthOf,
  padLeft,
  padTo,
  present,
  RED_FROM,
  rowsOrNull,
  seg,
  shade,
  size,
} from './row'
import type { Columns, Item, Row } from './row'
import { tr } from './text'

type Pair = [number, number]
type Disk = Snap['disks'][number]

const GPU_TEMP_WIDTH = 4
/** Video memory and disks have rows of their own only when they run short; until then they are in the details. */
const VRAM_ROW_FROM = 75
const DISK_ROW_FROM = 85

export const isTight = (snap: Snap) => snap.commit !== null && snap.commit[0] / snap.commit[1] >= RED_FROM / 100

export const programs = (snap: Snap): Row[] => {
  const all = snap.commit?.[0] ?? 0
  const words = tr().machine
  const barFor = (name: string, share: number) => barOf(`top-${name}`, share, 8, shade(share, COMPUTER))
  return snap.top.map(program => [
    seg(padTo(cut(program.name, 13), 14), LABEL),
    ...(all > 0 ? [barFor(program.name, (program.bytes / all) * 100), seg(' ')] : []),
    seg(padLeft(words.gigabytes(size(program.bytes)), 7)),
    ...(program.count > 1 ? [seg(`  ${words.processes(program.count)}`, QUIET)] : []),
  ])
}

const usedPercent = (disk: Disk) => 100 - (100 * disk.free) / disk.total

const freeFact = (pair: Pair | null | undefined) => fact(tr().machine.free, tr().machine.gigabytes(pair ? size(pair[1] - pair[0]) : '0'))

const usedFact = (name: string, pair: Pair | null | undefined): Row[] =>
  pair ? [fact(name, `${size(pair[0])} / ${tr().machine.gigabytes(size(pair[1]))}`)] : []

const pctOf = (pair: Pair | null | undefined) => (pair ? (pair[0] / pair[1]) * 100 : 0)

const diskRows = (disks: Disk[]): Row[] => {
  const words = tr().machine
  return disks.map((disk): Row => [
    seg(`${words.disk(disk.letter)}  `, LABEL),
    barOf(`disk-${disk.letter}`, usedPercent(disk), 8, shade(usedPercent(disk), COMPUTER)),
    seg(`  ${words.diskFree(size(disk.free), size(disk.total))}`, shade(usedPercent(disk), TEXT, RED_FROM)),
  ])
}

/** `key` names the row the same in every language. */
const pairItem = (key: string, name: string, icon: 'ram' | 'vram', pair: Pair | null | undefined, more: (Row | string)[], grid: Grid): Item | null => {
  if (!pair) return null
  const gauge = load({ key, name, icon, pct: (pair[0] / pair[1]) * 100, details: pairOf(size(pair[0]), tr().machine.gigabytes(size(pair[1]))) }, grid)
  return { key, ...gauge, more: moreOf(gauge.row, grid.half, more) }
}

const disksItem = (disks: Disk[], width: number): Item | null => {
  if (disks.length === 0) return null
  const isLow = disks.some(disk => usedPercent(disk) >= RED_FROM)
  const words = tr().machine
  const rowOf = (isLong: boolean): Row => {
    const gap = isLong ? '  ' : ' '
    return [
      ...lead(ICON.disk, words.free, isLow ? COLORS.bad : COMPUTER),
      ...disks.flatMap((disk, index) => [
        seg(`${index ? gap : ''}${disk.letter} `, QUIET),
        seg(size(disk.free), shade(usedPercent(disk), TEXT, RED_FROM)),
        ...(isLong ? [seg(` ${words.gb}`, QUIET)] : []),
      ]),
      ...(isLong ? [] : [seg(` ${words.gb}`, QUIET)]),
    ]
  }
  return {
    key: 'disks',
    row: lengthOf(rowOf(true)) <= width ? rowOf(true) : rowOf(false),
    more: () => diskRows(disks),
    face: {
      kind: 'disks',
      name: words.free,
      disks: disks.map(disk => ({ letter: disk.letter, free: words.gigabytes(size(disk.free)), ink: shade(usedPercent(disk), TEXT, RED_FROM) })),
    },
  }
}

const processorItems = (snap: Snap, grid: Grid): (Item | null)[] => {
  const { trend, gpu } = snap
  const cpu: Item | null =
    snap.cpu === null
      ? null
      : {
          key: 'CPU',
          ...load({ key: 'CPU', name: 'CPU', icon: 'cpu', pct: snap.cpu, details: trend ? chart(trend.cpu, trend.n, DETAILS_WIDTH) : [], words: [] }, grid),
          more: rowsOrNull(cpuMore(snap)),
        }
  if (!gpu) return [cpu, null]
  const temperature = seg(`${gpu.temp}°`.padEnd(GPU_TEMP_WIDTH), heatOf(gpu.temp))
  const gpuChart = trend ? chart(trend.gpu, trend.n, DETAILS_WIDTH - GPU_TEMP_WIDTH) : []
  return [
    cpu,
    {
      key: 'GPU',
      ...load({ key: 'GPU', name: 'GPU', icon: 'gpu', pct: gpu.pct, details: [temperature, ...gpuChart], words: dotted(gpuNotes(gpu), Infinity) }, grid),
      more: rowsOrNull(gpuMore(snap, { temp: grid.hasDetails, power: false })),
    },
  ]
}

/**
 * RAM, CPU and GPU, and video memory or disks once they run short. The rest of memory (what is committed, video memory,
 * disks, the programs that hold the most) is in the details of RAM: one row says how memory stands, a press says why.
 * `hasCharts`: the loads have charts below that say all their rows would.
 */
export const machineRows = (snap: Snap, grid: Grid, hasCharts = false): Columns => {
  const vramPair = snap.gpu?.vram
  const isVramShort = pctOf(vramPair) >= VRAM_ROW_FROM
  const isDiskShort = snap.disks.some(disk => usedPercent(disk) >= DISK_ROW_FROM)
  const ramMore = [
    freeFact(snap.ram),
    ...usedFact(tr().machine.commit, snap.commit),
    ...(isVramShort ? [] : usedFact('VRAM', vramPair)),
    ...(isDiskShort ? [] : diskRows(snap.disks)),
    ...programs(snap),
  ]
  const ram = pairItem('RAM', 'RAM', 'ram', snap.ram, ramMore, grid)
  const vram = isVramShort ? pairItem('VRAM', 'VRAM', 'vram', vramPair, [freeFact(vramPair)], grid) : null
  const disks = isDiskShort ? disksItem(snap.disks, grid.half) : null
  if (hasCharts) return { left: present([ram]), right: present([vram, disks]) }
  return { left: present([ram, disks]), right: present([...processorItems(snap, grid), vram]) }
}

/** `key` names the reading the same in every language. */
type Reading = { key: string; name: string; icon: string; pct: number }

const readingsOf = (snap: Snap): Reading[] => {
  const all: [string, string, string, number | null][] = [
    // Committed memory says something RAM does not only when it runs short.
    ['Commit', tr().machine.commit, ICON.commit, isTight(snap) && snap.commit ? (snap.commit[0] / snap.commit[1]) * 100 : null],
    ['RAM', 'RAM', ICON.ram, snap.ram && (snap.ram[0] / snap.ram[1]) * 100],
    ['CPU', 'CPU', ICON.cpu, snap.cpu],
    ['GPU', 'GPU', ICON.gpu, snap.gpu?.pct ?? null],
  ]
  return all.flatMap(([key, name, icon, pct]) => (pct === null ? [] : [{ key, name, icon, pct }]))
}

const LONGEST_LEAN_BAR = 10
const LEAST_LEAN_BAR = 3

export const machineItem = (snap: Snap, room: number): Item => {
  const readings = readingsOf(snap)
  const partsOf = (barWidth: number, hasNames: boolean): Row[] =>
    readings.map(({ key, name, icon, pct }) => [
      seg(`${icon} `, shade(pct, COMPUTER)),
      ...(hasNames ? [seg(`${name} `, LABEL)] : []),
      ...(barWidth > 0 ? [barOf(`lean-${key}`, pct, barWidth, shade(pct, COMPUTER)), seg(' ')] : []),
      seg(`${Math.round(pct)}%`, shade(pct, TEXT), true),
    ])
  const joined = (parts: Row[], gap: number): Row => parts.flatMap((part, index) => (index > 0 ? [seg(' '.repeat(gap)), ...part] : part))
  const options = [true, false].flatMap(hasNames =>
    [3, 2, 1].map(gap => {
      const withoutBars = lengthOf(joined(partsOf(0, hasNames), gap))
      const barWidth = Math.min(LONGEST_LEAN_BAR, Math.floor((room - withoutBars) / Math.max(1, readings.length)) - 1)
      return joined(partsOf(barWidth >= LEAST_LEAN_BAR ? barWidth : 0, hasNames), gap)
    }),
  )
  const row = options.find(option => lengthOf(option) <= room) ?? joined(partsOf(0, false), 1)
  return { key: 'computer', row, more: rowsOrNull(programs(snap)) }
}

/** What another agent was asked, ran and answered is free text: a credential in it goes no further than here. */
const masked = (run: OutsideRun): OutsideRun => ({
  ...run,
  title: redact(run.title),
  answer: redact(run.answer),
  tools: run.tools.map(tool => ({ ...tool, text: redact(tool.text) })),
})

export const parseSnap = (text: string): Snap | null => {
  try {
    const snap = JSON.parse(text) as Snap
    if (!Array.isArray(snap.disks) || !Array.isArray(snap.top)) return null
    const { codex } = snap
    return {
      ...snap,
      codex: codex && { ...codex, runs: codex.runs.map(masked) },
    }
  } catch {
    return null
  }
}

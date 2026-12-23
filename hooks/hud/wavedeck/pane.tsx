import type { EngineInterface } from 'claude-code'

import type { Codex } from './types'

import { cardsPane } from './cards/pane'
import { agentsShown, jobOfCard, jobsOfRuns, runsInUse, tableOf, workOf } from './agents'
import { alertItems } from './alerts'
import { chartRows } from './charts'
import { inputTotal } from './core'
import { sessionStart } from './deck'
import { TITLE } from './drawing'
import type { Built, Drawing, Elements, Env, Head, Panel, Render } from './drawing'
import { bareHeading, bottomOf, crest, drawn, drawnBare, headRoom, heading, inside, line } from './frame'
import { gridOf, planOf } from './grid'
import { limitElsewhere } from './ledger'
import { lastLogRows } from './log'
import { CLAUDE, ICON, iconsFor, QUIET, setLook } from './look'
import { machineRows } from './machine'
import { isLoose, pieces } from './pieces'
import { columns, hasTable, isRunningJob, jobRows, rowOf, sectionsOf } from './sections'
import type { Name, Section } from './sections'
import { contextItem, gitItem, limitItems, working } from './session'
import { LEAD_WIDTH, present, seg } from './row'
import type { Item } from './row'
import { getDotnet, getOpen, getPalette, getSnap, readDeck } from './store'
import { tr } from './text'
import { drawnElements, isLabelOnly } from './webview'

export type { Env } from './drawing'

export const PANE = 'wavedeck'

/** From this width two panels stand side by side: a wider one would only stretch its gaps. */
const WIDE = 125

const ALL_SECTIONS: Name[] = ['deck', 'agents', 'codex', 'tests', 'computer', 'log']

/** The width asked for at first; the one the person drags the pane to is kept instead. */
const COLUMNS = 66
const MOST_INLINE_ROWS = 7
const MOST_LOG_LINES = 9
const CHART_HEIGHT = 6
const LEAST_CHART_HEIGHT = 3

/** Columns apply when docked beside the transcript, rows when seated inline above the prompt. */
export function openPane($: EngineInterface) {
  return $.ui.open({ id: PANE, title: TITLE, columns: COLUMNS, rows: 8 })
}

const panelOf = (drawing: Drawing, width: number, padding: number, innerWidth: number, isBare: boolean): Panel => ({
  drawing,
  width,
  padding,
  innerWidth,
  grid: gridOf(innerWidth),
  table: tableOf(drawing.allJobs, drawing.now, innerWidth, hasTable({ innerWidth, drawing })),
  alerts: alertItems(drawing.deck, drawing.read, drawing.alertRuns, drawing.now, innerWidth),
  isBare,
  headings: new Map(),
  mostDetails: Infinity,
  hasOpenRow: false,
})

const framedPanel = (drawing: Drawing, width: number) => {
  const padding = width >= 60 && gridOf(width - 6).isTwo === gridOf(width - 4).isTwo ? 2 : 1
  return panelOf(drawing, width, padding, width - 2 - 2 * padding, false)
}

const barePanel = (drawing: Drawing, width: number) => panelOf(drawing, width, 0, width, true)

const built = (panel: Panel, body: unknown[], first: Head | null): Built => ({
  body,
  crest: (ring, offset) => (first ? crest(panel, first, ring, offset) : null),
  bottomOf: (ring, offset) => bottomOf(panel, ring, offset),
  inside: content => inside(panel, content),
  headings: panel.headings,
  width: panel.width,
})

/**
 * Above the prompt every row is spent on what a glance needs, most urgent first: what needs the person,
 * the context and the 5-hour limit side by side, the week (or a gateway's spend) beside git, a high limit of another tool, then the work
 * that runs. The computer speaks here only through an alert. More running work than fits is counted, not cut.
 */
const inlinePanel = (panel: Panel): Built => {
  const { drawing } = panel
  const { Box } = drawing.elements
  const { deck, snap, now } = drawing
  const context = contextItem(deck, panel.grid, snap?.trend)
  const limits = limitItems(deck, panel.grid, now)
  const git = snap?.place ? gitItem(snap.place, panel.grid.half - LEAD_WIDTH) : null
  const week = limits.sevenDays ?? limits.spend
  const gauges = panel.grid.isTwo
    ? columns(panel, { left: present([context, week]), right: present([limits.fiveHours, git]) })
    : present([context, limits.fiveHours, week, git]).flatMap(item => rowOf(panel, item))
  const elsewhere = limitElsewhere(drawing, panel.grid, panel.innerWidth).flatMap(item => rowOf(panel, item))
  const alerts = panel.alerts.slice(0, 2).flatMap(item => rowOf(panel, item))
  const room = Math.max(0, MOST_INLINE_ROWS - alerts.length - gauges.length - elsewhere.length)
  const jobs = drawing.allJobs.filter(isRunningJob)
  const shownJobs = jobs.length > room ? jobs.slice(0, Math.max(0, room - 1)) : jobs
  const hidden = jobs.length - shownJobs.length
  const more = hidden > 0 && room > 0 ? [inside(panel, pieces(drawing, [seg(tr().commands.moreRunning(hidden), QUIET)]))] : []
  const rows = [...alerts, ...gauges, ...elsewhere, ...shownJobs.flatMap(job => jobRows(panel, job)), ...more].slice(0, MOST_INLINE_ROWS)
  const top: Head = { title: TITLE, icon: ICON.wavedeck, color: CLAUDE, right: working(drawing.deck, drawing.now, headRoom(panel, TITLE)) }
  return { ...built(panel, [<Box width={panel.width}>{bareHeading(panel, top)}</Box>, ...rows], top), bottomOf: () => null }
}

const chartsOf = (panel: Panel, sections: Section[], plan: ReturnType<typeof planOf>) => {
  const { drawing } = panel
  const stack = panel.grid.isTwo ? 1 : 2
  const isRoomy = sections.some((section, index) => section.name === 'computer' && !plan.isLean[index])
  const height = isRoomy ? Math.min(CHART_HEIGHT, Math.floor(plan.spare / stack)) : 0
  // Beside another panel the charts fill the shorter one; in one panel they are the loudest thing there, and the calmest news.
  if (drawing.width < WIDE || !drawing.snap || height < LEAST_CHART_HEIGHT) return []
  return columns(panel, chartRows(drawing.snap, panel.grid, height, isLabelOnly(drawing)))
}

type Extras = { charts: unknown[]; entries: Item[]; logLines: number }

const rowsShown = (panel: Panel, section: Section, isLean: boolean, { charts, entries, logLines }: Extras): unknown[] => {
  const { snap } = panel.drawing
  if (isLean) return section.lean
  if (snap && charts.length > 0 && section.name === 'computer') {
    return [...columns(panel, machineRows(snap, panel.grid, true)), ...charts]
  }
  if (section.name === 'log') return lastLogRows(entries, logLines).flatMap(item => rowOf(panel, item))
  return section.full
}

/** The frame is always closed: its bottom line has the last row, whatever the rows above need. */
const closeBody = (panel: Panel, body: unknown[]) => {
  if (body.splice(Math.max(1, panel.drawing.room - 1)).length > 0 && body.length > 0) {
    body[body.length - 1] = line(panel, [seg(`… ${tr().commands.tooLow}`, QUIET)])
  }
}

const fullPanel = (panel: Panel, names: Name[], matchHeight: number): Built => {
  const { drawing } = panel
  const { Text } = drawing.elements
  const { sections, entries } = sectionsOf(panel, names)
  const plan = planOf(
    sections.map(({ full, lean, rank, gap, isLive }) => ({ full: full.length, lean: lean.length, rank, gap, isLive })),
    drawing.room,
  )
  const used = drawing.room - plan.spare
  const charts = chartsOf(panel, sections, plan)
  const spare = Math.max(0, plan.spare - charts.length)
  const logLines = 3 + Math.min(spare, matchHeight > 0 ? Math.max(0, matchHeight - used) : MOST_LOG_LINES)
  const blank = () => inside(panel, <Text> </Text>)
  // Where each section has a box of its own, the boxes stand apart by themselves.
  const hasAir = plan.hasAir && !isLabelOnly(drawing)
  const body: unknown[] = []
  let top: Head | null = null
  sections.forEach((section, index) => {
    if (plan.isHidden[index]) return
    const isHeadOnly = plan.isHeadOnly[index] ?? false
    const rows = isHeadOnly ? [] : rowsShown(panel, section, plan.isLean[index] ?? false, { charts, entries, logLines })
    if (rows.length === 0 && !isHeadOnly) return
    if (body.length > 0 && hasAir) body.push(blank())
    top ??= section
    const hasGap = section.gap && plan.hasAir && rows.length > section.gap
    const spaced = hasGap ? [...rows.slice(0, section.gap), blank(), ...rows.slice(section.gap)] : rows
    body.push(heading(panel, section, body.length === 0), ...spaced)
  })
  closeBody(panel, body)
  return built(panel, body, top)
}

async function drawingOf($: EngineInterface, render: Render, surfaceElements: Elements, env: Env): Promise<Drawing> {
  const elements = drawnElements(render.surface, surfaceElements)
  const [deck, read, open, dotnet, now] = await Promise.all([
    readDeck($), getSnap($), getOpen($), getDotnet($), $.clock.now(),
  ])
  const { shown, hidden } = agentsShown(deck.agents)
  const jobs = shown.map(card => jobOfCard(card, inputTotal(deck.main.input)))
  // A tool keeps its limits on the pane while it does nothing; only its old runs go.
  const withRunsInUse = (tool: Codex | null): Codex | null => {
    const runs = runsInUse(tool?.runs ?? [], now)
    return tool && (runs.length > 0 || tool.limits.length > 0) ? { ...tool, runs } : null
  }
  const snap = read && { ...read, codex: withRunsInUse(read.codex) }
  const codexJobs = jobsOfRuns(snap?.codex?.runs ?? [], 'Codex')
  const keptDotnet = dotnet && dotnet.at >= sessionStart(deck) ? dotnet : null
  return {
    render,
    elements,
    env,
    deck,
    snap,
    read,
    now,
    hidden,
    unfolded: open.row,
    width: Math.max(24, render.props.bodyColumns),
    room: render.props.scroll?.bodyRows ?? 40,
    // While Claude waits on the person the turn runs on, but the light rests: the yellow heading speaks. The cards draw it as
    // a picture, which needs no moving part.
    isWave: deck.main.isRunning && !deck.main.waiting && !env.isStill && (render.surface === 'desktop' || !isLoose({ render, elements, env }, 'wave.tsx')),
    jobs,
    codexJobs,
    allJobs: workOf([...jobs, ...codexJobs]),
    runs: dotnet ? [dotnet] : [],
    alertRuns: keptDotnet ? [keptDotnet] : [],
    keys: new Map(),
  }
}

export async function paint($: EngineInterface, render: Render, elements: Elements, env: Env) {
  const { Box, Text } = elements
  const [drawing, palette] = await Promise.all([drawingOf($, render, elements, env), getPalette($)])
  // After the last await: from here the drawing is built at once, so another surface drawing meanwhile cannot change the set.
  setLook({ icons: iconsFor(render.surface, 'nerd', drawing.read?.hasIcons), palette })
  if (render.surface === 'desktop') return cardsPane(drawing)
  const { width } = drawing
  if (render.props.placement === 'inline') return drawnBare(drawing, inlinePanel(barePanel(drawing, width)))
  if (width < WIDE) return drawn(drawing, fullPanel(framedPanel(drawing, width), ALL_SECTIONS, 0))
  const side = Math.floor((width - 1) / 2)
  const left = fullPanel(framedPanel(drawing, side), ['deck', 'tests', 'computer'], 0)
  const right = fullPanel(framedPanel(drawing, width - 1 - side), ['agents', 'codex', 'log'], left.body.length + 1)
  const height = Math.max(left.body.length, right.body.length)
  return (
    <Box width={width} mono>
      {drawn(drawing, left, height, 0, width)}
      <Text> </Text>
      {drawn(drawing, right, height, side + 1, width)}
    </Box>
  )
}

import { atom, read } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import { homeFolder } from '../../shared/paths'
import type { Look } from './look'

const CUSTOM = 'custom:'

const theme = atom({ plugin: 'vane', key: 'theme' } as const, 'dark')

/** A theme of the person's own says in its file which built-in one it starts from. */
async function baseOf($: EngineInterface, name: string): Promise<string> {
  const [config, home, profile] = await Promise.all([$.env.get('CLAUDE_CONFIG_DIR'), $.env.get('HOME'), $.env.get('USERPROFILE')])
  const text = await $.fs.read(`${config || `${homeFolder(home, profile)}/.claude`}/themes/${name}.json`).catch(() => null)
  if (typeof text !== 'string') return ''
  try {
    return String((JSON.parse(text) as { base?: unknown }).base ?? '')
  } catch {
    return ''
  }
}

/** The palette that reads on the theme Claude Code draws in now. */
export async function paletteNow($: EngineInterface): Promise<Look['palette']> {
  const name = await read($, theme)
  const base = name.startsWith(CUSTOM) ? await baseOf($, name.slice(CUSTOM.length)) : name
  return base.startsWith('light') ? 'light' : 'dark'
}

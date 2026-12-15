/**
 * SPDX-License-Identifier: MIT
 *
 * Adapted from the DeepSeek Harness note-gate scripts at the pinned
 * `dsh-v0.2.3-alpha.3` (`841f76d3c51966375ebed9b25512ebce4ac02079`); the skill-root
 * THIRD_PARTY_NOTICES names the upstream paths and the relation.
 */
// Agent Note grammar: the header and skeleton every note carries, the alternatives rule, the
// companion suffixes that identify one unit's Markdown sides, and the date grammar.

import { readFileSync } from 'node:fs'
import { DATE, type Lifecycle } from './constants.ts'
import { display, errorCode, type Violation } from './guards.ts'

const STATUS: Record<Lifecycle, RegExp> = {
  proposed: /^Status: proposed$/,
  implemented: /^Status: implemented$/,
  rejected: /^Status: rejected — .+$/,
}

const REQUIRED: Record<Lifecycle, readonly string[]> = {
  proposed: ['## Proposal', '## Acceptance criteria', '## Risks'],
  implemented: ['## Decision', '## Consequences'],
  rejected: ['## Proposal'],
}

const BANNED_IMPLEMENTED = /^## (?:Proposal\b|Plan\b|Migration plan\b|Acceptance criteria\b)/i
const GRANDFATHER = '<!-- agent-note-format: alternatives-not-recorded (pre-format Agent Note) -->'

/** The declared suffix a filename ends with, preferring the longest and then the smallest. */
export function companionSuffixOf(name: string, companions: readonly string[]): string | undefined {
  const ordered = [...companions].sort((a, b) => b.length - a.length || a.localeCompare(b))
  return ordered.find((suffix) => name.endsWith(suffix))
}

export function validDate(value: string): boolean {
  const match = DATE.exec(value)
  if (match === null) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (month < 1 || month > 12 || day < 1) return false
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  return day <= (days[month - 1] as number)
}

interface Fence {
  char: '`' | '~'
  length: number
}

interface Section {
  heading: string
  body: string[]
}

interface ScannedNote {
  prose: string[]
  sections: Section[]
}

const FENCE_OPEN = /^ {0,3}(`{3,}|~{3,})(.*)$/
const FENCE_CLOSE = /^ {0,3}(`+|~+)\s*$/

function openingFence(line: string): Fence | undefined {
  const match = FENCE_OPEN.exec(line)
  if (match === null) return undefined
  const run = match[1] as string
  const info = match[2] as string
  const char = run[0] as '`' | '~'
  if (char === '`' && info.includes('`')) return undefined
  return { char, length: run.length }
}

function closingFence(line: string, fence: Fence): boolean {
  const match = FENCE_CLOSE.exec(line)
  if (match === null) return false
  const run = match[1] as string
  return run[0] === fence.char && run.length >= fence.length
}

function scanNote(lines: readonly string[]): ScannedNote {
  const prose: string[] = []
  const sections: Section[] = []
  let fence: Fence | undefined
  let section: Section | undefined
  for (const line of lines) {
    if (fence !== undefined) {
      if (closingFence(line, fence)) fence = undefined
      section?.body.push(line)
      continue
    }
    const opened = openingFence(line)
    if (opened !== undefined) {
      fence = opened
      section?.body.push(line)
      continue
    }
    prose.push(line)
    if (line.startsWith('## ')) {
      section = { heading: line.trimEnd(), body: [] }
      sections.push(section)
    } else {
      section?.body.push(line)
    }
  }
  return { prose, sections }
}

/** The lines outside fenced code blocks, where headings and metadata are read from. */
export function proseLines(lines: readonly string[]): string[] {
  return scanNote(lines).prose
}

function readLines(path: string): string[] {
  return readFileSync(path, 'utf8').split('\n')
}

/** The header, required sections, proposal-era headings and alternatives rule for one note. */
export function formatErrors(
  projectRoot: string,
  file: string,
  lifecycle: Lifecycle,
  noteDate: string,
  formatAdopted: string | undefined,
): Violation[] {
  const errors: Violation[] = []
  const fail = (message: string): void => {
    errors.push(`format: ${display(projectRoot, file)} — ${message}`)
  }
  let lines: string[]
  try {
    lines = readLines(file)
  } catch (error) {
    fail('unreadable note (' + errorCode(error, 'read error') + ')')
    return errors
  }
  const scan = scanNote(lines)
  const prose = scan.prose
  if (!/^# Agent Note: \S/.test(lines[0] ?? '')) fail('line 1 must be `# Agent Note: <title>`')
  if (lines[1] !== '') fail('line 2 must be blank')
  const status = STATUS[lifecycle]
  if (!status.test(lines[2] ?? '')) {
    fail(`line 3 must match the ${lifecycle} status grammar (${String(status)})`)
  }
  if (lines[3] !== '') fail('line 4 must be blank')
  const statusLines = prose.filter((line) => line.startsWith('Status:') && line !== lines[2])
  if (statusLines.length > 0 || prose.filter((line) => line === lines[2]).length > 1) {
    fail('the line-3 `Status:` line must be the only one in the file')
  }
  const h2s = scan.sections.map((section) => section.heading)
  if (h2s[0] !== '## Problem')
    fail(`the first section must be \`## Problem\` (got ${JSON.stringify(h2s[0] ?? '<none>')})`)
  for (const required of REQUIRED[lifecycle]) {
    if (!h2s.includes(required)) fail(`missing the required \`${required}\` section`)
  }
  for (const required of ['## Problem', ...REQUIRED[lifecycle], '## Alternatives considered']) {
    const occurrences = scan.sections.filter((section) => section.heading === required)
    if (occurrences.length === 0) continue
    if (occurrences.some((section) => section.body.some((line) => line.trim() !== ''))) continue
    fail(`the required \`${required}\` section is empty`)
  }
  if (lifecycle === 'implemented') {
    for (const h2 of h2s.filter((heading) => BANNED_IMPLEMENTED.test(heading))) {
      fail(`\`${h2}\` is a proposal-era heading; an implemented note states what is`)
    }
  }
  const hasSection = h2s.includes('## Alternatives considered')
  const hasGrandfather = prose.includes(GRANDFATHER)
  if (hasSection && hasGrandfather)
    fail('carries both `## Alternatives considered` and the pre-format comment — drop the comment')
  if (!hasSection && !hasGrandfather)
    fail('missing `## Alternatives considered` (each genuine alternative and why it lost)')
  if (hasGrandfather) {
    if (formatAdopted === undefined) {
      fail('the pre-format alternatives comment requires --format-adopted <yyyy-mm-dd>')
    } else if (noteDate >= formatAdopted) {
      fail(`the pre-format alternatives comment is only valid for notes dated before ${formatAdopted}`)
    }
  }
  return errors
}

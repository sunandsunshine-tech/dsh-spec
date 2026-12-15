#!/usr/bin/env node
// Source for scripts/verify-skill-spec.mjs — the mechanical half of Agent Skills conformance.
//
// dependencies   yaml (bundled); node: builtins only
// runtime        Node.js 24.11+ on the 24 line or 26+
// input          a skill directory; default is this script's parent's parent
// output         one line per check on stdout, or a JSON summary with --json
// exit           0 every check passed · 1 a check failed · 2 usage error
// specification  https://agentskills.io/specification
//
// The numeric limits are CLI options. Description and compatibility limits are hard
// compliance gates. The SKILL.md 500-line and estimated-body 5,000-token engineering
// reference is reported without failing; callers pass --max-lines or --max-tokens when they
// want a strict ceiling.
// Trigger quality and script design are judgement, not counting; they stay out of
// this script and live in the Agent Skills guides the skill names.

import { existsSync, readFileSync, readdirSync, realpathSync, statSync, type Dirent } from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import MarkdownIt from 'markdown-it'
import { parseFragment } from 'parse5'
import { parseDocument } from 'yaml'

const USAGE = `usage: verify-skill-spec.mjs [<skill-dir>] [options] [-h|--help]

Check a skill directory against the Agent Skills specification. With no directory,
check the one this script is installed in. Line output starts with the checked root;
--json reports the checked directory as root.

Frontmatter keys are a closed set: name, description, license, compatibility, metadata and
allowed-tools; any other top-level key fails. allowed-tools is a space-separated string without
commas. Description length is counted in UTF-16 code units; the tool default is 1,024, while the
repository corpus gate passes the DSH catalog limit of 500 UTF-16 code units. Non-BMP text gets
a repository policy hint, because BMP-only is the repository's forging policy (forging.md), not a
DSH runtime restriction. The SKILL.md 500-line and estimated-body 5,000-token engineering
reference is reported without failing; complex skills may exceed it when completeness and
consistency require that.

  <skill-dir>                 the skill to check; default is this script's parent's parent
  --json                      print a JSON summary ({ root, results }) instead of lines
  --name-max <n>              maximum name length (default 64)
  --description-max <n>       maximum description length in UTF-16 code units (default 1024; repository corpus gate passes 500)
  --compatibility-max <n>     maximum compatibility length (default 500)
  --max-lines <n>             fail when SKILL.md reaches this line count (optional; engineering reference 500)
  --max-tokens <n>            fail when estimated body tokens reach this count (optional; engineering reference 5000)
  --cjk-tokens-per-char <n>   tokens per CJK character (default 1.1)
  --other-tokens-per-char <n> tokens per non-CJK character (default 0.303)
  --chars-per-token <n>       compatibility alias for --other-tokens-per-char (1/n)
  -h, --help                  print this and exit 0

examples:
  verify-skill-spec.mjs
  verify-skill-spec.mjs skills/my-skill
  verify-skill-spec.mjs skills/my-skill --json
  verify-skill-spec.mjs skills/my-skill --max-lines 500 --max-tokens 5000

exit: 0 every check passed · 1 a check failed · 2 usage error

With --json, the summary is printed after the checks; usage failures print an error to stderr.`

const REQUIRED = ['name', 'description']
const OPTIONAL = ['license', 'compatibility', 'metadata', 'allowed-tools']
const TRANSLATION_FILE = /(^|\/)[^/]+\.[A-Za-z]{2,3}(?:-[A-Za-z0-9]{1,8})*\.md$/

const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
// Both directory names are in use: the guides name `scripts/`, this repository's package writes `script/`.
// A mention may be skill-root-relative or carry the documented `<skill-dir>/` placeholder. The left
// boundary still keeps `proofscript/` from matching, and the captured path is skill-root-relative.
const SCRIPT = /(?:^|[^A-Za-z0-9._/-])(?:<skill-dir>\/)?((?:\.\/)?(?:scripts?)\/[A-Za-z0-9._/-]+\.[A-Za-z0-9]+)/g
const REFERENCE = /(?:^|[^A-Za-z0-9._/-])(?:<skill-dir>\/)?((?:\.\/)?references\/[A-Za-z0-9._/-]+\.md)/g
const SPEC_NAME_MAX = 64
const SPEC_DESCRIPTION_MAX = 1024
const SPEC_COMPATIBILITY_MAX = 500
const ENGINEERING_REFERENCE_LINES = 500
const ENGINEERING_REFERENCE_TOKENS = 5000
const markdown = new MarkdownIt({ html: true })

/** The numeric limits a run checks against. */
interface Limits {
  nameMax: number
  descriptionMax: number
  compatibilityMax: number
  maxLines?: number
  maxTokens?: number
  cjkTokensPerChar: number
  otherTokensPerChar: number
}

/** One check's outcome, in the order the checks ran. */
interface CheckResult {
  check: string
  ok: boolean
  detail: string
}

/** A skill's checks and how many of them failed. */
interface CheckOutcome {
  results: CheckResult[]
  failed: number
}

/** The command line, once parsed. */
interface Options {
  root: string
  json: boolean
  limits: Limits
}

/** A request the command line cannot honour; the caller reports it with exit 2. */
class UsageError extends Error {}

function usageError(message: string): never {
  throw new UsageError(message)
}

/** A numeric option value, rejected with the usage when it is not usable. */
function readNumber(name: string, raw: string | undefined, integer: boolean): number {
  const value = Number(raw)
  if (!raw || !Number.isFinite(value) || value <= 0) {
    usageError(`${name} needs a positive number, got ${raw ?? '(missing)'}`)
  }
  if (integer && !Number.isInteger(value)) {
    usageError(`${name} needs an integer, got ${raw}`)
  }
  return value
}

/**
 * Parse the command line. --help wins over every option error, as the usage promises;
 * a usage error throws, so the returned options are the whole run's input.
 */
function parseArgs(argv: string[]): Options | undefined {
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log(USAGE)
    return undefined
  }

  const limits: Limits = {
    nameMax: SPEC_NAME_MAX,
    descriptionMax: SPEC_DESCRIPTION_MAX,
    compatibilityMax: SPEC_COMPATIBILITY_MAX,
    cjkTokensPerChar: 1.1,
    otherTokensPerChar: 1 / 3.3,
  }
  const numericOptions = new Map<string, { key: keyof Limits; integer: boolean }>([
    ['--name-max', { key: 'nameMax', integer: true }],
    ['--description-max', { key: 'descriptionMax', integer: true }],
    ['--compatibility-max', { key: 'compatibilityMax', integer: true }],
    ['--max-lines', { key: 'maxLines', integer: true }],
    ['--max-tokens', { key: 'maxTokens', integer: true }],
    ['--cjk-tokens-per-char', { key: 'cjkTokensPerChar', integer: false }],
    ['--other-tokens-per-char', { key: 'otherTokensPerChar', integer: false }],
  ])
  let json = false
  const positionals: string[] = []

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--json') {
      json = true
      continue
    }
    if (arg.startsWith('--')) {
      const equals = arg.indexOf('=')
      const name = equals < 0 ? arg : arg.slice(0, equals)
      const inline = equals < 0 ? undefined : arg.slice(equals + 1)
      if (name === '--chars-per-token') {
        const raw = inline ?? argv[(index += 1)]
        const value = readNumber(name, raw, false)
        if (value <= 1 || value > 10) usageError(`${name} needs a number greater than 1 and at most 10, got ${raw}`)
        limits.otherTokensPerChar = 1 / value
        continue
      }
      const option = numericOptions.get(name)
      if (!option) usageError(`unknown option: ${name}`)
      const raw = inline ?? argv[(index += 1)]
      limits[option.key] = readNumber(name, raw, option.integer)
      continue
    }
    if (arg.startsWith('-')) usageError(`unknown option: ${arg}`)
    positionals.push(arg)
  }

  if (positionals.length > 1) {
    usageError(`expected one skill directory, got ${positionals.length}: ${positionals.join(', ')}`)
  }
  const root = positionals[0] ? resolve(positionals[0]) : resolve(dirname(fileURLToPath(import.meta.url)), '..')
  return { root, json, limits }
}

/** Check one skill directory, in the order the specification presents the checks. */
function checkSkill(root: string, limits: Limits): CheckOutcome {
  const results: CheckResult[] = []
  const record = (check: string, ok: boolean, detail: string): void => {
    results.push({ check, ok, detail })
  }

  const skillFile = join(root, 'SKILL.md')
  if (!existsSync(skillFile)) {
    record('SKILL.md', false, 'missing at the skill root')
  } else if (!statSync(skillFile).isFile()) {
    record('SKILL.md', false, 'not a regular file')
  } else {
    const raw = readFileSync(skillFile, 'utf8')
    const text = raw.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n')
    const lines = text.split('\n')
    const lineCount = text.endsWith('\n') ? lines.length - 1 : lines.length
    record('SKILL.md', true, `${lineCount} lines`)
    const close = lines[0] === '---' ? lines.indexOf('---', 1) : -1
    const bodyText = close >= 0 ? lines.slice(close + 1).join('\n') : text

    if (close < 0) {
      record('frontmatter', false, 'no --- block at the top')
    } else {
      const block = lines.slice(1, close).join('\n')
      const doc = parseDocument(block, { uniqueKeys: true })
      if (doc.errors.length > 0) {
        record('frontmatter', false, `YAML: ${doc.errors[0].message}`)
      } else {
        let data: unknown
        try {
          // One conversion serves both the field set and the metadata key types:
          // mapAsMap keeps a non-string key visible as a key instead of a stringified name.
          data = doc.toJS({ mapAsMap: true })
        } catch (error) {
          data = undefined
          record('frontmatter', false, `YAML: ${error instanceof Error ? error.message : String(error)}`)
        }
        if (data === undefined) {
          // The conversion failed; the error is recorded above.
        } else if (!(data instanceof Map)) {
          record('frontmatter', false, 'YAML must be a mapping')
        } else {
          const fields = Object.fromEntries(data) as Record<string, unknown>
          const keys = Object.keys(fields)
          const unknown = keys.filter((key) => !REQUIRED.includes(key) && !OPTIONAL.includes(key))
          record(
            'frontmatter fields',
            unknown.length === 0,
            unknown.length ? `unknown: ${unknown.join(', ')}` : keys.join(', '),
          )

          const name = fields.name
          const nameOk =
            typeof name === 'string' &&
            name.length > 0 &&
            name.length <= limits.nameMax &&
            NAME.test(name) &&
            name === basename(root)
          record(
            'name',
            nameOk,
            typeof name === 'string' ? `${name} (dir: ${basename(root)})` : '(missing or not a string)',
          )

          const descriptionText = typeof fields.description === 'string' ? fields.description : undefined
          const descriptionUnits = descriptionText === undefined ? 0 : descriptionText.length
          const nonBmp = descriptionText !== undefined && /[\u{10000}-\u{10FFFF}]/u.test(descriptionText)
          const descriptionDetail = (() => {
            if (descriptionText === undefined)
              return fields.description === undefined
                ? 'missing; add a non-empty description: field to the SKILL.md frontmatter'
                : 'not a string; make description: a non-empty string in the SKILL.md frontmatter'
            if (descriptionText.trim().length === 0)
              return `empty (${descriptionUnits} UTF-16 code units); write a non-empty description: in the SKILL.md frontmatter`
            const detail = [`${descriptionUnits} UTF-16 code units`]
            if (descriptionUnits > limits.descriptionMax)
              detail.push(`exceeds --description-max ${limits.descriptionMax}; shorten the description`)
            if (nonBmp)
              detail.push(
                'policy hint: contains non-BMP characters; BMP-only is the repository forging policy (forging.md), not a DSH runtime limit (DSH counts UTF-16 code units)',
              )
            return detail.join('; ')
          })()
          record(
            'description',
            descriptionText !== undefined &&
              descriptionText.trim().length > 0 &&
              descriptionUnits <= limits.descriptionMax,
            descriptionDetail,
          )

          if (keys.includes('compatibility')) {
            const compatibilityText = typeof fields.compatibility === 'string' ? fields.compatibility : undefined
            const compatibility = compatibilityText === undefined ? [] : Array.from(compatibilityText)
            record(
              'compatibility',
              compatibilityText !== undefined &&
                compatibilityText.trim().length > 0 &&
                compatibility.length <= limits.compatibilityMax,
              `${compatibility.length} characters`,
            )
          }
          for (const key of ['license', 'allowed-tools'] as const) {
            if (!keys.includes(key)) continue
            const value = fields[key]
            if (key === 'license') {
              const ok = typeof value === 'string' && value.trim().length > 0
              record(
                key,
                ok,
                typeof value !== 'string'
                  ? 'not a string; give a license name or bundled license file name, or remove the field'
                  : ok
                    ? `${value.length} characters`
                    : 'empty; give a license name or bundled license file name, or remove the field',
              )
              continue
            }
            const ok =
              typeof value === 'string' && value.length > 0 && /^\S+(?: +\S+)*$/.test(value) && !value.includes(',')
            record(
              key,
              ok,
              typeof value !== 'string'
                ? 'not a string'
                : ok
                  ? `${value.length} characters`
                  : `not a space-separated string without commas: ${value.length} characters`,
            )
          }
          if (keys.includes('metadata')) {
            const metadata = data.get('metadata')
            const entries = metadata instanceof Map ? [...metadata.entries()] : []
            const badKeys = entries.filter(([key]) => typeof key !== 'string')
            const badValues = entries.filter(([, value]) => typeof value !== 'string')
            record(
              'metadata',
              metadata instanceof Map && badKeys.length === 0 && badValues.length === 0,
              badKeys.length
                ? `a key must be a string: ${badKeys.length} found`
                : badValues.length
                  ? `a value must be a string: ${badValues.length} found`
                  : `${entries.length} string entries`,
            )
          }
        }
      }
    }

    const normalizePath = (value: string): string => value.replace(/^\.\//, '').replace(/\\/g, '/')
    const scriptMentions = [
      ...new Set([...bodyText.matchAll(SCRIPT)].map((match) => normalizePath(match[1] as string))),
    ]
    const realRoot = realpathSync(root)
    const scriptRoots = allowedMentionRoots(root, ['scripts', 'script'])
    const missingScripts: string[] = []
    const invalidScripts: string[] = []
    for (const path of scriptMentions) {
      const inspection = inspectMention(root, realRoot, scriptRoots, path, 'scripts/ or script/')
      if (inspection.missing) missingScripts.push(path)
      else if (inspection.problem !== undefined) invalidScripts.push(path + ' — ' + inspection.problem)
    }
    const scriptProblems = [
      ...(missingScripts.length ? ['missing: ' + missingScripts.join(', ')] : []),
      ...(invalidScripts.length ? ['invalid: ' + invalidScripts.join(', ')] : []),
    ]
    record(
      'script mentions',
      scriptProblems.length === 0,
      scriptProblems.length
        ? scriptProblems.join('; ')
        : scriptMentions.length
          ? scriptMentions.join(', ')
          : 'none mentioned',
    )
    const shippedScripts = scriptFiles(root)
    const namedScripts = new Set(scriptMentions)
    const unmentionedScripts = shippedScripts.filter((path) => !namedScripts.has(path) && !bodyText.includes(path))
    record(
      'script coverage',
      unmentionedScripts.length === 0,
      unmentionedScripts.length
        ? `not named in SKILL.md: ${unmentionedScripts.join(', ')}`
        : shippedScripts.length
          ? `${shippedScripts.length} script(s) named`
          : 'none shipped',
    )

    const referencesDir = join(root, 'references')
    let referencesIsDirectory = false
    if (existsSync(referencesDir)) {
      try {
        referencesIsDirectory = statSync(referencesDir).isDirectory()
      } catch {
        referencesIsDirectory = false
      }
      record(
        'references directory',
        referencesIsDirectory,
        referencesIsDirectory ? relative(root, referencesDir) : 'references is not a directory',
      )
    }

    const referenceFiles = referencesIsDirectory
      ? markdownFiles(referencesDir).filter((file) => !TRANSLATION_FILE.test(file))
      : []
    const files = [skillFile, ...referenceFiles]

    const links: string[] = []
    const broken: string[] = []
    const escaped: string[] = []
    const absolute: string[] = []
    const deep: string[] = []
    for (const file of files) {
      const markdownText =
        file === skillFile
          ? bodyText
          : bodyOf(
              readFileSync(file, 'utf8')
                .replace(/^\uFEFF/, '')
                .replace(/\r\n/g, '\n'),
            )
      for (const rawTarget of linksFromMarkdown(markdownText)) {
        const target = rawTarget.trim()
        if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('#') || target.startsWith('//')) continue
        let targetPath = target.split(/[?#]/, 1)[0] as string
        try {
          targetPath = decodeURIComponent(targetPath)
        } catch {
          // keep the undecoded path
        }
        targetPath = targetPath.replace(/^<|>$/g, '')
        if (targetPath === '') continue
        if (isAbsolute(targetPath)) {
          absolute.push(target)
          continue
        }
        links.push(target)
        const resolved = resolve(dirname(file), targetPath)
        if (!isInside(root, resolved)) escaped.push(target)
        else if (!existsSync(resolved)) broken.push(target)
        else {
          let realTarget: string
          try {
            realTarget = realpathSync(resolved)
          } catch {
            broken.push(target)
            continue
          }
          if (!isInside(realRoot, realTarget)) escaped.push(target)
          else if (pathComponents(relative(root, resolved)).length > 2) deep.push(target)
        }
      }
    }
    record(
      'links stay inside',
      escaped.length === 0 && absolute.length === 0,
      escaped.length
        ? `escaping: ${escaped.join(', ')}`
        : absolute.length
          ? `absolute: ${absolute.join(', ')}`
          : `${links.length} relative link(s)`,
    )
    record('links resolve', broken.length === 0, broken.length ? `missing: ${broken.join(', ')}` : 'all resolve')
    record(
      'link depth',
      deep.length === 0,
      deep.length ? `deeper than one level: ${deep.join(', ')}` : 'nothing deeper than one level',
    )

    const normalizedText = bodyText.replace(/\\/g, '/')
    const unnamed = referenceFiles
      .map((file) => relative(root, file).replace(/\\/g, '/'))
      .filter((path) => !normalizedText.includes(path))
    record(
      'reference mentions',
      unnamed.length === 0,
      referenceFiles.length === 0
        ? 'none shipped'
        : unnamed.length
          ? `not named in SKILL.md: ${unnamed.join(', ')}`
          : `${referenceFiles.length} reference(s) named`,
    )

    const referenced = [
      ...new Set(
        [...bodyText.matchAll(REFERENCE)].map(
          (match) => normalizePath(match[1] as string).split(/[?#]/, 1)[0] as string,
        ),
      ),
    ]
    const referenceRoots = allowedMentionRoots(root, ['references'])
    const missingReferences: string[] = []
    const invalidReferences: string[] = []
    for (const path of referenced) {
      const inspection = inspectMention(root, realRoot, referenceRoots, path, 'references/')
      if (inspection.missing) missingReferences.push(path)
      else if (inspection.problem !== undefined) invalidReferences.push(path + ' — ' + inspection.problem)
    }
    const deepReferences = referenced.filter((path) => pathComponents(path).length > 2)
    const referenceProblems = [
      ...(missingReferences.length ? ['missing: ' + missingReferences.join(', ')] : []),
      ...(invalidReferences.length ? ['invalid: ' + invalidReferences.join(', ')] : []),
      ...(deepReferences.length ? ['deeper than one level: ' + deepReferences.join(', ')] : []),
    ]
    record(
      'reference targets',
      referenceProblems.length === 0,
      referenceProblems.length
        ? referenceProblems.join('; ')
        : referenced.length
          ? `${referenced.length} path(s) named`
          : 'none named',
    )

    const characters = Array.from(bodyText)
    const cjk =
      /[\u1100-\u11ff\u2e80-\u2fff\u3000-\u303f\u3040-\u30ff\u3100-\u31ff\u3400-\u4dbf\u4e00-\u9fff\ua960-\ua97f\uac00-\ud7af\uf900-\ufaff\ufe30-\ufe4f\uff00-\uffef]|[\u{20000}-\u{2fa1f}]/u
    let cjkCount = 0
    let others = 0
    for (const char of characters) {
      if (cjk.test(char)) cjkCount += 1
      else others += 1
    }
    const estimate = Math.ceil(cjkCount * limits.cjkTokensPerChar + others * limits.otherTokensPerChar)
    const rates = `${limits.cjkTokensPerChar} CJK / ${limits.otherTokensPerChar.toFixed(3)} other tokens/char`
    const withinReference = lineCount < ENGINEERING_REFERENCE_LINES && estimate < ENGINEERING_REFERENCE_TOKENS
    const explicitBounds = [
      limits.maxLines === undefined ? undefined : `under ${limits.maxLines} lines`,
      limits.maxTokens === undefined ? undefined : `under ${limits.maxTokens} tokens`,
    ].filter((value): value is string => value !== undefined)
    const withinExplicit =
      (limits.maxLines === undefined || lineCount < limits.maxLines) &&
      (limits.maxTokens === undefined || estimate < limits.maxTokens)
    const budgetDetail = explicitBounds.length
      ? `${withinExplicit ? '' : 'OVER the limit — '}${lineCount} lines, ~${estimate} tokens at ${rates} (explicit limit: ${explicitBounds.join(' and ')})`
      : `${lineCount} lines, ~${estimate} tokens at ${rates} (engineering reference: SKILL.md under ${ENGINEERING_REFERENCE_LINES} lines and body under ${ENGINEERING_REFERENCE_TOKENS} tokens — ${withinReference ? 'within reference' : 'above reference, advisory'})`
    record('budget', withinExplicit, budgetDetail)
  }

  return { results, failed: results.filter((item) => !item.ok).length }
}

/** Print the checks: one line each, or the JSON summary. */
function render(results: CheckResult[], options: Options): void {
  if (options.json) {
    console.log(JSON.stringify({ root: options.root, results }, null, 2))
    return
  }
  console.log(`root: ${options.root}`)
  for (const item of results) console.log(`${item.ok ? 'ok  ' : 'FAIL'} ${item.check} — ${item.detail}`)
  const failed = results.filter((item) => !item.ok).length
  console.log(`${results.length} check(s), ${failed} failed`)
}

/** Run the command line; the exit code is the checks' verdict. */
function main(): void {
  try {
    const options = parseArgs(process.argv.slice(2))
    if (options === undefined) return
    if (!existsSync(options.root) || !statSync(options.root).isDirectory()) {
      usageError(`${options.root} is not a directory`)
    }
    const { results, failed } = checkSkill(options.root, options.limits)
    render(results, options)
    process.exitCode = failed === 0 ? 0 : 1
  } catch (error) {
    if (error instanceof UsageError) {
      console.error(`verify-skill-spec.mjs: ${error.message}`)
      console.error('run "verify-skill-spec.mjs --help" for usage')
      process.exitCode = 2
      return
    }
    throw error
  }
}

/** The Markdown after the YAML frontmatter, when the frontmatter closes. */
function bodyOf(source: string): string {
  const lines = source.split('\n')
  if (lines[0] !== '---') return source
  const close = lines.indexOf('---', 1)
  return close < 0 ? source : lines.slice(close + 1).join('\n')
}

/** Links and images from one Markdown document, including reference-style and HTML forms. */
function linksFromMarkdown(source: string): string[] {
  const links: string[] = []
  for (const token of markdown.parse(source, {})) {
    if (token.type === 'html_block' && token.content) links.push(...htmlLinks(token.content))
    if (token.type !== 'inline' || !token.children) continue
    for (const child of token.children) {
      if (child.type === 'link_open') {
        const href = child.attrGet('href')
        if (href) links.push(String(href))
      } else if (child.type === 'image') {
        const src = child.attrGet('src')
        if (src) links.push(String(src))
      } else if (child.type === 'html_inline' && child.content) {
        links.push(...htmlLinks(child.content))
      }
    }
  }
  return links
}

/** The href and src attributes of a raw HTML fragment, or nothing when it does not parse. */
function htmlLinks(source: string): string[] {
  try {
    const fragment = parseFragment(source)
    const links: string[] = []
    const walk = (node: unknown): void => {
      const candidate = node as { attrs?: { name: string; value: string }[]; childNodes?: unknown[] }
      for (const attribute of candidate.attrs ?? []) {
        if (attribute.name === 'href' || attribute.name === 'src') links.push(attribute.value)
      }
      for (const child of candidate.childNodes ?? []) walk(child)
    }
    walk(fragment)
    return links
  } catch {
    return []
  }
}

/** Every regular file under scripts/ and the legacy script/, relative to the skill root. */
function scriptFiles(root: string): string[] {
  const files: string[] = []
  const walk = (dir: string): void => {
    let entries: Dirent<string>[]
    try {
      entries = readdirSync(dir, { withFileTypes: true, encoding: 'utf8' })
    } catch {
      return
    }
    for (const entry of entries) {
      const path = join(dir, entry.name)
      if (entry.isDirectory()) walk(path)
      else if (entry.isFile()) files.push(relative(root, path).replace(/\\/g, '/'))
    }
  }
  for (const name of ['scripts', 'script']) {
    const dir = join(root, name)
    if (existsSync(dir)) walk(dir)
  }
  return files.sort()
}

function markdownFiles(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...markdownFiles(path))
    else if (entry.name.endsWith('.md')) out.push(path)
  }
  return out
}

function isInside(parent: string, child: string): boolean {
  const path = relative(parent, child)
  return path === '' || (!path.startsWith('..') && !path.startsWith(sep) && !isAbsolute(path))
}

interface AllowedMentionRoot {
  lexical: string
  real: string | undefined
}

interface MentionInspection {
  missing?: boolean
  problem?: string
}

/** The skill-root-relative allowed directories, with their resolved real paths when they exist. */
function allowedMentionRoots(root: string, names: readonly string[]): AllowedMentionRoot[] {
  return names.map((name) => {
    const lexical = join(root, name)
    let real: string | undefined
    try {
      real = realpathSync(lexical)
    } catch {
      real = undefined
    }
    return { lexical, real }
  })
}

/**
 * Inspect one skill-root-relative mention: it must stay inside the skill root and one allowed
 * directory, and an existing target must resolve to a regular file inside both boundaries.
 * The real-path checks reject a symlink that escapes the root or the allowed directory.
 */
function inspectMention(
  root: string,
  realRoot: string,
  allowedRoots: readonly AllowedMentionRoot[],
  relativePath: string,
  allowedLabel: string,
): MentionInspection {
  const lexical = resolve(root, relativePath)
  if (!isInside(root, lexical)) return { problem: 'escapes the skill root' }
  if (!allowedRoots.some((allowed) => isInside(allowed.lexical, lexical))) {
    return { problem: 'is outside ' + allowedLabel }
  }
  if (!existsSync(lexical)) return { missing: true }
  let realTarget: string
  try {
    realTarget = realpathSync(lexical)
  } catch {
    return { problem: 'is unreadable' }
  }
  if (!isInside(realRoot, realTarget)) return { problem: 'escapes the skill root through a symbolic link' }
  if (!allowedRoots.some((allowed) => allowed.real !== undefined && isInside(allowed.real, realTarget))) {
    return { problem: 'resolves outside ' + allowedLabel + ' through a symbolic link' }
  }
  try {
    if (!statSync(realTarget).isFile()) return { problem: 'is not a regular file' }
  } catch {
    return { problem: 'is unreadable' }
  }
  return {}
}

function pathComponents(path: string): string[] {
  return path === '' ? [] : path.split(/[\\/]/)
}

/** Whether Node was asked to run this file, rather than importing it. */
function isEntryPoint(): boolean {
  const entry = process.argv[1]
  if (entry === undefined) return false
  try {
    return realpathSync(entry) === realpathSync(fileURLToPath(import.meta.url))
  } catch {
    // A missing or unreadable entry path is not this module.
    return false
  }
}

if (isEntryPoint()) main()

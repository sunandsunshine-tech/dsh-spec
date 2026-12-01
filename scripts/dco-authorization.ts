#!/usr/bin/env node
// Check the standing DCO sign-off authorization roster.
//
// dependencies   yaml
// runtime        Node.js ^24.11.0 || >=26.0.0
// input          .github/dco-authors.yml under --root
// output         a passing roster summary or one finding per invalid entry
// exit           0 valid/found · 1 violation/manual authorization required · 2 usage or precondition
//
// The roster records humans who have explicitly authorized an agent to add
// their `Signed-off-by` trailer to AI-assisted commits. It is not a DCO
// signature and does not name agents; `Assisted-by` owns that disclosure.

import { lstatSync, readFileSync, realpathSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parseDocument } from 'yaml'

const USAGE = `usage: dco-authorization.ts <check|status> [options]

Check the repository's standing DCO sign-off authorization roster, or resolve one signer.
Run from the repository root.

commands:
  check                 validate .github/dco-authors.yml
  status                report whether one exact signer identity has standing authorization

options:
  --root=<dir>          repository root to inspect (default: .)
  --name=<name>         signer name for status
  --email=<address>     signer email for status
  --help, -h            print this and exit 0

exit: 0 valid or standing authorization found · 1 finding or manual authorization required · 2 usage`

const ROSTER_PATH = '.github/dco-authors.yml'
const UNSAFE_IDENTITY_CHARACTER = /[<>\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u
const EMAIL = /^[^@<>\s]+@[^@<>\s]+$/u

interface Signer {
  githubUserId: number
  signerName: string
  signerEmail: string
  authorizedAt: string
}

interface Roster {
  signers: Signer[]
}

interface LoadedRoster {
  roster?: Roster
  findings: string[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function exactKeys(value: Record<string, unknown>, expected: readonly string[], path: string): string[] {
  const actual = Object.keys(value).sort()
  const wanted = [...expected].sort()
  if (actual.length === wanted.length && actual.every((key, index) => key === wanted[index])) return []
  return [`${path} keys must be exactly ${wanted.join(', ')}; found ${actual.map(displayText).join(', ') || '(none)'}`]
}

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value
}

function loadRoster(root: string): LoadedRoster {
  const rootPath = resolve(root)
  const rosterPath = join(rootPath, ROSTER_PATH)
  let text: string
  try {
    const canonicalRoot = realpathSync(rootPath)
    const canonicalRoster = realpathSync(rosterPath)
    if (canonicalRoster !== resolve(canonicalRoot, ROSTER_PATH) || !lstatSync(rosterPath).isFile()) {
      return {
        findings: [`${ROSTER_PATH} must be a regular file at its canonical repository path; symlinks are not allowed`],
      }
    }
    text = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(rosterPath))
  } catch (error) {
    const code = isRecord(error) && typeof error.code === 'string' ? error.code : ''
    return {
      findings: [
        code === 'ENOENT'
          ? `${ROSTER_PATH} is missing; standing DCO authorization cannot be read`
          : error instanceof TypeError
            ? `${ROSTER_PATH} is not valid UTF-8`
            : `${ROSTER_PATH} could not be read; standing DCO authorization cannot be read`,
      ],
    }
  }

  const document = parseDocument(text, { prettyErrors: true })
  const findings = [...document.errors, ...document.warnings].map(
    (diagnostic) => `${ROSTER_PATH}: ${displayText(diagnostic.message)}`,
  )
  if (findings.length > 0) return { findings }
  let value: unknown
  try {
    value = document.toJS() as unknown
  } catch (error) {
    const detail = error instanceof Error ? error.message.split('\n')[0] : String(error)
    return { findings: [`${ROSTER_PATH}: could not decode YAML: ${displayText(detail)}`] }
  }
  if (!isRecord(value)) return { findings: [`${ROSTER_PATH}: root must be a mapping`] }

  findings.push(...exactKeys(value, ['version', 'dco', 'auto_signoff_signers'], ROSTER_PATH))
  if (value.version !== 1) findings.push(`${ROSTER_PATH}: version must be numeric 1`)
  if (value.dco !== '1.1') findings.push(`${ROSTER_PATH}: dco must be the string "1.1"`)
  if (!Array.isArray(value.auto_signoff_signers)) {
    findings.push(`${ROSTER_PATH}: auto_signoff_signers must be a sequence`)
    return { findings }
  }

  const signers: Signer[] = []
  const ids = new Set<number>()
  const emails = new Set<string>()
  value.auto_signoff_signers.forEach((entry, index) => {
    const path = `${ROSTER_PATH}: auto_signoff_signers[${index}]`
    if (!isRecord(entry)) {
      findings.push(`${path} must be a mapping`)
      return
    }
    findings.push(...exactKeys(entry, ['github_user_id', 'signer_name', 'signer_email', 'authorized_at'], path))

    const githubUserId = entry.github_user_id
    if (typeof githubUserId !== 'number' || !Number.isSafeInteger(githubUserId) || githubUserId <= 0) {
      findings.push(`${path}.github_user_id must be a positive safe integer`)
    }

    const signerName = entry.signer_name
    if (
      typeof signerName !== 'string' ||
      signerName.trim() === '' ||
      signerName !== signerName.trim() ||
      UNSAFE_IDENTITY_CHARACTER.test(signerName)
    ) {
      findings.push(`${path}.signer_name must be a non-empty, trimmed name without bracket or invisible characters`)
    }

    const signerEmail = entry.signer_email
    if (
      typeof signerEmail !== 'string' ||
      signerEmail !== signerEmail.trim() ||
      !EMAIL.test(signerEmail) ||
      UNSAFE_IDENTITY_CHARACTER.test(signerEmail)
    ) {
      findings.push(`${path}.signer_email must be one plain email address`)
    }

    const authorizedAt = entry.authorized_at
    if (typeof authorizedAt !== 'string' || !validDate(authorizedAt)) {
      findings.push(`${path}.authorized_at must be a valid YYYY-MM-DD date`)
    }

    if (
      typeof githubUserId === 'number' &&
      Number.isSafeInteger(githubUserId) &&
      githubUserId > 0 &&
      typeof signerName === 'string' &&
      typeof signerEmail === 'string' &&
      EMAIL.test(signerEmail) &&
      typeof authorizedAt === 'string' &&
      validDate(authorizedAt)
    ) {
      const normalizedEmail = signerEmail.toLowerCase()
      if (ids.has(githubUserId)) findings.push(`${path}.github_user_id duplicates an earlier signer`)
      if (emails.has(normalizedEmail)) findings.push(`${path}.signer_email duplicates an earlier signer`)
      ids.add(githubUserId)
      emails.add(normalizedEmail)
      signers.push({
        githubUserId,
        signerName,
        signerEmail,
        authorizedAt,
      })
    }
  })

  return { roster: { signers }, findings }
}

function usageError(message: string): never {
  console.error(`dco-authorization.ts: ${message}`)
  console.error('run "dco-authorization.ts --help" for usage')
  process.exit(2)
}

/** Render caller-controlled identity text without terminal controls or bidi overrides. */
function displayText(value: string): string {
  return JSON.stringify(value).replace(
    /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu,
    (character) => `\\u{${character.codePointAt(0)!.toString(16).padStart(4, '0')}}`,
  )
}

function main(): void {
  const args = process.argv.slice(2)
  if (args.includes('--help') || args.includes('-h')) {
    console.log(USAGE)
    return
  }
  const command = args[0]
  if (command !== 'check' && command !== 'status') usageError('the command must be check or status')

  let root = '.'
  let name: string | undefined
  let email: string | undefined
  for (const argument of args.slice(1)) {
    if (argument.startsWith('--root=')) {
      root = argument.slice('--root='.length)
      if (root === '' || root.startsWith('-')) usageError('--root needs a value')
    } else if (argument.startsWith('--name=')) {
      name = argument.slice('--name='.length)
      if (name === '') usageError('--name needs a value')
    } else if (argument.startsWith('--email=')) {
      email = argument.slice('--email='.length)
      if (email === '') usageError('--email needs a value')
    } else {
      usageError(`unknown option: ${argument}`)
    }
  }

  if (command === 'check' && (name !== undefined || email !== undefined)) {
    usageError('check takes no signer selector')
  }
  if (command === 'status' && (name === undefined || email === undefined)) {
    usageError('status needs both --name and --email')
  }

  const loaded = loadRoster(resolve(root))
  if (loaded.findings.length > 0 || loaded.roster === undefined) {
    for (const finding of loaded.findings) console.error(`dco-authorization: ${finding}`)
    process.exitCode = command === 'check' ? 1 : 2
    return
  }

  if (command === 'check') {
    console.log(`dco-authorization: roster valid; ${loaded.roster.signers.length} standing signer(s)`)
    return
  }

  const signer = loaded.roster.signers.find(
    (candidate) => candidate.signerName === name && candidate.signerEmail === email,
  )
  if (signer === undefined) {
    console.log(`dco-authorization: manual authorization required for ${displayText(`${name} <${email}>`)}`)
    process.exitCode = 1
    return
  }
  console.log(
    `dco-authorization: standing signoff: ${displayText(`${signer.signerName} <${signer.signerEmail}>`)} (GitHub user ${signer.githubUserId})`,
  )
}

main()

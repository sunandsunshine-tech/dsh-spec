import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const html = readFileSync(new URL('../src/page.html', import.meta.url), 'utf8')
assert.equal((html.match(/<footer\b/g) ?? []).length, 1)
assert.match(html, /<footer data-owner="page-footer">Team Workspace<\/footer>/)
assert.doesNotMatch(html, />Workspace<\/footer>/)

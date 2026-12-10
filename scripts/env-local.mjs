#!/usr/bin/env node
/* Fills the Supabase values in .env from a running local stack, leaving every
   other line (your OpenAI key, your salt) untouched. */
import { execFileSync } from 'node:child_process'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ENV = path.join(ROOT, '.env')

const status = execFileSync(
  path.join(ROOT, 'node_modules', '.bin', 'supabase'),
  ['status', '-o', 'env'],
  { encoding: 'utf8', cwd: ROOT },
)

const read = (key) => status.match(new RegExp(`^${key}="?([^"\n]+)"?$`, 'm'))?.[1]

const values = {
  VITE_SUPABASE_URL: read('API_URL'),
  VITE_SUPABASE_ANON_KEY: read('ANON_KEY') ?? read('PUBLISHABLE_KEY'),
  SUPABASE_SERVICE_ROLE_KEY: read('SERVICE_ROLE_KEY') ?? read('SECRET_KEY'),
}

for (const [key, value] of Object.entries(values)) {
  if (!value) throw new Error(`supabase status did not report a value for ${key}`)
}

let text = await readFile(ENV, 'utf8').catch(() => '')
for (const [key, value] of Object.entries(values)) {
  const line = `${key}=${value}`
  text = new RegExp(`^${key}=.*$`, 'm').test(text)
    ? text.replace(new RegExp(`^${key}=.*$`, 'm'), line)
    : `${text.trimEnd()}\n${line}\n`
}
await writeFile(ENV, text)

console.log('\n  .env updated with the local Supabase URL and keys.\n')

#!/usr/bin/env node
/* ===========================================================================
   Drives the real app with Playwright and records it: two browser contexts,
   one presenting and one voting, so the recording shows actual realtime
   behaviour rather than a mockup.

   Produces:
       docs/media/stage.png        the presenter screen mid-vote
       docs/media/join.png         the audience phone
       docs/media/presenter-ai.png the AI question desk
       docs/media/landing.png      the in-app landing
       docs/media/demo-*.webm      screen recordings of both roles

   Needs the app running (npm run dev) and Supabase up (npx supabase start)
   with the demo seed loaded.
   =========================================================================== */
import { mkdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const MEDIA = path.join(ROOT, 'docs', 'media')
const BASE = process.env.DEMO_BASE_URL ?? 'http://localhost:5173'
const CODE = process.env.DEMO_CODE ?? 'DEMO01'
const EMAIL = process.env.DEMO_EMAIL ?? 'demo@quorum.app'
const PASSWORD = process.env.DEMO_PASSWORD ?? 'quorum-demo'

async function loadEnv() {
  try {
    const text = await readFile(path.join(ROOT, '.env'), 'utf8')
    for (const line of text.split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
    }
  } catch { /* optional */ }
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms))

async function main() {
  await loadEnv()
  await mkdir(MEDIA, { recursive: true })

  const { chromium } = await import('playwright')
  // Prefer the Chrome already on this machine, so a capture does not depend on
  // downloading Playwright's own build first.
  const browser = await chromium
    .launch({ channel: 'chrome' })
    .catch(() => chromium.launch())

  /* ------------------------------------------------- the presenter view -- */
  const stage = await browser.newContext({
    viewport: { width: 1600, height: 900 },
    deviceScaleFactor: 2,
    recordVideo: { dir: MEDIA, size: { width: 1600, height: 900 } },
  })
  const host = await stage.newPage()

  await host.goto(`${BASE}/`, { waitUntil: 'networkidle' })
  await wait(1200)
  await host.screenshot({ path: path.join(MEDIA, 'landing.png') })

  await host.goto(`${BASE}/host`, { waitUntil: 'networkidle' })
  // The sign-in form is pre-filled with the seed credentials.
  if (await host.getByPlaceholder('you@example.com').isVisible().catch(() => false)) {
    await host.getByPlaceholder('you@example.com').fill(EMAIL)
    await host.getByPlaceholder('Password').fill(PASSWORD)
    await host.getByRole('button', { name: /^Sign in$/ }).click()
    // Wait for the event list, rather than assuming the click worked - a
    // silent sign-in failure would otherwise produce a screenshot of the
    // presenter view with no presenter in it.
    await host
      .getByRole('button', { name: /New event/ })
      .waitFor({ timeout: 15000 })
      .catch(async () => {
        const body = await host.locator('body').innerText()
        throw new Error(`host sign-in failed: ${body.replace(/\n+/g, ' | ').slice(0, 200)}`)
      })
  }

  await host.goto(`${BASE}/e/${CODE}`, { waitUntil: 'networkidle' })
  await wait(2500)

  /* ------------------------------------------------------ three voters --- */
  const voters = []
  for (let i = 0; i < 3; i++) {
    const phone = await browser.newContext({
      viewport: { width: 414, height: 896 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
      ...(i === 0 ? { recordVideo: { dir: MEDIA, size: { width: 414, height: 896 } } } : {}),
    })
    const page = await phone.newPage()
    await page.goto(`${BASE}/j/${CODE}`, { waitUntil: 'networkidle' })
    await wait(1800)
    voters.push({ context: phone, page })
  }

  await voters[0].page.screenshot({ path: path.join(MEDIA, 'join.png') })

  // Each phone picks a different option, a beat apart, so the bars move on
  // camera instead of jumping to their final state.
  const CHOICES = ['Mobile app', 'Web dashboard', 'Mobile app']
  for (let i = 0; i < voters.length; i++) {
    const page = voters[i].page
    const button = page.getByRole('button', { name: new RegExp(CHOICES[i % CHOICES.length], 'i') })
    if (await button.count()) {
      await button.first().click()
    } else {
      console.warn(`  voter ${i + 1} saw no option buttons`)
    }
    await wait(900)
  }

  await wait(1500)
  await host.screenshot({ path: path.join(MEDIA, 'stage.png') })

  /* --------------------------------------------- reactions + a question -- */
  for (const emoji of ['🔥', '👏', '🎉', '🤯', '❤️']) {
    for (const voter of voters) {
      await voter.page.getByLabel(`React with ${emoji}`).click().catch(() => {})
    }
    await wait(350)
  }

  await wait(800)
  await host.screenshot({ path: path.join(MEDIA, 'pulse.png') })

  // A question from the floor, so the AI desk has something to show.
  await voters[0].page.getByRole('button', { name: /Ask/ }).click().catch(() => {})
  await wait(600)
  await voters[0].page
    .getByPlaceholder('Ask the speaker something…')
    .fill('How are you planning to keep this fast once a few thousand people join at once?')
    .catch(() => {})
  await voters[0].page.getByRole('button', { name: /^Send$/ }).click().catch(() => {})

  // The score arrives over realtime a second or two later.
  await wait(5000)
  await host.screenshot({ path: path.join(MEDIA, 'presenter-ai.png') })

  /* ----------------------------------------------------------- shutdown -- */
  await host.close()
  await stage.close()
  for (const voter of voters) {
    await voter.page.close()
    await voter.context.close()
  }
  await browser.close()

  console.log(`\n  captured to ${MEDIA}\n`)
}

main().catch((err) => {
  console.error(`\n  capture failed: ${err.message}\n`)
  process.exit(1)
})

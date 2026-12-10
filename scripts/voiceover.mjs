#!/usr/bin/env node
/* ===========================================================================
   Generates the film's English narration with OpenAI text to speech, one file
   per scene, then writes the measured durations into video/src/voiceover.json
   so Remotion can cut each scene to the length of its own line.

   Usage, from the repo root or from /video:
       node scripts/voiceover.mjs                 # all scenes, skip existing
       node scripts/voiceover.mjs --force         # regenerate everything
       node scripts/voiceover.mjs --voice=sage    # pick a different voice

   Needs OPENAI_API_KEY. It is read from .env in the repo root, so the same
   file that configures the app configures the film.
   =========================================================================== */
import { createWriteStream } from 'node:fs'
import { mkdir, readFile, writeFile, stat } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const VO_DIR = path.join(ROOT, 'video', 'public', 'vo')
const MANIFEST = path.join(ROOT, 'video', 'src', 'voiceover.json')

const args = process.argv.slice(2)
const force = args.includes('--force')
const voiceArg = args.find((a) => a.startsWith('--voice='))

/* ----------------------------------------------------------------- env --- */

async function loadEnv() {
  for (const file of ['.env', '.env.local']) {
    try {
      const text = await readFile(path.join(ROOT, file), 'utf8')
      for (const line of text.split('\n')) {
        const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
        if (!match) continue
        const value = match[2].replace(/^["']|["']$/g, '')
        if (value && !process.env[match[1]]) process.env[match[1]] = value
      }
    } catch {
      /* file is optional */
    }
  }
}

/* -------------------------------------------------------------- script --- */

/** Reads the scene list out of script.ts without needing a TS toolchain. */
async function readScenes() {
  const source = await readFile(path.join(ROOT, 'video', 'src', 'script.ts'), 'utf8')
  const scenes = []
  const blocks = source.split(/\{\s*\n\s*id: '/).slice(1)

  for (const block of blocks) {
    const id = block.slice(0, block.indexOf("'"))
    const seconds = Number(block.match(/seconds:\s*([\d.]+)/)?.[1] ?? 5)
    const line = block.match(/line:\s*(['"])((?:\\.|(?!\1).)*)\1/)?.[2]
    if (!id || !line) continue
    scenes.push({
      id,
      seconds,
      line: line.replace(/\\u2019/g, '’').replace(/\\'/g, "'").replace(/\\"/g, '"'),
    })
  }
  return scenes
}

/* ------------------------------------------------------------ duration --- */

/**
 * Reads an mp3's length from its frame headers. Avoids pulling in ffprobe for
 * what is ten short files.
 */
async function mp3Duration(file) {
  const buffer = await readFile(file)

  // Bitrate tables, keyed [versionGroup][layer]. versionGroup 0 is MPEG-1,
  // 1 covers MPEG-2 and MPEG-2.5 - which is what OpenAI's TTS returns, and
  // getting this wrong silently halves every duration.
  const BITRATES = [
    [
      [], // layer index 0 is reserved
      [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0],   // MPEG-1 Layer III
      [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384, 0],  // MPEG-1 Layer II
      [0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448, 0], // MPEG-1 Layer I
    ],
    [
      [],
      [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0],       // MPEG-2 Layer III
      [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0],       // MPEG-2 Layer II
      [0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256, 0],  // MPEG-2 Layer I
    ],
  ]

  const SAMPLE_RATES = {
    3: [44100, 48000, 32000], // MPEG-1
    2: [22050, 24000, 16000], // MPEG-2
    0: [11025, 12000, 8000],  // MPEG-2.5
  }

  let offset = 0
  // Skip an ID3v2 tag if present.
  if (buffer.length > 10 && buffer.toString('ascii', 0, 3) === 'ID3') {
    offset =
      10 +
      ((buffer[6] & 0x7f) << 21 |
        (buffer[7] & 0x7f) << 14 |
        (buffer[8] & 0x7f) << 7 |
        (buffer[9] & 0x7f))
  }

  let seconds = 0
  while (offset + 4 <= buffer.length) {
    if (buffer[offset] !== 0xff || (buffer[offset + 1] & 0xe0) !== 0xe0) {
      offset += 1
      continue
    }

    const versionBits = (buffer[offset + 1] >> 3) & 0x03 // 3 = MPEG-1, 2 = MPEG-2, 0 = MPEG-2.5
    const layerBits = (buffer[offset + 1] >> 1) & 0x03   // 3 = Layer I, 2 = II, 1 = III
    const bitrateIndex = (buffer[offset + 2] >> 4) & 0x0f
    const sampleIndex = (buffer[offset + 2] >> 2) & 0x03
    const padding = (buffer[offset + 2] >> 1) & 0x01

    const sampleRate = SAMPLE_RATES[versionBits]?.[sampleIndex]
    const bitrate = BITRATES[versionBits === 3 ? 0 : 1][layerBits]?.[bitrateIndex]
    if (!sampleRate || !bitrate || layerBits === 0 || bitrateIndex === 0x0f) {
      offset += 1
      continue
    }

    // Layer I packs 384 samples per frame; Layer II always 1152; Layer III
    // 1152 on MPEG-1 but only 576 on MPEG-2 and 2.5.
    const samplesPerFrame =
      layerBits === 3 ? 384 : layerBits === 2 ? 1152 : versionBits === 3 ? 1152 : 576

    const frameLength =
      layerBits === 3
        ? (Math.floor((12 * bitrate * 1000) / sampleRate) + padding) * 4
        : Math.floor((samplesPerFrame / 8 * bitrate * 1000) / sampleRate) + padding

    if (frameLength < 8) {
      offset += 1
      continue
    }

    seconds += samplesPerFrame / sampleRate
    offset += frameLength
  }

  return Math.round(seconds * 100) / 100
}

/* ------------------------------------------------------------------ tts --- */

async function speak({ line, id, voice, model }) {
  const res = await fetch('https://api.openai.com/v1/audio/speech', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      voice,
      input: line,
      response_format: 'mp3',
      speed: 1.0,
      // Delivery notes - supported by the gpt-4o-mini-tts family.
      instructions:
        'Read this as a confident product narrator for a 60 second promo film. ' +
        'Warm, clear, unhurried, with natural emphasis and real pauses at the ' +
        'punctuation. Do not sound like an advert read.',
    }),
  })

  if (!res.ok) {
    throw new Error(`OpenAI TTS failed for "${id}" (${res.status}): ${await res.text()}`)
  }

  const file = path.join(VO_DIR, `${id}.mp3`)
  await pipeline(Readable.fromWeb(res.body), createWriteStream(file))
  return file
}

/* ----------------------------------------------------------------- main --- */

async function main() {
  await loadEnv()
  await mkdir(VO_DIR, { recursive: true })

  const scenes = await readScenes()
  if (!scenes.length) throw new Error('could not read any scenes from video/src/script.ts')

  const voice = voiceArg?.split('=')[1] ?? process.env.OPENAI_TTS_VOICE ?? 'alloy'
  const model = process.env.OPENAI_TTS_MODEL ?? 'gpt-4o-mini-tts'

  if (!process.env.OPENAI_API_KEY) {
    // No key: keep whatever clips are already on disk, drop the rest from the
    // manifest, and leave the film renderable.
    const durations = {}
    for (const scene of scenes) {
      const file = path.join(VO_DIR, `${scene.id}.mp3`)
      if (await stat(file).then(() => true).catch(() => false)) {
        durations[scene.id] = await mp3Duration(file)
      }
    }
    const missing = scenes.filter((s) => durations[s.id] === undefined).map((s) => s.id)
    await writeFile(
      MANIFEST,
      `${JSON.stringify({ generated: Object.keys(durations).length > 0, durations }, null, 2)}\n`,
    )
    if (missing.length) {
      console.error(`\n  no narration for: ${missing.join(', ')}`)
      console.error('  those scenes will play silent, with subtitles.')
    }
    console.error(
      '\n  OPENAI_API_KEY is not set.\n\n' +
        '  Add it to .env in the repo root:\n' +
        '      OPENAI_API_KEY=sk-...\n\n' +
        '  The film still renders without narration - subtitles are burnt in and\n' +
        '  each scene falls back to its scripted length.\n',
    )
    process.exit(1)
  }

  console.log(`\n  voice: ${voice}   model: ${model}\n`)

  const durations = {}
  for (const scene of scenes) {
    const file = path.join(VO_DIR, `${scene.id}.mp3`)
    const exists = await stat(file).then(() => true).catch(() => false)

    if (exists && !force) {
      durations[scene.id] = await mp3Duration(file)
      console.log(`  · ${scene.id.padEnd(9)} ${durations[scene.id]}s  (kept)`)
      continue
    }

    await speak({ line: scene.line, id: scene.id, voice, model })
    durations[scene.id] = await mp3Duration(file)
    console.log(`  ✓ ${scene.id.padEnd(9)} ${durations[scene.id]}s`)
  }

  const total = Object.values(durations).reduce((a, b) => a + b, 0)
  await writeFile(
    MANIFEST,
    `${JSON.stringify({ generated: true, voice, model, durations }, null, 2)}\n`,
  )

  console.log(
    `\n  narration ${total.toFixed(1)}s · film ≈ ${(total + scenes.length * 0.45).toFixed(1)}s\n` +
      `  written to video/src/voiceover.json\n\n` +
      `  next:  cd video && npm run build\n`,
  )
}

main().catch((err) => {
  console.error(`\n  ${err.message}\n`)
  process.exit(1)
})

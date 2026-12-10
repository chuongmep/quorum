/* ===========================================================================
   The film's script. One entry per scene.

   `seconds` is the fallback length used when there is no voiceover audio. Run
   `npm run voiceover` in /video and the generator writes the real measured
   durations into voiceover.json, which Root.tsx prefers - so the cut always
   matches the narration instead of drifting away from it.
   =========================================================================== */
export type Scene = {
  id: string
  seconds: number
  /** Narrated verbatim. Also the source for the burnt-in subtitles. */
  line: string
  /** How the subtitle is broken across the screen. */
  captions: string[]
}

export const SCENES: Scene[] = [
  {
    id: 'hook',
    seconds: 5,
    line: "You've got a room full of people and a question. Normally, you get silence.",
    captions: ["You've got a room full of people", 'and a question.', 'Normally, you get silence.'],
  },
  {
    id: 'scan',
    seconds: 6,
    line: 'Quorum puts a QR code on the screen. Everyone scans. Everyone taps once.',
    captions: ['Quorum puts a QR code on the screen.', 'Everyone scans.', 'Everyone taps once.'],
  },
  {
    id: 'results',
    seconds: 6.5,
    line: 'And the answer appears live. No app, no sign-up, nothing to install.',
    captions: ['And the answer appears live.', 'No app, no sign-up,', 'nothing to install.'],
  },
  {
    id: 'realtime',
    seconds: 5.5,
    line: 'Every vote lands in Postgres and streams straight back out to every screen in the room.',
    captions: ['Every vote lands in Postgres', 'and streams straight back out', 'to every screen in the room.'],
  },
  {
    id: 'pulse',
    seconds: 5.5,
    line: 'Taps become reactions, flying up your stage screen in real time.',
    captions: ['Taps become reactions,', 'flying up your stage screen', 'in real time.'],
  },
  {
    id: 'triage',
    seconds: 7,
    line: 'Questions from the floor are scored the moment they arrive. Positivity, quality, toxicity.',
    captions: ['Questions from the floor are scored', 'the moment they arrive.', 'Positivity, quality, toxicity.'],
  },
  {
    id: 'control',
    seconds: 6,
    line: 'You decide. Show everything, flag the rough ones, or hide anything below your line.',
    captions: ['You decide.', 'Show everything, flag the rough ones,', 'or hide anything below your line.'],
  },
  {
    id: 'idea',
    seconds: 7,
    line: 'And when a hard one lands, AI Idea drafts your answer. Behind your screen, never on the room’s.',
    captions: ['And when a hard one lands,', 'AI Idea drafts your answer.', 'Behind your screen, never on the room’s.'],
  },
  {
    id: 'replay',
    seconds: 5,
    line: 'Close the vote, and replay exactly how the room made up its mind.',
    captions: ['Close the vote, and replay', 'exactly how the room', 'made up its mind.'],
  },
  {
    id: 'outro',
    seconds: 5,
    line: 'Quorum. Built entirely on Supabase. Ask your room.',
    captions: ['Quorum.', 'Built entirely on Supabase.', 'Ask your room.'],
  },
]

/** The whole narration, for a TTS engine that would rather read one block. */
export const FULL_SCRIPT = SCENES.map((s) => s.line).join('\n\n')

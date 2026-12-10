import {
  AbsoluteFill, Audio, Sequence, staticFile, useVideoConfig,
} from 'remotion'
import { SCENES } from './script'
import { SCENE_COMPONENTS } from './scenes'
import { Backdrop } from './components/Backdrop'
import { Captions } from './components/Captions'
import voiceover from './voiceover.json'

type Voiceover = { generated: boolean; durations: Record<string, number> }
const VO = voiceover as Voiceover

/** A scene lasts as long as its narration, falling back to the scripted length. */
export function sceneSeconds(id: string, fallback: number): number {
  const measured = VO.durations?.[id]
  // A beat of air after the line so it does not cut on the last syllable.
  return measured ? measured + 0.1 : fallback
}

export const totalFrames = (fps: number) =>
  Math.round(SCENES.reduce((sum, s) => sum + sceneSeconds(s.id, s.seconds), 0) * fps)

export function Promo() {
  const { fps } = useVideoConfig()
  let cursor = 0

  return (
    <AbsoluteFill style={{ background: '#0b0a1a' }}>
      <Backdrop />

      {SCENES.map((scene) => {
        const frames = Math.round(sceneSeconds(scene.id, scene.seconds) * fps)
        const from = cursor
        cursor += frames
        const Scene = SCENE_COMPONENTS[scene.id]

        return (
          <Sequence key={scene.id} from={from} durationInFrames={frames} name={scene.id}>
            {VO.durations?.[scene.id] !== undefined && (
              <Audio src={staticFile(`vo/${scene.id}.mp3`)} />
            )}
            <AbsoluteFill>
              <Scene />
              <Captions lines={scene.captions} />
            </AbsoluteFill>
          </Sequence>
        )
      })}
    </AbsoluteFill>
  )
}

import { Composition } from 'remotion'
import { Promo, totalFrames } from './Promo'
import { FPS } from './theme'

export function Root() {
  return (
    <>
      {/* The one-minute promo. */}
      <Composition
        id="Promo"
        component={Promo}
        fps={FPS}
        width={1920}
        height={1080}
        durationInFrames={totalFrames(FPS)}
      />

      {/* Same film, square, for social. */}
      <Composition
        id="PromoSquare"
        component={Promo}
        fps={FPS}
        width={1080}
        height={1080}
        durationInFrames={totalFrames(FPS)}
      />
    </>
  )
}

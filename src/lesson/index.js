import { buildHand } from './hand.js'
import { createStage } from './laptop.js'
export { gesture, practice } from './motion.js'
export { duet } from './duet.js'

export async function createLesson(canvas) {
  const stage = createStage(canvas)
  const [right, left] = await Promise.all([buildHand(stage.scene), buildHand(stage.scene, true)])
  return {
    draw(pose) {
      const hand = right(pose)
      const other = left(pose)
      if (other) {
        hand.locations.push(...other.locations)
        hand.actual.push(...other.actual)
        hand.error.push(...other.error)
        hand.min = Math.min(hand.min, other.min)
      }
      stage.render(hand)
      return hand
    },
    dispose: stage.dispose,
  }
}
export { concert } from './concert.js'

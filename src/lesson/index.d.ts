export type Motion = {
  time: number
  hint: string
  fingers: { x: number; z: number; height: number; pressure: number; age: number }[]
}
export type HandPlayer = { draw(pose: Motion): void; dispose(): void }
export function createLesson(canvas: HTMLCanvasElement): Promise<HandPlayer>
export function gesture(time: number, frames: number[][]): Motion
export function practice(time: number): Motion
export function duet(time: number): Motion
type Phrases = [number, number, number, number][][]
export type Parts = { melody: Phrases; middle: Phrases; bass: Phrases; titles: [number, string][] }
export function concert(time: number, parts: Parts, frames: number[][]): Motion

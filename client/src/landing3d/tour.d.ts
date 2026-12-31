export interface Tour {
  go: (index: number) => void
  setPlaying: (playing: boolean) => void
  release: () => void
}

export function createTour(options: {
  canvas: HTMLCanvasElement
  veil: HTMLElement
  first?: number
  paused?: boolean
  signal: AbortSignal
  on: {
    scene: (index: number) => void
    progress: (value: number) => void
    moving: (moving: boolean) => void
    playing: (playing: boolean) => void
    failed: () => void
  }
}): Promise<Tour | null>

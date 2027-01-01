export interface Mood {
  look: number | null
  hide: boolean
  busy: boolean
}

export interface Greeter {
  set: (mood: Partial<Mood>) => void
  react: (name: 'no' | 'hop') => void
  release: () => void
}

export function createGreeter(options: {
  canvas: HTMLCanvasElement
  signal: AbortSignal
  onFailed: () => void
}): Promise<Greeter | null>

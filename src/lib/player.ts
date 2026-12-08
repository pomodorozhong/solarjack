export type Player = {
  name: string
  color: string
  x: number
  y: number
}

const adjectives = ['Swift', 'Quiet', 'Brave', 'Lucky', 'Sleepy', 'Bold', 'Tiny', 'Witty']
const animals = ['Otter', 'Fox', 'Panda', 'Heron', 'Lynx', 'Gecko', 'Moose', 'Koala']

const pick = <T>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)]

export const randomPlayer = (width: number, height: number): Player => ({
  name: `${pick(adjectives)} ${pick(animals)}`,
  color: `hsl(${Math.floor(Math.random() * 360)} 80% 60%)`,
  x: Math.round(40 + Math.random() * (width - 80)),
  y: Math.round(40 + Math.random() * (height - 80)),
})

export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))

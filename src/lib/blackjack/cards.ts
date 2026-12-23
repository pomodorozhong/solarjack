export const SUITS = ['solar', 'tidal', 'recycle', 'biomass', 'geothermal', 'wind'] as const
export type Suit = (typeof SUITS)[number]

export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'] as const
export type Rank = (typeof RANKS)[number]

export type Card = {id: number; rank: Rank; suit: Suit}

export type AbilityId = 'charge' | 'ebb' | 'recycle' | 'compost' | 'survey' | 'gust'

export type SuitInfo = {
  name: string
  glyph: string
  /** Main card colour. */
  color: string
  /** Darker shade for pips and borders. */
  ink: string
  /** What the suit's art shows. */
  motif: string
  ability: AbilityId
  abilityName: string
  abilityText: string
}

export const SUIT_INFO: Record<Suit, SuitInfo> = {
  solar: {
    name: 'Solar',
    glyph: '☀',
    color: '#F5B301',
    ink: '#8A5A00',
    motif: 'A sun made of hexagonal panel cells; court cards are rooftop gardeners.',
    ability: 'charge',
    abilityName: 'Charge',
    abilityText: 'This card counts 1 higher.',
  },
  tidal: {
    name: 'Tidal',
    glyph: '🌊',
    color: '#2466C9',
    ink: '#0F2E66',
    motif: 'Stacked wave crescents under a thin moon; court cards are lagoon keepers.',
    ability: 'ebb',
    abilityName: 'Ebb',
    abilityText: 'This card counts 2 lower.',
  },
  recycle: {
    name: '3R',
    glyph: '♻',
    color: '#C8743C',
    ink: '#6B3414',
    motif: 'A three-arrow loop on patched, gold-mended scrap; court cards are tinkerers.',
    ability: 'recycle',
    abilityName: 'Recycle',
    abilityText: 'Discard this card and draw a new one in its place.',
  },
  biomass: {
    name: 'Biomass',
    glyph: '🌱',
    color: '#5BAA4A',
    ink: '#245C1B',
    motif: 'A sprout growing from a mycelium web; court cards are foresters.',
    ability: 'compost',
    abilityName: 'Compost',
    abilityText: 'Remove this card from your hand.',
  },
  geothermal: {
    name: 'Geothermal',
    glyph: '♨',
    color: '#D9483B',
    ink: '#6E1710',
    motif: 'Steam rising from layered basalt with a glowing core; court cards are well drillers.',
    ability: 'survey',
    abilityName: 'Survey',
    abilityText: 'Look at the top card of the deck.',
  },
  wind: {
    name: 'Wind',
    glyph: '🌀',
    color: '#8FD3E8',
    ink: '#1F6F87',
    motif: 'A three-blade pinwheel turbine with trailing streamers; court cards are kite flyers.',
    ability: 'gust',
    abilityName: 'Gust',
    abilityText: "Swap this card with the dealer's face-up card. The card you get has no ability.",
  },
}

/** Blackjack value with the ace counted as 1. */
export const rankValue = (rank: Rank): number =>
  rank === 'A' ? 1 : rank === 'J' || rank === 'Q' || rank === 'K' ? 10 : Number(rank)

export const buildDeck = (): Card[] => {
  const deck: Card[] = []
  for (const suit of SUITS) {
    for (const rank of RANKS) deck.push({id: deck.length, rank, suit})
  }
  return deck
}

export type Rng = () => number

/** Small seeded generator, so simulations and tests can be repeated. */
export const mulberry32 = (seed: number): Rng => {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const shuffle = <T>(items: T[], rng: Rng): T[] => {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[items[i], items[j]] = [items[j], items[i]]
  }
  return items
}

import {SUITS, type Card, type Suit} from './cards.ts'

export type Rules = {
  /** Which ranks carry their suit's ability. 'court' is J, Q, K and A. */
  abilityRanks: 'all' | 'numbers' | 'court' | 'none'
  /** Suits whose ability is switched on. */
  activeSuits: readonly Suit[]
  /** If true, a player over 21 may still use abilities to get back under. */
  rescue: boolean
  /** Most abilities the player may use in one hand. */
  abilitiesPerHand: number
  dealerHitsSoft17: boolean
  naturalPayout: number

  // --- Dealer cheats. All off by default. ---

  /** The dealer wins ties when the tied total is this or lower. 0 turns it off, 21 means every tie. */
  dealerWinsTiesUpTo: number
  /** A dealer total of exactly 22 is a push instead of a bust. */
  push22: boolean
  /** Chance that the dealer secretly draws two hole cards and keeps the better one. */
  holeMulliganChance: number
  /** Chance that the dealer, once per hand, throws away a card that busts them and draws again. */
  bustRedrawChance: number
  /** Redraw tokens the dealer earns each time the player uses an ability. May be a fraction. */
  tokensPerAbility: number
  /** Redraw tokens the dealer starts each hand with. */
  startingTokens: number
}

export const BASE_RULES: Rules = {
  abilityRanks: 'all',
  activeSuits: SUITS,
  rescue: true,
  abilitiesPerHand: Infinity,
  dealerHitsSoft17: false,
  naturalPayout: 1.5,
  dealerWinsTiesUpTo: 0,
  push22: false,
  holeMulliganChance: 0,
  bustRedrawChance: 0,
  tokensPerAbility: 0,
  startingTokens: 0,
}

export const makeRules = (patch: Partial<Rules> = {}): Rules => ({...BASE_RULES, ...patch})

export const rankHasAbility = (rank: Card['rank'], rules: Rules): boolean => {
  const court = rank === 'A' || rank === 'J' || rank === 'Q' || rank === 'K'
  switch (rules.abilityRanks) {
    case 'all':
      return true
    case 'numbers':
      return !court
    case 'court':
      return court
    case 'none':
      return false
  }
}

export const hasAbility = (card: Card, rules: Rules): boolean =>
  rules.activeSuits.includes(card.suit) && rankHasAbility(card.rank, rules)

/** Redraw tokens the dealer holds after the player has used this many abilities. */
export const tokensEarned = (rules: Rules, abilitiesUsed: number): number =>
  Math.floor(rules.startingTokens + abilitiesUsed * rules.tokensPerAbility + 1e-9)

// Computer players for simulations. They stand in for human players of
// different skill, so we can measure how a rule set treats each of them.

import {RANKS, rankValue, SUIT_INFO, SUITS} from './cards.ts'
import {handScore, type Action, type View} from './engine.ts'
import {DealerModel, score, VALUE_WEIGHTS} from './model.ts'
import {hasAbility, tokensEarned, type Rules} from './rules.ts'

export type Bot = (view: View) => Action

/** Plays textbook hit-or-stand blackjack and never touches an ability. */
export const noviceBot: Bot = view => {
  const {total, soft} = handScore(view.hand)
  const up = rankValue(view.up.rank)
  let hit: boolean
  if (soft) hit = total <= 17 || (total === 18 && (up >= 9 || up === 1))
  else if (total >= 17) hit = false
  else if (total >= 13) hit = up >= 7 || up === 1
  else if (total === 12) hit = !(up >= 4 && up <= 6)
  else hit = true
  return {type: hit ? 'hit' : 'stand'}
}

// A card is packed into one number: value * 8 + suit index, or value * 8 + 7
// when the card has no usable ability (its suit then doesn't matter).
const NO_ABILITY = 7
const valueOf = (code: number) => code >> 3
const suitOf = (code: number) => code & 7

type State = {
  hard: number
  aces: number
  count: number
  /** Codes of the cards whose ability is still unused, sorted. */
  live: number[]
  up: number
  originalUp: number
  /** Code of the known top card of the deck, or -1. */
  peek: number
  used: number
}

type Option = {kind: 'stand' | 'hit' | 'ability'; code: number; value: number}

/**
 * Picks the action with the best expected payout by searching ahead. `depth`
 * is how many unknown card draws it plans through; beyond that it assumes one
 * more plain hit at most. It knows the dealer's cheats.
 */
export class Solver {
  private readonly rules: Rules
  private readonly model: DealerModel
  private readonly draws: {code: number; weight: number}[]
  private readonly memo = new Map<string, number>()
  private readonly trackTokens: boolean
  private readonly trackOriginalUp: boolean

  constructor(rules: Rules) {
    this.rules = rules
    this.model = new DealerModel(rules)
    this.trackTokens = rules.tokensPerAbility > 0 || Number.isFinite(rules.abilitiesPerHand)
    this.trackOriginalUp = rules.holeMulliganChance > 0
    const weights = new Map<number, number>()
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        const code = this.codeOf(rank, suit)
        weights.set(code, (weights.get(code) ?? 0) + 1 / (SUITS.length * RANKS.length))
      }
    }
    this.draws = [...weights].map(([code, weight]) => ({code, weight}))
  }

  private codeOf(rank: (typeof RANKS)[number], suit: (typeof SUITS)[number]): number {
    const live = hasAbility({id: 0, rank, suit}, this.rules)
    return rankValue(rank) * 8 + (live ? SUITS.indexOf(suit) : NO_ABILITY)
  }

  private add(s: State, code: number): State {
    const v = valueOf(code)
    const live = suitOf(code) === NO_ABILITY ? s.live : [...s.live, code].sort((a, b) => a - b)
    return {...s, hard: s.hard + v, aces: s.aces + (v === 1 ? 1 : 0), count: s.count + 1, live, peek: -1}
  }

  /** The state after the card `code` has used its ability, before the ability's effect. */
  private spend(s: State, code: number): State {
    const live = [...s.live]
    live.splice(live.indexOf(code), 1)
    return {...s, live, used: s.used + 1}
  }

  private standValue(s: State, total: number): number {
    const tokens = tokensEarned(this.rules, s.used)
    const known = s.peek >= 0 ? valueOf(s.peek) : 0
    return this.model.standValue(total, this.model.dist(s.up, s.originalUp, tokens, known))
  }

  private value(s: State, depth: number): number {
    const key =
      `${depth},${s.hard},${s.aces},${s.count},${s.up},${this.trackOriginalUp ? s.originalUp : 0},` +
      `${s.peek},${this.trackTokens ? s.used : 0},${s.live.join('.')}`
    let best = this.memo.get(key)
    if (best !== undefined) return best
    best = -Infinity
    for (const option of this.options(s, depth)) if (option.value > best) best = option.value
    // Start over rather than outgrow what a Map can hold.
    if (this.memo.size > 4_000_000) this.memo.clear()
    this.memo.set(key, best)
    return best
  }

  private drawValue(s: State, depth: number): number {
    let value = 0
    for (const {code, weight} of this.draws) value += weight * this.value(this.add(s, code), depth)
    return value
  }

  private options(s: State, depth: number): Option[] {
    const {total} = score(s.hard, s.aces > 0)
    if (total > 21 && !this.rules.rescue) return [{kind: 'stand', code: 0, value: -1}]
    const options: Option[] = []

    if (total > 21) {
      options.push({kind: 'stand', code: 0, value: -1})
    } else {
      options.push({kind: 'stand', code: 0, value: this.standValue(s, total)})
      let hit = 0
      if (s.peek >= 0) {
        hit = this.value(this.add(s, s.peek), depth)
      } else if (depth > 0) {
        hit = this.drawValue(s, depth - 1)
      } else {
        // Out of planning depth: take one card and stand on whatever it gives.
        for (let v = 1; v <= 10; v++) {
          const next = score(s.hard + v, s.aces > 0 || v === 1).total
          hit += VALUE_WEIGHTS[v] * (next > 21 ? -1 : this.standValue(s, next))
        }
      }
      options.push({kind: 'hit', code: 0, value: hit})
    }

    let previous = -1
    for (const code of s.used < this.rules.abilitiesPerHand ? s.live : []) {
      if (code === previous) continue
      previous = code
      const v = valueOf(code)
      const base = this.spend(s, code)
      const without = {...base, hard: s.hard - v, aces: s.aces - (v === 1 ? 1 : 0), count: s.count - 1}
      let value: number | null = null
      switch (SUIT_INFO[SUITS[suitOf(code)]].ability) {
        case 'charge':
          value = this.value({...base, hard: s.hard + 1}, depth)
          break
        case 'ebb':
          value = this.value({...base, hard: s.hard - 2}, depth)
          break
        case 'compost':
          if (s.count >= 2) value = this.value(without, depth)
          break
        case 'gust':
          value = this.value(
            {...without, hard: without.hard + s.up, aces: without.aces + (s.up === 1 ? 1 : 0), count: s.count, up: v},
            depth,
          )
          break
        case 'recycle':
          if (s.peek >= 0) value = this.value(this.add(without, s.peek), depth)
          else if (depth > 0) value = this.drawValue(without, depth - 1)
          break
        case 'survey':
          if (s.peek < 0 && depth > 0) {
            value = 0
            for (const draw of this.draws) value += draw.weight * this.value({...base, peek: draw.code}, depth - 1)
          }
          break
      }
      if (value !== null) options.push({kind: 'ability', code, value})
    }
    return options
  }

  private stateOf(view: View): State {
    let hard = 0
    let aces = 0
    const live: number[] = []
    for (const {card, mod, spent} of view.hand) {
      hard += rankValue(card.rank) + mod
      if (card.rank === 'A') aces++
      if (!spent) live.push(rankValue(card.rank) * 8 + SUITS.indexOf(card.suit))
    }
    return {
      hard,
      aces,
      count: view.hand.length,
      live: live.sort((a, b) => a - b),
      up: rankValue(view.up.rank),
      originalUp: view.originalUp,
      peek: view.peek ? this.codeOf(view.peek.rank, view.peek.suit) : -1,
      used: view.abilitiesUsed,
    }
  }

  /**
   * The actions open to the player with their expected payouts, best first. At
   * depth 0, Survey and a Recycle into an unknown card can't be valued and are
   * left out.
   */
  evaluate(view: View, depth: number): Evaluation[] {
    const options = this.options(this.stateOf(view), depth)
    // Equal options can differ by a rounding error, so a later one only counts
    // as better if it wins by more than that. "Stand" comes first.
    let best = options[0]
    for (const option of options) if (option.value > best.value + 1e-12) best = option
    const ranked = [best, ...options.filter(option => option !== best).sort((a, b) => b.value - a.value)]
    return ranked.flatMap(({kind, code, value}) => {
      if (kind !== 'ability') return [{action: {type: kind}, value}]
      // Cards with the same value and suit share one option but are separate actions.
      const evaluations: Evaluation[] = []
      view.hand.forEach(({card, spent}, index) => {
        if (!spent && rankValue(card.rank) === valueOf(code) && SUITS.indexOf(card.suit) === suitOf(code)) {
          evaluations.push({action: {type: 'ability', index}, value})
        }
      })
      return evaluations
    })
  }

  decide(view: View, depth: number): Action {
    return this.evaluate(view, depth)[0].action
  }

  /**
   * How standing right now is expected to go, from what the player can see.
   * `dealer` lists the chance of each dealer result: totals 17 to 21, then 22,
   * a bust above 22, and a two-card 21. It assumes the dealer plays, which they
   * don't when the player is over 21.
   */
  standOutlook(view: View): {total: number; win: number; push: number; loss: number; dealer: number[]} {
    const state = this.stateOf(view)
    const {total} = score(state.hard, state.aces > 0)
    const known = state.peek >= 0 ? valueOf(state.peek) : 0
    const dist = this.model.dist(state.up, state.originalUp, tokensEarned(this.rules, state.used), known)
    return {total, ...this.model.standOdds(total, dist), dealer: [...dist]}
  }
}

export type Evaluation = {action: Action; value: number}

export type BotKind = 'novice' | 'casual' | 'expert'

/**
 * - novice: basic strategy, no abilities.
 * - casual: uses the abilities with a sure result, but doesn't plan around the next card.
 * - expert: plans `expertDepth` draws ahead and uses every ability.
 */
export const makeBot = (kind: BotKind, rules: Rules, expertDepth = 1): Bot => {
  if (kind === 'novice') return noviceBot
  const solver = new Solver(rules)
  const depth = kind === 'casual' ? 0 : expertDepth
  return view => solver.decide(view, depth)
}

// Maths for the dealer's side, assuming every draw comes from a full deck.
// The engine deals from a real deck; the bots use this to judge their options.

import type {Rules} from './rules.ts'

export type Score = {total: number; soft: boolean}

/** `hard` counts every ace as 1. One ace is raised to 11 when that fits. */
export const score = (hard: number, hasAce: boolean): Score =>
  hasAce && hard + 10 <= 21 ? {total: hard + 10, soft: true} : {total: hard, soft: false}

/** Chance of drawing each value 1..10 from a full deck. Index 0 is unused. */
export const VALUE_WEIGHTS: readonly number[] = [0, ...Array.from({length: 9}, () => 1 / 13), 4 / 13]

/**
 * How much the dealer likes a hole card next to their face-up card. Higher is
 * better. Used when the dealer cheats by choosing between two hole cards.
 *
 * A pat 17 or 18 loses to most hands a player stands on, so a good drawing hand
 * beats both, and 17 ranks below even a stiff hand. The exception is 17 with a
 * 6 up: the player then often stands on a stiff hand, which 17 beats.
 */
export const holeScore = (up: number, hole: number): number => {
  const {total, soft} = score(up + hole, up === 1 || hole === 1)
  if (total >= 19) return 100 + total
  if (total === 18) return 45
  if (total === 17) return up === 6 ? 58 : 30
  if (total === 11) return 80
  if (total === 10) return 75
  if (total === 9) return 65
  if (soft) return 60
  if (total === 8) return 56
  if (total <= 7) return 50
  return 52 - total
}

// Slots of a dealer outcome distribution.
const SLOT_22 = 5
const SLOT_BUST = 6
const SLOT_NATURAL = 7
const SLOTS = 8

const addScaled = (into: Float64Array, from: Float64Array, weight: number) => {
  for (let i = 0; i < SLOTS; i++) into[i] += from[i] * weight
}

export class DealerModel {
  private readonly rules: Rules
  private readonly holeDists = new Map<number, Float64Array>()
  private readonly playMemo = new Map<number, Float64Array>()
  private readonly distMemo = new Map<number, Float64Array>()

  constructor(rules: Rules) {
    this.rules = rules
  }

  /** Chance of each hole card value, given the card that was face up when it was dealt. */
  private holeDist(originalUp: number): Float64Array {
    let dist = this.holeDists.get(originalUp)
    if (dist) return dist
    dist = new Float64Array(11)
    const chance = this.rules.holeMulliganChance
    for (let a = 1; a <= 10; a++) {
      dist[a] += (1 - chance) * VALUE_WEIGHTS[a]
      if (chance === 0) continue
      for (let b = 1; b <= 10; b++) {
        const kept = holeScore(originalUp, b) > holeScore(originalUp, a) ? b : a
        dist[kept] += chance * VALUE_WEIGHTS[a] * VALUE_WEIGHTS[b]
      }
    }
    this.holeDists.set(originalUp, dist)
    return dist
  }

  /** The dealer draws to 17 from here. `known` is the next card if the player has seen it, else 0. */
  private play(hard: number, ace: boolean, tokens: number, luck: number, known: number): Float64Array {
    const key = (((hard * 2 + (ace ? 1 : 0)) * 32 + tokens) * 2 + luck) | 0
    if (known === 0) {
      const cached = this.playMemo.get(key)
      if (cached) return cached
    }
    const out = new Float64Array(SLOTS)
    const {total, soft} = score(hard, ace)
    if (total > 17 || (total === 17 && !(soft && this.rules.dealerHitsSoft17))) {
      out[total - 17] = 1
    } else {
      const from = known || 1
      const to = known || 10
      for (let v = from; v <= to; v++) {
        const weight = known ? 1 : VALUE_WEIGHTS[v]
        const nextAce = ace || v === 1
        const next = score(hard + v, nextAce).total
        if (next > 22 || (next === 22 && !this.rules.push22)) {
          const slot = next === 22 ? SLOT_22 : SLOT_BUST
          if (tokens > 0) {
            addScaled(out, this.play(hard, ace, tokens - 1, luck, 0), weight)
          } else if (luck > 0) {
            const chance = this.rules.bustRedrawChance
            addScaled(out, this.play(hard, ace, 0, 0, 0), weight * chance)
            out[slot] += weight * (1 - chance)
          } else {
            out[slot] += weight
          }
        } else if (next === 22) {
          out[SLOT_22] += weight
        } else {
          addScaled(out, this.play(hard + v, nextAce, tokens, luck, 0), weight)
        }
      }
    }
    if (known === 0) this.playMemo.set(key, out)
    return out
  }

  /**
   * Where the dealer ends up. Slots 0..4 are totals 17..21, then 22, a bust
   * above 22, and a two-card 21.
   */
  dist(up: number, originalUp: number, tokens: number, known: number): Float64Array {
    const t = Math.min(tokens, 31)
    const key = ((up * 11 + originalUp) * 32 + t) * 11 + known
    let out = this.distMemo.get(key)
    if (out) return out
    out = new Float64Array(SLOTS)
    const holes = this.holeDist(originalUp)
    const luck = this.rules.bustRedrawChance > 0 ? 1 : 0
    for (let hole = 1; hole <= 10; hole++) {
      const hard = up + hole
      const ace = up === 1 || hole === 1
      if (score(hard, ace).total === 21) out[SLOT_NATURAL] += holes[hole]
      else addScaled(out, this.play(hard, ace, t, luck, known), holes[hole])
    }
    this.distMemo.set(key, out)
    return out
  }

  /** Expected payout for a player who stands on `total` (21 or less, not a natural). */
  standValue(total: number, dist: Float64Array): number {
    let ev = dist[SLOT_BUST] - dist[SLOT_NATURAL]
    if (!this.rules.push22) ev += dist[SLOT_22]
    for (let t = 17; t <= 21; t++) {
      const p = dist[t - 17]
      if (total > t) ev += p
      else if (total < t || total <= this.rules.dealerWinsTiesUpTo) ev -= p
    }
    return ev
  }

  /** Chances of winning, pushing and losing for a player who stands on `total`. Over 21 always loses. */
  standOdds(total: number, dist: Float64Array): {win: number; push: number; loss: number} {
    if (total > 21) return {win: 0, push: 0, loss: 1}
    let win = dist[SLOT_BUST]
    let push = 0
    let loss = dist[SLOT_NATURAL]
    if (this.rules.push22) push += dist[SLOT_22]
    else win += dist[SLOT_22]
    for (let t = 17; t <= 21; t++) {
      const p = dist[t - 17]
      if (total > t) win += p
      else if (total === t && total > this.rules.dealerWinsTiesUpTo) push += p
      else loss += p
    }
    return {win, push, loss}
  }
}

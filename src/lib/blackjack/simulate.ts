import {mulberry32} from './cards.ts'
import {act, newShoe, startRound, viewOf} from './engine.ts'
import type {Bot} from './bots.ts'
import type {Rules} from './rules.ts'

export type Stats = {
  hands: number
  /** Share of hands won, including naturals. */
  win: number
  push: number
  loss: number
  /** Average winnings per hand, per unit bet. */
  ev: number
  /** Rough 95% margin on `ev`. */
  evMargin: number
  playerBust: number
  dealerBust: number
  abilitiesPerHand: number
  /** Share of hands where the dealer cheated in a way the player can see. */
  visibleCheat: number
  /** Share of hands where the dealer swapped their hole card. */
  hiddenCheat: number
}

export const simulate = (rules: Rules, bot: Bot, hands: number, seed = 1): Stats => {
  const rng = mulberry32(seed)
  const shoe = newShoe(rng)
  const count = {win: 0, push: 0, loss: 0, playerBust: 0, dealerBust: 0, abilities: 0, visible: 0, hidden: 0}
  let sum = 0
  let sumSquares = 0
  for (let i = 0; i < hands; i++) {
    const round = startRound(rules, shoe, rng)
    while (round.phase === 'player') act(round, bot(viewOf(round)), rng)
    const result = round.result!
    if (result.outcome === 'blackjack' || result.outcome === 'win') count.win++
    else count[result.outcome]++
    if (result.playerBust) count.playerBust++
    if (result.dealerBust) count.dealerBust++
    count.abilities += round.abilitiesUsed
    if (round.cheats.tokenRedraws + round.cheats.luckRedraws > 0) count.visible++
    if (round.cheats.mulligan) count.hidden++
    sum += result.payout
    sumSquares += result.payout ** 2
  }
  const ev = sum / hands
  const variance = sumSquares / hands - ev ** 2
  return {
    hands,
    win: count.win / hands,
    push: count.push / hands,
    loss: count.loss / hands,
    ev,
    evMargin: 1.96 * Math.sqrt(variance / hands),
    playerBust: count.playerBust / hands,
    dealerBust: count.dealerBust / hands,
    abilitiesPerHand: count.abilities / hands,
    visibleCheat: count.visible / hands,
    hiddenCheat: count.hidden / hands,
  }
}

import {mulberry32, type Rng} from '../lib/blackjack/cards.ts'
import {act, newShoe, startRound, type Action, type Round, type Shoe} from '../lib/blackjack/engine.ts'
import {makeRules, type Rules} from '../lib/blackjack/rules.ts'

export type Preset = {id: string; label: string; rules: Rules}

/** Rule sets from docs/blackjack.md. The first one is what the table plays. */
export const PRESETS: Preset[] = [
  {
    id: 'a',
    label: 'A: token per ability + 22 is a push',
    rules: makeRules({abilityRanks: 'court', tokensPerAbility: 1, push22: true}),
  },
  {
    id: 'b',
    label: 'B: token per ability + hole card pick 50%',
    rules: makeRules({abilityRanks: 'court', tokensPerAbility: 1, holeMulliganChance: 0.5}),
  },
  {
    id: 'c',
    label: 'C: token per ability + ties to dealer up to 18',
    rules: makeRules({abilityRanks: 'court', tokensPerAbility: 1, dealerWinsTiesUpTo: 18}),
  },
  {
    id: 'd',
    label: 'D: token per ability + bust redraw 25%',
    rules: makeRules({abilityRanks: 'court', tokensPerAbility: 1, bustRedrawChance: 0.25}),
  },
  {id: 'honest-court', label: 'Honest dealer, abilities on court cards', rules: makeRules({abilityRanks: 'court'})},
  {id: 'honest-all', label: 'Honest dealer, abilities on every card', rules: makeRules()},
]

/** A run of hands from one deck, with running totals. */
export type Session = {
  rules: Rules
  seed: number
  rng: Rng
  shoe: Shoe
  round: Round | null
  hands: number
  wins: number
  pushes: number
  losses: number
  /** Total winnings in bets. */
  net: number
}

export const newSession = (rules: Rules, seed = (Math.random() * 2 ** 32) >>> 0): Session => {
  const rng = mulberry32(seed)
  return {rules, seed, rng, shoe: newShoe(rng), round: null, hands: 0, wins: 0, pushes: 0, losses: 0, net: 0}
}

const record = (session: Session) => {
  const result = session.round?.result
  if (!result) return
  session.hands++
  session.net += result.payout
  if (result.outcome === 'push') session.pushes++
  else if (result.outcome === 'loss') session.losses++
  else session.wins++
}

export const deal = (session: Session) => {
  session.round = startRound(session.rules, session.shoe, session.rng)
  record(session)
}

export const play = (session: Session, action: Action) => {
  const round = session.round
  if (!round || round.phase !== 'player') return
  act(round, action, session.rng)
  record(session)
}

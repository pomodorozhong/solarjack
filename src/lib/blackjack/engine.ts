import {buildDeck, rankValue, shuffle, SUIT_INFO, type AbilityId, type Card, type Rng} from './cards.ts'
import {holeScore, score, type Score} from './model.ts'
import {hasAbility, tokensEarned, type Rules} from './rules.ts'

/** A card in the player's hand. */
export type HandCard = {
  card: Card
  /** Change to the card's value from its own ability. */
  mod: number
  /** True once the ability is used, or if the card never had one. */
  spent: boolean
}

export type Shoe = {cards: Card[]}

export type Action = {type: 'hit'} | {type: 'stand'} | {type: 'ability'; index: number}

export type Outcome = 'blackjack' | 'win' | 'push' | 'loss'

export type Result = {
  outcome: Outcome
  /** Winnings per unit bet: 1.5, 1, 0 or -1 with the default rules. */
  payout: number
  playerTotal: number
  dealerTotal: number
  playerBust: boolean
  dealerBust: boolean
  dealerNatural: boolean
}

export type RoundEvent =
  | {type: 'deal'}
  | {type: 'hit'; card: Card}
  | {type: 'ability'; ability: AbilityId; card: Card; drawn?: Card}
  | {type: 'reveal'; hole: Card}
  | {type: 'dealerDraw'; card: Card}
  | {type: 'dealerRedraw'; card: Card; paidWith: 'token' | 'luck'}

export type Round = {
  rules: Rules
  shoe: Shoe
  player: HandCard[]
  /** Index 0 is face up, index 1 is the hole card. */
  dealer: Card[]
  /** Value of the dealer's face-up card when the hole card was dealt. */
  originalUp: number
  /** True while the player knows the top card of the deck. */
  peeked: boolean
  abilitiesUsed: number
  tokensSpent: number
  natural: boolean
  phase: 'player' | 'done'
  cheats: {mulligan: boolean; tokenRedraws: number; luckRedraws: number}
  events: RoundEvent[]
  result: Result | null
}

/** Reshuffle before a hand if fewer cards than this are left. */
const RESHUFFLE_BELOW = 26

/** True if the deck will be reshuffled before the next hand. */
export const needsReshuffle = (shoe: Shoe): boolean => shoe.cards.length < RESHUFFLE_BELOW

export const newShoe = (rng: Rng): Shoe => ({cards: shuffle(buildDeck(), rng)})

export const handScore = (hand: readonly HandCard[]): Score => {
  let hard = 0
  let ace = false
  for (const {card, mod} of hand) {
    hard += rankValue(card.rank) + mod
    if (card.rank === 'A') ace = true
  }
  return score(hard, ace)
}

export const dealerScore = (cards: readonly Card[]): Score => {
  let hard = 0
  let ace = false
  for (const card of cards) {
    hard += rankValue(card.rank)
    if (card.rank === 'A') ace = true
  }
  return score(hard, ace)
}

export const dealerTokens = (round: Round): number =>
  tokensEarned(round.rules, round.abilitiesUsed) - round.tokensSpent

const toHandCard = (card: Card, rules: Rules): HandCard => ({card, mod: 0, spent: !hasAbility(card, rules)})

/** Shuffles every card that isn't in either hand back into an empty deck. */
const refillIfEmpty = (round: Round, rng: Rng) => {
  if (round.shoe.cards.length > 0) return
  const held = new Set([...round.player.map(({card}) => card.id), ...round.dealer.map(card => card.id)])
  round.shoe.cards = shuffle(
    buildDeck().filter(card => !held.has(card.id)),
    rng,
  )
}

const draw = (round: Round, rng: Rng): Card => {
  refillIfEmpty(round, rng)
  const card = round.shoe.cards.pop()
  if (!card) throw new Error('The deck ran out of cards')
  round.peeked = false
  return card
}

export const startRound = (rules: Rules, shoe: Shoe, rng: Rng): Round => {
  if (needsReshuffle(shoe)) shoe.cards = shuffle(buildDeck(), rng)
  const round: Round = {
    rules,
    shoe,
    player: [],
    dealer: [],
    originalUp: 0,
    peeked: false,
    abilitiesUsed: 0,
    tokensSpent: 0,
    natural: false,
    phase: 'player',
    cheats: {mulligan: false, tokenRedraws: 0, luckRedraws: 0},
    events: [{type: 'deal'}],
    result: null,
  }
  round.player.push(toHandCard(draw(round, rng), rules))
  const up = draw(round, rng)
  round.player.push(toHandCard(draw(round, rng), rules))
  let hole = draw(round, rng)
  round.originalUp = rankValue(up.rank)

  // Cheat: the dealer looks at a second hole card and keeps the one they like more.
  if (rules.holeMulliganChance > 0 && rng() < rules.holeMulliganChance) {
    const other = draw(round, rng)
    if (holeScore(round.originalUp, rankValue(other.rank)) > holeScore(round.originalUp, rankValue(hole.rank))) {
      hole = other
      round.cheats.mulligan = true
    }
  }
  round.dealer.push(up, hole)

  if (handScore(round.player).total === 21) {
    round.natural = true
    finish(round, rng)
  }
  return round
}

export const abilityOf = (handCard: HandCard): AbilityId | null =>
  handCard.spent ? null : SUIT_INFO[handCard.card.suit].ability

const canUse = (round: Round, index: number): boolean => {
  const ability = abilityOf(round.player[index])
  if (!ability || round.abilitiesUsed >= round.rules.abilitiesPerHand) return false
  if (ability === 'compost') return round.player.length >= 2
  if (ability === 'survey') return !round.peeked
  return true
}

export const legalActions = (round: Round): Action[] => {
  if (round.phase !== 'player') return []
  const actions: Action[] = [{type: 'stand'}]
  if (handScore(round.player).total <= 21) actions.push({type: 'hit'})
  round.player.forEach((_, index) => {
    if (canUse(round, index)) actions.push({type: 'ability', index})
  })
  return actions
}

const useAbility = (round: Round, index: number, rng: Rng) => {
  const handCard = round.player[index]
  const ability = abilityOf(handCard)
  if (!ability || !canUse(round, index)) throw new Error('That ability cannot be used now')
  const event: RoundEvent = {type: 'ability', ability, card: handCard.card}
  handCard.spent = true
  switch (ability) {
    case 'charge':
      handCard.mod += 1
      break
    case 'ebb':
      handCard.mod -= 2
      break
    case 'compost':
      round.player.splice(index, 1)
      break
    case 'recycle':
      event.drawn = draw(round, rng)
      round.player.splice(index, 1, toHandCard(event.drawn, round.rules))
      break
    case 'survey':
      refillIfEmpty(round, rng)
      round.peeked = true
      break
    case 'gust': {
      const taken = round.dealer[0]
      round.dealer[0] = handCard.card
      round.player[index] = {card: taken, mod: 0, spent: true}
      break
    }
  }
  round.abilitiesUsed++
  round.events.push(event)
}

export const act = (round: Round, action: Action, rng: Rng): void => {
  if (round.phase !== 'player') throw new Error('The round is over')
  if (action.type === 'stand') {
    finish(round, rng)
    return
  }
  if (action.type === 'hit') {
    if (handScore(round.player).total > 21) throw new Error('Cannot hit while over 21')
    const card = draw(round, rng)
    round.player.push(toHandCard(card, round.rules))
    round.events.push({type: 'hit', card})
  } else {
    useAbility(round, action.index, rng)
  }
  // Over 21 with no way back ends the hand.
  if (handScore(round.player).total > 21) {
    const canRecover = round.rules.rescue && round.player.some((_, index) => canUse(round, index))
    if (!canRecover) finish(round, rng)
  }
}

const playDealer = (round: Round, rng: Rng) => {
  const {rules, dealer} = round
  let luckLeft = rules.bustRedrawChance > 0
  for (;;) {
    const {total, soft} = dealerScore(dealer)
    if (total > 17 || (total === 17 && !(soft && rules.dealerHitsSoft17))) return
    const card = draw(round, rng)
    dealer.push(card)
    const next = dealerScore(dealer).total
    const bust = next > 22 || (next === 22 && !rules.push22)
    if (!bust) {
      round.events.push({type: 'dealerDraw', card})
      continue
    }
    // Cheat: throw the busting card away and draw again.
    if (dealerTokens(round) > 0) {
      round.tokensSpent++
      round.cheats.tokenRedraws++
      dealer.pop()
      round.events.push({type: 'dealerRedraw', card, paidWith: 'token'})
    } else if (luckLeft && rng() < rules.bustRedrawChance) {
      luckLeft = false
      round.cheats.luckRedraws++
      dealer.pop()
      round.events.push({type: 'dealerRedraw', card, paidWith: 'luck'})
    } else {
      round.events.push({type: 'dealerDraw', card})
      return
    }
  }
}

const finish = (round: Round, rng: Rng) => {
  const {rules} = round
  round.phase = 'done'
  round.events.push({type: 'reveal', hole: round.dealer[1]})
  const playerTotal = handScore(round.player).total
  const playerBust = playerTotal > 21
  if (!playerBust && !round.natural) playDealer(round, rng)

  const dealerTotal = dealerScore(round.dealer).total
  const dealerNatural = round.dealer.length === 2 && dealerTotal === 21
  const dealerBust = dealerTotal > 22 || (dealerTotal === 22 && !rules.push22)

  let outcome: Outcome
  if (playerBust) outcome = 'loss'
  else if (round.natural) outcome = dealerNatural ? 'push' : 'blackjack'
  else if (dealerNatural) outcome = 'loss'
  else if (dealerBust) outcome = 'win'
  else if (dealerTotal === 22) outcome = 'push'
  else if (playerTotal > dealerTotal) outcome = 'win'
  else if (playerTotal < dealerTotal) outcome = 'loss'
  else outcome = playerTotal <= rules.dealerWinsTiesUpTo ? 'loss' : 'push'

  const payout = {blackjack: rules.naturalPayout, win: 1, push: 0, loss: -1}[outcome]
  round.result = {outcome, payout, playerTotal, dealerTotal, playerBust, dealerBust, dealerNatural}
}

/** What the player is allowed to know. Bots decide from this, never from the round itself. */
export type View = {
  rules: Rules
  hand: readonly HandCard[]
  up: Card
  originalUp: number
  /** The top card of the deck, if the player has looked at it. */
  peek: Card | null
  abilitiesUsed: number
  legal: Action[]
}

export const viewOf = (round: Round): View => ({
  rules: round.rules,
  hand: round.player,
  up: round.dealer[0],
  originalUp: round.originalUp,
  peek: round.peeked ? round.shoe.cards[round.shoe.cards.length - 1] : null,
  abilitiesUsed: round.abilitiesUsed,
  legal: legalActions(round),
})

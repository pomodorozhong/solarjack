import assert from 'node:assert/strict'
import {test} from 'node:test'
import {buildDeck, mulberry32, type Card, type Rank, type Suit} from '../src/lib/blackjack/cards.ts'
import {act, dealerTokens, handScore, legalActions, startRound, viewOf, type Round} from '../src/lib/blackjack/engine.ts'
import {makeBot} from '../src/lib/blackjack/bots.ts'
import {DealerModel} from '../src/lib/blackjack/model.ts'
import {makeRules, type Rules} from '../src/lib/blackjack/rules.ts'
import {simulate} from '../src/lib/blackjack/simulate.ts'

const rng = mulberry32(7)

/**
 * Starts a round with the named cards on top of the deck, in deal order:
 * player, dealer face-up, player, dealer hole, then whatever is drawn next.
 */
const deal = (rules: Partial<Rules>, ...top: string[]): Round => {
  const deck = buildDeck()
  const picked: Card[] = top.map(name => {
    const [rank, suit] = name.split(' ') as [Rank, Suit]
    const at = deck.findIndex(card => card.rank === rank && card.suit === suit)
    assert.notEqual(at, -1, `no card ${name}`)
    return deck.splice(at, 1)[0]
  })
  return startRound(makeRules(rules), {cards: [...deck, ...picked.reverse()]}, rng)
}

const use = (round: Round, index: number) => act(round, {type: 'ability', index}, rng)
const total = (round: Round) => handScore(round.player).total

test('aces count 11 only while that fits', () => {
  const round = deal({abilityRanks: 'none'}, 'A solar', '5 wind', '6 solar', '9 wind', '9 tidal')
  assert.deepEqual(handScore(round.player), {total: 17, soft: true})
  act(round, {type: 'hit'}, rng)
  assert.deepEqual(handScore(round.player), {total: 16, soft: false})
})

test('a natural pays 3 to 2 and ends the hand at once', () => {
  const round = deal({}, 'A solar', '5 wind', 'K solar', '9 wind')
  assert.equal(round.result?.outcome, 'blackjack')
  assert.equal(round.result?.payout, 1.5)
})

test('charge adds 1 and ebb takes 2, each once', () => {
  const round = deal({}, '9 solar', '5 wind', '8 tidal', '9 wind')
  use(round, 0)
  assert.equal(total(round), 18)
  use(round, 1)
  assert.equal(total(round), 16)
  assert.deepEqual(
    legalActions(round).filter(action => action.type === 'ability'),
    [],
  )
})

test('compost removes the card and can rescue a bust', () => {
  const round = deal({}, '9 biomass', '5 wind', '8 solar', '9 wind', 'K tidal')
  act(round, {type: 'hit'}, rng)
  assert.equal(total(round), 27)
  assert.equal(round.phase, 'player')
  use(round, 0)
  assert.equal(total(round), 18)
  assert.equal(round.player.length, 2)
})

test('without the rescue rule, going over 21 ends the hand', () => {
  const round = deal({rescue: false}, '9 biomass', '5 wind', '8 solar', '9 wind', 'K tidal')
  act(round, {type: 'hit'}, rng)
  assert.equal(round.result?.outcome, 'loss')
})

test('recycle swaps the card for the top of the deck, and survey shows it first', () => {
  const round = deal({}, '6 recycle', '5 wind', '9 geothermal', '9 wind', '2 solar')
  assert.equal(viewOf(round).peek, null)
  use(round, 1)
  assert.equal(viewOf(round).peek?.rank, '2')
  use(round, 0)
  assert.equal(total(round), 11)
  assert.equal(viewOf(round).peek, null)
  // The new card arrives with its own ability.
  assert.equal(round.player[0].spent, false)
})

test("gust trades a card with the dealer's face-up card", () => {
  const round = deal({}, '6 wind', 'K solar', '9 tidal', '7 biomass')
  use(round, 0)
  assert.equal(total(round), 19)
  assert.equal(round.dealer[0].rank, '6')
  assert.equal(round.player[0].spent, true)
})

test('the per-hand ability limit is enforced', () => {
  const round = deal({abilitiesPerHand: 1}, '9 solar', '5 wind', '8 tidal', '9 wind')
  use(round, 0)
  assert.throws(() => use(round, 1))
})

test('the dealer earns a token per ability and spends it to undo a bust', () => {
  // Dealer has 16, draws a king (bust), pays a token, then draws a 4 for 20.
  const round = deal({tokensPerAbility: 1}, '9 solar', '6 wind', '9 tidal', 'K wind', 'K biomass', '4 biomass')
  use(round, 0)
  assert.equal(dealerTokens(round), 1)
  act(round, {type: 'stand'}, rng)
  assert.equal(round.cheats.tokenRedraws, 1)
  assert.equal(round.result?.dealerTotal, 20)
  assert.equal(round.result?.outcome, 'loss')
})

test('an honest dealer busts on the same cards', () => {
  const round = deal({}, '9 solar', '6 wind', '9 tidal', 'K wind', 'K biomass', '4 biomass')
  act(round, {type: 'stand'}, rng)
  assert.equal(round.result?.outcome, 'win')
})

test('tie and 22 rules change the result', () => {
  const tie = ['K solar', '9 wind', '8 tidal', '9 biomass']
  assert.equal(standAt(deal({abilityRanks: 'none'}, ...tie)), 'push')
  assert.equal(standAt(deal({abilityRanks: 'none', dealerWinsTiesUpTo: 18}, ...tie)), 'loss')
  assert.equal(standAt(deal({abilityRanks: 'none', dealerWinsTiesUpTo: 17}, ...tie)), 'push')
  const twentyTwo = ['K solar', '6 wind', '8 tidal', '6 biomass', 'K wind']
  assert.equal(standAt(deal({abilityRanks: 'none'}, ...twentyTwo)), 'win')
  assert.equal(standAt(deal({abilityRanks: 'none', push22: true}, ...twentyTwo)), 'push')
})

const standAt = (round: Round) => {
  act(round, {type: 'stand'}, rng)
  return round.result?.outcome
}

test('the dealer model matches the well-known bust chances', () => {
  const dist = new DealerModel(makeRules()).dist(6, 6, 0, 0)
  // Showing a 6 the dealer busts about 42% of the time.
  assert.ok(Math.abs(dist[5] + dist[6] - 0.42) < 0.01)
  assert.ok(Math.abs(dist.reduce((a, b) => a + b, 0) - 1) < 1e-9)
})

test('simulations repeat exactly for the same seed, and skill pays', () => {
  const rules = makeRules({abilityRanks: 'court', tokensPerAbility: 1, push22: true})
  const novice = simulate(rules, makeBot('novice', rules), 20_000, 3)
  assert.deepEqual(novice, simulate(rules, makeBot('novice', rules), 20_000, 3))
  const expert = simulate(rules, makeBot('expert', rules), 20_000, 3)
  assert.ok(expert.ev > novice.ev + 0.05)
})

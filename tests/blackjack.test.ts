import assert from 'node:assert/strict'
import {test} from 'node:test'
import {buildDeck, mulberry32, type Card, type Rank, type Suit} from '../src/lib/blackjack/cards.ts'
import {act, dealerTokens, handScore, legalActions, needsReshuffle, startRound, viewOf, type Round} from '../src/lib/blackjack/engine.ts'
import {makeBot} from '../src/lib/blackjack/bots.ts'
import {DealerModel, holeScore} from '../src/lib/blackjack/model.ts'
import {makeRules, type Rules} from '../src/lib/blackjack/rules.ts'
import {simulate} from '../src/lib/blackjack/simulate.ts'
import {deal as dealSession, newSession, play, PRESETS} from '../src/ui/session.ts'
import {Solver} from '../src/lib/blackjack/bots.ts'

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

/** Leaves only this many cards in the deck, as at the end of a very long hand. */
const drainTo = (round: Round, left: number) => {
  round.shoe.cards = round.shoe.cards.slice(round.shoe.cards.length - left)
}

const assertNoHeldCardInDeck = (round: Round) => {
  const held = new Set([...round.player.map(({card}) => card.id), ...round.dealer.map(card => card.id)])
  assert.ok(round.shoe.cards.every(card => !held.has(card.id)))
}

test('a deck that runs out mid-hand is refilled with the cards not in play', () => {
  const hit = deal({}, '2 solar', '5 wind', '3 solar', '9 wind')
  drainTo(hit, 0)
  act(hit, {type: 'hit'}, rng)
  assert.equal(hit.player.length, 3)
  assert.equal(hit.shoe.cards.length, 78 - 5)
  assertNoHeldCardInDeck(hit)

  // The dealer has 5 and must draw.
  const stand = deal({}, 'K solar', '2 wind', '9 solar', '3 wind')
  drainTo(stand, 0)
  act(stand, {type: 'stand'}, rng)
  assert.ok(stand.result)
  assertNoHeldCardInDeck(stand)
})

test('survey on an empty deck shows the card that is drawn next', () => {
  const round = deal({}, '2 geothermal', '5 wind', '3 solar', '9 wind')
  drainTo(round, 0)
  use(round, 0)
  const {peek} = viewOf(round)
  assert.ok(peek)
  act(round, {type: 'hit'}, rng)
  assert.equal(round.player[2].card, peek)
})

test('the hole card pick keeps the hand that is really better for the dealer', () => {
  const better = (up: number, hole: number, other: number) =>
    assert.ok(holeScore(up, hole) > holeScore(up, other), `${up} up: ${hole} should beat ${other}`)
  // A pat 17 loses to almost any hand the player stands on, so 9, 10, 11 and even stiff hands beat it.
  better(7, 4, 10)
  better(7, 2, 10)
  better(8, 3, 9)
  better(9, 2, 8)
  better(10, 6, 7)
  better(1, 5, 6)
  // An 18 is worse than drawing to 11, but better than a stiff hand.
  better(8, 3, 10)
  better(9, 9, 3)
  // Against a 6 the player often stands on a stiff hand, so there a 17 is good.
  better(6, 1, 10)
  better(6, 5, 1)

  // In play: 9 up, first hole card 8 (17), second 2 (11).
  const round = deal({holeMulliganChance: 1}, 'K solar', '9 wind', '8 tidal', '8 biomass', '2 wind')
  assert.equal(round.dealer[1].rank, '2')
  assert.equal(round.cheats.mulligan, true)
})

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

test('the solver lists every legal action with a value, best first', () => {
  const rules = makeRules({tokensPerAbility: 1})
  const round = deal({tokensPerAbility: 1}, 'K solar', '6 wind', 'Q tidal', '9 wind')
  const view = viewOf(round)
  const evaluations = new Solver(rules).evaluate(view, 1)
  assert.equal(evaluations.length, view.legal.length)
  // Charging the king makes 21, which beats standing on 20 even after arming the dealer.
  assert.deepEqual(evaluations[0].action, {type: 'ability', index: 0})
  for (let i = 1; i < evaluations.length; i++) assert.ok(evaluations[i - 1].value >= evaluations[i].value)
})

test('stand odds add up and agree with the stand value', () => {
  const rules = makeRules({push22: true, dealerWinsTiesUpTo: 17})
  const model = new DealerModel(rules)
  for (const total of [12, 17, 19, 21]) {
    const dist = model.dist(10, 10, 0, 0)
    const odds = model.standOdds(total, dist)
    assert.ok(Math.abs(odds.win + odds.push + odds.loss - 1) < 1e-9)
    assert.ok(Math.abs(odds.win - odds.loss - model.standValue(total, dist)) < 1e-9)
  }
})

test('the solver keeps the first of two equal actions despite rounding errors', () => {
  // 22 with abilities that can't save the hand: every action loses, so give up.
  const rules: Partial<Rules> = {abilityRanks: 'court', tokensPerAbility: 1, push22: true}
  const round = deal(rules, 'K solar', '6 wind', '2 biomass', '9 wind', 'J geothermal')
  act(round, {type: 'hit'}, rng)
  const solver = new Solver(makeRules(rules))
  assert.deepEqual(solver.decide(viewOf(round), 1), {type: 'stand'})
  assert.deepEqual(solver.evaluate(viewOf(round), 1)[0].action, {type: 'stand'})
})

test('the solver lists cards that share value and suit separately, and skips spent ones', () => {
  const round = deal({}, 'K tidal', '6 wind', 'Q tidal', '9 wind')
  const solver = new Solver(makeRules())
  const indexes = () =>
    solver.evaluate(viewOf(round), 1).flatMap(({action}) => (action.type === 'ability' ? [action.index] : []))
  assert.deepEqual(indexes(), [0, 1])
  use(round, 0)
  assert.deepEqual(indexes(), [1])
})

test('stand odds are never negative', () => {
  for (const {rules} of PRESETS) {
    const model = new DealerModel(rules)
    for (let up = 1; up <= 10; up++) {
      for (let total = 2; total <= 21; total++) {
        const {win, push, loss} = model.standOdds(total, model.dist(up, up, 0, 0))
        assert.ok(win >= 0 && push >= 0 && loss >= 0, `${total} against ${up}`)
        assert.ok(Math.abs(win + push + loss - 1) < 1e-9)
      }
    }
  }
})

test('a deck reports when the next hand will reshuffle it', () => {
  const round = deal({}, '2 solar', '5 wind', '3 solar', '9 wind')
  drainTo(round, 26)
  assert.equal(needsReshuffle(round.shoe), false)
  drainTo(round, 25)
  assert.equal(needsReshuffle(round.shoe), true)
})

test('a session counts each finished hand once', () => {
  const session = newSession(PRESETS[0].rules, 11)
  for (let i = 0; i < 200; i++) {
    dealSession(session)
    while (session.round?.phase === 'player') play(session, {type: 'stand'})
  }
  assert.equal(session.hands, 200)
  assert.equal(session.wins + session.pushes + session.losses, 200)
  // The same seed and actions replay the same hands.
  const again = newSession(PRESETS[0].rules, 11)
  for (let i = 0; i < 200; i++) {
    dealSession(again)
    while (again.round?.phase === 'player') play(again, {type: 'stand'})
  }
  assert.equal(again.net, session.net)
})

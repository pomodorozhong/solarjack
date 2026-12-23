// Compares rule sets by playing many hands with computer players.
//
//   node sim/run.ts [hands] [expertDepth] [section...]
//
// Sections: edge, suits, cheats, cheats-all, mix. With none given, all of them run.

import {SUITS, SUIT_INFO} from '../src/lib/blackjack/cards.ts'
import {makeBot, type BotKind} from '../src/lib/blackjack/bots.ts'
import {makeRules, type Rules} from '../src/lib/blackjack/rules.ts'
import {simulate} from '../src/lib/blackjack/simulate.ts'

declare const process: {argv: string[]}

const [handsArg, depthArg, ...sections] = process.argv.slice(2)
const hands = Number(handsArg) || 100_000
const depth = Number(depthArg) || 1
const wants = (name: string) => sections.length === 0 || sections.includes(name)

const pct = (x: number) => `${(x * 100).toFixed(1)}%`
const signed = (x: number) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(1)}%`

const table = (title: string, rows: [string, Partial<Rules>][], bots: BotKind[]) => {
  console.log(`\n### ${title}\n`)
  console.log('| Rules | Player | Win | Push | Loss | EV | Abilities/hand | Seen cheat | Hidden cheat |')
  console.log('|---|---|---|---|---|---|---|---|---|')
  for (const [label, patch] of rows) {
    const rules = makeRules(patch)
    for (const kind of bots) {
      const s = simulate(rules, makeBot(kind, rules, depth), hands)
      console.log(
        `| ${label} | ${kind} | ${pct(s.win)} | ${pct(s.push)} | ${pct(s.loss)} | ${signed(s.ev)} ±${(s.evMargin * 100).toFixed(1)} ` +
          `| ${s.abilitiesPerHand.toFixed(2)} | ${pct(s.visibleCheat)} | ${pct(s.hiddenCheat)} |`,
      )
    }
  }
}

const ALL: BotKind[] = ['novice', 'casual', 'expert']
console.log(`${hands.toLocaleString('en')} hands per row, expert plans ${depth} draw(s) ahead.`)

if (wants('edge')) {
  table(
    'Player edge with an honest dealer',
    [
      ['No abilities', {abilityRanks: 'none'}],
      ['Abilities on court cards (A, J, Q, K)', {abilityRanks: 'court'}],
      ['Abilities on number cards (2 to 10)', {abilityRanks: 'numbers'}],
      ['Abilities on every card', {abilityRanks: 'all'}],
      ['Every card, no rescue when over 21', {abilityRanks: 'all', rescue: false}],
      ['Every card, 2 abilities per hand', {abilitiesPerHand: 2}],
      ['Every card, 1 ability per hand', {abilitiesPerHand: 1}],
      ['Number cards, 1 ability per hand', {abilityRanks: 'numbers', abilitiesPerHand: 1}],
      ['Court cards, 1 ability per hand', {abilityRanks: 'court', abilitiesPerHand: 1}],
    ],
    ALL,
  )
}

if (wants('suits')) {
  table(
    'One suit at a time (abilities on every card, honest dealer)',
    SUITS.map(suit => [`${SUIT_INFO[suit].name}: ${SUIT_INFO[suit].abilityName}`, {activeSuits: [suit]}]),
    ['casual', 'expert'],
  )
}

const cheats: [string, Partial<Rules>][] = [
  ['Honest dealer', {}],
  ['Dealer wins ties up to 17', {dealerWinsTiesUpTo: 17}],
  ['Dealer wins ties up to 18', {dealerWinsTiesUpTo: 18}],
  ['Dealer wins every tie', {dealerWinsTiesUpTo: 21}],
  ['Dealer 22 is a push', {push22: true}],
  ['Hole card pick, 50%', {holeMulliganChance: 0.5}],
  ['Hole card pick, always', {holeMulliganChance: 1}],
  ['Bust redraw, 50%', {bustRedrawChance: 0.5}],
  ['Bust redraw, always', {bustRedrawChance: 1}],
  ['Token per ability', {tokensPerAbility: 1}],
  ['2 tokens per ability', {tokensPerAbility: 2}],
  ['Token per ability, plus 1 to start', {tokensPerAbility: 1, startingTokens: 1}],
]
const withBase = (base: Partial<Rules>, rows: [string, Partial<Rules>][]): [string, Partial<Rules>][] =>
  rows.map(([label, patch]) => [label, {...base, ...patch}])

if (wants('cheats')) {
  table('One cheat at a time, abilities on court cards only', withBase({abilityRanks: 'court'}, cheats), ALL)
}

if (wants('cheats-all')) {
  table('One cheat at a time, abilities on every card', withBase({}, cheats), ALL)
}

if (wants('mix')) {
  table(
    'Combinations, abilities on court cards only',
    withBase({abilityRanks: 'court'}, [
      ['Token per ability + ties up to 17', {tokensPerAbility: 1, dealerWinsTiesUpTo: 17}],
      ['Token per ability + ties up to 18', {tokensPerAbility: 1, dealerWinsTiesUpTo: 18}],
      ['Token per ability + push 22', {tokensPerAbility: 1, push22: true}],
      ['Token per ability + hole pick 50%', {tokensPerAbility: 1, holeMulliganChance: 0.5}],
      ['Token per ability + bust redraw 25%', {tokensPerAbility: 1, bustRedrawChance: 0.25}],
      ['2 tokens per ability + ties up to 17', {tokensPerAbility: 2, dealerWinsTiesUpTo: 17}],
      ['2 tokens per ability + push 22', {tokensPerAbility: 2, push22: true}],
      ['Push 22 + ties up to 17', {push22: true, dealerWinsTiesUpTo: 17}],
    ]),
    ALL,
  )
}

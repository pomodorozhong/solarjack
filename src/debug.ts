// The debug table: everything the engine knows, plus what the solver thinks.

import './style.css'
import {SUIT_INFO} from './lib/blackjack/cards.ts'
import {Solver, type Evaluation} from './lib/blackjack/bots.ts'
import {
  abilityOf,
  dealerScore,
  dealerTokens,
  handScore,
  needsReshuffle,
  viewOf,
  type Action,
  type Round,
  type RoundEvent,
} from './lib/blackjack/engine.ts'
import {button, cardFace, cardName, h, handCardFace, percent, resultText, signedPercent} from './ui/dom.ts'
import {deal, newSession, play, PRESETS, type Preset, type Session} from './ui/session.ts'

const root = document.getElementById('app')!

let preset: Preset = PRESETS[0]
let depth = 1
let session: Session = newSession(preset.rules)
let solver = new Solver(preset.rules)

const restart = (seed?: number) => {
  session = newSession(preset.rules, seed)
  solver = new Solver(preset.rules)
  rerender()
}

const FLAT = 'px-3 py-1 text-sm font-semibold disabled:opacity-40'
const PRIMARY = `${FLAT} bg-emerald-600 text-white hover:bg-emerald-500`
const SECONDARY = `${FLAT} bg-slate-700 text-slate-100 hover:bg-slate-600`
const PANEL = 'flex flex-col gap-2 border border-slate-800 p-3'
const LABEL = 'text-xs font-semibold tracking-wide text-slate-400 uppercase'
const INPUT = 'bg-slate-800 px-2 py-1 text-sm text-slate-100'
const CELL = 'border-b border-slate-800 px-2 py-1 text-left'

const rerender = () => root.replaceChildren(...render())

const panel = (title: string, ...children: (Node | string | null | false)[]) =>
  h('section', PANEL, h('h2', LABEL, title), ...children)

const table = (head: string[], rows: (Node | string)[][]) =>
  h(
    'table',
    'w-full text-sm',
    h('thead', '', h('tr', '', ...head.map(text => h('th', `${CELL} text-slate-400`, text)))),
    h('tbody', '', ...rows.map(row => h('tr', '', ...row.map(cell => h('td', CELL, cell))))),
  )

const actionLabel = (round: Round, action: Action): string => {
  if (action.type !== 'ability') return action.type === 'hit' ? 'Hit' : 'Stand'
  const {card} = round.player[action.index]
  return `${SUIT_INFO[card.suit].abilityName} on ${cardName(card)}`
}

const eventText = (event: RoundEvent): string => {
  switch (event.type) {
    case 'deal':
      return 'Cards dealt'
    case 'hit':
      return `Player hits: ${cardName(event.card)}`
    case 'ability':
      return (
        `Player uses ${SUIT_INFO[event.card.suit].abilityName} on ${cardName(event.card)}` +
        (event.drawn ? `, draws ${cardName(event.drawn)}` : '')
      )
    case 'reveal':
      return `Dealer reveals ${cardName(event.hole)}`
    case 'dealerDraw':
      return `Dealer draws ${cardName(event.card)}`
    case 'dealerRedraw':
      return `CHEAT: dealer throws away ${cardName(event.card)} (paid with ${event.paidWith})`
  }
}

const controls = (): HTMLElement => {
  const presetSelect = h('select', INPUT)
  for (const option of PRESETS) presetSelect.append(new Option(option.label, option.id, false, option === preset))
  presetSelect.addEventListener('change', () => {
    preset = PRESETS.find(option => option.id === presetSelect.value) ?? PRESETS[0]
    restart()
  })

  const depthSelect = h('select', INPUT)
  for (const value of [0, 1, 2]) {
    depthSelect.append(new Option(`Solver plans ${value} draw${value === 1 ? '' : 's'} ahead`, `${value}`, false, value === depth))
  }
  depthSelect.addEventListener('change', () => {
    depth = Number(depthSelect.value)
    rerender()
  })

  const seedInput = h('input', `${INPUT} w-32`)
  seedInput.value = `${session.seed}`
  seedInput.title = 'Seed of the current deck. The same seed and the same actions replay the same hands.'

  return h(
    'div',
    'flex flex-wrap items-center gap-2',
    presetSelect,
    depthSelect,
    seedInput,
    button('New deck from seed', SECONDARY, () => restart(Number(seedInput.value) >>> 0)),
    button('New random deck', SECONDARY, () => restart()),
  )
}

const render = (): HTMLElement[] => {
  const {round} = session
  const header = h(
    'header',
    'flex flex-wrap items-baseline justify-between gap-2',
    h('h1', 'text-xl font-semibold', 'Solarjack debug'),
    link('./', 'Player table'),
  )
  const top = [header, controls()]

  const stats = panel(
    'Session',
    table(
      ['Hands', 'Win', 'Push', 'Loss', 'Net (bets)', 'EV per hand'],
      [
        [
          `${session.hands}`,
          `${session.wins}`,
          `${session.pushes}`,
          `${session.losses}`,
          session.net.toFixed(1),
          session.hands ? signedPercent(session.net / session.hands) : '-',
        ],
      ],
    ),
  )
  // JSON has no Infinity and would print it as null.
  const rulesText = JSON.stringify(session.rules, (_, value) => (value === Infinity ? 'unlimited' : value), 2)
  const rules = panel('Rules', h('pre', 'overflow-x-auto text-xs text-slate-300', rulesText))

  if (!round) {
    return [...top, h('div', '', button('Deal', PRIMARY, () => (deal(session), rerender()))), stats, rules]
  }

  const over = round.phase === 'done'
  const view = viewOf(round)
  const evaluations: Evaluation[] = over ? [] : solver.evaluate(view, depth)
  const act = (action: Action) => (play(session, action), rerender())

  const buttons = h('div', 'flex flex-wrap gap-2')
  if (over) {
    buttons.append(button('Deal again', PRIMARY, () => (deal(session), rerender())))
  } else {
    buttons.append(
      button(`Play best: ${actionLabel(round, evaluations[0].action)}`, PRIMARY, () => act(evaluations[0].action)),
      button('Play best to the end', SECONDARY, () => {
        while (round.phase === 'player') play(session, solver.decide(viewOf(round), depth))
        rerender()
      }),
    )
  }

  const dealerTotal = dealerScore(round.dealer)
  const dealer = panel(
    `Dealer · ${dealerTotal.soft ? 'soft ' : ''}${dealerTotal.total}${over ? '' : ' (hole card shown for debugging)'}`,
    h('div', 'flex flex-wrap gap-2', ...round.dealer.map(card => cardFace(card))),
    table(
      ['Tokens left', 'Tokens spent', 'Face-up value at deal', 'Hole card swapped', 'Token redraws', 'Luck redraws'],
      [
        [
          `${dealerTokens(round)}`,
          `${round.tokensSpent}`,
          `${round.originalUp}`,
          round.cheats.mulligan ? 'yes' : 'no',
          `${round.cheats.tokenRedraws}`,
          `${round.cheats.luckRedraws}`,
        ],
      ],
    ),
  )

  const playerTotal = handScore(round.player)
  const player = panel(
    `Player · ${playerTotal.soft ? 'soft ' : ''}${playerTotal.total}`,
    h(
      'div',
      'flex flex-wrap gap-2',
      ...round.player.map(handCard =>
        h(
          'div',
          'flex flex-col gap-1',
          handCardFace(handCard),
          h('span', 'text-center text-xs text-slate-400', abilityOf(handCard) ?? 'no ability'),
        ),
      ),
    ),
    table(
      ['Abilities used', 'Top card known', 'Natural', 'Phase'],
      [[`${round.abilitiesUsed}`, view.peek ? cardName(view.peek) : 'no', round.natural ? 'yes' : 'no', round.phase]],
    ),
  )

  const deckCards = round.shoe.cards
  const deck = panel(
    `Deck · ${deckCards.length} cards left, ` +
      (over && needsReshuffle(round.shoe) ? 'will be reshuffled before the next hand' : 'next to be drawn first'),
    h('p', 'font-mono text-sm break-words text-slate-300', deckCards.slice(-16).reverse().map(cardName).join('  ')),
  )

  const panels: HTMLElement[] = [dealer, player, deck]

  if (!over) {
    const best = evaluations[0].value
    // Legal actions the solver can't value at this depth can still be played.
    const unvalued = view.legal.filter(
      action =>
        !evaluations.some(
          ({action: known}) =>
            known.type === action.type &&
            (known.type !== 'ability' || action.type !== 'ability' || known.index === action.index),
        ),
    )
    panels.push(
      panel(
        `Actions · expected payout, best play ${signedPercent(best)}`,
        table(
          ['Action', 'Expected payout', 'Behind best', ''],
          [
            ...evaluations.map(({action, value}) => [
              actionLabel(round, action),
              signedPercent(value),
              best - value < 1e-9 ? 'best' : signedPercent(value - best),
              button('Do it', SECONDARY, () => act(action)),
            ]),
            ...unvalued.map(action => [
              actionLabel(round, action),
              'needs planning ahead',
              '-',
              button('Do it', SECONDARY, () => act(action)),
            ]),
          ],
        ),
        h(
          'p',
          'text-xs text-slate-500',
          `Payout is per unit bet, from what the player can see (not the hole card or the deck above). It plans ${depth} unknown draw${depth === 1 ? '' : 's'} ahead, then assumes at most one more hit. Draws are treated as coming from a full deck.`,
        ),
      ),
    )

    const outlook = solver.standOutlook(view)
    const names = ['17', '18', '19', '20', '21', '22', 'bust over 22', 'blackjack']
    panels.push(
      panel(
        `If the player stands now on ${outlook.total}`,
        table(['Win', 'Push', 'Loss'], [[percent(outlook.win), percent(outlook.push), percent(outlook.loss)]]),
        ...(outlook.total > 21
          ? [h('p', 'text-xs text-slate-500', "The player is over 21, so standing loses and the dealer doesn't draw.")]
          : [
              h('h3', LABEL, 'Where the dealer ends up'),
              table(names, [outlook.dealer.map(p => percent(p))]),
              h(
                'p',
                'text-xs text-slate-500',
                'Chances are from what the player can see, so they do not use the hole card or the deck shown above. Draws are treated as coming from a full deck.',
              ),
            ]),
      ),
    )
  } else if (round.result) {
    const result = round.result
    panels.push(
      panel(
        'Result',
        h('p', 'text-lg font-semibold', resultText(result)),
        table(
          ['Outcome', 'Payout', 'Player total', 'Dealer total', 'Player bust', 'Dealer bust', 'Dealer natural'],
          [
            [
              result.outcome,
              `${result.payout}`,
              `${result.playerTotal}`,
              `${result.dealerTotal}`,
              `${result.playerBust}`,
              `${result.dealerBust}`,
              `${result.dealerNatural}`,
            ],
          ],
        ),
      ),
    )
  }

  panels.push(
    panel('Events', h('ol', 'list-inside list-decimal text-sm text-slate-300', ...round.events.map(event => h('li', '', eventText(event))))),
    stats,
    rules,
  )

  return [...top, buttons, ...panels]
}

const link = (href: string, text: string) => {
  const anchor = h('a', 'text-sm text-sky-400 hover:underline', text)
  anchor.href = href
  return anchor
}

rerender()

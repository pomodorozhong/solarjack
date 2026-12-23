// The table: what a player sees. Nothing hidden is shown here.

import './style.css'
import {SUIT_INFO, SUITS} from './lib/blackjack/cards.ts'
import {abilityOf, dealerScore, dealerTokens, handScore, legalActions, needsReshuffle, viewOf} from './lib/blackjack/engine.ts'
import {button, cardBack, cardFace, cardName, h, handCardFace, resultText} from './ui/dom.ts'
import {deal, newSession, play, PRESETS} from './ui/session.ts'

const BET = 10
const START_CHIPS = 100

const session = newSession(PRESETS[0].rules)
const root = document.getElementById('app')!

const FLAT = 'px-5 py-2 text-sm font-semibold disabled:opacity-40'
const PRIMARY = `${FLAT} bg-emerald-600 text-white hover:bg-emerald-500`
const SECONDARY = `${FLAT} bg-slate-700 text-slate-100 hover:bg-slate-600`
const ABILITY = 'w-20 bg-sky-700 py-1 text-xs font-semibold text-white hover:bg-sky-600 disabled:opacity-40'
const LABEL = 'text-xs font-semibold tracking-wide text-slate-400 uppercase'

const rerender = () => root.replaceChildren(...render())

const ruleLines = (): string[] => {
  const {rules} = session
  const lines = ['Blackjack pays 3 to 2.', 'The dealer draws to 17.']
  if (rules.abilityRanks === 'court') lines.push('Only A, J, Q and K have an ability. Each can be used once.')
  if (rules.tokensPerAbility > 0) {
    lines.push('Each ability you use gives the dealer a token. A token lets the dealer redraw a card that busts them.')
  }
  if (rules.push22) lines.push('A dealer total of 22 is a push.')
  return lines
}

const render = (): HTMLElement[] => {
  const {round} = session
  const chips = START_CHIPS + session.net * BET

  const header = h(
    'header',
    'flex flex-wrap items-baseline justify-between gap-2',
    h('h1', 'text-xl font-semibold', 'Solarjack'),
    h('p', 'text-sm text-slate-300', `Chips ${chips} · Bet ${BET}`),
  )

  if (!round) {
    return [
      header,
      h('p', 'text-slate-300', 'Beat the dealer to 21. Your cards have abilities; the dealer cheats a little.'),
      h('div', '', button('Deal', PRIMARY, () => (deal(session), rerender()))),
      rules(),
    ]
  }

  const over = round.phase === 'done'
  const legal = legalActions(round)
  const player = handScore(round.player)
  // Once the hand is over, a surveyed card only matters if the next hand uses the same deck.
  const peek = over && needsReshuffle(round.shoe) ? null : viewOf(round).peek

  // Dealer: the hole card stays face down until the hand is over.
  const dealerCards = round.dealer.map((card, index) => (over || index === 0 ? cardFace(card) : cardBack()))
  const dealerTotal = over ? `${dealerScore(round.dealer).total}` : `${dealerScore([round.dealer[0]]).total} showing`
  const tokens = dealerTokens(round)
  const dealer = h(
    'section',
    'flex flex-col gap-2',
    h('h2', LABEL, `Dealer · ${dealerTotal}`),
    h('div', 'flex flex-wrap gap-2', ...dealerCards),
    session.rules.tokensPerAbility > 0 && h('p', 'text-sm text-slate-400', `Dealer redraw tokens: ${tokens}`),
  )

  const hand = h(
    'div',
    'flex flex-wrap gap-2',
    ...round.player.map((handCard, index) => {
      const ability = abilityOf(handCard)
      const usable = legal.some(action => action.type === 'ability' && action.index === index)
      const info = SUIT_INFO[handCard.card.suit]
      const use =
        ability && !over
          ? button(info.abilityName, ABILITY, () => {
              play(session, {type: 'ability', index})
              rerender()
            })
          : null
      if (use) {
        use.disabled = !usable
        use.title = info.abilityText
      }
      return h('div', 'flex flex-col gap-1', handCardFace(handCard), use)
    }),
  )
  const totalText = player.total > 21 ? `${player.total} (over 21)` : `${player.soft ? 'soft ' : ''}${player.total}`
  const you = h(
    'section',
    'flex flex-col gap-2',
    h('h2', LABEL, `You · ${totalText}`),
    hand,
    peek && h('p', 'text-sm text-sky-300', `Top of the deck: ${cardName(peek)}`),
  )

  const controls = h('div', 'flex flex-wrap items-center gap-2')
  if (over) {
    controls.append(button('Deal again', PRIMARY, () => (deal(session), rerender())))
  } else {
    const hit = button('Hit', PRIMARY, () => (play(session, {type: 'hit'}), rerender()))
    hit.disabled = !legal.some(action => action.type === 'hit')
    const standLabel = player.total > 21 ? 'Give up' : 'Stand'
    controls.append(hit, button(standLabel, SECONDARY, () => (play(session, {type: 'stand'}), rerender())))
  }

  const messages = h('div', 'flex min-h-12 flex-col gap-1 text-sm')
  if (!over && player.total > 21) {
    messages.append(h('p', 'text-amber-300', 'You are over 21. Use an ability to get back under, or give up.'))
  }
  if (round.result) {
    for (const event of round.events) {
      if (event.type === 'dealerRedraw') {
        messages.append(h('p', 'text-amber-300', `The dealer threw away ${cardName(event.card)} and drew again.`))
      }
    }
    const tone = {blackjack: 'text-emerald-300', win: 'text-emerald-300', push: 'text-slate-200', loss: 'text-rose-300'}
    messages.append(h('p', `text-lg font-semibold ${tone[round.result.outcome]}`, resultText(round.result)))
  }

  return [header, dealer, you, controls, messages, rules()]
}

const rules = (): HTMLElement =>
  h(
    'section',
    'flex flex-col gap-3 border-t border-slate-800 pt-4 text-sm text-slate-400',
    h('ul', 'list-inside list-disc', ...ruleLines().map(line => h('li', '', line))),
    h(
      'ul',
      'grid gap-x-6 gap-y-1 sm:grid-cols-2',
      ...SUITS.map(suit => {
        const info = SUIT_INFO[suit]
        return h(
          'li',
          '',
          h('span', 'font-semibold text-slate-200', `${info.glyph} ${info.name} · ${info.abilityName}: `),
          info.abilityText,
        )
      }),
    ),
  )

rerender()

import {SUIT_INFO, type Card} from '../lib/blackjack/cards.ts'
import type {HandCard, Result} from '../lib/blackjack/engine.ts'

type Child = Node | string | null | false | undefined

export const h = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  ...children: Child[]
): HTMLElementTagNameMap[K] => {
  const element = document.createElement(tag)
  if (className) element.className = className
  element.append(...children.filter((child): child is Node | string => Boolean(child)))
  return element
}

let lastClicked = ''

export const button = (label: string, className: string, onClick: () => void): HTMLButtonElement => {
  const element = h('button', className, label)
  element.type = 'button'
  element.addEventListener('click', event => {
    // Pages re-render on every click, so the second half of a double-click can
    // land on a different button that took the first one's place. Ignore it.
    if (event.detail > 1 && label !== lastClicked) return
    lastClicked = label
    onClick()
  })
  return element
}

export const cardName = (card: Card): string => `${card.rank}${SUIT_INFO[card.suit].glyph}`

const CARD_BOX = 'flex h-28 w-20 flex-col justify-between rounded-md border-2 p-2'

/** A face-up card. `mod` is the change an ability made to its value. */
export const cardFace = (card: Card, mod = 0): HTMLElement => {
  const suit = SUIT_INFO[card.suit]
  const face = h(
    'div',
    `${CARD_BOX} bg-slate-50`,
    h('span', 'text-2xl leading-none font-bold', card.rank),
    mod !== 0 && h('span', 'text-center text-sm font-semibold', mod > 0 ? `+${mod}` : `${mod}`),
    h('span', 'text-right text-2xl leading-none', suit.glyph),
  )
  face.style.borderColor = suit.color
  face.style.color = suit.ink
  face.title = `${card.rank} of ${suit.name}`
  return face
}

export const cardBack = (): HTMLElement =>
  h('div', `${CARD_BOX} items-center justify-center border-slate-600 bg-slate-700 text-slate-500`, '?')

export const handCardFace = ({card, mod}: HandCard): HTMLElement => cardFace(card, mod)

export const resultText = (result: Result): string => {
  switch (result.outcome) {
    case 'blackjack':
      return 'Blackjack! You win.'
    case 'win':
      return result.dealerBust ? 'The dealer busts. You win.' : 'You win.'
    case 'push':
      return result.dealerTotal === 22 ? 'The dealer has 22. Push.' : 'Push.'
    case 'loss':
      if (result.playerBust) return 'You bust.'
      if (result.dealerNatural) return 'The dealer has blackjack. You lose.'
      return result.playerTotal === result.dealerTotal ? 'A tie goes to the dealer. You lose.' : 'You lose.'
  }
}

export const percent = (x: number, digits = 1): string => `${(x * 100).toFixed(digits)}%`
export const signedPercent = (x: number): string => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(1)}%`

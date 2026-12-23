// Where things stand on the table. Metres; the player looks along -z.

/** Height of the playing surface. */
export const TOP = 0.8
/** Where every table's outer edge is on the player's side, so one camera suits them all. */
export const NEAR = 0.55
/** Width of the rail. The felt ends this far inside the outer edge. */
export const RAIL = 0.13

export const CARD_W = 0.22
export const CARD_D = 0.31

/** Middle of the player's hand and of the betting circle, by z. */
export const HOLD = {player: 0.11, bet: -0.15}

/** The sloping rest for the dealer's cards. `near` and `far` are measured from `z`; `low` and `high` are heights. */
export const REST = {z: -0.5, half: 0.35, near: 0.15, far: -0.16, low: 0.014, high: 0.104, tilt: Math.atan2(0.09, 0.31)}

/** Where the player's own chips stand: left of the widest hand, and clear of the rail. */
export const CHIP_SPOTS: [x: number, z: number, count: number][] = [
  [-0.65, 0.11, 4],
  [-0.73, 0.02, 8],
  [-0.61, 0, 6],
]

/** Where the dealer stands. */
export const DEALER_Z = -1.55

/** The widest a hand may spread, however many cards it has. */
const WIDEST = {player: 0.84, dealer: 0.68}

/** Where each card of a hand goes: along x, and how far it is turned. Later cards lie on top. */
export const fan = (count: number, who: 'player' | 'dealer'): {x: number; turn: number}[] => {
  const gap = Math.min(CARD_W + 0.014, (WIDEST[who] - CARD_W) / Math.max(1, count - 1))
  return Array.from({length: count}, (_, i) => {
    const from = i - (count - 1) / 2
    // Spread like a hand of cards, each a little unlike the last.
    return {x: from * gap, turn: who === 'player' ? -from * 0.03 + (i % 2 ? 0.012 : -0.012) : (i % 2 ? -1 : 1) * 0.012}
  })
}

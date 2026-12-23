# Blackjack design notes

The player plays blackjack against a computer dealer. The twist is the suits: there are six Solarpunk suits instead of four, and each suit gives its cards an ability the player may use once per card to change their hand before standing. The dealer has no abilities, and cheats a little to make up for it.

This page covers the suits, the rules the engine implements, the dealer cheats we can choose from, and what simulations say about each. Nothing here is final; the numbers are there to help pick.

## Suits

The deck has 6 suits of 13 ranks, 78 cards. Blackjack odds depend on ranks only, so the extra suits don't change the base game.

| Suit | Glyph | Colour | Art | Ability |
|---|---|---|---|---|
| Solar | ☀ | amber `#F5B301` | A sun made of hexagonal panel cells. Court cards are rooftop gardeners. | **Charge**: this card counts 1 higher. |
| Tidal | 🌊 | deep blue `#2466C9` | Stacked wave crescents under a thin moon. Court cards are lagoon keepers. | **Ebb**: this card counts 2 lower. |
| 3R | ♻ | copper `#C8743C` | A three-arrow loop on patched, gold-mended scrap. Court cards are tinkerers. | **Recycle**: discard this card and draw a new one in its place. |
| Biomass | 🌱 | leaf green `#5BAA4A` | A sprout growing from a mycelium web. Court cards are foresters. | **Compost**: remove this card from your hand. |
| Geothermal | ♨ | magma red `#D9483B` | Steam rising from layered basalt with a glowing core. Court cards are well drillers. | **Survey**: look at the top card of the deck. |
| Wind | 🌀 | sky cyan `#8FD3E8` | A three-blade pinwheel turbine with streamers. Court cards are kite flyers. | **Gust**: swap this card with the dealer's face-up card. The card you get has no ability. |

Each suit has its own shape as well as its own colour, so the suits stay distinguishable for colour-blind players. The colours and texts live in `SUIT_INFO` in `src/lib/blackjack/cards.ts`.

The six abilities are six different verbs: raise, lower, reroll, remove, peek, and steal. Two of them (Recycle and Survey) depend on the next card. The casual bot below only uses abilities with a sure result, so it gets nothing from these two. A human who recycles a card when already over 21, with nothing to lose, would do better than that.

## Rules the engine implements

- Hit, stand, and abilities. There is no double down or split yet.
- A natural (21 on the first two cards) pays 3 to 2. The dealer doesn't check for a natural early; it shows at the reveal and beats a 21 made any other way.
- The dealer draws to 17 and stands on soft 17.
- Each card's ability can be used once. A card that arrives by Recycle comes with its own unused ability.
- **Rescue**: a player over 21 isn't bust yet. They may keep using abilities to get back to 21 or under, and only lose if they can't or won't. This can be switched off.
- The deck is reshuffled before a hand when fewer than 26 cards remain. If it runs out during a hand, every card not in either hand is shuffled back in.

Everything that can be tuned is a field of `Rules` in `src/lib/blackjack/rules.ts`.

## How strong are the abilities?

Three computer players stand in for three kinds of human:

- **novice** plays textbook hit-or-stand and ignores abilities.
- **casual** uses the abilities with a sure result (Charge, Ebb, Compost, Gust) when they help, but doesn't plan around the next card.
- **expert** searches ahead through the next draws, uses every ability, and knows exactly how the dealer cheats.

EV is the average winnings per hand as a share of the bet. Against an honest dealer (40,000 hands per row, expert planning 1 draw ahead, margin about ±1%):

| Which cards have abilities | novice EV | casual EV | expert EV | expert win rate |
|---|---|---|---|---|
| None | -2% | -2% | -2% | 44% |
| Court cards only (A, J, Q, K) | -2% | +5% | +14% | 51% |
| Number cards only (2 to 10) | -2% | +24% | +51% | 69% |
| Every card | -2% | +30% | +65% | 76% |
| Every card, at most 2 abilities per hand | -2% | +27% | +55% | 71% |
| Every card, at most 1 ability per hand | -2% | +20% | +40% | 64% |
| Every card, no rescue | -2% | +27% | +54% | 71% |

One suit at a time, on every card (same conditions):

| Suit | casual EV | expert EV |
|---|---|---|
| Biomass: Compost | +7% | +13% |
| Wind: Gust | +8% | +11% |
| Tidal: Ebb | +6% | +11% |
| 3R: Recycle | -2% | +8% |
| Solar: Charge | +4% | +5% |
| Geothermal: Survey | -2% | +5% |

**The main finding: with an ability on every card, the player's edge is far too big for "a little" cheating to cancel.** The strongest single cheat below costs a player about 12 to 15 points. An expert with abilities on every card is 65 points ahead. So either only some cards carry abilities, or abilities cost something outside the hand (see "Open questions").

The rest of this page uses abilities on court cards only, where the edge is in a range cheating can balance.

## Dealer cheats

| Cheat | What happens | Can the player see it? |
|---|---|---|
| Ties to the dealer | The dealer wins ties at or below some total (17, 18, or all). | Yes, it's a stated rule. |
| 22 is a push | A dealer total of exactly 22 is a push, not a bust. | Yes, it's a stated rule. |
| Hole card pick | With some chance, the dealer secretly draws two hole cards and keeps the better one. | No. |
| Bust redraw | Once per hand, with some chance, the dealer throws away a card that busts them and draws again. | Yes, as it happens. |
| Redraw tokens | Each ability the player uses gives the dealer a token. A token undoes one busting card. | Yes, and the player causes it. |

200,000 hands per row, expert planning 2 draws ahead, margin ±0.4%. "Seen" is the share of hands in which the player watches the dealer cheat.

| Cheat | novice EV | casual EV | expert EV | Seen |
|---|---|---|---|---|
| Honest dealer | -2.2% | +4.8% | +12.9% | 0% |
| Ties to dealer, up to 17 | -3.9% | +2.9% | +12.0% | 0% |
| Ties to dealer, up to 18 | -5.6% | +1.1% | +10.3% | 0% |
| Ties to dealer, all | -10.5% | -4.3% | +4.0% | 0% |
| 22 is a push | -8.0% | -0.7% | +7.3% | 0% |
| Hole card pick, 50% | -9.6% | -2.5% | +6.6% | hidden, 21% |
| Hole card pick, always | -17.4% | -8.1% | +0.6% | hidden, 42% |
| Bust redraw, 50% | -9.1% | 0.0% | +8.5% | 11% |
| Bust redraw, always | -15.8% | -4.2% | +4.2% | 20% |
| Token per ability | -2.2% | +4.2% | +10.0% | up to 6% |
| 2 tokens per ability | -2.2% | +3.8% | +9.4% | up to 5% |
| Token per ability, plus 1 to start | -15.7% | -4.6% | +2.2% | 20% |

What this shows:

- **Most cheats are a tax on everyone.** They cost every player points whether or not they use abilities. The tie and push rules cost all three about the same, while the bust redraw costs the novice more than the expert. They move the whole game down but don't narrow the gap between skill levels in any useful way.
- **Tokens are the only cheat that scales with ability use.** They cost the novice nothing and the expert 3 points. On their own they're too weak, because the dealer has to bust before a token matters.
- **Tokens are also the cheat the player can reason about.** The player decides whether an ability is worth arming the dealer. Every other cheat just happens to them.

## Candidate rule sets

All with abilities on court cards only.

| | Rule set | novice EV | casual EV | expert EV | expert win / push / loss | Seen |
|---|---|---|---|---|---|---|
| A | Token per ability + 22 is a push | -8.0% | -1.3% | +4.4% | 43.0 / 16.1 / 40.9 | 5% |
| B | Token per ability + hole card pick 50% | -9.6% | -3.0% | +3.8% | 45.3 / 10.9 / 43.7 | 6%, plus hidden 21% |
| C | Token per ability + ties to dealer up to 18 | -5.6% | +0.4% | +7.3% | 48.9 / 7.3 / 43.9 | 6% |
| D | Token per ability + bust redraw 25% | -5.6% | +1.4% | +7.9% | 47.5 / 10.6 / 41.9 | 10% |
| E | 2 tokens per ability + 22 is a push | -8.0% | -1.6% | +3.8% | 42.6 / 16.3 / 41.1 | 4% |
| F | 22 is a push + ties to dealer up to 17 | -9.7% | -2.4% | +6.2% | 44.9 / 14.3 / 40.9 | 0% |

**A is my first pick.** A player who ignores the suits loses steadily, one who uses the obvious abilities about breaks even, and one who plays well wins about 4% of their bet per hand. Both of its cheats are out in the open: one is a printed rule, the other is something the player triggers. Nothing happens behind the player's back, which is what makes a cheat feel fair. Its weak point is the 16% push rate, which can feel flat.

B is a little harsher on every player and has fewer pushes, but most of its strength comes from a cheat the player never sees. That's the least fair-feeling option if a player ever works it out, and the most "the dealer really is a cheat" if the game's story wants that.

## Run the numbers yourself

```bash
npm run sim                     # everything, 100,000 hands per row
npm run sim -- 200000 2 mix     # hands, expert planning depth, sections
npm test
```

Sections are `edge`, `suits`, `cheats`, `cheats-all` and `mix`. Rows are defined in `sim/run.ts`; add a line to try a new rule set. Both commands run the TypeScript files directly, which needs Node 22.18 or newer.

## Limits of these numbers

- The expert plans one or two draws ahead and assumes a full deck for every draw. A perfect player would do slightly better, so read the expert column as a little low.
- The casual and expert bots know the dealer's cheats exactly. A human who hasn't worked them out will do worse.
- No double down or split. Adding them moves every column up by a point or two.
- The "ability on every card" rows used 40,000 hands and a planning depth of 1, so they're rougher than the rest.

## Open questions

1. **Which cards carry abilities?** Court cards only is what the candidates assume. If every card should have one, abilities need a cost outside the hand, such as an energy resource from the incremental side of the game.
2. **What should the target be?** The candidates aim for "novice loses, casual breaks even, expert wins a little". If the incremental economy wants players to win more often than they lose, the cheats should be lighter.
3. **Should dealer tokens carry over between hands?** Right now they reset each hand. Carrying them over would make tokens stronger and give the player a visible "heat" meter to manage.
4. **Double down and split** are not in yet.

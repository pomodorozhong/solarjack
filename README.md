# Solarjack

An incremental + blackjack game that runs in the browser.

The site has four pages:

- **The table** (`index.html`): play blackjack against the dealer. It shows only what a player is meant to see.
- **The debug table** (`debug.html`): the same game with everything showing, for development. It shows the dealer's hole card, the next cards in the deck, the expected payout of every action, the odds of standing, counters for the dealer's cheats, and a log of the hand. You can switch between rule sets and replay a deck from its seed.
- **The 3D scenes** (`scene.html`): a prototype of the table in 3D, seen from the player's seat, with the dealer and the cards. It has twenty settings that each try a different atmosphere and art direction, drawn in a cel-shaded style with shadows and glow. You can deal, hit and stand; abilities aren't hooked up here yet.
- **The multiplayer prototype** (`p2p.html`): an earlier experiment that connects players directly to each other with [Trystero](https://trystero.dev/), with no game server. Each player is a dot on a shared field, and there's a chat box. It isn't connected to the blackjack game yet.

It's a static site, hosted on GitHub Pages. The blackjack rules, the Solarpunk suits and the dealer's cheats live in `src/lib/blackjack`. See [docs/blackjack.md](docs/blackjack.md) for the design and the simulation results.

## How the multiplayer prototype connects

Trystero finds other players in the same room through public Nostr relays (its default), then opens a direct WebRTC connection between each pair of browsers. After that, movement and chat go straight from browser to browser. The room name is the part of the URL after `#`, so `…/p2p.html#my-room` and `…/p2p.html#lobby` are separate rooms.

## Run it locally

```bash
npm install
npm run dev
```

To try the multiplayer prototype, open `p2p.html` in two tabs. Each tab counts as its own player because the room uses `identity: 'none'`.

`npm test` runs the tests, and `npm run sim` compares rule sets by simulation.

## Deploy to GitHub Pages

1. Push this repo to GitHub.
2. In the repo's **Settings → Pages**, set **Source** to **GitHub Actions**.
3. Push to `main`. The workflow in `.github/workflows/deploy.yml` builds the site and publishes it.

## Limits of the multiplayer prototype

- Joining takes a few seconds while peers find each other through the relays.
- Every player connects to every other player, so it suits small rooms (about 2 to 8 players).
- On some strict networks a direct connection fails. Fixing that needs a TURN relay server, passed in through `turnConfig`.
- There's no authority checking moves, so a player could cheat.

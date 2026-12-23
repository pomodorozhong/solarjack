# Solarjack

An incremental + blackjack game that runs in the browser.

Right now it's an early multiplayer prototype: it connects players directly to each other with [Trystero](https://trystero.dev/), with no game server. Each player is a dot on a shared field, and there's a chat box. It's a static site, hosted on GitHub Pages.

The blackjack rules, the Solarpunk suits and the dealer's cheats are being worked out in `src/lib/blackjack`, which isn't wired into the page yet. See [docs/blackjack.md](docs/blackjack.md) for the design and the simulation results.

## How it connects

Trystero finds other players in the same room through public Nostr relays (its default), then opens a direct WebRTC connection between each pair of browsers. After that, movement and chat go straight from browser to browser. The room name is the part of the URL after `#`, so `…/#my-room` and `…/#lobby` are separate rooms.

## Run it locally

```bash
npm install
npm run dev
```

Open the page in two tabs. Each tab counts as its own player because the room uses `identity: 'none'`.

## Deploy to GitHub Pages

1. Push this repo to GitHub.
2. In the repo's **Settings → Pages**, set **Source** to **GitHub Actions**.
3. Push to `main`. The workflow in `.github/workflows/deploy.yml` builds the site and publishes it.

## Limits

- Joining takes a few seconds while peers find each other through the relays.
- Every player connects to every other player, so it suits small rooms (about 2 to 8 players).
- On some strict networks a direct connection fails. Fixing that needs a TURN relay server, passed in through `turnConfig`.
- There's no authority checking moves, so a player could cheat.

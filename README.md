# Uno

Play Uno with family and friends: a TV (or any shared screen) shows the table, and everyone holds their hand on their phone. With no TV around, each phone shows the table above its hand.

**Play:** https://uno.caseiro.dev

- On the TV or laptop: open the site and pick **Show the table on this screen**. Phones scan the code to sit down; the first player to sit is the host and starts the game.
- Phones only: pick **Play with phones only** on one phone and share the code it shows.
- The host picks the house rules (Stack Draw Twos, Stack Draw Fours, Jump in) and whether to play to 500 points. Bots can fill empty seats.

## This repository

| Folder | What it is |
|---|---|
| [`packages/engine`](packages/engine) | [`uno-engine`](https://www.npmjs.com/package/uno-engine) on npm: the game rules, events, scoring and house rules |
| [`apps/web`](apps/web) | The multiplayer web app on Cloudflare Workers, one Durable Object per room |
| [`docs/specs/multiplayer.md`](docs/specs/multiplayer.md) | How rooms, seats and the protocol work |

```bash
yarn install
yarn run check      # engine build, lint, tests; web typecheck, tests, build
yarn workspace uno-web preview   # the app on http://localhost:8787
```

Pushing to `main` deploys the web app and, when commits touch `packages/engine`, releases the engine to npm ([semantic-release](https://github.com/semantic-release/semantic-release), conventional commits; see [CONTRIBUTING](CONTRIBUTING.md)).

Game rules: [RULES.md](RULES.md).

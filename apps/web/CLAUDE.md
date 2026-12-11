# uno-web

The multiplayer app at https://uno.caseiro.dev. Rules and protocol: `docs/specs/multiplayer.md` (update it in the same commit as a behaviour change).

- Stack: TypeScript, Rsbuild for the client (`src/client`, no framework: views render HTML strings), a Cloudflare Worker (`src/worker/index.ts`) with one Durable Object per room (`src/worker/room-object.ts`). Game logic lives in `src/worker/room.ts`, which has no Cloudflare APIs and is what the tests exercise. Shared message types: `src/shared/protocol.ts`.
- The engine comes from the `uno-engine` workspace (`packages/engine`), imported from its build: run `yarn workspace uno-engine build` first (`yarn run check` at the root does).
- `yarn workspace uno-web preview` builds and runs the app on http://localhost:8787. A rebuild restarts the Worker, which ends every open room.
- `yarn run check` (typecheck, tests, build) must pass before pushing. Tests cover the happy path only.
- Pushing to `main` deploys (`.github/workflows/ci.yml`). `wrangler.jsonc` holds no account ID; CI passes it.

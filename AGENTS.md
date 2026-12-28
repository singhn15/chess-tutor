# Chess Tutor

Use Node.js 22.18+ or a recent 24+ release. Run `npm install` and `npm run dev` from the project root. The dev and preview commands serve the local game import endpoints as well as the client.

- `src/main.tsx` contains navigation and preferences. Page components live beside it. Shared board and history controls are in `src/Board.tsx`.
- `src/engine.ts`, `src/analysis.ts` and `src/imports.ts` are shared between the browser and the local folder analysis command. Use explicit .ts imports in these modules so Node can run `scripts/analyze.ts` directly.
- `src/store.ts` owns the local IndexedDB schema, analysis queue and review schedule. Preserve existing game IDs and progress when changing storage.
- `src/curriculum.ts` contains the lessons. Verify the legal setup and solution for each drill with `npm test`.
- `server/api.ts` serves local PGNs and public game imports. Keep the user's PGNs and the generated analysis cache out of source control. Engine assets are generated from npm by Vite.

Run `npm test`, `npm run build` and `npm run test:e2e` to check changes. The browser tests use installed Google Chrome on localhost. The optional archive check reads the cache created by `npm run analyze:folder`.

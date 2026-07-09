# Footboard

Turn-based tactical soccer board game. TypeScript monorepo: pure engine + React PWA.

**Read [MASTER-DOC.md](MASTER-DOC.md) first** — project brief, full rules inventory,
architecture, decision log, roadmap, and the governance adoption runbook live there.

## Commands (repo root)

```bash
npm run dev        # web app on :5173
npm test           # engine tests (Vitest) — keep green
npm run typecheck  # all workspaces
npm run build      # production build
```

## Architecture rules (non-negotiable)

1. **`packages/engine` stays pure**: no UI, no pixels, no clocks, no I/O, no
   randomness. Immutable `state → state`. Pixel geometry belongs in
   `apps/web/src/geometry.ts`; clocks in the app layer (`store.ts` calls
   `endHalf`/`forfeitMatch`).
2. **All match mutations go through `applyAction(state, action)`**
   (`packages/engine/src/actions.ts`) — it is the online wire protocol. Never add a
   state transition that bypasses it.
3. **Bump `ENGINE_VERSION`** (`packages/engine/src/config.ts`) whenever a change alters
   legal moves or transitions. Online matches are pinned to it.
4. **Rule numbers live in `DEFAULT_RULES`** (`config.ts`); AI weights in `ai.ts`. Tune
   there, not inline.
5. **Determinism is tested** (`test/actions.test.ts`): replay + JSON round-trip must
   keep passing. If a change breaks them, the change is wrong.
6. Boards are data (`board.ts` BOARDS registry). `grid.ts` is a LARGE-board shim for
   older tests — new code takes the board from `getBoard(state.boardId)`.

## Working discipline

- Tests green + typecheck clean + build passing + live browser check before commit.
- Dev builds expose `window.__footboardStore` for browser verification — keep it.
- Founder decisions in MASTER-DOC.md §5 are final (notably: monetization is
  cosmetics/identity only — never pay-for-power).

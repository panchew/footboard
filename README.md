# Footboard

Turn-based tactical soccer board game. Web-first (PWA), phones and tablets later via Capacitor.

> **Hand-off reference:** [MASTER-DOC.md](MASTER-DOC.md) — project brief, decision log,
> architecture, roadmap, and the governance adoption runbook (AI Project System).

## Structure

- **`packages/engine`** — pure, deterministic TypeScript game engine. No UI, no pixels, no side effects: `createMatch → getValidMoves → applyAction` over immutable state. This purity is what makes online play possible without a rewrite (the same engine validates moves on a server).
- **`apps/web`** — Vite + React + Tailwind + Zustand client. SVG board with drag-and-drop; pixel geometry lives in `src/geometry.ts`, never in the engine.

## Online-ready protocol (hardened ahead of the server)

- **`applyAction(state, action)`** is the single entrypoint for every match mutation — the wire protocol a future authoritative server relays. Actions carry an optional `actor` guard so a player can never act on the opponent's turn.
- **`state.seq`** advances by exactly 1 per accepted action (ordering / reconnection cursor); **`state.engineVersion`** pins matches to one rules version.
- **`state.events`** logs notable moments (kickoffs, goals, steals, GK claims, pressure turnovers, half ends, forfeits) — powering stats, replays and feeds.
- **Determinism is tested**: replaying a recorded action list reproduces the exact final state, and states survive JSON round-trips mid-match (server persistence / client reconnection).
- Planned online path (decided 2026-07-09): Node + WebSocket service running this engine authoritatively; guest + invite-link 1v1 first; accounts later; monetization strictly cosmetics/identity (no pay-for-power).

## Commands

```bash
npm install        # once, at the root
npm run dev        # dev server (apps/web, port 5173)
npm test           # engine unit tests (Vitest)
npm run typecheck  # all workspaces
npm run build      # production build (PWA)
```

## Modes

- **Classic** — the original physical game (Futbolmanía-style): small board (13 rows × 8/7), pure movement with no stamina and no clocks, jumps only when the ball is involved, first to N goals (3/5/7). Optional house rules: pressure turnover and keeper claim (both off by default).
- **Classic Turbo** — Classic, but a piece may jump over ANY adjacent piece (teammate or opponent) and chain jumps to travel, checkers-style.
- **Advanced** — the full tactical game: large board (21 rows × 10/9), stamina economy, bursts, carrier tax, pressure turnover + keeper claim always on, real-time halves with a mandatory turn timer.

## Rules currently implemented

- Hex-like mesh (per-mode board size, see Modes); 3 goal spots behind each end row.
- 11 pieces per side (GK, 4 D, 3 M, 2 F, ST). Kickoff rule: only the ball carrier may make the first move after any kickoff.
- Moves: **shift** (1 spot), **burst** (2–5 spots straight, Advanced only), **jump** (checkers-style over a piece — only when the ball is involved; the jumper always ends with the ball and may chain jumps). A jump can't dribble the same opponent twice in one chain (no back-and-forth oscillation).
- **Exit step**: mid-chain, the dribbler may finish with a single shift that ends the turn — separation from the beaten defender (a jump always lands adjacent). No bursts mid-chain.
- **Dribble into goal**: a carrier may jump an opponent standing on the goal line it attacks, landing in the aligned open goal spot (scores) — beating the last defender or keeper.
- **Match structure**: 2 halves of real time — half length selectable per match (5/10/15/30/45 min, default 10). Goals restart with a kickoff by the conceding team (formations reset, fatigue carries over); AWAY kicks off the second half; full time decides the result by score. Turn counts are statistics only; halves end when the clock does (`endHalf`, driven by the app layer — the engine stays clock-free).
- **Stamina (Advanced)**: shift 5 · jump 10 · burst 5+5×step · carrier tax +2 per action with the ball (steals untaxed). Idle recovery +3/turn for your pieces that didn't act; halftime restores 50% of missing stamina; below 25 no bursts; below 10 no jumps; shifts always possible (cost clamps at 0 — no soft-locked pieces).
- **No own goals**: a carrier cannot enter its own goal mouth; defenders without the ball may still occupy goal spots (goal-line defense).
- **Pressure turnover**: a carrier that ends a turn adjacent to an opponent is marked (orange ring); if its team's next turn also ends under pressure, the ball flips to the presser. A dribble jump buys an exemption for that turn — but standing still afterwards spends it. The enemy GK collects preferentially inside his box.
- **GK box claim**: an enemy GK adjacent to the carrier inside his own penalty box takes the ball immediately — unless the carrier arrived with a dribble jump (immunity lasts until the carrier's next non-jump action or a full turn standing still).
- **Goalkeepers stay in their box**: a GK's moves are confined to its own penalty area — no roaming upfield.
- **Turn timer** (always on, selectable 5/10/15/30 s, default 15): miss your window and the turn is skipped — so stalling to burn the half clock never pays. (`forfeitMatch` remains in the engine for future resign/online use.)
- Variations: **Classic** (no stamina economy) / **Advanced** (full economy).
- Modes: Solo vs CPU, local hot-seat.
- **CPU**: evaluation-based — every legal action is simulated through the engine and the resulting position is scored (possession, carrier progress, steal threats, defensive pressure/chase/goal-side shape, imminent goals, stamina economy, GK discipline); the best action wins, with a tiny jitter for tie-breaking. It chains dribble-jumps when that clearly beats stopping. Weights live in `packages/engine/src/ai.ts`.

All rule numbers live in `packages/engine/src/config.ts` (`DEFAULT_RULES`) for playtest tuning.

## Roadmap (agreed 2026-07-03)

1. ~~Match structure: configurable turn-based halves~~ ✅
2. ~~Stamina realism: idle recovery, halftime recovery, thresholds, carrier tax~~ ✅ — phase 2 pending: fatigue ceiling (max recoverable stamina erodes with heavy use).
3. **Substitutions**: bench of 7, max 5 subs in max 3 windows + halftime (free window), a sub action consumes the turn, no re-entry.
4. **Match stats**: goals, steals, distance covered, stamina spent, possession by turns; stored locally (IndexedDB).
5. **Piece identity & traits** (squad configuration): names and shirt numbers per piece; individual traits — e.g. ball retention (how long a carrier withstands pressure before the turnover) vs tackling (how fast an opponent forces it), plus the per-player stamina/recovery rates from the stamina phase-2 plan.
6. Competitions and online multiplayer: later; the engine is already server-ready.

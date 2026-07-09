---
type: handoff-master
project: footboard
created_by: prototype phase (Claude Code CLI sessions, 2026-07-03 → 2026-07-09)
date: 2026-07-09
status: complete
---

# Footboard — Master Hand-off Document

**The single reference for handing this prototype to the AI Project System governance
framework** (`~/soft-dev/ai-project-system`, adopt at tag `v5.1.0`).

How to use this document:

1. It is the **inventory source** for the HQ adoption assessment (Legacy Project
   Migration Guide → Step 4 startup prompt). Everything the agent needs to assess the
   project is here or linked.
2. It **feeds `genesis.md`** — §2 maps to the Project Brief, §9 to the HQ Context
   Packet, §7 to Phase 1 Scope milestone stubs, §5 to Creation Chat Decisions.
3. §10 is the exact **adoption runbook** (commands ready to paste).

---

## 1. Project identity

| | |
|---|---|
| **Name** | `footboard` |
| **Repository** | https://github.com/panchew/footboard (private) |
| **Description** | Turn-based tactical soccer board game — digital recreation and evolution of the physical "Futbolmanía" board game |
| **Stack** | TypeScript monorepo (npm workspaces): pure engine package + Vite/React/Tailwind/Zustand PWA |
| **State at hand-off** | Playable prototype, 3 modes, CPU opponent, 103 engine tests, engine hardened for online play |
| **Engine version** | `0.3.0` (`ENGINE_VERSION` in `packages/engine/src/config.ts`) |

## 2. Project brief (→ genesis "Project Brief")

**Goal:** A digital board-soccer platform that engages players from the first shared
invite link, grows into online 1v1 competition, and funds its own growth through
cosmetics/identity monetization — never pay-for-power.

**Problem:** The founder's childhood board game (Coca-Cola *Futbolmanía*) has no living
digital equivalent. Casual abstract-strategy players lack a soccer game that is
chess-quick to learn, tactile, and playable in short sessions with friends.

**Strategy:** Engagement first — if gameplay hooks people early, revenue follows
(support, cosmetics, squad identity). Web-first PWA now, phones/tablets via Capacitor
later, online 1v1 early.

## 3. Product state (what exists and works today)

### Modes

| Mode | Board | Movement | Ball | Match end | Tactical rules |
|---|---|---|---|---|---|
| **Classic** | SMALL 13×8/7 | shift 1 spot; jumps only when ball involved | jump carrier to steal; carry into goal | first to 3/5/7 goals | opt-in house rules (default off) |
| **Classic Turbo** | SMALL | + jump over ANY adjacent piece, chain to travel | same | same | same |
| **Advanced** | LARGE 21×10/9 | + bursts (2–5 straight), stamina economy | same | 2 real-time halves (5–45 min) + mandatory turn timer (5–30 s) | pressure turnover + GK claim always on |

### Rules inventory (all numbers tunable in `packages/engine/src/config.ts`)

- Hex-like mesh, 6-direction adjacency; 3 goal spots behind each end row, reachable
  only from gate cells; goal-mouth blocking by ball-less defenders allowed.
- Jump chains with **exit step** (one shift ends the turn — separation after a dribble);
  never the same piece twice per chain (anti-oscillation); **dribble into goal** past a
  goal-line defender; **no own goals**; kickoff = only carrier moves first.
- **Stamina (Advanced)**: shift 5 / jump 10 / burst 5+5×step / carrier tax +2 (steals
  untaxed); idle +3 per rested piece; halftime restores 50 % of missing; <25 no bursts,
  <10 no jumps, shifts never gated.
- **Pressure turnover**: carrier marked when a turn ends with an opponent adjacent
  (orange ring + HUD warning); one full turn to escape or the ball flips (GK collects
  preferentially in his box); dribble immunity exempts, spent by non-jump action or
  standing a full turn.
- **GK box claim**: enemy GK adjacent to carrier inside his box takes the ball unless
  the carrier arrived on a dribble jump. **GK confined to own box.**
- **CPU**: evaluation-based — simulates every legal action through the engine and scores
  position (possession, progress, steal threats, chase/pressure/goal-side shape,
  imminent goals, stamina economy, GK discipline). Board-aware. Weights in
  `packages/engine/src/ai.ts` (difficulty levels later = weight sets).

### Web app

Three-mode menu with per-mode options; SVG board with drag-and-drop (per-board
golden-ratio geometry in `apps/web/src/geometry.ts`); HUD (turn, score, half clock +
turn countdown in Advanced, goal race in Classic, pressure warning); overlays for
goal / halftime / full time; installable PWA (icons still missing); dev-mode store
exposed as `window.__footboardStore`.

## 4. Architecture (the load-bearing decisions)

1. **`packages/engine` is pure and deterministic.** No UI, no pixels, no clocks, no
   I/O, no randomness. Immutable `state → state` transitions. This is the online-play
   guarantee and must be preserved by all future work.
2. **`applyAction(state, action)` is the only mutation entrypoint** — the wire protocol
   a future server validates and relays. Actions: `MOVE`, `FINISH_TURN`,
   `CONTINUE_AFTER_GOAL`, `START_SECOND_HALF`, `END_HALF`, `FORFEIT`; optional `actor`
   guard rejects acting on the opponent's turn. The web store already dispatches
   exclusively through it.
3. **`state.seq`** +1 per accepted action (ordering/reconnection cursor);
   **`state.engineVersion`** pins matches to one rules version — bump on any rule
   change; **`state.events`** logs kickoffs/goals/steals/GK claims/turnovers/half
   ends/forfeits (powers stats, replays, feeds).
4. **Determinism is tested**: replaying a recorded action list reproduces the exact
   final state; states survive JSON round-trips before every action.
5. **Boards are data** (`packages/engine/src/board.ts`): `BOARDS` registry (SMALL /
   LARGE) with per-board topology, gates, boxes, formations; `grid.ts` is a LARGE
   back-compat shim. Adding a faithful replica of the physical board is a config entry.
6. **Clocks live in the app layer** (`endHalf` / `forfeitMatch` are engine functions the
   clock owner calls) — a server will own them the same way.

## 5. Decision log (all founder-confirmed; → genesis "Creation Chat Decisions")

| Date | Decision |
|---|---|
| 2026-07-03 | Scope: PWA web-first, mobile later via Capacitor; engine online-ready from day 1; fictional/editable squads (licensing); stack: Vite+React+TS monorepo, Zustand, Vitest |
| 2026-07-03 | Stamina realism spec (costs/recovery/thresholds/carrier tax); substitutions spec (FIFA 5-in-3-windows, bench 7, no re-entry) — **subs not yet built** |
| 2026-07-04 | CPU must be tactical → evaluation-based AI; no own goals |
| 2026-07-05 | Pressure turnover (one turn to escape); GK box claim (dribble exempt); time controls |
| 2026-07-06 | Real-time halves replace turns-per-half; mandatory turn timer; dribble exit step; roadmap: piece names/numbers + trait-based pressure duration |
| 2026-07-09 | Classic finalized: 3 modes, small board, first-to-N, house-rule toggles |
| 2026-07-09 | **Platform**: online 1v1 early; Node+WebSocket authoritative server; guest + invite links first (accounts later); **monetization strictly cosmetics/identity — no pay-for-power**; engine hardened first (done) |

## 6. Quality state & verification workflow

- **103 Vitest tests** in `packages/engine/test/` (topology, moves, chains, scoring,
  flow, stamina, pressure/GK, Classic modes, AI behaviors incl. full self-play matches,
  action protocol, determinism/serialization). All green at hand-off.
- Commands (repo root): `npm install` · `npm run dev` · `npm test` ·
  `npm run typecheck` · `npm run build`.
- Working discipline so far: every change lands with tests green + typecheck clean +
  build passing + live browser verification before commit; conventional descriptive
  commit messages; `main` only (no branch strategy yet — governance will impose one).

## 7. Roadmap (→ genesis "Phase 1 Scope" milestone stubs)

**Proposed Phase 1 — "Online 1v1 MVP"** (the founder's stated priority):

- **M1**: Node + WebSocket match service running the engine authoritatively (rooms in
  memory, `applyAction` relay, server-owned clocks, engine-version check); deploy
  target Fly.io/Railway.
- **M2**: Guest identities + invite-link matches (create → share link → play); reconnect
  via `seq` catch-up; Postgres persistence of finished matches (action log = replay).
- **M3**: Online UX in the web client (lobby/link screen, connection states, opponent
  presence, rematch).

**Backlog (post-Phase 1, in rough priority):** substitutions (spec already agreed, §5) ·
match stats from the event log · squad identity (names/shirt numbers/kits — this is the
cosmetics storefront) · player traits (ball retention vs tackling → pressure duration;
per-player stamina/recovery; fixed power budget) · AI difficulty levels (weight sets) +
small-board tuning pass · accounts upgrade path + entitlements (cosmetics only) ·
Capacitor wrap for stores · PWA icons/polish.

## 8. Known gaps & risks (honest list)

- **No backend exists.** Everything runs client-side; LOCAL hot-seat + CPU only.
- **AI weights were tuned on the LARGE board**; board-aware but not re-tuned for
  Classic SMALL — playtest may show odd choices there.
- **Substitutions and stats are specified but unbuilt** (specs in §5 / event log ready).
- PWA manifest has **no icons**; mobile layout untested on real devices.
- No accounts, no persistence, no i18n, no sound/animation polish.
- `window.__footboardStore` is exposed in dev builds only (verification hook — keep).
- Engine version must be **manually bumped** on rule changes (`ENGINE_VERSION`) — easy
  to forget; consider a governance check.

## 9. HQ Context Packet (→ genesis, ready to copy)

- **Project:** `footboard`
- **Governance path:** `.governance/` (submodule, pin `v5.1.0`)
- **Phase 1 scope summary:** Online 1v1 MVP — authoritative Node+WS match service,
  guest invite-link play, online UX in the existing client. Excludes: accounts,
  monetization, substitutions, stats (backlog).
- **Key constraints:** engine purity + determinism are inviolable; `applyAction` is the
  only mutation path; monetization is cosmetics/identity only (founder decision, final);
  guest-first (no sign-up wall in Phase 1); TypeScript throughout (engine must run on
  the server unchanged); founder is a Rails dev — Node service must stay small and
  boring.

## 10. Adoption runbook (Legacy Migration Guide, ~10 min)

```bash
cd ~/soft-dev/footboard
git checkout -b chore/adopt-governance
git submodule add https://github.com/panchew/ai-project-system .governance
cd .governance && git fetch && git checkout v5.1.0 && cd ..
git add .governance .gitmodules
git commit -m "chore: add AI Project System governance"

cat > .ai-project.yml <<'EOF'
governance:
  source: https://github.com/panchew/ai-project-system
  version: "5.1.0"
  ref: v5.1.0
project:
  name: footboard
  description: "Turn-based tactical soccer board game — online 1v1 platform"
EOF
git add .ai-project.yml
git commit -m "chore: add project configuration"

mkdir -p .github/agents
cp .governance/governance/agents/governance.agent.md .github/agents/governance.agent.md
git add .github/agents/governance.agent.md
git commit -m "chore: install Governance Agent"
```

Then, in Claude Code (VS Code) with the Governance Agent, send the adoption startup
prompt from `.governance/governance/guides/legacy-project-migration.md` §Step 4, and
point the inventory at **this document**. Draft `genesis.md` from §2/§5/§7/§9, set
Phase 1 = Online 1v1 MVP, and open the Phase Chat.

## 11. Reference map

| Topic | Where |
|---|---|
| Rules & numbers | `packages/engine/src/config.ts` (+ README "Rules currently implemented") |
| Board topology/formations | `packages/engine/src/board.ts`, `src/state.ts` |
| Move legality & transitions | `packages/engine/src/moves.ts` |
| Match flow (kickoffs/halves/forfeit) | `packages/engine/src/flow.ts` |
| Wire protocol | `packages/engine/src/actions.ts`, `src/types.ts` (`GameAction`, `MatchEvent`) |
| CPU | `packages/engine/src/ai.ts` |
| Tests (spec-by-example) | `packages/engine/test/*.test.ts` |
| Client state/actions | `apps/web/src/store.ts` |
| Pixel geometry | `apps/web/src/geometry.ts` |
| Session-by-session history | `git log` (descriptive commit bodies) |

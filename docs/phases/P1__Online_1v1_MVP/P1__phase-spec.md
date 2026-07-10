---
project: footboard
phase: P1
milestone: null
epic: null
type: phase
status: active
last_updated: 2026-07-09
---

# Phase P1 — Online 1v1 MVP

## Purpose

Get a real 1v1 online match played end-to-end between two people, with the finished
match's data persisted to a database as proof. This is the founder's stated priority
and the project's first governed phase: it turns the online-ready prototype engine
into an actual online platform, entered guest-first through a shared invite link.

This phase focuses on:
- An authoritative Node + WebSocket match service that runs the existing pure engine
  server-side, unchanged
- Guest identities and invite-link matches with reconnect and Postgres persistence
- Online match UX in the existing web client, including the founder-flagged
  always-visible score indicator

---

## In Scope

- **Match service** (new `apps/server` or equivalent workspace): Node + WebSocket,
  TypeScript, importing `packages/engine` unchanged; rooms in memory;
  `applyAction(state, action)` as the only mutation path (server validates and
  relays); server-owned clocks (half clock + turn timer, calling `endHalf` /
  `forfeitMatch`); engine-version check on join; deployed to Heroku.
- **Guest identity**: anonymous guest tokens, no sign-up wall — guest-first is a
  ratified founder decision.
- **Invite-link matches**: create match → share link → opponent joins → play.
- **Reconnect**: `seq`-cursor catch-up (client reports last applied `seq`, server
  replays the action log from there).
- **Persistence**: Heroku Postgres; finished matches persisted with their full action
  log (action log = replay, per the engine's determinism guarantee).
- **Online UX** in `apps/web`: lobby / create / join-by-link screens, connection
  states, opponent presence, rematch.
- **Always-visible score indicator** in the HUD — bound in `genesis.md`'s visual
  success criteria as the one gap in the confirmed dark tactical HUD look.

---

## Out of Scope

- Accounts / sign-up of any kind (guest-first is ratified; accounts are backlog)
- Monetization of any kind (ratified: cosmetics/identity only, and not in Phase 1)
- Substitutions and match stats (specified in `MASTER-DOC.md` §5/§7, backlog)
- Squad identity / cosmetics, player traits, AI difficulty levels (backlog)
- Matchmaking beyond invite links (no queues, no ranking)
- Spectating, chat, or any social features beyond opponent presence
- Capacitor / app-store packaging; PWA icon polish
- Any change to game rules or engine behavior (`ENGINE_VERSION` stays untouched
  unless a defect forces it — that would be an escalation, not routine work)

---

## Exit Criteria

Phase P1 is complete when all milestones under P1 are completed and closed, **and**
the phase success criterion is demonstrated:

- At least one complete 1v1 online match has been played end-to-end between two
  devices over the internet through the deployed Heroku service, and
- That match's data (result + full action log) is persisted in Postgres, and
- Replaying the persisted action log through the engine reproduces the final state
  (proof by determinism, not client-only state).

---

## Milestones

- [M1 — Authoritative Match Service](P1-M1__milestone.md) — Node + WebSocket service
  running the engine authoritatively: in-memory rooms, `applyAction` relay,
  server-owned clocks, engine-version check; deployed to Heroku.
- [M2 — Guests, Invite Links & Persistence](P1-M2__milestone.md) — Guest identities;
  create → share link → play; reconnect via `seq` catch-up; Postgres persistence of
  finished matches (action log = replay).
- [M3 — Online UX](P1-M3__milestone.md) — Lobby/link screens, connection states,
  opponent presence, rematch, and the always-visible score indicator in the HUD.

Milestones are strictly sequential (M2 builds on M1's service; M3 builds on M2's
flows). Milestone specs are produced by the Phase Chat — the bullets above are
scoping stubs, not specs.

---

## Visual Bindings

**Visual binding** (schema: `.governance/governance/guides/visual-artifacts.md` §7)
- **Link:** https://claude.ai/code/artifact/7d1d4b75-4fe7-4c40-84e1-b868376166f3
- **What:** image
- **Level:** Creation (inherited as the Phase visual target)
- **State:** implemented
- **Description:** Dark tactical HUD confirmed as the visual target — hex-meshed
  pitch, HUD bar, team-color pieces, GK markers, half-clock and turn-timer. The one
  founder-flagged gap — an explicit, always-visible score indicator — is in scope for
  this phase (M3).

---

## Notes

### HQ capacity read (2026-07-09)

Read against a solo developer (panchew holds CFO, Phase Lead, and Contributor) and
the **soft, non-binding** 2026-07-19 target:

- **Stubs confirmed as scoped — no reshaping required.** The engine was hardened for
  online play before governance adoption (`applyAction` wire protocol, `actor` guard,
  `state.seq`, `ENGINE_VERSION`, event log, determinism/replay tests, 103 tests
  green), so M1's hardest prerequisite already exists. The server is a thin relay by
  design, not new game logic.
- **Estimate:** roughly 8–14 focused development days across the three milestones
  (M1 ≈ 2–4, M2 ≈ 3–5, M3 ≈ 3–5). Full-time, M1+M2 can plausibly land by 2026-07-19;
  M3 likely lands after. Per the ratified decision, the date slips before scope or
  quality does — all three milestones stay.
- **If capacity tightens**, the designated cut line is the **rematch flow** in M3
  (degrades gracefully to "create a new invite link"). Nothing else is cuttable
  without breaking the phase success criterion.

### Constraints binding on all Phase 1 work

- **Engine purity + determinism are inviolable.** No UI, pixels, clocks, I/O, or
  randomness in `packages/engine`. The server owns clocks the same way the client
  app does today (calls `endHalf`/`forfeitMatch`); it never mutates state outside
  `applyAction`.
- **The Node service stays small and boring** — founder is Rails-native, not
  Node-native. Plain `ws` + `pg`-class dependencies; no framework sprawl (no Nest,
  no Socket.io unless a milestone spec argues a concrete need, no ORM).
- **TypeScript throughout**; the engine runs server-side unchanged.
- Working discipline from `CLAUDE.md` applies: tests green + typecheck clean + build
  passing + live verification before commit.

### Known seams and risks (for Milestone planning)

- **M2/M3 seam:** M2's "create → share link → play" needs *some* client to prove
  end-to-end, but the real UX belongs to M3. Resolution: M2's acceptance may use a
  minimal dev-grade client path (e.g. driven via `window.__footboardStore` or a bare
  join screen); M3 delivers the real UX. The Phase Chat must draw this line
  explicitly in the M2/M3 specs.
- **Heroku specifics:** router idle timeout (~55 s) requires WebSocket
  heartbeat/keepalive; daily dyno cycling wipes in-memory rooms — acceptable for
  MVP, but M2's reconnect design should fail gracefully when a room is gone (clear
  "match lost" state, not a hang). Eco dynos sleep; a Basic dyno + Mini Postgres
  carry a small monthly cost (founder's existing account, hosting decision ratified).
- **Engine version bump discipline:** `ENGINE_VERSION` is manually bumped; the
  version check in M1 is what makes forgetting it visible. No rule changes are in
  Phase 1 scope.

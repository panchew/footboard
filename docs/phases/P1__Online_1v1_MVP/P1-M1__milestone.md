---
project: footboard
phase: P1
milestone: M1
type: milestone
status: planned
last_updated: 2026-07-09
---

# Milestone M1 — Authoritative Match Service

## Purpose

Stand up the project's first backend: a Node + WebSocket match service that runs the
existing pure engine authoritatively server-side, unchanged. Two remote clients play a
match through the server — the server validates every action through
`applyAction(state, action)`, owns the match clocks, and rejects clients on an
engine-version mismatch. The service is deployed to Heroku and verified live.

This milestone ensures:
- The engine runs server-side unchanged — engine purity and determinism are proven in
  a second runtime, not just asserted
- `applyAction(state, action)` is established as the online wire protocol's single
  mutation path, with the server as validator and relay
- A deployed, reachable Heroku service exists for M2 (guests, links, persistence) and
  M3 (online UX) to build on

---

## Problem Statement

No backend exists (`MASTER-DOC.md` §8): the prototype is client-only — LOCAL hot-seat
and CPU play. Online 1v1 is the phase's entire purpose, and nothing downstream (guest
identity, invite links, persistence, online UX) can start until an authoritative
service runs the engine server-side. The engine was hardened for exactly this
(`applyAction` protocol, `actor` guard, `state.seq`, `ENGINE_VERSION`, determinism
tests), so M1 is a thin relay around proven code — not new game logic.

---

## Goals

By the end of this milestone, the system must:

1. Provide a new server workspace (`apps/server`) — TypeScript Node service importing
   `packages/engine` unchanged, wired into the monorepo's `typecheck` and `build`
2. Hold match rooms in memory: create room → two clients join by room id (dev-grade
   join; invite links are M2) → deterministic side assignment (home/away)
3. Validate and relay every match mutation exclusively through
   `applyAction(state, action)` with the `actor` guard — illegal or out-of-turn
   actions are rejected with an error frame and produce no state change
4. Reject joins on engine-version mismatch (client reports its `ENGINE_VERSION`;
   mismatch gets an explicit, typed error)
5. Own the match clocks server-side: half clock and mandatory turn timer, calling
   `endHalf` / `forfeitMatch` exactly as the client store does today
6. Run on Heroku with a WebSocket heartbeat/keepalive that beats the ~55 s router
   idle timeout, verified with a complete match played over the internet

---

## Non-Goals

This milestone explicitly does **not** aim to:

- Provide guest identities, invite links, reconnect, or any persistence — all M2
  (in-memory rooms lost on dyno restart are acceptable here; graceful "room lost"
  handling is M2's reconnect design)
- Change the web client — M1 acceptance uses dev-grade WebSocket clients (script or
  CLI harness); online UX is M3
- Change game rules or engine behavior — `ENGINE_VERSION` stays untouched (a defect
  forcing a bump is an escalation, not routine work)
- Add accounts, matchmaking, spectating, chat, or monetization of any kind

---

## In Scope

- New `apps/server` (or equivalent) npm workspace: TypeScript, plain `ws`-class
  dependencies, no framework sprawl (no Nest, no Socket.io, no ORM)
- WebSocket message protocol (join / action / state / error frames) — documented in
  the repo as the wire contract M2 and M3 build on
- In-memory room lifecycle: create, join, side assignment, room teardown on match end
  or disconnect
- Server-side `applyAction` validation and `seq`-ordered broadcast to both clients
- Server-owned half clock and turn timer (Advanced-mode semantics, per-room)
- Engine-version check on join
- Heroku deployment: Procfile, port binding, heartbeat keepalive, live verification
- Server-side tests (room lifecycle, relay validation, clock behavior with injected
  time) added to the repo's test run

## Out of Scope

- Guest tokens, invite links, `seq`-cursor reconnect, Postgres (M2)
- Lobby, join screens, connection states, presence, rematch, score indicator (M3)
- Horizontal scaling, multiple dynos, room migration, observability beyond basic logs
- PWA packaging, icons, or any `apps/web` change

---

## Planned Epics

### Confirmed Epics

- [E1.1 — Server Workspace Scaffold](P1-M1-E1.1__spec__server-workspace-scaffold.md) —
  `apps/server` TypeScript workspace: build/dev scripts, monorepo wiring
  (typecheck/build/test), health endpoint, and proof the engine imports and runs
  server-side unchanged (state JSON round-trip + `applyAction` smoke test)
- [E1.2 — Rooms & Action Relay](P1-M1-E1.2__spec__rooms-and-action-relay.md) — WS
  message protocol (documented), in-memory rooms, join with side assignment and
  engine-version check, `applyAction` validation with `actor` guard, `seq`-ordered
  broadcast, typed error frames
- [E1.3 — Server-Owned Clocks](P1-M1-E1.3__spec__server-owned-clocks.md) — per-room
  half clock + mandatory turn timer calling `endHalf` / `forfeitMatch` with the same
  semantics as `apps/web/src/store.ts` today; clock state included in broadcasts;
  tests use injected/fake time (clocks live in the server layer — never the engine)
- [E1.4 — Heroku Deployment & Keepalive](P1-M1-E1.4__spec__heroku-deployment-and-keepalive.md) —
  Procfile, `PORT` binding, ping/pong heartbeat beating the ~55 s router idle
  timeout, deploy to the founder's Heroku account, and live verification of a full
  match between two machines over the internet

Epics are sequential (each builds on the previous), sized for a solo developer.

### Deferred Epics

- None.

---

## Completion Criteria

Milestone M1 is complete when all Epics under M1 are completed and closed, and all
acceptance criteria below are met.

---

## Acceptance Criteria

- [ ] A complete match is played end-to-end through the deployed Heroku service by
      two WebSocket clients on separate devices (dev-grade harness acceptable)
- [ ] Every match mutation flows through `applyAction` server-side; an illegal or
      out-of-turn action returns a typed error and produces no state change
- [ ] A join with a mismatched `ENGINE_VERSION` is rejected with an explicit error
- [ ] The server ends halves on half-clock expiry and forfeits on turn-timer expiry,
      matching the local client's behavior
- [ ] A connection idle for longer than 55 s stays alive (heartbeat verified against
      the deployed service)
- [ ] `packages/engine` is untouched (empty diff, `ENGINE_VERSION` unchanged); all
      103 engine tests plus new server tests green; typecheck and build clean across
      all workspaces

---

## Dependencies

**Internal Dependencies:**
- None — M1 is the phase's first milestone. The engine's online-hardening
  (`applyAction`, `actor`, `seq`, `ENGINE_VERSION`, determinism tests) is already on
  `main`.

**External Dependencies:**
- Heroku account (founder's existing account — hosting decision ratified). A Basic
  dyno carries a small monthly cost; Eco dynos sleep and are unsuitable for live
  verification.

---

## Timeline

**Target Start:** 2026-07-09
**Target Completion:** ~2–4 focused development days after start (HQ capacity read;
2026-07-19 phase target is soft and non-binding)
**Actual Start:** Not started
**Actual Completion:** In progress

---

## Notes

**Constraints binding on all P1 work (restated from the Phase spec — inviolable):**
- Engine purity + determinism: no UI, pixels, clocks, I/O, or randomness in
  `packages/engine`. The server owns clocks by calling `endHalf` / `forfeitMatch`,
  exactly as the client app does today; it never mutates state outside `applyAction`.
- `applyAction(state, action)` is the only mutation path — the server validates and
  relays; it is never a parallel mutation surface.
- TypeScript throughout; the engine runs server-side unchanged.
- The Node service stays small and boring (founder is Rails-native): plain `ws` +
  `pg`-class dependencies, no framework sprawl.
- Solo developer — Epics are sized for one person working sequentially.
- Working discipline from `CLAUDE.md`: tests green + typecheck clean + build passing
  + live verification before commit.

**Seams resolved by this spec:**
- Heroku WebSocket keepalive (router ~55 s idle timeout) lands **here**, in E1.4.
  Graceful "room lost after dyno restart" handling belongs to M2's reconnect design —
  M1 accepts that a dyno restart loses in-memory rooms.
- M1's acceptance clients are dev-grade (script/CLI WebSocket harness). No `apps/web`
  change is required or expected in this milestone; M2 may use a minimal dev-grade
  client path, and M3 delivers the real UX.
- The WS message protocol defined in E1.2 is the wire contract for M2 (invite links,
  reconnect frames) and M3 (client integration) — it must be documented in the repo,
  not just implemented.

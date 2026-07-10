---
project: footboard
phase: P1
milestone: M2
type: milestone
status: planned
last_updated: 2026-07-09
---

# Milestone M2 — Guests, Invite Links & Persistence

## Purpose

Turn M1's authoritative service into something two real people can actually enter and
finish: anonymous guest identities (no sign-up wall — ratified), create-match →
share-link → join flows, reconnect via the engine's `seq` cursor, and Heroku Postgres
persistence of finished matches. M2 delivers the mechanics of the phase success
criterion: a finished match whose result and full action log live in a database and
replay deterministically to the final state.

This milestone ensures:
- Guest-first entry works end-to-end: no account, no sign-up wall, identity survives
  reconnection
- A match is reachable by nothing more than a shared link
- Match data outlives the match: finished matches are persisted with their full
  action log, and the log provably replays to the final state

---

## Problem Statement

After M1, matches exist only as in-memory rooms joined by raw room id from dev-grade
harnesses: there is no notion of *who* a player is across connections, no shareable
way into a match, no recovery from a dropped connection, and a finished match
evaporates. The ratified success criterion — match data persisted to a database, not
client-only state — is unreachable until M2 lands.

---

## Goals

By the end of this milestone, the system must:

1. Issue anonymous guest tokens (server-generated, client-stored) that bind a guest
   to their player seat — the same guest reclaims their seat on a new connection; no
   sign-up wall anywhere
2. Support invite-link matches: create match → get a shareable URL → opponent opens
   it and joins → play (dev-grade client path acceptable; see the M2/M3 seam note)
3. Support reconnect via `seq`-cursor catch-up: the client reports its last applied
   `seq`, the server replays the room's action log from there, and play resumes
   without state divergence
4. Fail gracefully when a room no longer exists (dyno restart wiped in-memory rooms):
   the client receives an explicit "match lost" response — never a hang
5. Persist finished matches to Heroku Postgres: result plus the full ordered action
   log (action log = replay, per the engine's determinism guarantee)
6. Prove the phase success criterion mechanics: replaying a persisted action log
   through the engine reproduces the final state exactly

---

## Non-Goals

This milestone explicitly does **not** aim to:

- Deliver the real online UX — lobby, join screens, connection-state UI, opponent
  presence, rematch, and the score indicator are all M3 (see the seam note)
- Add accounts or any upgrade path from guest to account (backlog)
- Persist in-progress matches or migrate live rooms across dyno restarts — losing a
  live room on restart remains acceptable for the MVP; M2 only makes that loss
  explicit instead of a hang
- Add matchmaking, queues, ranking, spectating, or chat
- Change game rules or engine behavior (`ENGINE_VERSION` stays untouched)

---

## In Scope

- Guest token issuance and validation (plain token generation; no auth framework),
  token ↔ seat binding in rooms, token persistence client-side
- Match creation endpoint/flow returning a shareable invite URL; join-by-link
  resolving to the room, wired into M1's protocol as documented extensions
- `seq`-cursor reconnect frames in the WS protocol; server-side action log per room
  (already implied by determinism — made explicit and replayable here)
- Explicit "match lost" error path when a token/link references a room that no longer
  exists
- Heroku Postgres provisioning (Mini tier); schema for matches + action logs; write
  of finished matches; a replay-verification check (script or test) proving persisted
  log → final state
- A minimal dev-grade client path in `apps/web` sufficient to prove
  create → share → join → play from two devices (see seam note for the exact line)
- Server-side tests for guest binding, link resolution, reconnect catch-up, room-loss
  path, and persistence write/replay

## Out of Scope

- All real UX: screens, styling, connection indicators, presence, rematch (M3)
- Accounts, entitlements, cosmetics (backlog; monetization ratified out of Phase 1)
- ORM or migration framework beyond plain SQL files run with `pg`-class tooling
- Persistence of anything but finished matches (no mid-match snapshots)

---

## Planned Epics

### Confirmed Epics

- [E2.1 — Guest Identity & Seat Binding](P1-M2-E2.1__spec__guest-identity-and-seat-binding.md) —
  anonymous guest token issuance, client-side storage, token ↔ player-seat binding in
  rooms; a returning connection with the same token reclaims its seat
- [E2.2 — Invite-Link Match Flow](P1-M2-E2.2__spec__invite-link-match-flow.md) —
  create-match flow returning a shareable URL, join-by-link resolution into M1 rooms,
  protocol extensions documented; proven create → share → join → play via the
  dev-grade client path
- [E2.3 — Reconnect & Room-Loss Handling](P1-M2-E2.3__spec__reconnect-and-room-loss-handling.md) —
  `seq`-cursor catch-up frames (client reports last applied `seq`, server replays the
  room's action log from there); explicit "match lost" response when the room is gone
  after a dyno restart — a clear terminal state, never a hang
- [E2.4 — Postgres Persistence & Replay Proof](P1-M2-E2.4__spec__postgres-persistence-and-replay-proof.md) —
  Heroku Postgres (Mini) provisioning, plain-SQL schema for matches + action logs,
  persistence of finished matches (result + full ordered action log), and a
  replay-verification check proving the persisted log reproduces the final state

Epics are sequential (each builds on the previous), sized for a solo developer.

### Deferred Epics

- None.

---

## Completion Criteria

Milestone M2 is complete when all Epics under M2 are completed and closed, and all
acceptance criteria below are met.

---

## Acceptance Criteria

- [ ] A guest receives a token without any sign-up step, and the same guest reclaims
      their seat after dropping and reopening the connection
- [ ] A match created on one device is joined from a second device using only the
      shared invite link, and a full match is played to completion through the
      deployed Heroku service (dev-grade client path acceptable)
- [ ] A client disconnected mid-match reconnects and resumes via `seq` catch-up with
      no state divergence (verified by comparing final states)
- [ ] A join or reconnect against a room lost to a dyno restart returns an explicit
      "match lost" response — no hang, no silent failure
- [ ] The finished match's result and full action log are persisted in Heroku
      Postgres
- [ ] Replaying the persisted action log through the engine reproduces the final
      state exactly (the phase success criterion's proof mechanism)
- [ ] `packages/engine` is untouched (empty diff, `ENGINE_VERSION` unchanged); all
      engine tests plus M1/M2 server tests green; typecheck and build clean across
      all workspaces

---

## Dependencies

**Internal Dependencies:**
- P1-M1 complete and accepted: the deployed service, in-memory rooms, `applyAction`
  relay, server clocks, and the documented WS protocol that M2 extends

**External Dependencies:**
- Heroku Postgres (Mini tier) on the founder's existing account — small monthly cost,
  hosting decision ratified

---

## Timeline

**Target Start:** After P1-M1 acceptance
**Target Completion:** ~3–5 focused development days after start (HQ capacity read;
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
  relays; it is never a parallel mutation surface. Reconnect catch-up replays
  *recorded accepted actions*; it introduces no second mutation surface.
- TypeScript throughout; the engine runs server-side unchanged.
- The Node service stays small and boring (founder is Rails-native): plain `ws` +
  `pg`-class dependencies, no framework sprawl, no ORM.
- Solo developer — Epics are sized for one person working sequentially.
- Working discipline from `CLAUDE.md`: tests green + typecheck clean + build passing
  + live verification before commit.

**The M2/M3 seam — drawn explicitly (required by the Phase spec):**
- M2 MAY add a minimal dev-grade client path in `apps/web`: a WS connection layer
  dispatching through the existing store, driven via `window.__footboardStore` and/or
  one bare, unstyled join-by-link entry point. That is the ceiling.
- M2 MUST NOT build lobby or create/join screens, connection-state or presence UI,
  rematch, the score indicator, or any styling/polish — all of that is M3, which
  replaces or dresses the dev-grade path with the real UX.
- Anything client-side M2 adds is scaffolding for M3 and must be labeled as such in
  code comments or the epic's delivery notes.

**Other seams:**
- Graceful room-loss handling lands **here** (E2.3), completing the Heroku seam whose
  keepalive half landed in M1 (E1.4).
- The action log persisted in E2.4 is the same ordered log E2.3 replays for catch-up
  — one log, two consumers; the epics must not invent two representations.

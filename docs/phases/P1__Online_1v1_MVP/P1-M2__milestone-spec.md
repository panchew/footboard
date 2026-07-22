# P1-M2: Guests, Invite Links & Persistence

## Milestone Goals and Scope

Enable guest identities and invite-link matches that create a room, allow two players to join, play through the match, and persist results post-completion.

## Definition of Done

- [ ] Guest identity system (auto-generated IDs)
- [ ] Invite link generation for match creation
- [ ] Match room join/leave flow
- [ ] Reconnection via `seq` catch-up
- [ ] Postgres persistence of finished matches
- [ ] Action log replay capability
- [ ] Match creation state management

## Epics within the Milestone

1. **Guest Identity System**
   - Implement guest identity system with auto-generated IDs
   - Ensure unique identification for guests across sessions
   - Manage guest lifecycle (create, validate, expire)

2. **Invite Link Generation & Management**
   - Create secure invite links for match creation
   - Implement URL-based invitation logic
   - Manage invitation state and expiration

3. **Match Room Join/Leave Flow**
   - Implement match room join/leave functionality
   - Manage player sessions in rooms
   - Handle concurrent players properly

4. **Reconnection Logic with Sequence Tracking**
   - Implement reconnection via `seq` catch-up mechanism
   - Track sequence numbers for action replay
   - Handle disconnection/reconnection gracefully

5. **Postgres Database Integration**
   - Set up Postgres database schema and connection
   - Persist finished matches to database
   - Ensure data integrity and retrieval

6. **Action Log Replay Capability**
   - Implement action log replay functionality
   - Store complete match action history
   - Enable validation of match state

## Dependencies and Prerequisites

- P1-M1 completion (Authoritative Match Service)
- Postgres database configured
- Working WebSocket service implementation

## Acceptance Criteria

- [ ] Guest identities are generated automatically
- [ ] Invite links create valid match rooms
- [ ] Players can join and leave matches properly
- [ ] Reconnection works with sequence tracking
- [ ] Completed matches are persisted to database
- [ ] Action logs can be replayed for verification
- [ ] Match creation flow is fully functional
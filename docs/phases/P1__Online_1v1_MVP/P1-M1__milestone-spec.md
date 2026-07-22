# P1-M1: Authoritative Match Service

## Milestone Goals and Scope

Create an authoritative Node.js + WebSocket service that runs the engine and manages matches. This service will host rooms in memory, relay actions through `applyAction`, own clocks, and verify engine versions.

## Definition of Done

- [ ] Node.js/TypeScript service with WebSocket server
- [ ] In-memory rooms manager 
- [ ] `applyAction` relay to engine
- [ ] Server-owned clocks (half timer, turn timer)
- [ ] Engine version verification
- [ ] Match persistence in memory for replay/validation
- [ ] Basic connection handling (join/leave)
- [ ] Action validation and authentication

## Epics within the Milestone

1. **WebSocket Service Implementation**
   - Create a Node.js service with WebSocket server
   - Implement core server logic for handling connections, rooms, and matches
   - Define data structures for room state and match information

2. **Rooms Manager**
   - Implement in-memory rooms manager to handle match creation, storage, and retrieval
   - Support room lifecycle management including create/destroy
   - Manage concurrent room access with thread safety considerations

3. **Engine Integration**
   - Set up relay mechanism for `applyAction` to engine service
   - Verify engine version compatibility
   - Implement action validation and authentication logic

4. **Clock Management System**  
   - Implement server-owned clocks for half timer, turn timer
   - Handle clock synchronization between clients
   - Manage clock state transitions during match lifecycle

5. **Match Persistence**
   - Persist match data in memory for replay/validation
   - Track match actions and state transitions
   - Enable action log replay capability

6. **Connection Handling**  
   - Implement basic connection handling for join/leave operations
   - Support connection lifecycle events
   - Handle basic error conditions during connection

## Dependencies and Prerequisites

- Complete engine module must be available
- Node.js + TypeScript environment configured
- Working WebSocket server implementation

## Acceptance Criteria

- [ ] Service can establish WebSocket connections
- [ ] Matches can be created, joined by two players
- [ ] Actions are properly relayed through `applyAction`
- [ ] Clock management functions correctly
- [ ] Engine version is verified and validated
- [ ] Match data persists in memory for replay
- [ ] Client connection and disconnection handled properly
- [ ] Basic security validation on actions

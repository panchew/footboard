# P1-M3: Online UX

## Milestone Goals and Scope

Add online UX to the existing web client including lobby screens, connection states, opponent presence indicators, and rematch functionality.

## Definition of Done

- [ ] Lobby/link screen UI
- [ ] Connection state indicators
- [ ] Opponent presence detection
- [ ] Rematch flow
- [ ] Integration between client and server
- [ ] Error handling UI
- [ ] Basic loading states

## Epics within the Milestone

1. **Lobby and Invite Link UI**
   - Design and implement lobby screen with invite link sharing
   - Create intuitive user interface for match creation and joining
   - Implement share functionality for invite links

2. **Connection State Tracking**
   - Implement connection state indicators in UI
   - Handle different connection states (connecting, connected, disconnected)
   - Display appropriate messaging to users

3. **Opponent Presence Detection**
   - Add opponent presence indicators
   - Implement logic to detect when opponent joins/leaves
   - Display visual cues for opponent status

4. **Rematch Functionality**
   - Create rematch flow in UI
   - Handle rematch requests between players
   - Implement post-match screens with rematch options

5. **Client-Server Integration**
   - Integrate client with WebSocket server endpoints
   - Handle real-time match updates
   - Manage communication between client and server

6. **Error Handling UI**
   - Implement graceful error handling for network issues
   - Display appropriate error messages to users
   - Handle various failure scenarios

7. **Loading States**
   - Create loading states during connection process
   - Implement loading indicators during match operations
   - Ensure smooth transitions between states

## Dependencies and Prerequisites

- P1-M1 completion (Authoritative Match Service)
- P1-M2 completion (Guests, Invite Links & Persistence)
- Working web client with existing offline UX
- Functional WebSocket connection to server

## Acceptance Criteria

- [ ] Lobby screen displays invite link properly
- [ ] Connection states are clearly indicated
- [ ] Opponent presence is shown visually
- [ ] Rematch flow works correctly
- [ ] Client integrates seamlessly with server
- [ ] Error conditions are handled gracefully
- [ ] Loading states improve user experience
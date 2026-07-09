import { continueAfterGoal, endHalf, forfeitMatch, startSecondHalf } from './flow';
import { applyMove, finishTurn } from './moves';
import type { GameAction, GameState } from './types';

/**
 * The one entrypoint every consumer should drive a match through — the web
 * client today, the authoritative server tomorrow (clients send actions,
 * the server applies them against the same engine and relays them).
 *
 * Returns the next state, or null when the action is illegal in the
 * current state: unknown piece/target, wrong phase, or an `actor` that is
 * not the side to move (servers set `actor` from the sender's identity, so
 * a player can never act on the opponent's turn).
 *
 * Every accepted action advances `state.seq` by exactly 1 — the ordering /
 * reconnection cursor for the wire protocol.
 */
export function applyAction(state: GameState, action: GameAction): GameState | null {
  switch (action.type) {
    case 'MOVE': {
      if (action.actor && action.actor !== state.turn) return null;
      return applyMove(state, action.pieceId, action.spotId);
    }
    case 'FINISH_TURN': {
      if (action.actor && action.actor !== state.turn) return null;
      if (state.phase !== 'PLAYING') return null;
      return finishTurn(state);
    }
    case 'CONTINUE_AFTER_GOAL': {
      const next = continueAfterGoal(state);
      return next === state ? null : next;
    }
    case 'START_SECOND_HALF': {
      const next = startSecondHalf(state);
      return next === state ? null : next;
    }
    case 'END_HALF': {
      const next = endHalf(state);
      return next === state ? null : next;
    }
    case 'FORFEIT': {
      const next = forfeitMatch(state, action.team);
      return next === state ? null : next;
    }
  }
}

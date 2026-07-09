import { kickoffPieces } from './state';
import type { GameState, Team } from './types';

/**
 * Match flow between periods of open play:
 *
 *   PLAYING → GOAL_SCORED → (kickoff by conceder) → PLAYING
 *   PLAYING/GOAL_SCORED → HALFTIME → (AWAY kicks off) → PLAYING (half 2)
 *   PLAYING/GOAL_SCORED → FULL_TIME
 *
 * Formations reset at every kickoff; stamina carries over (and gets a
 * partial refill at halftime).
 */

function otherTeam(team: Team): Team {
  return team === 'HOME' ? 'AWAY' : 'HOME';
}

/**
 * Ends the current half — called by the app layer when the half's
 * real-time clock expires (the engine itself is clock-free). Any open
 * jump chain is abandoned: the whistle has gone.
 */
export function endHalf(state: GameState): GameState {
  if (state.phase !== 'PLAYING') return state;
  const seq = state.seq + 1;
  return {
    ...state,
    seq,
    events: [...state.events, { seq, type: 'HALF_END', half: state.half }],
    jumpChainPieceId: null,
    phase: state.half === 1 ? 'HALFTIME' : 'FULL_TIME',
  };
}

/** Resumes play after a goal: kickoff by the conceding team. */
export function continueAfterGoal(state: GameState): GameState {
  if (state.phase !== 'GOAL_SCORED' || state.lastGoalBy === null) return state;

  const conceder = otherTeam(state.lastGoalBy);
  const seq = state.seq + 1;
  return {
    ...state,
    seq,
    events: [...state.events, { seq, type: 'KICKOFF', team: conceder }],
    phase: 'PLAYING',
    pieces: kickoffPieces(state, conceder),
    turn: conceder,
    isFirstMove: true,
    jumpChainPieceId: null,
    chainJumpedIds: [],
    pressuredCarrierId: null,
    dribbleImmuneCarrierId: null,
  };
}

/**
 * Starts the second half: partial stamina recovery (a fraction of what is
 * missing — nobody comes back fully fresh), fresh formations, AWAY kicks
 * off (the team that did not kick off the match).
 */
export function startSecondHalf(state: GameState): GameState {
  if (state.phase !== 'HALFTIME') return state;

  const { halftimeRecoveryFraction } = state.rules.stamina;
  const recovered =
    state.variation === 'ADVANCED'
      ? {
          ...state,
          pieces: state.pieces.map((p) => ({
            ...p,
            stamina: Math.min(
              p.maxStamina,
              Math.round(p.stamina + (p.maxStamina - p.stamina) * halftimeRecoveryFraction),
            ),
          })),
        }
      : state;

  const seq = state.seq + 1;
  return {
    ...recovered,
    seq,
    events: [...state.events, { seq, type: 'KICKOFF', team: 'AWAY' }],
    phase: 'PLAYING',
    half: 2,
    turnsTaken: { HOME: 0, AWAY: 0 },
    pieces: kickoffPieces(recovered, 'AWAY'),
    turn: 'AWAY',
    isFirstMove: true,
    jumpChainPieceId: null,
    chainJumpedIds: [],
    pressuredCarrierId: null,
    dribbleImmuneCarrierId: null,
  };
}

/**
 * Ends the match immediately with a loss for `loser`, regardless of score
 * (chess-clock flag fall). The clock itself lives in the app layer; the
 * engine only records the result.
 */
export function forfeitMatch(state: GameState, loser: Team): GameState {
  if (state.phase === 'FULL_TIME') return state;
  const seq = state.seq + 1;
  return {
    ...state,
    seq,
    events: [...state.events, { seq, type: 'FORFEIT', team: loser }],
    phase: 'FULL_TIME',
    forfeitedBy: loser,
  };
}

/** Winner at (or before) full time; null while level. Forfeits override the score. */
export function leader(state: GameState): Team | null {
  if (state.forfeitedBy) return otherTeam(state.forfeitedBy);
  if (state.score.HOME > state.score.AWAY) return 'HOME';
  if (state.score.AWAY > state.score.HOME) return 'AWAY';
  return null;
}

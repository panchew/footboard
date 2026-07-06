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
 * Resumes play after a goal: kickoff by the conceding team — unless the
 * half's turns are exhausted, in which case the goal was the last action
 * and the match moves to HALFTIME / FULL_TIME instead.
 */
export function continueAfterGoal(state: GameState): GameState {
  if (state.phase !== 'GOAL_SCORED' || state.lastGoalBy === null) return state;

  const n = state.rules.match.turnsPerHalf;
  if (state.turnsTaken.HOME >= n && state.turnsTaken.AWAY >= n) {
    return { ...state, phase: state.half === 1 ? 'HALFTIME' : 'FULL_TIME' };
  }

  const conceder = otherTeam(state.lastGoalBy);
  return {
    ...state,
    phase: 'PLAYING',
    pieces: kickoffPieces(state, conceder),
    turn: conceder,
    isFirstMove: true,
    jumpChainPieceId: null,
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

  return {
    ...recovered,
    phase: 'PLAYING',
    half: 2,
    turnsTaken: { HOME: 0, AWAY: 0 },
    pieces: kickoffPieces(recovered, 'AWAY'),
    turn: 'AWAY',
    isFirstMove: true,
    jumpChainPieceId: null,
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
  return { ...state, phase: 'FULL_TIME', forfeitedBy: loser };
}

/** Winner at (or before) full time; null while level. Forfeits override the score. */
export function leader(state: GameState): Team | null {
  if (state.forfeitedBy) return otherTeam(state.forfeitedBy);
  if (state.score.HOME > state.score.AWAY) return 'HOME';
  if (state.score.AWAY > state.score.HOME) return 'AWAY';
  return null;
}

import { describe, expect, it } from 'vitest';
import { chooseCpuAction } from '../src/ai';
import { continueAfterGoal, startSecondHalf } from '../src/flow';
import { applyMove, finishTurn, getValidMoves } from '../src/moves';
import { createMatch } from '../src/state';

const rng = () => 0.5; // deterministic

describe('CPU heuristic', () => {
  it('plays the kickoff with the ball carrier', () => {
    const match = createMatch('CLASSIC');
    const action = chooseCpuAction(match, rng)!;
    expect(action.pieceId).toBe('HOME-ST');
    const legal = getValidMoves(match, action.pieceId).map((m) => m.spotId);
    expect(legal).toContain(action.spotId);
  });

  it('plays a full self-play match to FULL_TIME with only legal moves', () => {
    let state = createMatch('ADVANCED', { match: { turnsPerHalf: 15 } });
    for (let i = 0; i < 500 && state.phase !== 'FULL_TIME'; i++) {
      if (state.phase === 'GOAL_SCORED') {
        state = continueAfterGoal(state);
        continue;
      }
      if (state.phase === 'HALFTIME') {
        state = startSecondHalf(state);
        continue;
      }
      const action = chooseCpuAction(state, rng);
      if (!action) {
        state = finishTurn(state);
        continue;
      }
      const legal = getValidMoves(state, action.pieceId).map((m) => m.spotId);
      expect(legal).toContain(action.spotId);
      const next = applyMove(state, action.pieceId, action.spotId);
      expect(next).not.toBeNull();
      state = next!;
      // Prototype behavior: CPU never chains, finish after a jump.
      if (state.jumpChainPieceId !== null && state.phase === 'PLAYING') state = finishTurn(state);
    }
    expect(state.phase).toBe('FULL_TIME');
    expect(state.half).toBe(2);
    // A full match at 15 turns/half means each team took exactly 15 turns in half 2.
    expect(state.turnsTaken).toEqual({ HOME: 15, AWAY: 15 });
  });

  it('prefers stealing the ball when a steal jump exists', () => {
    const match = createMatch('CLASSIC');
    // HOME kicks off forward, then AWAY responds; craft a steal setup instead:
    const state = {
      ...match,
      isFirstMove: false,
      turn: 'AWAY' as const,
      pieces: match.pieces.map((p) => {
        if (p.id === 'HOME-ST') return { ...p, spotId: 'f-10-4', hasBall: true };
        if (p.id === 'AWAY-M-1') return { ...p, spotId: 'f-10-3' };
        return p;
      }),
    };
    const action = chooseCpuAction(state, rng)!;
    expect(action.pieceId).toBe('AWAY-M-1');
    expect(action.spotId).toBe('f-10-5'); // jump over the carrier
    const next = applyMove(state, action.pieceId, action.spotId)!;
    expect(next.pieces.find((p) => p.id === 'AWAY-M-1')!.hasBall).toBe(true);
  });
});

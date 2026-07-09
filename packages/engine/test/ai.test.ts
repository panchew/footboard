import { describe, expect, it } from 'vitest';
import { chooseCpuAction } from '../src/ai';
import { continueAfterGoal, endHalf, startSecondHalf } from '../src/flow';
import { getSpot, neighborsByDir } from '../src/grid';
import { applyMove, finishTurn, getValidMoves } from '../src/moves';
import { createMatch, getPiece } from '../src/state';
import type { GameState } from '../src/types';
import { stateWith } from './helpers';

const rng = () => 0.5; // deterministic

/** Runs CPU actions for the side to move until the turn passes or a goal falls. */
function playCpuTurn(state: GameState): GameState {
  const team = state.turn;
  let current = state;
  for (let guard = 0; guard < 20; guard++) {
    if (current.phase !== 'PLAYING' || current.turn !== team) return current;
    const action = chooseCpuAction(current, rng);
    if (!action) return finishTurn(current);
    const next = applyMove(current, action.pieceId, action.spotId);
    expect(next).not.toBeNull();
    current = next!;
  }
  throw new Error('CPU turn did not terminate');
}

describe('tactical CPU', () => {
  it('plays the kickoff with the ball carrier', () => {
    const match = createMatch('CLASSIC');
    const action = chooseCpuAction(match, rng)!;
    expect(action.pieceId).toBe('HOME-ST');
    const legal = getValidMoves(match, action.pieceId).map((m) => m.spotId);
    expect(legal).toContain(action.spotId);
  });

  it('takes an open goal immediately', () => {
    const s = stateWith(
      [
        { id: 'striker', team: 'AWAY', spotId: 'f-20-4', hasBall: true },
        { id: 'mate', team: 'AWAY', spotId: 'f-10-2' },
      ],
      { turn: 'AWAY' },
    );
    const action = chooseCpuAction(s, rng)!;
    expect(action.pieceId).toBe('striker');
    expect(['gb-0', 'gb-1']).toContain(action.spotId);
  });

  it('steals the ball when a steal jump exists', () => {
    const s = stateWith(
      [
        { id: 'carrier', team: 'HOME', spotId: 'f-10-4', hasBall: true },
        { id: 'thief', team: 'AWAY', spotId: 'f-10-3' },
        { id: 'idler', team: 'AWAY', spotId: 'f-16-7' },
      ],
      { turn: 'AWAY' },
    );
    const action = chooseCpuAction(s, rng)!;
    expect(action.pieceId).toBe('thief');
    expect(action.spotId).toBe('f-10-5');
  });

  it('chases the enemy carrier instead of wandering forward while defending', () => {
    // HOME carrier deep in AWAY territory; no steal available for AWAY.
    const s = stateWith(
      [
        { id: 'carrier', team: 'HOME', spotId: 'f-4-4', hasBall: true },
        { id: 'def1', team: 'AWAY', spotId: 'f-1-2', isGK: false },
        { id: 'def2', team: 'AWAY', spotId: 'f-8-7' },
      ],
      { turn: 'AWAY' },
    );
    const action = chooseCpuAction(s, rng)!;
    const before = s.pieces.find((p) => p.id === action.pieceId)!;
    const distBefore = manhattanish(before.spotId, 'f-4-4');
    const distAfter = manhattanish(action.spotId, 'f-4-4');
    expect(distAfter).toBeLessThan(distBefore);
  });

  it('does not expose its carrier to a steal when a safe equal-progress move exists', () => {
    // AWAY carrier advancing; moving to f-11-5 would sit next to the HOME
    // defender at f-12-6 with an open landing behind (robbable). f-11-4 and
    // f-11-3 make the same forward progress safely.
    const s = stateWith(
      [
        { id: 'carrier', team: 'AWAY', spotId: 'f-10-4', hasBall: true },
        { id: 'defender', team: 'HOME', spotId: 'f-12-6' },
        { id: 'mate', team: 'AWAY', spotId: 'f-2-2' },
      ],
      { turn: 'AWAY' },
    );
    const next = playCpuTurn(s);
    const carrier = next.pieces.find((p) => p.id === 'carrier')!;
    expect(carrier.hasBall).toBe(true);
    // Wherever it went, it must not be robbable now.
    const nMapDanger = ['f-11-5'];
    expect(nMapDanger).not.toContain(carrier.spotId);
  });

  it('chains jumps into the goal when the ladder is there', () => {
    // AWAY carrier can jump over the blocker to reach the end row, then
    // enter the goal mid-chain: two actions, one turn.
    const s = stateWith(
      [
        { id: 'carrier', team: 'AWAY', spotId: 'f-18-4', hasBall: true },
        { id: 'blocker', team: 'HOME', spotId: 'f-19-4' },
        { id: 'mate', team: 'AWAY', spotId: 'f-2-2' },
      ],
      { turn: 'AWAY' },
    );
    const done = playCpuTurn(s);
    expect(done.phase).toBe('GOAL_SCORED');
    expect(done.lastGoalBy).toBe('AWAY');
    expect(done.score.AWAY).toBe(1);
  });

  it('steps away after winning the ball instead of ping-ponging over the victim', () => {
    const s = stateWith(
      [
        { id: 'victim', team: 'HOME', spotId: 'f-10-4', hasBall: true },
        { id: 'thief', team: 'AWAY', spotId: 'f-10-3' },
        { id: 'mate', team: 'AWAY', spotId: 'f-3-3' },
        { id: 'other', team: 'HOME', spotId: 'f-16-2' },
      ],
      { turn: 'AWAY' },
    );
    const done = playCpuTurn(s);
    const carrier = done.pieces.find((p) => p.hasBall)!;
    expect(carrier.team).toBe('AWAY');
    // The steal lands adjacent to the victim; the exit step must have
    // taken the carrier out of the victim's reach before ending the turn.
    const victimSpot = done.pieces.find((p) => p.id === 'victim')!.spotId;
    const carrierNeighbors = Object.values(neighborsByDir(carrier.spotId)).map((n) => n.id);
    expect(carrierNeighbors).not.toContain(victimSpot);
  });

  it('never jumps the same opponent twice in a chain (no oscillation)', () => {
    // Whatever chain the CPU builds, no piece is dribbled more than once.
    let state = createMatch('ADVANCED');
    for (let i = 0; i < 400 && state.phase !== 'HALFTIME'; i++) {
      if (state.phase === 'GOAL_SCORED') {
        state = continueAfterGoal(state);
        continue;
      }
      const totalTurns = state.turnsTaken.HOME + state.turnsTaken.AWAY;
      if (totalTurns >= 80) break;
      const action = chooseCpuAction(state, rng);
      if (!action) {
        state = finishTurn(state);
        continue;
      }
      const seenBefore = [...state.chainJumpedIds];
      state = applyMove(state, action.pieceId, action.spotId)!;
      // The chain's jumped list must never contain a duplicate.
      const unique = new Set(state.chainJumpedIds);
      expect(unique.size).toBe(state.chainJumpedIds.length);
      // And it only ever grows within a chain or resets to empty.
      if (state.chainJumpedIds.length > seenBefore.length) {
        expect(state.chainJumpedIds.slice(0, seenBefore.length)).toEqual(seenBefore);
      }
    }
  });

  it('resolves pressure on its carrier instead of losing the ball', () => {
    // CPU carrier is marked pressured; standing still would flip the ball.
    const s = stateWith(
      [
        { id: 'carrier', team: 'AWAY', spotId: 'f-10-4', hasBall: true },
        { id: 'presser', team: 'HOME', spotId: 'f-10-5' },
        { id: 'mate', team: 'AWAY', spotId: 'f-3-3' },
      ],
      { turn: 'AWAY', pressuredCarrierId: 'carrier' },
    );
    const done = playCpuTurn(s);
    expect(done.pieces.find((p) => p.hasBall)!.team).toBe('AWAY');
  });

  it('keeps the GK home when outfielders can act', () => {
    const match = createMatch('ADVANCED'); // LARGE board kickoff position
    const afterKickoff = applyMove(match, 'HOME-ST', 'f-9-4')!;
    const action = chooseCpuAction(afterKickoff, rng)!;
    expect(getPiece(afterKickoff, action.pieceId).isGK).toBe(false);
  });

  it('plays a full self-play match to FULL_TIME with only legal moves', () => {
    // Halves end by the app clock; here the "clock" blows the whistle
    // after a fixed number of completed turns per half.
    let state = createMatch('ADVANCED');
    for (let half = 0; half < 2; half++) {
      let actions = 0;
      while (state.phase !== 'HALFTIME' && actions < 400) {
        if (state.phase === 'GOAL_SCORED') {
          state = continueAfterGoal(state);
          continue;
        }
        const totalTurns = state.turnsTaken.HOME + state.turnsTaken.AWAY;
        if (totalTurns >= 60) {
          state = endHalf(state);
          break;
        }
        const action = chooseCpuAction(state, rng);
        if (!action) {
          state = finishTurn(state);
          continue;
        }
        const legal = getValidMoves(state, action.pieceId).map((m) => m.spotId);
        expect(legal).toContain(action.spotId);
        state = applyMove(state, action.pieceId, action.spotId)!;
        actions++;
      }
      if (half === 0) {
        expect(state.phase).toBe('HALFTIME');
        state = startSecondHalf(state);
      }
    }
    expect(state.phase).toBe('FULL_TIME');
    expect(state.half).toBe(2);
  });
});

/** Coarse distance for assertions (row+col deltas). */
function manhattanish(aId: string, bId: string): number {
  const a = getSpot(aId);
  const b = getSpot(bId);
  return Math.abs(a.row - b.row) + Math.abs(a.col - b.col);
}

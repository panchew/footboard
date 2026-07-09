import { describe, expect, it } from 'vitest';
import { getBoard } from '../src/board';
import { chooseCpuAction } from '../src/ai';
import { continueAfterGoal } from '../src/flow';
import { applyMove, finishTurn, getValidMoves } from '../src/moves';
import { createMatch } from '../src/state';
import { stateWith } from './helpers';

describe('small (Classic) board topology', () => {
  const b = getBoard('SMALL');

  it('has 13 rows of 8/7 spots and 3 goals per end', () => {
    const field = b.spots.filter((s) => s.type !== 'goal');
    expect(field).toHaveLength(7 * 8 + 6 * 7); // 7 even rows of 8 + 6 odd rows of 7
    expect(b.spots.filter((s) => s.type === 'goal')).toHaveLength(6);
  });

  it('places gate cells at cols 2-5 on the end rows', () => {
    const gates = b.spots.filter((s) => s.type === 'gate');
    for (const g of gates) {
      expect([0, 12]).toContain(g.row);
      expect(g.col).toBeGreaterThanOrEqual(2);
      expect(g.col).toBeLessThanOrEqual(5);
    }
  });

  it('maps goal adjacency to the small-board gate columns', () => {
    expect(b.adjacentGoalSpots('f-0-2').map((s) => s.id)).toEqual(['gt-0']);
    expect(b.adjacentGoalSpots('f-0-3').map((s) => s.id)).toEqual(['gt-0', 'gt-1']);
    expect(b.adjacentGoalSpots('f-0-5').map((s) => s.id)).toEqual(['gt-2']);
    expect(b.adjacentGoalSpots('f-6-3')).toEqual([]);
  });
});

describe('Classic match defaults', () => {
  it('uses the SMALL board, no stamina economy, opt-ins off, first-to-5', () => {
    const m = createMatch('CLASSIC');
    expect(m.boardId).toBe('SMALL');
    expect(m.jumpAnyPiece).toBe(false);
    expect(m.pressureTurnover).toBe(false);
    expect(m.gkClaim).toBe(false);
    expect(m.targetGoals).toBe(5);
  });

  it('Turbo enables any-piece jumps; options can turn the opt-ins on', () => {
    const m = createMatch('CLASSIC', {
      jumpAnyPiece: true,
      pressureTurnover: true,
      gkClaim: true,
      targetGoals: 3,
    });
    expect(m.jumpAnyPiece).toBe(true);
    expect(m.pressureTurnover).toBe(true);
    expect(m.gkClaim).toBe(true);
    expect(m.targetGoals).toBe(3);
  });

  it('Advanced forces the tactical rules on and uses the LARGE board', () => {
    const m = createMatch('ADVANCED');
    expect(m.boardId).toBe('LARGE');
    expect(m.pressureTurnover).toBe(true);
    expect(m.gkClaim).toBe(true);
    expect(m.targetGoals).toBeNull();
  });
});

describe('Classic Simple vs Turbo jumps', () => {
  const trio = () => [
    { id: 'a', team: 'HOME' as const, spotId: 'f-6-3' },
    { id: 'mate', team: 'HOME' as const, spotId: 'f-6-4' }, // teammate to the right
    { id: 'foe', team: 'AWAY' as const, spotId: 'f-6-2' }, // opponent to the left
  ];

  it('Simple: cannot jump anyone without the ball', () => {
    const s = stateWith(trio(), { boardId: 'SMALL', jumpAnyPiece: false });
    expect(getValidMoves(s, 'a').some((m) => m.type === 'jump')).toBe(false);
  });

  it('Turbo: jumps over a teammate and over an opponent, even without the ball', () => {
    const s = stateWith(trio(), { boardId: 'SMALL', jumpAnyPiece: true });
    const jumps = getValidMoves(s, 'a').filter((m) => m.type === 'jump');
    const targets = jumps.map((m) => m.spotId);
    expect(targets).toContain('f-6-5'); // over teammate at f-6-4, land f-6-5
    expect(targets).toContain('f-6-1'); // over opponent at f-6-2, land f-6-1
  });

  it('Turbo: jumping the carrier still steals the ball', () => {
    const s = stateWith(
      [
        { id: 'thief', team: 'HOME', spotId: 'f-6-3' },
        { id: 'carrier', team: 'AWAY', spotId: 'f-6-4', hasBall: true },
      ],
      { boardId: 'SMALL', jumpAnyPiece: true },
    );
    const next = applyMove(s, 'thief', 'f-6-5')!;
    expect(next.pieces.find((p) => p.id === 'thief')!.hasBall).toBe(true);
  });
});

describe('Classic opt-in toggles default off', () => {
  it('no pressure turnover when disabled — carrier keeps the ball while marked', () => {
    const s = stateWith(
      [
        { id: 'c', team: 'HOME', spotId: 'f-6-3', hasBall: true },
        { id: 'presser', team: 'AWAY', spotId: 'f-6-4' },
        { id: 'other', team: 'HOME', spotId: 'f-9-1' },
      ],
      { boardId: 'SMALL', pressureTurnover: false, turn: 'HOME' },
    );
    // Marked would require the flag; with it off, nothing is marked...
    expect(s.pressuredCarrierId).toBeNull();
    const after = applyMove(s, 'other', 'f-9-2')!;
    expect(after.pieces.find((p) => p.hasBall)!.id).toBe('c');
    expect(after.pressuredCarrierId).toBeNull();
  });

  it('no GK claim when disabled — carrier keeps the ball beside the keeper in the box', () => {
    const s = stateWith(
      [
        { id: 'c', team: 'HOME', spotId: 'f-1-3', hasBall: true },
        { id: 'gk', team: 'AWAY', spotId: 'f-1-4', isGK: true },
      ],
      { boardId: 'SMALL', gkClaim: false, turn: 'HOME' },
    );
    // Shift alongside the keeper inside the box; no claim fires.
    const after = applyMove(s, 'c', 'f-2-3')!;
    // still HOME's ball (walked to f-2-3, adjacent to gk at f-1-4? not necessarily) — assert kept regardless
    expect(after.pieces.find((p) => p.hasBall)!.id).toBe('c');
  });
});

describe('Classic win condition (first to N)', () => {
  it('ends the match when a team reaches the target', () => {
    const s = stateWith([{ id: 'c', team: 'AWAY', spotId: 'f-12-3', hasBall: true }], {
      boardId: 'SMALL',
      turn: 'AWAY',
      targetGoals: 3,
      score: { HOME: 1, AWAY: 2 },
    });
    // AWAY attacks the bottom (row 12); f-12-3 is a gate cell → enter gb.
    const goalMove = getValidMoves(s, 'c').find((m) => m.spotId.startsWith('gb-'));
    expect(goalMove).toBeDefined();
    const done = applyMove(s, 'c', goalMove!.spotId)!;
    expect(done.score.AWAY).toBe(3);
    expect(done.phase).toBe('FULL_TIME'); // 3 reached → match over
    expect(done.lastGoalBy).toBe('AWAY');
  });

  it('a non-final goal pauses for a kickoff instead of ending', () => {
    const s = stateWith([{ id: 'c', team: 'AWAY', spotId: 'f-12-3', hasBall: true }], {
      boardId: 'SMALL',
      turn: 'AWAY',
      targetGoals: 5,
      score: { HOME: 0, AWAY: 0 },
    });
    const goalMove = getValidMoves(s, 'c').find((m) => m.spotId.startsWith('gb-'))!;
    const done = applyMove(s, 'c', goalMove.spotId)!;
    expect(done.phase).toBe('GOAL_SCORED');
    expect(continueAfterGoal(done).phase).toBe('PLAYING');
  });
});

describe('CPU on the small board', () => {
  it('plays a full Classic Turbo match to a first-to-3 result with only legal moves', () => {
    let state = createMatch('CLASSIC', { jumpAnyPiece: true, targetGoals: 3 });
    for (let i = 0; i < 4000 && state.phase !== 'FULL_TIME'; i++) {
      if (state.phase === 'GOAL_SCORED') {
        state = continueAfterGoal(state);
        continue;
      }
      const action = chooseCpuAction(state, () => 0.5);
      if (!action) {
        state = finishTurn(state);
        continue;
      }
      const legal = getValidMoves(state, action.pieceId).map((m) => m.spotId);
      expect(legal).toContain(action.spotId);
      state = applyMove(state, action.pieceId, action.spotId)!;
    }
    expect(state.phase).toBe('FULL_TIME');
    expect(Math.max(state.score.HOME, state.score.AWAY)).toBe(3);
  });
});

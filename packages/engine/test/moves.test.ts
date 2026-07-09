import { describe, expect, it } from 'vitest';
import { applyMove, finishTurn, getValidMoves } from '../src/moves';
import { createMatch } from '../src/state';
import { stateWith } from './helpers';

describe('kickoff rule', () => {
  it('only the ball carrier may make the first move of the match', () => {
    const match = createMatch('CLASSIC');
    expect(match.turn).toBe('HOME');
    const carrier = match.pieces.find((p) => p.hasBall)!;
    expect(carrier.id).toBe('HOME-ST');
    expect(getValidMoves(match, carrier.id).length).toBeGreaterThan(0);
    for (const p of match.pieces.filter((p) => p.team === 'HOME' && !p.hasBall)) {
      expect(getValidMoves(match, p.id)).toEqual([]);
    }
  });

  it('after the first move anyone on the turn team may move', () => {
    const match = createMatch('CLASSIC'); // SMALL board; striker kicks off at f-6-3
    const next = applyMove(match, 'HOME-ST', 'f-5-2')!;
    expect(next.isFirstMove).toBe(false);
    expect(next.turn).toBe('AWAY');
    const awayMid = next.pieces.find((p) => p.id === 'AWAY-M-0')!;
    expect(getValidMoves(next, awayMid.id).length).toBeGreaterThan(0);
  });
});

describe('shift', () => {
  it('cannot move onto an occupied spot', () => {
    const s = stateWith([
      { id: 'a', team: 'HOME', spotId: 'f-10-4' },
      { id: 'b', team: 'HOME', spotId: 'f-10-5' },
    ]);
    const targets = getValidMoves(s, 'a').map((m) => m.spotId);
    expect(targets).not.toContain('f-10-5');
    expect(targets).toContain('f-10-3');
  });

  it('pieces of the non-turn team have no moves', () => {
    const s = stateWith([{ id: 'a', team: 'AWAY', spotId: 'f-10-4' }], { turn: 'HOME' });
    expect(getValidMoves(s, 'a')).toEqual([]);
  });

  it('costs nothing in CLASSIC and 5 in ADVANCED', () => {
    const classic = stateWith([{ id: 'a', team: 'HOME', spotId: 'f-10-4' }]);
    expect(getValidMoves(classic, 'a').every((m) => m.cost === 0)).toBe(true);

    const advanced = stateWith([{ id: 'a', team: 'HOME', spotId: 'f-10-4' }], {
      variation: 'ADVANCED',
    });
    const shift = getValidMoves(advanced, 'a').find((m) => m.type === 'shift')!;
    expect(shift.cost).toBe(5);
  });
});

describe('burst (ADVANCED only)', () => {
  it('is absent in CLASSIC', () => {
    const s = stateWith([{ id: 'a', team: 'HOME', spotId: 'f-10-4' }]);
    expect(getValidMoves(s, 'a').some((m) => m.type === 'burst')).toBe(false);
  });

  it('extends along a straight open line with superlinear costs 15/20/25/30', () => {
    const s = stateWith([{ id: 'a', team: 'HOME', spotId: 'f-10-1' }], {
      variation: 'ADVANCED',
    });
    // Straight right along row 10: f-10-2 (shift) then bursts to 3,4,5,6.
    const rowMoves = getValidMoves(s, 'a').filter((m) => m.spotId.startsWith('f-10-'));
    const bySpot = Object.fromEntries(rowMoves.map((m) => [m.spotId, m]));
    expect(bySpot['f-10-2']).toMatchObject({ type: 'shift', cost: 5 });
    expect(bySpot['f-10-3']).toMatchObject({ type: 'burst', cost: 15 });
    expect(bySpot['f-10-4']).toMatchObject({ type: 'burst', cost: 20 });
    expect(bySpot['f-10-5']).toMatchObject({ type: 'burst', cost: 25 });
    expect(bySpot['f-10-6']).toMatchObject({ type: 'burst', cost: 30 });
    expect(bySpot['f-10-7']).toBeUndefined(); // beyond maxStep 5
  });

  it('is blocked by occupied spots on the line', () => {
    const s = stateWith(
      [
        { id: 'a', team: 'HOME', spotId: 'f-10-1' },
        { id: 'wall', team: 'AWAY', spotId: 'f-10-4' },
      ],
      { variation: 'ADVANCED' },
    );
    const targets = getValidMoves(s, 'a').map((m) => m.spotId);
    expect(targets).toContain('f-10-3');
    expect(targets).not.toContain('f-10-5'); // behind the wall
  });

  it('requires the no-burst threshold (25) to attempt and enough stamina per landing', () => {
    const tired = stateWith([{ id: 'a', team: 'HOME', spotId: 'f-10-1', stamina: 24 }], {
      variation: 'ADVANCED',
    });
    expect(getValidMoves(tired, 'a').some((m) => m.type === 'burst')).toBe(false);

    const mid = stateWith([{ id: 'a', team: 'HOME', spotId: 'f-10-1', stamina: 25 }], {
      variation: 'ADVANCED',
    });
    const bursts = getValidMoves(mid, 'a').filter((m) => m.type === 'burst');
    expect(bursts.length).toBeGreaterThan(0);
    expect(bursts.every((m) => m.cost <= 25)).toBe(true);
  });
});

describe('jump', () => {
  it('requires the ball to be involved', () => {
    const s = stateWith([
      { id: 'a', team: 'HOME', spotId: 'f-10-3' },
      { id: 'b', team: 'AWAY', spotId: 'f-10-4' },
    ]);
    expect(getValidMoves(s, 'a').some((m) => m.type === 'jump')).toBe(false);
  });

  it('lets the carrier dribble over an adjacent piece', () => {
    const s = stateWith([
      { id: 'a', team: 'HOME', spotId: 'f-10-3', hasBall: true },
      { id: 'b', team: 'AWAY', spotId: 'f-10-4' },
    ]);
    const jump = getValidMoves(s, 'a').find((m) => m.type === 'jump')!;
    expect(jump.spotId).toBe('f-10-5');
    expect(jump.jumpedOver).toBe('b');
  });

  it('steals the ball when jumping over the carrier', () => {
    const s = stateWith([
      { id: 'thief', team: 'HOME', spotId: 'f-10-3' },
      { id: 'carrier', team: 'AWAY', spotId: 'f-10-4', hasBall: true },
    ]);
    const next = applyMove(s, 'thief', 'f-10-5')!;
    expect(next.pieces.find((p) => p.id === 'thief')!.hasBall).toBe(true);
    expect(next.pieces.find((p) => p.id === 'carrier')!.hasBall).toBe(false);
  });

  it('is blocked when the landing spot is occupied', () => {
    const s = stateWith([
      { id: 'a', team: 'HOME', spotId: 'f-10-3', hasBall: true },
      { id: 'b', team: 'AWAY', spotId: 'f-10-4' },
      { id: 'c', team: 'AWAY', spotId: 'f-10-5' },
    ]);
    expect(getValidMoves(s, 'a').some((m) => m.spotId === 'f-10-5')).toBe(false);
  });
});

describe('jump chains', () => {
  it('opens a chain instead of ending the turn, restricted to the jumper', () => {
    const s = stateWith([
      { id: 'a', team: 'HOME', spotId: 'f-10-3', hasBall: true },
      { id: 'b', team: 'AWAY', spotId: 'f-10-4' },
      { id: 'other', team: 'HOME', spotId: 'f-2-2' },
    ]);
    const next = applyMove(s, 'a', 'f-10-5')!;
    expect(next.turn).toBe('HOME'); // turn NOT passed yet
    expect(next.jumpChainPieceId).toBe('a');
    expect(getValidMoves(next, 'other')).toEqual([]);
    // Mid-chain: single-step exit shifts, but no bursts and no jumping back
    // over b (already dribbled this chain — anti-oscillation).
    const chainMoves = getValidMoves(next, 'a');
    expect(chainMoves.some((m) => m.type === 'jump')).toBe(false);
    expect(chainMoves.some((m) => m.type === 'shift')).toBe(true);
    expect(chainMoves.some((m) => m.type === 'burst')).toBe(false);
    const done = finishTurn(next);
    expect(done.turn).toBe('AWAY');
    expect(done.jumpChainPieceId).toBeNull();
  });

  it('never offers bursts mid-chain even with full stamina (ADVANCED)', () => {
    const s = stateWith(
      [
        { id: 'a', team: 'HOME', spotId: 'f-10-3', hasBall: true },
        { id: 'b', team: 'AWAY', spotId: 'f-10-4' },
      ],
      { variation: 'ADVANCED' },
    );
    const next = applyMove(s, 'a', 'f-10-5')!;
    expect(getValidMoves(next, 'a').some((m) => m.type === 'burst')).toBe(false);
  });

  it('the exit step ends the turn and keeps the ball', () => {
    const s = stateWith([
      { id: 'a', team: 'HOME', spotId: 'f-10-3', hasBall: true },
      { id: 'b', team: 'AWAY', spotId: 'f-10-4' },
    ]);
    const chained = applyMove(s, 'a', 'f-10-5')!;
    // Step away from the beaten defender: turn passes, chain closes.
    const done = applyMove(chained, 'a', 'f-10-6')!;
    expect(done.turn).toBe('AWAY');
    expect(done.jumpChainPieceId).toBeNull();
    expect(done.pieces.find((p) => p.id === 'a')!.hasBall).toBe(true);
    expect(done.pressuredCarrierId).toBeNull(); // no longer adjacent to b
  });

  it('allows chaining a second jump', () => {
    const s = stateWith([
      { id: 'a', team: 'HOME', spotId: 'f-10-3', hasBall: true },
      { id: 'b', team: 'AWAY', spotId: 'f-10-4' },
      { id: 'c', team: 'AWAY', spotId: 'f-10-6' },
    ]);
    const afterFirst = applyMove(s, 'a', 'f-10-5')!;
    const chained = getValidMoves(afterFirst, 'a');
    expect(chained).toContainEqual({ type: 'jump', spotId: 'f-10-7', jumpedOver: 'c', cost: 0 });
  });

  it('non-jump moves pass the turn immediately', () => {
    const s = stateWith([{ id: 'a', team: 'HOME', spotId: 'f-10-4' }]);
    const next = applyMove(s, 'a', 'f-10-5')!;
    expect(next.turn).toBe('AWAY');
    expect(next.jumpChainPieceId).toBeNull();
  });
});

describe('scoring', () => {
  it('carrier entering a goal spot scores and credits the actual scorer', () => {
    const s = stateWith([{ id: 'a', team: 'HOME', spotId: 'f-0-4', hasBall: true }]);
    const targets = getValidMoves(s, 'a').map((m) => m.spotId);
    expect(targets).toEqual(expect.arrayContaining(['gt-0', 'gt-1']));
    const next = applyMove(s, 'a', 'gt-0')!;
    expect(next.phase).toBe('GOAL_SCORED');
    expect(next.score.HOME).toBe(1);
    expect(next.score.AWAY).toBe(0);
    expect(next.lastGoalBy).toBe('HOME');
  });

  it('a carrier cannot enter its own goal (no own goals)', () => {
    // HOME defends the bottom end (row 20); its carrier there gets no goal moves.
    const s = stateWith([{ id: 'a', team: 'HOME', spotId: 'f-20-4', hasBall: true }]);
    const targets = getValidMoves(s, 'a').map((m) => m.spotId);
    expect(targets.some((t) => t.startsWith('gb-'))).toBe(false);
    // The same spot is a scoring position for AWAY.
    const away = stateWith([{ id: 'b', team: 'AWAY', spotId: 'f-20-4', hasBall: true }], {
      turn: 'AWAY',
    });
    expect(getValidMoves(away, 'b').some((m) => m.spotId.startsWith('gb-'))).toBe(true);
  });

  it('a defender without the ball may still occupy its own goal mouth', () => {
    const s = stateWith([{ id: 'a', team: 'HOME', spotId: 'f-20-4' }]);
    expect(getValidMoves(s, 'a').some((m) => m.spotId.startsWith('gb-'))).toBe(true);
  });

  it('entering a goal spot without the ball does not score', () => {
    const s = stateWith([{ id: 'a', team: 'HOME', spotId: 'f-0-4' }]);
    const next = applyMove(s, 'a', 'gt-0')!;
    expect(next.phase).toBe('PLAYING');
    expect(next.score.HOME).toBe(0);
  });

  it('dribbles into the goal past a keeper standing on the goal line', () => {
    // AWAY attacks the bottom line (row 20). Carrier on f-19-4 with the
    // keeper parked on the goal line at f-20-4 (its DL neighbor). A normal
    // jump would land at row 21 (off-board), so beating the keeper becomes
    // a dribble straight into the aligned goal spot.
    const s = stateWith(
      [
        { id: 'c', team: 'AWAY', spotId: 'f-19-4', hasBall: true },
        { id: 'd', team: 'HOME', spotId: 'f-20-4', isGK: true },
      ],
      { turn: 'AWAY' },
    );
    const goalJump = getValidMoves(s, 'c').find(
      (m) => m.type === 'jump' && m.spotId.startsWith('gb-'),
    );
    expect(goalJump).toBeDefined();
    const scored = applyMove(s, 'c', goalJump!.spotId)!;
    expect(scored.phase).toBe('GOAL_SCORED');
    expect(scored.lastGoalBy).toBe('AWAY');
  });

  it('cannot dribble into the goal when that goal spot is occupied', () => {
    const s = stateWith(
      [
        { id: 'c', team: 'AWAY', spotId: 'f-19-4', hasBall: true },
        { id: 'd', team: 'HOME', spotId: 'f-20-4' },
        { id: 'block', team: 'HOME', spotId: 'gb-0' },
      ],
      { turn: 'AWAY' },
    );
    const goalJump = getValidMoves(s, 'c').find((m) => m.spotId === 'gb-0');
    expect(goalJump).toBeUndefined();
  });

  it('no moves are legal after a goal', () => {
    const s = stateWith([{ id: 'a', team: 'HOME', spotId: 'f-0-4', hasBall: true }]);
    const next = applyMove(s, 'a', 'gt-0')!;
    expect(getValidMoves(next, 'a')).toEqual([]);
  });
});

describe('applyMove safety', () => {
  it('returns null for illegal targets and never mutates the input state', () => {
    const s = stateWith([{ id: 'a', team: 'HOME', spotId: 'f-10-4' }]);
    expect(applyMove(s, 'a', 'f-0-0')).toBeNull();
    const before = JSON.stringify(s);
    applyMove(s, 'a', 'f-10-5');
    expect(JSON.stringify(s)).toBe(before);
  });

  it('deducts stamina in ADVANCED', () => {
    const s = stateWith([{ id: 'a', team: 'HOME', spotId: 'f-10-4', stamina: 40 }], {
      variation: 'ADVANCED',
    });
    const next = applyMove(s, 'a', 'f-10-5')!;
    expect(next.pieces.find((p) => p.id === 'a')!.stamina).toBe(35);
  });
});

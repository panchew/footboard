import { describe, expect, it } from 'vitest';
import { forfeitMatch, leader } from '../src/flow';
import { inDefensiveBox } from '../src/grid';
import { applyMove, finishTurn, getValidMoves } from '../src/moves';
import { stateWith } from './helpers';

const holder = (s: { pieces: Array<{ id: string; hasBall: boolean }> }) =>
  s.pieces.find((p) => p.hasBall)!.id;

describe('penalty box geometry', () => {
  it('bounds the boxes by rows and central columns', () => {
    expect(inDefensiveBox('f-2-4', 'AWAY')).toBe(true); // top box
    expect(inDefensiveBox('f-0-1', 'AWAY')).toBe(true);
    expect(inDefensiveBox('f-2-0', 'AWAY')).toBe(false); // outside columns
    expect(inDefensiveBox('f-4-4', 'AWAY')).toBe(false); // outside rows
    expect(inDefensiveBox('f-18-4', 'HOME')).toBe(true); // bottom box
    expect(inDefensiveBox('f-18-4', 'AWAY')).toBe(false);
  });
});

describe('pressure turnover', () => {
  const base = () => [
    { id: 'c', team: 'HOME' as const, spotId: 'f-10-4', hasBall: true },
    { id: 'h2', team: 'HOME' as const, spotId: 'f-16-2' },
    { id: 'a1', team: 'AWAY' as const, spotId: 'f-9-2' },
    { id: 'a2', team: 'AWAY' as const, spotId: 'f-3-6' },
  ];

  it('marks the carrier when an opponent ends a turn adjacent, then flips the ball if the carrier team wastes its turn', () => {
    const s = stateWith(base(), { turn: 'AWAY' });
    // AWAY steps adjacent to the carrier: pressure begins.
    const pressed = applyMove(s, 'a1', 'f-9-3')!;
    expect(pressed.pressuredCarrierId).toBe('c');
    expect(holder(pressed)).toBe('c');
    // HOME moves something else — carrier stays put under pressure.
    const wasted = applyMove(pressed, 'h2', 'f-16-3')!;
    expect(holder(wasted)).toBe('a1'); // turnover to the presser
    // The new carrier is itself adjacent to an opponent now: marked.
    expect(wasted.pressuredCarrierId).toBe('a1');
  });

  it('does not flip when the carrier escapes the pressure', () => {
    const s = stateWith(base(), { turn: 'AWAY' });
    const pressed = applyMove(s, 'a1', 'f-9-3')!;
    const escaped = applyMove(pressed, 'c', 'f-11-4')!; // walk away
    expect(holder(escaped)).toBe('c');
    expect(escaped.pressuredCarrierId).toBeNull();
  });

  it('does not flip when the presser walks away again', () => {
    const s = stateWith(
      [
        { id: 'c', team: 'HOME', spotId: 'f-10-4', hasBall: true },
        { id: 'h2', team: 'HOME', spotId: 'f-16-2' },
        { id: 'a1', team: 'AWAY', spotId: 'f-10-5' },
      ],
      { turn: 'AWAY', pressuredCarrierId: 'c' },
    );
    const released = applyMove(s, 'a1', 'f-10-6')!;
    expect(released.pressuredCarrierId).toBeNull();
    const after = applyMove(released, 'h2', 'f-16-3')!;
    expect(holder(after)).toBe('c');
  });

  it('a dribble jump is exempt for that turn, but standing still afterwards loses the ball', () => {
    const s = stateWith(
      [
        { id: 'c', team: 'HOME', spotId: 'f-10-4', hasBall: true },
        { id: 'h2', team: 'HOME', spotId: 'f-16-2' },
        { id: 'a1', team: 'AWAY', spotId: 'f-10-5' },
        { id: 'a2', team: 'AWAY', spotId: 'f-3-6' },
      ],
      { turn: 'HOME', pressuredCarrierId: 'c' },
    );
    // Dribble over the presser: lands adjacent (f-10-6) but immune.
    const jumped = applyMove(s, 'c', 'f-10-6')!;
    const done = finishTurn(jumped);
    expect(holder(done)).toBe('c');
    expect(done.pressuredCarrierId).toBe('c'); // still adjacent
    expect(done.dribbleImmuneCarrierId).toBe('c');
    // AWAY keeps the press with an unrelated move.
    const kept = applyMove(done, 'a2', 'f-3-5')!;
    expect(holder(kept)).toBe('c');
    // HOME stands still: immunity is spent, turnover fires.
    const lost = applyMove(kept, 'h2', 'f-16-3')!;
    expect(holder(lost)).toBe('a1');
  });

  it('gives the ball to the GK preferentially when the carrier is pressured inside his box', () => {
    const s = stateWith(
      [
        { id: 'c', team: 'HOME', spotId: 'f-2-4', hasBall: true },
        { id: 'out', team: 'AWAY', spotId: 'f-2-5' }, // listed first among pressers
        { id: 'gk', team: 'AWAY', spotId: 'f-1-4', isGK: true },
      ],
      { turn: 'HOME', pressuredCarrierId: 'c' },
    );
    const lost = finishTurn(s); // HOME passes without resolving the pressure
    expect(holder(lost)).toBe('gk');
  });
});

describe('GK box claim', () => {
  it('claims when the carrier walks up to the keeper inside the box', () => {
    const s = stateWith(
      [
        { id: 'c', team: 'HOME', spotId: 'f-3-4', hasBall: true },
        { id: 'gk', team: 'AWAY', spotId: 'f-1-4', isGK: true },
      ],
      { turn: 'HOME' },
    );
    const next = applyMove(s, 'c', 'f-2-4')!;
    expect(holder(next)).toBe('gk');
  });

  it('does not claim when the carrier arrives with a dribble jump', () => {
    const s = stateWith(
      [
        { id: 'c', team: 'HOME', spotId: 'f-4-4', hasBall: true },
        { id: 'blocker', team: 'AWAY', spotId: 'f-3-4' },
        { id: 'gk', team: 'AWAY', spotId: 'f-1-4', isGK: true },
      ],
      { turn: 'HOME' },
    );
    // Jump over the blocker lands at f-2-5, adjacent to the GK, in the box.
    const next = applyMove(s, 'c', 'f-2-5')!;
    expect(holder(next)).toBe('c');
    expect(next.dribbleImmuneCarrierId).toBe('c');
  });

  it('claims when the keeper steps up to a non-immune carrier', () => {
    const s = stateWith(
      [
        { id: 'c', team: 'HOME', spotId: 'f-2-4', hasBall: true },
        { id: 'gk', team: 'AWAY', spotId: 'f-0-4', isGK: true },
      ],
      { turn: 'AWAY' },
    );
    const next = applyMove(s, 'gk', 'f-1-4')!;
    expect(holder(next)).toBe('gk');
  });

  it('cannot claim a dribble-immune carrier even by stepping up', () => {
    const s = stateWith(
      [
        { id: 'c', team: 'HOME', spotId: 'f-2-4', hasBall: true },
        { id: 'gk', team: 'AWAY', spotId: 'f-0-4', isGK: true },
      ],
      { turn: 'AWAY', dribbleImmuneCarrierId: 'c' },
    );
    const next = applyMove(s, 'gk', 'f-1-4')!;
    expect(holder(next)).toBe('c');
  });

  it('does not claim a carrier adjacent to the keeper but outside the box', () => {
    // GK sits at the box edge (row 3, in box); carrier shifts alongside it
    // at row 4 (outside AWAY's box) — no claim.
    const s = stateWith(
      [
        { id: 'c', team: 'HOME', spotId: 'f-5-5', hasBall: true },
        { id: 'gk', team: 'AWAY', spotId: 'f-3-4', isGK: true },
      ],
      { turn: 'HOME' },
    );
    const next = applyMove(s, 'c', 'f-4-5')!; // UL of f-5-5, adjacent to gk, row 4
    expect(holder(next)).toBe('c');
  });

  it('claims when a dribbler exit-steps carelessly within the keeper\'s reach', () => {
    const s = stateWith(
      [
        { id: 'c', team: 'HOME', spotId: 'f-4-4', hasBall: true },
        { id: 'blocker', team: 'AWAY', spotId: 'f-3-4' },
        { id: 'gk', team: 'AWAY', spotId: 'f-1-4', isGK: true },
      ],
      { turn: 'HOME' },
    );
    // Dribble into the box (immune), then exit-step to a spot still
    // adjacent to the GK: the step spends the immunity, keeper collects.
    const jumped = applyMove(s, 'c', 'f-2-5')!;
    expect(holder(jumped)).toBe('c');
    const stepped = applyMove(jumped, 'c', 'f-2-4')!;
    expect(holder(stepped)).toBe('gk');
    expect(stepped.turn).toBe('AWAY');
  });

  it('claims as soon as an immune carrier spends its immunity on a walk', () => {
    const s = stateWith(
      [
        { id: 'c', team: 'HOME', spotId: 'f-2-5', hasBall: true },
        { id: 'gk', team: 'AWAY', spotId: 'f-1-4', isGK: true },
      ],
      { turn: 'HOME', dribbleImmuneCarrierId: 'c' },
    );
    const next = applyMove(s, 'c', 'f-2-4')!; // shift, still adjacent, in box
    expect(holder(next)).toBe('gk');
  });
});

describe('goalkeeper confinement', () => {
  it('a GK cannot move out of its own box', () => {
    // AWAY GK at the front edge of its box (row 3). Row 4 is outside.
    const s = stateWith([{ id: 'gk', team: 'AWAY', spotId: 'f-3-4', isGK: true }], {
      turn: 'AWAY',
    });
    const targets = getValidMoves(s, 'gk').map((m) => m.spotId);
    expect(targets.length).toBeGreaterThan(0);
    expect(targets.every((t) => inDefensiveBox(t, 'AWAY'))).toBe(true);
    expect(targets).not.toContain('f-4-4'); // forward, out of the box
  });

  it('a GK can still shuffle within its box to close down', () => {
    const s = stateWith([{ id: 'gk', team: 'HOME', spotId: 'f-19-4', isGK: true }], {
      turn: 'HOME',
    });
    const targets = getValidMoves(s, 'gk').map((m) => m.spotId);
    expect(targets).toContain('f-19-3');
    expect(targets).toContain('f-19-5');
  });
});

describe('forfeit (chess clock)', () => {
  it('ends the match and overrides the score', () => {
    const s = stateWith([{ id: 'a', team: 'HOME', spotId: 'f-10-4' }], {
      score: { HOME: 3, AWAY: 0 },
    });
    const done = forfeitMatch(s, 'HOME');
    expect(done.phase).toBe('FULL_TIME');
    expect(done.forfeitedBy).toBe('HOME');
    expect(leader(done)).toBe('AWAY'); // despite HOME leading 3-0
  });

  it('is a no-op after full time', () => {
    const s = stateWith([{ id: 'a', team: 'HOME', spotId: 'f-10-4' }], {
      phase: 'FULL_TIME',
    });
    expect(forfeitMatch(s, 'AWAY')).toBe(s);
  });
});

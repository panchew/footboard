import { describe, expect, it } from 'vitest';
import { continueAfterGoal, leader, startSecondHalf } from '../src/flow';
import { applyMove, finishTurn, getValidMoves } from '../src/moves';
import { createMatch } from '../src/state';
import { stateWith } from './helpers';

describe('turn counting and halves', () => {
  it('counts completed turns per team', () => {
    const s = stateWith([
      { id: 'a', team: 'HOME', spotId: 'f-10-4' },
      { id: 'b', team: 'AWAY', spotId: 'f-5-4' },
    ]);
    const afterHome = applyMove(s, 'a', 'f-10-5')!;
    expect(afterHome.turnsTaken).toEqual({ HOME: 1, AWAY: 0 });
    const afterAway = applyMove(afterHome, 'b', 'f-5-5')!;
    expect(afterAway.turnsTaken).toEqual({ HOME: 1, AWAY: 1 });
  });

  it('finishing a jump chain counts as one turn', () => {
    const s = stateWith([
      { id: 'a', team: 'HOME', spotId: 'f-10-3', hasBall: true },
      { id: 'b', team: 'AWAY', spotId: 'f-10-4' },
    ]);
    const chained = applyMove(s, 'a', 'f-10-5')!;
    expect(chained.turnsTaken.HOME).toBe(0); // chain still open
    const done = finishTurn(chained);
    expect(done.turnsTaken.HOME).toBe(1);
  });

  it('reaches HALFTIME when both teams exhaust their turns in half 1', () => {
    const s = stateWith(
      [
        { id: 'a', team: 'HOME', spotId: 'f-10-4' },
        { id: 'b', team: 'AWAY', spotId: 'f-5-4' },
      ],
      { rules: { match: { turnsPerHalf: 1 } } },
    );
    const afterHome = applyMove(s, 'a', 'f-10-5')!;
    expect(afterHome.phase).toBe('PLAYING');
    const afterAway = applyMove(afterHome, 'b', 'f-5-5')!;
    expect(afterAway.phase).toBe('HALFTIME');
  });

  it('reaches FULL_TIME at the end of half 2 and reports the leader', () => {
    const s = stateWith(
      [
        { id: 'a', team: 'HOME', spotId: 'f-10-4' },
        { id: 'b', team: 'AWAY', spotId: 'f-5-4' },
      ],
      { rules: { match: { turnsPerHalf: 1 } }, half: 2, score: { HOME: 2, AWAY: 1 } },
    );
    const done = applyMove(applyMove(s, 'a', 'f-10-5')!, 'b', 'f-5-5')!;
    expect(done.phase).toBe('FULL_TIME');
    expect(leader(done)).toBe('HOME');
  });

  it('no moves are legal outside PLAYING', () => {
    const s = stateWith([{ id: 'a', team: 'HOME', spotId: 'f-10-4' }], { phase: 'HALFTIME' });
    expect(getValidMoves(s, 'a')).toEqual([]);
  });
});

describe('kickoff after a goal', () => {
  it('resets formations, gives kickoff to the conceder, and keeps the score', () => {
    const match = createMatch('CLASSIC');
    const scoredState = {
      ...match,
      isFirstMove: false,
      pieces: match.pieces.map((p) => (p.id === 'HOME-ST' ? { ...p, spotId: 'f-0-4' } : p)),
    };
    const goal = applyMove(scoredState, 'HOME-ST', 'gt-0')!;
    expect(goal.phase).toBe('GOAL_SCORED');
    expect(goal.score.HOME).toBe(1);

    const resumed = continueAfterGoal(goal);
    expect(resumed.phase).toBe('PLAYING');
    expect(resumed.turn).toBe('AWAY'); // conceder kicks off
    expect(resumed.isFirstMove).toBe(true);
    expect(resumed.score.HOME).toBe(1); // score survives the reset
    // AWAY striker takes the center spot with the ball; HOME striker waits back.
    const awaySt = resumed.pieces.find((p) => p.id === 'AWAY-ST')!;
    const homeSt = resumed.pieces.find((p) => p.id === 'HOME-ST')!;
    expect(awaySt).toMatchObject({ spotId: 'f-10-4', hasBall: true });
    expect(homeSt).toMatchObject({ spotId: 'f-13-4', hasBall: false });
  });

  it('preserves each piece\'s stamina through the reset', () => {
    const match = createMatch('ADVANCED');
    const worn = {
      ...match,
      isFirstMove: false,
      pieces: match.pieces.map((p) =>
        p.id === 'HOME-ST'
          ? { ...p, spotId: 'f-0-4', stamina: 37 }
          : p.id === 'AWAY-GK'
            ? { ...p, stamina: 61 }
            : p,
      ),
    };
    const resumed = continueAfterGoal(applyMove(worn, 'HOME-ST', 'gt-0')!);
    // 37 minus shift cost 5 minus carrier tax 2 = 30 at the moment of scoring.
    expect(resumed.pieces.find((p) => p.id === 'HOME-ST')!.stamina).toBe(30);
    expect(resumed.pieces.find((p) => p.id === 'AWAY-GK')!.stamina).toBe(61);
  });

  it('goes to HALFTIME instead of a kickoff when the goal used the half\'s last turn', () => {
    const s = stateWith(
      [{ id: 'a', team: 'AWAY', spotId: 'f-20-4', hasBall: true }],
      { rules: { match: { turnsPerHalf: 1 } }, turn: 'AWAY', turnsTaken: { HOME: 1, AWAY: 0 } },
    );
    const goal = applyMove(s, 'a', 'gb-0')!;
    expect(goal.phase).toBe('GOAL_SCORED');
    expect(continueAfterGoal(goal).phase).toBe('HALFTIME');
  });
});

describe('second half', () => {
  it('AWAY kicks off half 2 with reset turn counts and formations', () => {
    const match = createMatch('CLASSIC');
    const halftime = { ...match, phase: 'HALFTIME' as const, turnsTaken: { HOME: 30, AWAY: 30 } };
    const h2 = startSecondHalf(halftime);
    expect(h2.phase).toBe('PLAYING');
    expect(h2.half).toBe(2);
    expect(h2.turn).toBe('AWAY');
    expect(h2.isFirstMove).toBe(true);
    expect(h2.turnsTaken).toEqual({ HOME: 0, AWAY: 0 });
    expect(h2.pieces.find((p) => p.id === 'AWAY-ST')).toMatchObject({
      spotId: 'f-10-4',
      hasBall: true,
    });
  });

  it('halftime restores half of the missing stamina (never to full)', () => {
    const match = createMatch('ADVANCED');
    const halftime = {
      ...match,
      phase: 'HALFTIME' as const,
      pieces: match.pieces.map((p) =>
        p.id === 'HOME-ST' ? { ...p, stamina: 40 } : p.id === 'AWAY-GK' ? { ...p, stamina: 100 } : p,
      ),
    };
    const h2 = startSecondHalf(halftime);
    expect(h2.pieces.find((p) => p.id === 'HOME-ST')!.stamina).toBe(70); // 40 + (100-40)/2
    expect(h2.pieces.find((p) => p.id === 'AWAY-GK')!.stamina).toBe(100); // capped
  });
});

describe('stamina recovery and thresholds (ADVANCED)', () => {
  it('teammates that did not act recover idle stamina at end of turn; the mover does not', () => {
    const s = stateWith(
      [
        { id: 'mover', team: 'HOME', spotId: 'f-10-4', stamina: 50 },
        { id: 'rested', team: 'HOME', spotId: 'f-15-4', stamina: 50 },
        { id: 'fresh', team: 'HOME', spotId: 'f-16-4', stamina: 99 },
        { id: 'enemy', team: 'AWAY', spotId: 'f-5-4', stamina: 50 },
      ],
      { variation: 'ADVANCED' },
    );
    const next = applyMove(s, 'mover', 'f-10-5')!;
    const by = (id: string) => next.pieces.find((p) => p.id === id)!.stamina;
    expect(by('mover')).toBe(45); // paid shift cost, no recovery
    expect(by('rested')).toBe(53); // +3 idle recovery
    expect(by('fresh')).toBe(100); // capped at max
    expect(by('enemy')).toBe(50); // opponents recover on their own turn
  });

  it('does not apply recovery in CLASSIC', () => {
    const s = stateWith([
      { id: 'mover', team: 'HOME', spotId: 'f-10-4', stamina: 50 },
      { id: 'rested', team: 'HOME', spotId: 'f-15-4', stamina: 50 },
    ]);
    const next = applyMove(s, 'mover', 'f-10-5')!;
    expect(next.pieces.find((p) => p.id === 'rested')!.stamina).toBe(50);
  });

  it('shifts stay available at zero stamina (cost clamps, no soft-lock)', () => {
    const s = stateWith([{ id: 'a', team: 'HOME', spotId: 'f-10-4', stamina: 0 }], {
      variation: 'ADVANCED',
    });
    const shifts = getValidMoves(s, 'a').filter((m) => m.type === 'shift');
    expect(shifts.length).toBeGreaterThan(0);
    const next = applyMove(s, 'a', shifts[0]!.spotId)!;
    expect(next.pieces.find((p) => p.id === 'a')!.stamina).toBe(0); // clamped, not negative
  });

  it('blocks jumps below the no-jump threshold (10)', () => {
    const mk = (stamina: number) =>
      stateWith(
        [
          { id: 'a', team: 'HOME', spotId: 'f-10-3', hasBall: true },
          { id: 'b', team: 'AWAY', spotId: 'f-10-4' },
        ],
        { variation: 'ADVANCED' },
      ).pieces.map((p) => (p.id === 'a' ? { ...p, stamina } : p));

    const tired = { ...stateWith([], { variation: 'ADVANCED' }), pieces: mk(9) };
    expect(getValidMoves(tired, 'a').some((m) => m.type === 'jump')).toBe(false);

    const okay = { ...stateWith([], { variation: 'ADVANCED' }), pieces: mk(10) };
    expect(getValidMoves(okay, 'a').some((m) => m.type === 'jump')).toBe(true);
  });

  it('taxes the ball carrier +2 per action, but not steals', () => {
    const carrier = stateWith(
      [
        { id: 'a', team: 'HOME', spotId: 'f-10-3', hasBall: true },
        { id: 'b', team: 'AWAY', spotId: 'f-10-4' },
      ],
      { variation: 'ADVANCED' },
    );
    const moves = getValidMoves(carrier, 'a');
    expect(moves.find((m) => m.type === 'shift')!.cost).toBe(7); // 5 + 2
    expect(moves.find((m) => m.type === 'jump')!.cost).toBe(12); // 10 + 2
    expect(moves.find((m) => m.type === 'burst' && m.spotId === 'f-10-1')!.cost).toBe(17); // 15 + 2

    const thief = stateWith(
      [
        { id: 'a', team: 'HOME', spotId: 'f-10-3' },
        { id: 'b', team: 'AWAY', spotId: 'f-10-4', hasBall: true },
      ],
      { variation: 'ADVANCED' },
    );
    expect(getValidMoves(thief, 'a').find((m) => m.type === 'jump')!.cost).toBe(10); // untaxed
  });
});

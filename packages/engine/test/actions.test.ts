import { describe, expect, it } from 'vitest';
import { chooseCpuAction } from '../src/ai';
import { applyAction } from '../src/actions';
import { ENGINE_VERSION } from '../src/config';
import { createMatch } from '../src/state';
import type { GameAction, GameState } from '../src/types';
import { stateWith } from './helpers';

describe('applyAction protocol', () => {
  it('stamps the engine version and starts at seq 0 with a kickoff event', () => {
    const m = createMatch('CLASSIC');
    expect(m.engineVersion).toBe(ENGINE_VERSION);
    expect(m.seq).toBe(0);
    expect(m.events).toEqual([{ seq: 0, type: 'KICKOFF', team: 'HOME' }]);
  });

  it('applies a legal MOVE and advances seq by exactly 1', () => {
    const m = createMatch('CLASSIC');
    const next = applyAction(m, { type: 'MOVE', pieceId: 'HOME-ST', spotId: 'f-5-2' });
    expect(next).not.toBeNull();
    expect(next!.seq).toBe(1);
  });

  it('rejects illegal moves and wrong phases with null', () => {
    const m = createMatch('CLASSIC');
    expect(applyAction(m, { type: 'MOVE', pieceId: 'HOME-ST', spotId: 'f-0-0' })).toBeNull();
    expect(applyAction(m, { type: 'CONTINUE_AFTER_GOAL' })).toBeNull(); // no goal pending
    expect(applyAction(m, { type: 'START_SECOND_HALF' })).toBeNull(); // not halftime
  });

  it('rejects actions whose actor is not the side to move', () => {
    const m = createMatch('CLASSIC'); // HOME to move
    expect(
      applyAction(m, { type: 'MOVE', pieceId: 'HOME-ST', spotId: 'f-5-2', actor: 'AWAY' }),
    ).toBeNull();
    expect(applyAction(m, { type: 'FINISH_TURN', actor: 'AWAY' })).toBeNull();
    // The correct actor passes.
    expect(
      applyAction(m, { type: 'MOVE', pieceId: 'HOME-ST', spotId: 'f-5-2', actor: 'HOME' }),
    ).not.toBeNull();
  });

  it('FORFEIT ends the match from any live phase', () => {
    const m = createMatch('CLASSIC');
    const done = applyAction(m, { type: 'FORFEIT', team: 'HOME' })!;
    expect(done.phase).toBe('FULL_TIME');
    expect(done.forfeitedBy).toBe('HOME');
    expect(done.events.at(-1)).toMatchObject({ type: 'FORFEIT', team: 'HOME' });
    // And is terminal: nothing applies afterwards.
    expect(applyAction(done, { type: 'FINISH_TURN' })).toBeNull();
    expect(applyAction(done, { type: 'FORFEIT', team: 'AWAY' })).toBeNull();
  });
});

describe('event log', () => {
  it('records steals with the seq of the action that caused them', () => {
    const s = stateWith(
      [
        { id: 'thief', team: 'HOME', spotId: 'f-10-3' },
        { id: 'carrier', team: 'AWAY', spotId: 'f-10-4', hasBall: true },
      ],
      { turn: 'HOME' },
    );
    const next = applyAction(s, { type: 'MOVE', pieceId: 'thief', spotId: 'f-10-5' })!;
    expect(next.events.at(-1)).toEqual({ seq: 1, type: 'STEAL', by: 'thief', from: 'carrier' });
  });

  it('records goals, pressure turnovers and GK claims', () => {
    // Goal
    const g = stateWith([{ id: 'a', team: 'HOME', spotId: 'f-0-4', hasBall: true }]);
    const scored = applyAction(g, { type: 'MOVE', pieceId: 'a', spotId: 'gt-0' })!;
    expect(scored.events.at(-1)).toMatchObject({ type: 'GOAL', team: 'HOME', by: 'a' });

    // Pressure turnover (flag on via helpers default)
    const p = stateWith(
      [
        { id: 'c', team: 'HOME', spotId: 'f-10-4', hasBall: true },
        { id: 'presser', team: 'AWAY', spotId: 'f-10-5' },
        { id: 'other', team: 'HOME', spotId: 'f-16-2' },
      ],
      { turn: 'HOME', pressuredCarrierId: 'c' },
    );
    const flipped = applyAction(p, { type: 'MOVE', pieceId: 'other', spotId: 'f-16-3' })!;
    expect(flipped.events.at(-1)).toMatchObject({
      type: 'PRESSURE_TURNOVER',
      from: 'c',
      to: 'presser',
    });

    // GK claim
    const k = stateWith(
      [
        { id: 'c', team: 'HOME', spotId: 'f-3-4', hasBall: true },
        { id: 'gk', team: 'AWAY', spotId: 'f-1-4', isGK: true },
      ],
      { turn: 'HOME' },
    );
    const claimed = applyAction(k, { type: 'MOVE', pieceId: 'c', spotId: 'f-2-4' })!;
    expect(claimed.events.at(-1)).toMatchObject({ type: 'GK_CLAIM', by: 'gk', from: 'c' });
  });

  it('records kickoffs and half ends through the flow actions', () => {
    const g = stateWith([{ id: 'a', team: 'HOME', spotId: 'f-0-4', hasBall: true }], {
      boardId: 'LARGE',
    });
    const scored = applyAction(g, { type: 'MOVE', pieceId: 'a', spotId: 'gt-0' })!;
    // Non-final goal in a halves match (targetGoals null in helpers default).
    const resumed = applyAction(scored, { type: 'CONTINUE_AFTER_GOAL' })!;
    expect(resumed.events.at(-1)).toMatchObject({ type: 'KICKOFF', team: 'AWAY' });
    const half = applyAction(resumed, { type: 'END_HALF' })!;
    expect(half.events.at(-1)).toMatchObject({ type: 'HALF_END', half: 1 });
    const h2 = applyAction(half, { type: 'START_SECOND_HALF' })!;
    expect(h2.events.at(-1)).toMatchObject({ type: 'KICKOFF', team: 'AWAY' });
  });
});

describe('determinism (the online correctness guarantee)', () => {
  /** Drives a CPU-vs-CPU Classic Turbo match, recording every action. */
  function recordSelfPlay(): { actions: GameAction[]; final: GameState } {
    let state = createMatch('CLASSIC', { jumpAnyPiece: true, targetGoals: 2 });
    const actions: GameAction[] = [];
    const play = (a: GameAction) => {
      const next = applyAction(state, a);
      expect(next).not.toBeNull();
      actions.push(a);
      state = next!;
    };
    let rngState = 42;
    const rng = () => {
      // Deterministic LCG so both the recording and any replay of the
      // DECISIONS would agree; the engine itself never uses randomness.
      rngState = (rngState * 1664525 + 1013904223) % 4294967296;
      return rngState / 4294967296;
    };
    for (let i = 0; i < 3000 && state.phase !== 'FULL_TIME'; i++) {
      if (state.phase === 'GOAL_SCORED') {
        play({ type: 'CONTINUE_AFTER_GOAL' });
        continue;
      }
      const cpu = chooseCpuAction(state, rng);
      if (cpu) play({ type: 'MOVE', pieceId: cpu.pieceId, spotId: cpu.spotId, actor: state.turn });
      else play({ type: 'FINISH_TURN', actor: state.turn });
    }
    expect(state.phase).toBe('FULL_TIME');
    return { actions, final: state };
  }

  it('replaying a recorded action list reproduces the exact final state', () => {
    const { actions, final } = recordSelfPlay();
    // Fresh match, same options — replay the wire log.
    let replay = createMatch('CLASSIC', { jumpAnyPiece: true, targetGoals: 2 });
    for (const a of actions) {
      replay = applyAction(replay, a)!;
      expect(replay).not.toBeNull();
    }
    expect(replay).toEqual(final);
    expect(replay.seq).toBe(actions.length);
  });

  it('survives JSON serialization mid-match (server persistence / reconnection)', () => {
    const { actions } = recordSelfPlay();
    let live = createMatch('CLASSIC', { jumpAnyPiece: true, targetGoals: 2 });
    let wire = createMatch('CLASSIC', { jumpAnyPiece: true, targetGoals: 2 });
    for (const a of actions) {
      live = applyAction(live, a)!;
      // The "wire" copy round-trips through JSON before every action, as a
      // reconnecting client or a restarted server would.
      wire = applyAction(JSON.parse(JSON.stringify(wire)) as GameState, a)!;
    }
    expect(wire).toEqual(live);
  });
});

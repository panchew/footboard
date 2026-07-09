import type { BoardId } from '../src/board';
import { ENGINE_VERSION, mergeRules, type RulesOverrides } from '../src/config';
import type { GameState, Piece, Team } from '../src/types';

export interface TestPiece {
  id: string;
  team: Team;
  spotId: string;
  hasBall?: boolean;
  stamina?: number;
  isGK?: boolean;
}

export interface TestStateOpts
  extends Partial<
    Pick<
      GameState,
      | 'variation'
      | 'turn'
      | 'isFirstMove'
      | 'jumpChainPieceId'
      | 'chainJumpedIds'
      | 'half'
      | 'turnsTaken'
      | 'score'
      | 'lastGoalBy'
      | 'phase'
      | 'pressuredCarrierId'
      | 'dribbleImmuneCarrierId'
      | 'forfeitedBy'
      | 'boardId'
      | 'jumpAnyPiece'
      | 'pressureTurnover'
      | 'gkClaim'
      | 'targetGoals'
    >
  > {
  rules?: RulesOverrides;
}

export function stateWith(pieces: TestPiece[], opts: TestStateOpts = {}): GameState {
  const full: Piece[] = pieces.map((p) => ({
    role: 'M',
    isGK: p.isGK ?? false,
    hasBall: p.hasBall ?? false,
    stamina: p.stamina ?? 100,
    maxStamina: 100,
    ...p,
  }));
  return {
    engineVersion: ENGINE_VERSION,
    seq: 0,
    events: [],
    variation: opts.variation ?? 'CLASSIC',
    // Default LARGE board + pressure/GK-claim ON, matching the always-on
    // behavior these helpers were written against. Classic-specific tests
    // pass boardId 'SMALL' and toggle the flags explicitly.
    boardId: (opts.boardId ?? 'LARGE') as BoardId,
    jumpAnyPiece: opts.jumpAnyPiece ?? false,
    pressureTurnover: opts.pressureTurnover ?? true,
    gkClaim: opts.gkClaim ?? true,
    targetGoals: opts.targetGoals ?? null,
    rules: mergeRules(opts.rules),
    phase: opts.phase ?? 'PLAYING',
    turn: opts.turn ?? 'HOME',
    half: opts.half ?? 1,
    turnsTaken: opts.turnsTaken ?? { HOME: 0, AWAY: 0 },
    isFirstMove: opts.isFirstMove ?? false,
    jumpChainPieceId: opts.jumpChainPieceId ?? null,
    chainJumpedIds: opts.chainJumpedIds ?? [],
    pressuredCarrierId: opts.pressuredCarrierId ?? null,
    dribbleImmuneCarrierId: opts.dribbleImmuneCarrierId ?? null,
    forfeitedBy: opts.forfeitedBy ?? null,
    pieces: full,
    score: opts.score ?? { HOME: 0, AWAY: 0 },
    lastGoalBy: opts.lastGoalBy ?? null,
  };
}

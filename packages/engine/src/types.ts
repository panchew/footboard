export type Team = 'HOME' | 'AWAY';

/**
 * Rules family. CLASSIC is the pure original (no stamina/time); ADVANCED
 * layers on the stamina economy, bursts and real-time halves. Classic's
 * two flavors (Simple ball-only jumps vs Turbo checkers-style jumps over
 * any piece) are distinguished by the `jumpAnyPiece` flag, not a separate
 * variation, so existing ADVANCED/CLASSIC branches keep working.
 */
export type Variation = 'CLASSIC' | 'ADVANCED';

export type SpotType = 'standard' | 'gate' | 'goal';

/**
 * A board position. Goal spots use pseudo-rows -1 (top, `gt-*`) and 21
 * (bottom, `gb-*`) so "forward progress" comparisons work uniformly;
 * their `col` is fractional (3.5 + index) matching their physical placement
 * between field columns.
 */
export interface Spot {
  id: string;
  row: number;
  col: number;
  type: SpotType;
}

export type Direction = 'L' | 'R' | 'UL' | 'UR' | 'DL' | 'DR';

export type Role = 'GK' | 'D' | 'M' | 'F' | 'ST';

export interface Piece {
  id: string;
  team: Team;
  role: Role;
  isGK: boolean;
  spotId: string;
  hasBall: boolean;
  stamina: number;
  maxStamina: number;
}

export type MoveType = 'shift' | 'burst' | 'jump';

export interface Move {
  spotId: string;
  type: MoveType;
  cost: number;
  /** For jumps: id of the piece being jumped over. */
  jumpedOver?: string;
}

export type MatchPhase = 'PLAYING' | 'GOAL_SCORED' | 'HALFTIME' | 'FULL_TIME';

import type { RulesConfig } from './config';

import type { BoardId } from './board';

export interface GameState {
  variation: Variation;
  /** Which pitch this match is played on (Classic = SMALL, Advanced = LARGE). */
  boardId: BoardId;
  /** Turbo Classic: a piece may jump over ANY adjacent piece to advance. */
  jumpAnyPiece: boolean;
  /** Pressure turnover active (Advanced: always; Classic: opt-in). */
  pressureTurnover: boolean;
  /** GK box claim active (Advanced: always; Classic: opt-in). */
  gkClaim: boolean;
  /** First-to-N win condition (Classic). null = decided by halves (Advanced). */
  targetGoals: number | null;
  /** Tunable rule numbers this match was created with. */
  rules: RulesConfig;
  phase: MatchPhase;
  turn: Team;
  /** Current half (1 or 2). */
  half: 1 | 2;
  /** Completed turns per team in the current half. */
  turnsTaken: Record<Team, number>;
  /** Kickoff rule: until the first move after any kickoff, only the ball carrier may move. */
  isFirstMove: boolean;
  /**
   * When a piece jumps it may chain further jumps ("dribbling").
   * While set, only this piece may move and only jump moves (plus goal
   * entry) are legal, until the turn is finished.
   */
  jumpChainPieceId: string | null;
  /**
   * Pieces already jumped during the current chain. A carrier cannot jump
   * the same opponent twice in one chain — prevents back-and-forth
   * oscillation over the same piece. Empty outside a chain.
   */
  chainJumpedIds: string[];
  /**
   * Carrier that ended the last turn adjacent to an opponent. If its team's
   * next turn also ends under pressure (and it is not dribble-immune), the
   * ball flips to the presser — nobody holds the ball forever while marked.
   */
  pressuredCarrierId: string | null;
  /**
   * Carrier whose last action was a jump ("arrived dribbling"). Immune to
   * the GK box claim and the pressure turnover until it makes a non-jump
   * action or loses the ball.
   */
  dribbleImmuneCarrierId: string | null;
  /** Team that lost on time (chess clock); overrides the score for the result. */
  forfeitedBy: Team | null;
  pieces: Piece[];
  score: Record<Team, number>;
  lastGoalBy: Team | null;
}

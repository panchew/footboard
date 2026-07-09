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

/**
 * Everything that can happen to a match, as data. This is the online wire
 * protocol: clients send actions, an authoritative server validates them
 * against the same engine and relays them. `actor` is an optional guard —
 * when present, turn-scoped actions are rejected unless it matches the
 * side to move (servers set it from the sender's identity).
 */
export type GameAction =
  | { type: 'MOVE'; pieceId: string; spotId: string; actor?: Team }
  | { type: 'FINISH_TURN'; actor?: Team }
  | { type: 'CONTINUE_AFTER_GOAL' }
  | { type: 'START_SECOND_HALF' }
  | { type: 'END_HALF' } // clock authority (app layer / server) only
  | { type: 'FORFEIT'; team: Team };

/** Notable moments, appended as they happen and tagged with the state seq. */
export type MatchEvent =
  | { seq: number; type: 'KICKOFF'; team: Team }
  | { seq: number; type: 'GOAL'; team: Team; by: string }
  | { seq: number; type: 'STEAL'; by: string; from: string }
  | { seq: number; type: 'GK_CLAIM'; by: string; from: string }
  | { seq: number; type: 'PRESSURE_TURNOVER'; from: string; to: string }
  | { seq: number; type: 'HALF_END'; half: 1 | 2 }
  | { seq: number; type: 'FORFEIT'; team: Team };

export interface GameState {
  /** Engine rules version this match was created under. Online matches must match exactly. */
  engineVersion: string;
  /** Monotonic transition counter: +1 on every applied action (ordering / reconnection). */
  seq: number;
  /** Notable match moments (goals, steals, turnovers…) for stats, replays and feeds. */
  events: MatchEvent[];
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

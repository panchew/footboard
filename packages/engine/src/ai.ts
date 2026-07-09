import { getBoard, type Board } from './board';
import { applyMove, finishTurn, getValidMoves } from './moves';
import { ballCarrier, pieceAtSpot } from './state';
import type { Direction, GameState, Piece, Team } from './types';

export interface CpuAction {
  pieceId: string;
  spotId: string;
}

/**
 * Evaluation-based CPU: every legal action is simulated against the engine
 * and the resulting position is scored; the best-scoring action is played.
 * Senseless options (exposing the carrier to a steal, wandering forward
 * while defending, burning stamina for no ground, own-half GK excursions)
 * lose on score and are discarded by construction.
 *
 * Weights are relative: possession dominates positioning, imminent goals
 * dominate everything. A tiny random jitter breaks ties so play does not
 * become perfectly predictable.
 */
const W = {
  WIN: 100_000,
  /** Having the ball vs the opponent having it (600 swing). */
  POSSESSION: 300,
  /** Per row of carrier progress toward the attacked goal. */
  CARRIER_PROGRESS: 14,
  /** Penalty per column outside the goal-gate band (3..6): funnel toward goal. */
  CARRIER_WIDE: 6,
  /** Our carrier can be jump-robbed next action. */
  STEAL_THREAT: 250,
  /** Enemy carrier stands next to an open goal. */
  SCORE_THREAT: 800,
  /** We stand adjacent to the enemy carrier (per piece, capped at 2). */
  PRESSURE: 40,
  /** Per unit of average distance of our two nearest chasers to the enemy carrier. */
  CHASE: 10,
  /** Per defender positioned between the enemy carrier and our goal (capped at 3). */
  GOALSIDE: 15,
  /** We can jump-rob the enemy carrier next action. */
  STEAL_CHANCE: 120,
  /** The enemy carrier is marked pressured (must burn its turn escaping). */
  PRESS_APPLIED: 80,
  /** Our carrier is marked pressured (we must escape or lose the ball). */
  PRESSED: 80,
  /** Mild pull forward for supporting outfielders while we attack. */
  TEAM_ADVANCE: 0.5,
  /**
   * Per point of total squad stamina (ADVANCED). High enough that moves
   * with no positional gain (e.g. jumping back and forth over the same
   * opponent) lose on score; low enough that a burst covering real ground
   * still pays.
   */
  STAMINA: 0.25,
  /** Piece dropped below the burst / jump thresholds. */
  TIRED: 5,
  EXHAUSTED: 10,
  /** Per row the GK strays from his home row. */
  GK_AWAY: 40,
  /** Continue a jump chain only when clearly better than stopping. */
  CHAIN_MARGIN: 2,
} as const;

const OPPOSITE: Record<Direction, Direction> = {
  L: 'R',
  R: 'L',
  UL: 'DR',
  UR: 'DL',
  DL: 'UR',
  DR: 'UL',
};

function otherTeam(team: Team): Team {
  return team === 'HOME' ? 'AWAY' : 'HOME';
}

/** Pseudo-row of the goal a team attacks (HOME plays upward). */
function attackRow(team: Team, board: Board): number {
  return team === 'HOME' ? -1 : board.config.rows;
}

/** 0 (own goal line) .. rows+1 (inside the attacked goal). */
function progressOf(board: Board, spotId: string, team: Team): number {
  return board.config.rows + 1 - Math.abs(board.getSpot(spotId).row - attackRow(team, board));
}

/** Columns outside the goal-gate band are "wide". */
function wideness(board: Board, spotId: string): number {
  const { gateMinCol, goals } = board.config;
  const c = board.getSpot(spotId).col;
  return Math.max(0, gateMinCol - c, c - (gateMinCol + goals));
}

/** Approximate hex-mesh distance between two spots. */
function dist(board: Board, aId: string, bId: string): number {
  const a = board.getSpot(aId);
  const b = board.getSpot(bId);
  const dr = Math.abs(a.row - b.row);
  const dc = Math.abs(a.col - b.col);
  return dr + Math.max(0, dc - Math.floor(dr / 2));
}

/** Can any opposing piece jump-rob this carrier on its next action? */
function canBeRobbed(state: GameState, board: Board, carrier: Piece): boolean {
  const advanced = state.variation === 'ADVANCED';
  const nMap = board.neighborsByDir(carrier.spotId);
  for (const [dir, nSpot] of Object.entries(nMap) as [Direction, ReturnType<typeof board.getSpot>][]) {
    const enemy = pieceAtSpot(state, nSpot.id);
    if (!enemy || enemy.team === carrier.team) continue;
    if (advanced && enemy.stamina < state.rules.stamina.noJumpThreshold) continue;
    // The enemy jumps from its spot over the carrier: the landing spot is
    // the carrier's neighbor opposite to the enemy's direction.
    const landing = nMap[OPPOSITE[dir]];
    if (landing && !pieceAtSpot(state, landing.id)) return true;
  }
  return false;
}

/** Is this carrier one action away from an open goal? */
function canScoreNext(state: GameState, board: Board, carrier: Piece): boolean {
  const ownEndRow = carrier.team === 'HOME' ? board.config.rows - 1 : 0;
  if (board.getSpot(carrier.spotId).row === ownEndRow) return false;
  return board.adjacentGoalSpots(carrier.spotId).some((g) => !pieceAtSpot(state, g.id));
}

function evaluate(state: GameState, team: Team): number {
  // A goal (or a first-to-N match win) is terminal for the scorer.
  if (state.phase === 'GOAL_SCORED' || state.phase === 'FULL_TIME') {
    if (state.lastGoalBy) return state.lastGoalBy === team ? W.WIN : -W.WIN;
  }

  const board = getBoard(state.boardId);
  const opp = otherTeam(team);
  const advanced = state.variation === 'ADVANCED';
  const carrier = ballCarrier(state);
  let score = 0;

  const mine = state.pieces.filter((p) => p.team === team);

  if (carrier && carrier.team === team) {
    // --- We attack ---
    score += W.POSSESSION;
    score += W.CARRIER_PROGRESS * progressOf(board, carrier.spotId, team);
    score -= W.CARRIER_WIDE * wideness(board, carrier.spotId);
    if (canBeRobbed(state, board, carrier)) score -= W.STEAL_THREAT;
    if (state.pressuredCarrierId === carrier.id) score -= W.PRESSED;
    for (const p of mine) {
      if (!p.isGK && !p.hasBall) score += W.TEAM_ADVANCE * progressOf(board, p.spotId, team);
    }
  } else if (carrier) {
    // --- We defend ---
    score -= W.POSSESSION;
    score -= W.CARRIER_PROGRESS * progressOf(board, carrier.spotId, opp);
    if (canScoreNext(state, board, carrier)) score -= W.SCORE_THREAT;
    if (canBeRobbed(state, board, carrier)) score += W.STEAL_CHANCE;
    if (state.pressuredCarrierId === carrier.id) score += W.PRESS_APPLIED;

    const outfield = mine.filter((p) => !p.isGK);
    const distances = outfield.map((p) => dist(board, p.spotId, carrier.spotId)).sort((a, b) => a - b);
    const chasers = distances.slice(0, 2);
    if (chasers.length > 0) {
      score -= W.CHASE * (chasers.reduce((a, b) => a + b, 0) / chasers.length);
    }
    score += W.PRESSURE * Math.min(2, distances.filter((d) => d === 1).length);

    // Bodies between the carrier and our goal.
    const carrierSpot = board.getSpot(carrier.spotId);
    const ownGoalRow = attackRow(opp, board); // the goal the opponent attacks = ours
    const goalside = outfield.filter((p) => {
      const s = board.getSpot(p.spotId);
      const between = ownGoalRow > carrierSpot.row ? s.row > carrierSpot.row : s.row < carrierSpot.row;
      return between && Math.abs(s.col - carrierSpot.col) <= 2;
    }).length;
    score += W.GOALSIDE * Math.min(3, goalside);
  }

  if (advanced) {
    let total = 0;
    for (const p of mine) {
      total += p.stamina;
      if (p.stamina < state.rules.stamina.noJumpThreshold) score -= W.EXHAUSTED;
      else if (p.stamina < state.rules.stamina.noBurstThreshold) score -= W.TIRED;
    }
    score += W.STAMINA * total;
  }

  const gk = mine.find((p) => p.isGK);
  if (gk) {
    const gkHomeRow = team === 'HOME' ? board.config.rows - 2 : 1;
    score -= W.GK_AWAY * Math.abs(board.getSpot(gk.spotId).row - gkHomeRow);
  }

  return score;
}

/**
 * All actions worth considering. The GK only joins the candidate list for
 * ball-winning jumps; his other moves are a fallback for when nobody else
 * can act (never stall the match).
 */
function collectCandidates(state: GameState): CpuAction[] {
  const team = state.turn;
  const main: CpuAction[] = [];
  const gkFallback: CpuAction[] = [];

  for (const piece of state.pieces) {
    if (piece.team !== team) continue;
    for (const move of getValidMoves(state, piece.id)) {
      const entry = { pieceId: piece.id, spotId: move.spotId };
      if (piece.isGK) {
        const isSteal =
          move.type === 'jump' &&
          state.pieces.find((o) => o.id === move.jumpedOver)?.hasBall === true;
        if (isSteal) main.push(entry);
        else gkFallback.push(entry);
      } else {
        main.push(entry);
      }
    }
  }
  return main.length > 0 ? main : gkFallback;
}

/**
 * Picks the CPU's next action for the team to move, or null to end the
 * turn (no useful action, or a jump chain not worth continuing).
 */
export function chooseCpuAction(
  state: GameState,
  rng: () => number = Math.random,
): CpuAction | null {
  if (state.phase !== 'PLAYING') return null;

  const team = state.turn;
  const candidates = collectCandidates(state);
  if (candidates.length === 0) return null;

  let best: CpuAction | null = null;
  let bestScore = -Infinity;
  for (const candidate of candidates) {
    const next = applyMove(state, candidate.pieceId, candidate.spotId);
    if (!next) continue;
    const score = evaluate(next, team) + rng(); // jitter only breaks ties
    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  }

  // Mid-chain: continue dribbling only when clearly better than stopping.
  if (state.jumpChainPieceId !== null) {
    const stopScore = evaluate(finishTurn(state), team);
    if (bestScore <= stopScore + W.CHAIN_MARGIN) return null;
  }

  return best;
}

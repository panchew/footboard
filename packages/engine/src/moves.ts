import { burstCost } from './config';
import {
  adjacentGoalSpots,
  getSpot,
  GOALS_PER_END,
  hasSpot,
  inDefensiveBox,
  neighborsByDir,
  ROWS,
} from './grid';
import { getPiece, pieceAtSpot } from './state';
import type { Direction, GameState, Move, Piece, Team } from './types';

const RIGHTWARD: ReadonlySet<Direction> = new Set(['R', 'UR', 'DR']);

function findAt(pieces: Piece[], spotId: string): Piece | undefined {
  return pieces.find((p) => p.spotId === spotId);
}

/** Opposing pieces on spots adjacent to this piece. */
function adjacentOpponents(pieces: Piece[], piece: Piece): Piece[] {
  const result: Piece[] = [];
  for (const spot of Object.values(neighborsByDir(piece.spotId))) {
    const other = findAt(pieces, spot.id);
    if (other && other.team !== piece.team) result.push(other);
  }
  return result;
}

/**
 * Movement rules:
 *
 * - shift: 1 spot to an empty neighbor. Always available regardless of
 *   stamina (a player can always walk); cost clamps at 0.
 * - burst (ADVANCED only): continue 2..maxStep spots straight along the
 *   same mesh direction while the path is empty; superlinear stamina cost.
 *   Requires stamina >= noBurstThreshold and enough stamina for the cost.
 * - jump: checkers-style over an adjacent piece landing 2 spots away in
 *   the same direction. Only legal when the ball is involved (mover
 *   carries it, or the jumped piece does — dribble vs steal). The jumper
 *   always ends up with the ball, and may chain further jumps. Requires
 *   stamina >= noJumpThreshold in ADVANCED.
 * - goal entry: from an end row, enter an adjacent open goal spot.
 * - carrier tax (ADVANCED): every action taken while already carrying the
 *   ball costs +carrierTax extra (steal jumps are untaxed — no ball yet).
 *
 * Kickoff: until the first move after any kickoff only the ball carrier
 * moves. Jump chain: after a jump, only the jumping piece may act — via
 * further jumps, goal entry, or a single "exit step": one shift that ends
 * the turn, giving the dribbler separation from the piece it just beat
 * (a jump always lands adjacent to it; without the exit step every
 * dribble would end in a tackleable position). No bursts mid-chain.
 */
export function getValidMoves(state: GameState, pieceId: string): Move[] {
  if (state.phase !== 'PLAYING') return [];
  const piece = getPiece(state, pieceId);
  if (piece.team !== state.turn) return [];
  if (state.isFirstMove && !piece.hasBall) return [];

  const inChain = state.jumpChainPieceId !== null;
  if (inChain && state.jumpChainPieceId !== pieceId) return [];

  const { costs, burst, stamina } = state.rules;
  const advanced = state.variation === 'ADVANCED';
  const tax = advanced && piece.hasBall ? costs.carrierTax : 0;
  const moves: Move[] = [];
  const nMap = neighborsByDir(piece.spotId);
  const startSpot = getSpot(piece.spotId);

  // Shifts are always possible: walking never gets gated by fatigue.
  // Mid-chain a shift is the "exit step" (applyMove ends the turn on it);
  // bursts are open-play only.
  for (const [dir, nSpot] of Object.entries(nMap) as [Direction, ReturnType<typeof getSpot>][]) {
    if (pieceAtSpot(state, nSpot.id)) continue;

    moves.push({ spotId: nSpot.id, type: 'shift', cost: advanced ? costs.shift + tax : 0 });

    if (!inChain && advanced && piece.stamina >= stamina.noBurstThreshold) {
      let current = nSpot;
      for (let step = 2; step <= burst.maxStep; step++) {
        const nextSpot = neighborsByDir(current.id)[dir];
        if (!nextSpot || pieceAtSpot(state, nextSpot.id)) break;
        const cost = burstCost(step, state.rules) + tax;
        if (piece.stamina < cost) break;
        moves.push({ spotId: nextSpot.id, type: 'burst', cost });
        current = nextSpot;
      }
    }
  }

  // Jumps.
  const canJump = !advanced || piece.stamina >= stamina.noJumpThreshold;
  if (canJump) {
    const attackEndRow = piece.team === 'HOME' ? 0 : ROWS - 1;
    for (const [dir, adjSpot] of Object.entries(nMap) as [Direction, ReturnType<typeof getSpot>][]) {
      const obstacle = pieceAtSpot(state, adjSpot.id);
      if (!obstacle || (!piece.hasBall && !obstacle.hasBall)) continue;
      // Never dribble the same opponent twice in one chain (no oscillation).
      if (state.chainJumpedIds.includes(obstacle.id)) continue;
      const jumpCost = advanced ? costs.jump + tax : 0;
      const landing = neighborsByDir(adjSpot.id)[dir];

      if (landing) {
        if (pieceAtSpot(state, landing.id)) continue;
        moves.push({ spotId: landing.id, type: 'jump', jumpedOver: obstacle.id, cost: jumpCost });
        continue;
      }

      // Dribble into the goal: the landing runs off the board past the
      // goal line the carrier attacks. If the beaten opponent stands at a
      // gate column, land in the open goal spot on the jump's side (score).
      if (piece.hasBall && adjSpot.row === attackEndRow) {
        const g = RIGHTWARD.has(dir) ? adjSpot.col - 3 : adjSpot.col - 4;
        if (g >= 0 && g < GOALS_PER_END) {
          const goalId = `${attackEndRow === 0 ? 'gt' : 'gb'}-${g}`;
          if (hasSpot(goalId) && !pieceAtSpot(state, goalId)) {
            moves.push({ spotId: goalId, type: 'jump', jumpedOver: obstacle.id, cost: jumpCost });
          }
        }
      }
    }
  }

  // Goal entry from the end rows (allowed even mid-chain). A carrier may
  // only enter the goal it attacks — no own goals; defenders without the
  // ball may still occupy goal spots (goal-line defense).
  if (startSpot.row === 0 || startSpot.row === ROWS - 1) {
    const ownEndRow = piece.team === 'HOME' ? ROWS - 1 : 0;
    if (!piece.hasBall || startSpot.row !== ownEndRow) {
      for (const goal of adjacentGoalSpots(startSpot.id)) {
        if (pieceAtSpot(state, goal.id)) continue;
        moves.push({ spotId: goal.id, type: 'shift', cost: advanced ? costs.shift + tax : 0 });
      }
    }
  }

  // Goalkeepers stay in their own box — they never roam upfield.
  if (piece.isGK) {
    return moves.filter((m) => inDefensiveBox(m.spotId, piece.team));
  }

  return moves;
}

function otherTeam(team: Team): Team {
  return team === 'HOME' ? 'AWAY' : 'HOME';
}

/**
 * Completes the mover's turn: idle recovery for their pieces that did not
 * act (ADVANCED), the pressure turnover, turn counting, and half/full-time
 * detection.
 */
function completeTurn(
  state: GameState,
  pieces: Piece[],
  actedPieceId: string | null,
  dribbleImmuneCarrierId: string | null,
  skipPressure = false,
): Pick<
  GameState,
  | 'pieces'
  | 'turn'
  | 'turnsTaken'
  | 'phase'
  | 'jumpChainPieceId'
  | 'chainJumpedIds'
  | 'pressuredCarrierId'
  | 'dribbleImmuneCarrierId'
> {
  const mover = state.turn;
  const { idleRecovery } = state.rules.stamina;

  let next: Piece[] =
    state.variation === 'ADVANCED'
      ? pieces.map((p) =>
          p.team === mover && p.id !== actedPieceId
            ? { ...p, stamina: Math.min(p.maxStamina, p.stamina + idleRecovery) }
            : p,
        )
      : pieces;
  let immune = dribbleImmuneCarrierId;

  // Pressure turnover: a carrier marked as pressured before this turn whose
  // team ends the turn still adjacent to an opponent loses the ball to the
  // presser — unless it just dribbled (its last action was a jump). The
  // enemy GK collects preferentially when the carrier is inside his box.
  let carrier = next.find((p) => p.hasBall);
  // Dribble immunity is spent, not permanent: a carrier that stands still
  // through its own team's turn loses it (and faces the turnover below).
  if (carrier && immune === carrier.id && carrier.team === mover && actedPieceId !== carrier.id) {
    immune = null;
  }
  if (
    !skipPressure &&
    carrier &&
    carrier.team === mover &&
    state.pressuredCarrierId === carrier.id &&
    immune !== carrier.id
  ) {
    const pressers = adjacentOpponents(next, carrier);
    if (pressers.length > 0) {
      const gk = pressers.find(
        (p) => p.isGK && inDefensiveBox(carrier!.spotId, p.team),
      );
      const receiver = gk ?? pressers[0]!;
      next = next.map((p) =>
        p.id === carrier!.id
          ? { ...p, hasBall: false }
          : p.id === receiver.id
            ? { ...p, hasBall: true }
            : p,
      );
      immune = null;
      carrier = next.find((p) => p.hasBall);
    }
  }

  // Re-mark: whoever holds the ball now is pressured iff an opponent stands
  // adjacent at the end of this turn.
  const pressuredCarrierId =
    carrier && adjacentOpponents(next, carrier).length > 0 ? carrier.id : null;

  // Turn counts are pure statistics now: halves end by the real-time
  // clock (the app layer calls endHalf), never by turn exhaustion.
  const turnsTaken = { ...state.turnsTaken, [mover]: state.turnsTaken[mover] + 1 };

  return {
    pieces: next,
    turn: otherTeam(mover),
    turnsTaken,
    jumpChainPieceId: null,
    chainJumpedIds: [],
    pressuredCarrierId,
    dribbleImmuneCarrierId: immune,
    phase: 'PLAYING',
  };
}

/**
 * GK box claim: an enemy GK adjacent to the carrier inside his own box
 * takes the ball — unless the carrier arrived dribbling (last action was a
 * jump). Returns the updated pieces, or null when no claim applies.
 */
function applyGkClaim(
  pieces: Piece[],
  dribbleImmuneCarrierId: string | null,
): Piece[] | null {
  const carrier = pieces.find((p) => p.hasBall);
  if (!carrier || dribbleImmuneCarrierId === carrier.id) return null;
  const defending = otherTeam(carrier.team);
  if (!inDefensiveBox(carrier.spotId, defending)) return null;
  const gk = adjacentOpponents(pieces, carrier).find((p) => p.isGK);
  if (!gk) return null;
  return pieces.map((p) =>
    p.id === carrier.id ? { ...p, hasBall: false } : p.id === gk.id ? { ...p, hasBall: true } : p,
  );
}

/**
 * Executes a move if legal. Returns the next state, or null if the move is
 * not among the piece's valid moves (states are never mutated).
 */
export function applyMove(state: GameState, pieceId: string, targetSpotId: string): GameState | null {
  const move = getValidMoves(state, pieceId).find((m) => m.spotId === targetSpotId);
  if (!move) return null;

  const jumpedPiece = move.jumpedOver
    ? state.pieces.find((p) => p.id === move.jumpedOver)
    : undefined;
  const stealsBall = move.type === 'jump' && jumpedPiece?.hasBall === true;

  let pieces: Piece[] = state.pieces.map((p) => {
    if (p.id === pieceId) {
      return {
        ...p,
        spotId: targetSpotId,
        stamina: Math.max(0, p.stamina - move.cost),
        hasBall: p.hasBall || stealsBall,
      };
    }
    if (stealsBall && p.id === move.jumpedOver) {
      return { ...p, hasBall: false };
    }
    return p;
  });

  const mover = pieces.find((p) => p.id === pieceId)!;

  // Dribble-immunity bookkeeping: a jump by the carrier (dribble or steal)
  // grants it; any non-jump action by the carrier spends it.
  let immune = state.dribbleImmuneCarrierId;
  if (mover.hasBall) {
    immune = move.type === 'jump' ? mover.id : immune === mover.id ? null : immune;
  }

  const scored = mover.hasBall && getSpot(targetSpotId).type === 'goal';
  if (scored) {
    // Scoring completes the turn too (counts, idle recovery), but the
    // phase becomes GOAL_SCORED; continueAfterGoal decides what follows.
    const completed = completeTurn(state, pieces, pieceId, immune, true);
    return {
      ...state,
      ...completed,
      isFirstMove: false,
      phase: 'GOAL_SCORED',
      score: { ...state.score, [mover.team]: state.score[mover.team] + 1 },
      lastGoalBy: mover.team,
    };
  }

  // GK box claim fires the moment adjacency arises without dribble cover —
  // whether the carrier walked in or the keeper stepped up.
  const claimed = applyGkClaim(pieces, immune);
  if (claimed) {
    pieces = claimed;
    immune = null;
  }

  if (move.type === 'jump') {
    return {
      ...state,
      pieces,
      isFirstMove: false,
      jumpChainPieceId: pieceId,
      chainJumpedIds: move.jumpedOver
        ? [...state.chainJumpedIds, move.jumpedOver]
        : state.chainJumpedIds,
      dribbleImmuneCarrierId: immune,
    };
  }

  return {
    ...state,
    ...completeTurn(state, pieces, pieceId, immune),
    isFirstMove: false,
  };
}

/**
 * Ends the current turn without (further) movement: closes a jump chain
 * (the "Finish Move" button) or passes the turn when no action is taken.
 */
export function finishTurn(state: GameState): GameState {
  if (state.phase !== 'PLAYING') return state;
  return {
    ...state,
    ...completeTurn(state, state.pieces, state.jumpChainPieceId, state.dribbleImmuneCarrierId),
  };
}

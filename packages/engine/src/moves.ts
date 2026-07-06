import { burstCost } from './config';
import { adjacentGoalSpots, getSpot, neighborsByDir, ROWS } from './grid';
import { getPiece, pieceAtSpot } from './state';
import type { Direction, GameState, Move, Piece, Team } from './types';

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
 * moves. Jump chain: after a jump, only the jumping piece may act, and
 * only via further jumps or goal entry, until the turn is finished.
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

  // Shift & burst — not available while chaining jumps.
  if (!inChain) {
    for (const [dir, nSpot] of Object.entries(nMap) as [Direction, ReturnType<typeof getSpot>][]) {
      if (pieceAtSpot(state, nSpot.id)) continue;

      // Shifts are always possible: walking never gets gated by fatigue.
      moves.push({ spotId: nSpot.id, type: 'shift', cost: advanced ? costs.shift + tax : 0 });

      if (advanced && piece.stamina >= stamina.noBurstThreshold) {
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
  }

  // Jumps.
  const canJump = !advanced || piece.stamina >= stamina.noJumpThreshold;
  if (canJump) {
    for (const [dir, adjSpot] of Object.entries(nMap) as [Direction, ReturnType<typeof getSpot>][]) {
      const obstacle = pieceAtSpot(state, adjSpot.id);
      if (!obstacle || (!piece.hasBall && !obstacle.hasBall)) continue;
      const landing = neighborsByDir(adjSpot.id)[dir];
      if (!landing || pieceAtSpot(state, landing.id)) continue;
      moves.push({
        spotId: landing.id,
        type: 'jump',
        jumpedOver: obstacle.id,
        cost: advanced ? costs.jump + tax : 0,
      });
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

  return moves;
}

function otherTeam(team: Team): Team {
  return team === 'HOME' ? 'AWAY' : 'HOME';
}

/**
 * Completes the mover's turn: idle recovery for their pieces that did not
 * act (ADVANCED), turn counting, and half/full-time detection.
 */
function completeTurn(
  state: GameState,
  pieces: Piece[],
  actedPieceId: string | null,
): Pick<GameState, 'pieces' | 'turn' | 'turnsTaken' | 'phase' | 'jumpChainPieceId'> {
  const mover = state.turn;
  const { idleRecovery } = state.rules.stamina;

  const recovered =
    state.variation === 'ADVANCED'
      ? pieces.map((p) =>
          p.team === mover && p.id !== actedPieceId
            ? { ...p, stamina: Math.min(p.maxStamina, p.stamina + idleRecovery) }
            : p,
        )
      : pieces;

  const turnsTaken = { ...state.turnsTaken, [mover]: state.turnsTaken[mover] + 1 };
  const n = state.rules.match.turnsPerHalf;
  const halfOver = turnsTaken.HOME >= n && turnsTaken.AWAY >= n;

  return {
    pieces: recovered,
    turn: otherTeam(mover),
    turnsTaken,
    jumpChainPieceId: null,
    phase: halfOver ? (state.half === 1 ? 'HALFTIME' : 'FULL_TIME') : 'PLAYING',
  };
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

  const pieces: Piece[] = state.pieces.map((p) => {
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
  const scored = mover.hasBall && getSpot(targetSpotId).type === 'goal';

  if (scored) {
    // Scoring completes the turn too (counts, idle recovery), but the
    // phase becomes GOAL_SCORED; continueAfterGoal decides what follows.
    const completed = completeTurn(state, pieces, pieceId);
    return {
      ...state,
      ...completed,
      isFirstMove: false,
      phase: 'GOAL_SCORED',
      score: { ...state.score, [mover.team]: state.score[mover.team] + 1 },
      lastGoalBy: mover.team,
    };
  }

  if (move.type === 'jump') {
    return {
      ...state,
      pieces,
      isFirstMove: false,
      jumpChainPieceId: pieceId,
    };
  }

  return {
    ...state,
    ...completeTurn(state, pieces, pieceId),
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
    ...completeTurn(state, state.pieces, state.jumpChainPieceId),
  };
}

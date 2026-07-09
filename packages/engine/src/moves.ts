import { getBoard, type Board } from './board';
import { burstCost } from './config';
import { getPiece, pieceAtSpot } from './state';
import type { Direction, GameState, MatchEvent, Move, Piece, Team } from './types';

const RIGHTWARD: ReadonlySet<Direction> = new Set(['R', 'UR', 'DR']);

function findAt(pieces: Piece[], spotId: string): Piece | undefined {
  return pieces.find((p) => p.spotId === spotId);
}

/** Opposing pieces on spots adjacent to this piece. */
function adjacentOpponents(board: Board, pieces: Piece[], piece: Piece): Piece[] {
  const result: Piece[] = [];
  for (const spot of Object.values(board.neighborsByDir(piece.spotId))) {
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
 * - jump: checkers-style over an adjacent piece landing 2 spots away in
 *   the same direction. In Simple/Advanced only legal when the ball is
 *   involved (mover carries it, or the jumped piece does — dribble vs
 *   steal); in Turbo Classic (`jumpAnyPiece`) a piece may jump ANY
 *   adjacent piece to advance. The jumper keeps/steals the ball and may
 *   chain — but never over the same piece twice (no oscillation).
 * - goal entry / dribble-into-goal: enter or jump into the attacked goal.
 * - carrier tax (ADVANCED): every action with the ball costs +carrierTax.
 *
 * Kickoff: until the first move after any kickoff only the ball carrier
 * moves. Jump chain: after a jump only the jumper acts — further jumps,
 * goal entry, or one "exit step" (a shift that ends the turn). No bursts
 * mid-chain. Goalkeepers never leave their own box.
 */
export function getValidMoves(state: GameState, pieceId: string): Move[] {
  if (state.phase !== 'PLAYING') return [];
  const piece = getPiece(state, pieceId);
  if (piece.team !== state.turn) return [];
  if (state.isFirstMove && !piece.hasBall) return [];

  const inChain = state.jumpChainPieceId !== null;
  if (inChain && state.jumpChainPieceId !== pieceId) return [];

  const board = getBoard(state.boardId);
  const { rows, goals, gateMinCol } = board.config;
  const { costs, burst, stamina } = state.rules;
  const advanced = state.variation === 'ADVANCED';
  const tax = advanced && piece.hasBall ? costs.carrierTax : 0;
  const moves: Move[] = [];
  const nMap = board.neighborsByDir(piece.spotId);
  const startSpot = board.getSpot(piece.spotId);

  // Shifts (always) and bursts (open play, Advanced only).
  for (const [dir, nSpot] of Object.entries(nMap) as [Direction, ReturnType<typeof board.getSpot>][]) {
    if (pieceAtSpot(state, nSpot.id)) continue;
    moves.push({ spotId: nSpot.id, type: 'shift', cost: advanced ? costs.shift + tax : 0 });

    if (!inChain && advanced && piece.stamina >= stamina.noBurstThreshold) {
      let current = nSpot;
      for (let step = 2; step <= burst.maxStep; step++) {
        const nextSpot = board.neighborsByDir(current.id)[dir];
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
    const attackEndRow = piece.team === 'HOME' ? 0 : rows - 1;
    for (const [dir, adjSpot] of Object.entries(nMap) as [Direction, ReturnType<typeof board.getSpot>][]) {
      const obstacle = pieceAtSpot(state, adjSpot.id);
      if (!obstacle) continue;
      // Simple/Advanced: only when the ball is involved. Turbo: any piece.
      if (!state.jumpAnyPiece && !piece.hasBall && !obstacle.hasBall) continue;
      // Never dribble the same opponent twice in one chain (no oscillation).
      if (state.chainJumpedIds.includes(obstacle.id)) continue;
      const jumpCost = advanced ? costs.jump + tax : 0;
      const landing = board.neighborsByDir(adjSpot.id)[dir];

      if (landing) {
        if (pieceAtSpot(state, landing.id)) continue;
        moves.push({ spotId: landing.id, type: 'jump', jumpedOver: obstacle.id, cost: jumpCost });
        continue;
      }

      // Dribble into the goal: the landing runs off the board past the
      // goal line the carrier attacks. If the beaten piece stands at a gate
      // column, land in the open goal spot on the jump's side (score).
      if (piece.hasBall && adjSpot.row === attackEndRow) {
        const g = RIGHTWARD.has(dir) ? adjSpot.col - gateMinCol : adjSpot.col - gateMinCol - 1;
        if (g >= 0 && g < goals) {
          const goalId = `${attackEndRow === 0 ? 'gt' : 'gb'}-${g}`;
          if (board.hasSpot(goalId) && !pieceAtSpot(state, goalId)) {
            moves.push({ spotId: goalId, type: 'jump', jumpedOver: obstacle.id, cost: jumpCost });
          }
        }
      }
    }
  }

  // Goal entry from the end rows (allowed even mid-chain). A carrier may
  // only enter the goal it attacks — no own goals; defenders without the
  // ball may still occupy goal spots (goal-line defense).
  if (startSpot.row === 0 || startSpot.row === rows - 1) {
    const ownEndRow = piece.team === 'HOME' ? rows - 1 : 0;
    if (!piece.hasBall || startSpot.row !== ownEndRow) {
      for (const goal of board.adjacentGoalSpots(startSpot.id)) {
        if (pieceAtSpot(state, goal.id)) continue;
        moves.push({ spotId: goal.id, type: 'shift', cost: advanced ? costs.shift + tax : 0 });
      }
    }
  }

  // Goalkeepers stay in their own box — they never roam upfield.
  if (piece.isGK) {
    return moves.filter(
      (m) => board.getSpot(m.spotId).type === 'goal' || board.inDefensiveBox(m.spotId, piece.team),
    );
  }

  return moves;
}

function otherTeam(team: Team): Team {
  return team === 'HOME' ? 'AWAY' : 'HOME';
}

/**
 * Completes the mover's turn: idle recovery (Advanced), the pressure
 * turnover (when enabled), and turn counting. Halves end by the clock
 * (endHalf), never by turn exhaustion — turn counts are statistics.
 */
function completeTurn(
  state: GameState,
  pieces: Piece[],
  actedPieceId: string | null,
  dribbleImmuneCarrierId: string | null,
  seq: number,
  events: MatchEvent[],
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
  | 'seq'
  | 'events'
> {
  const board = getBoard(state.boardId);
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

  let carrier = next.find((p) => p.hasBall);
  // Dribble immunity is spent, not permanent: standing still through your
  // own turn loses it (and faces the turnover below).
  if (carrier && immune === carrier.id && carrier.team === mover && actedPieceId !== carrier.id) {
    immune = null;
  }
  // Pressure turnover (opt-in): a carrier marked pressured before this turn
  // whose team ends the turn still adjacent to an opponent loses the ball to
  // the presser — unless it just dribbled. The GK collects preferentially
  // inside his box.
  if (
    state.pressureTurnover &&
    !skipPressure &&
    carrier &&
    carrier.team === mover &&
    state.pressuredCarrierId === carrier.id &&
    immune !== carrier.id
  ) {
    const pressers = adjacentOpponents(board, next, carrier);
    if (pressers.length > 0) {
      const gk = pressers.find((p) => p.isGK && board.inDefensiveBox(carrier!.spotId, p.team));
      const receiver = gk ?? pressers[0]!;
      next = next.map((p) =>
        p.id === carrier!.id
          ? { ...p, hasBall: false }
          : p.id === receiver.id
            ? { ...p, hasBall: true }
            : p,
      );
      events = [...events, { seq, type: 'PRESSURE_TURNOVER', from: carrier.id, to: receiver.id }];
      immune = null;
      carrier = next.find((p) => p.hasBall);
    }
  }

  const pressuredCarrierId =
    state.pressureTurnover && carrier && adjacentOpponents(board, next, carrier).length > 0
      ? carrier.id
      : null;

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
    seq,
    events,
  };
}

/**
 * GK box claim (opt-in): an enemy GK adjacent to the carrier inside his own
 * box takes the ball — unless the carrier arrived dribbling. Returns the
 * updated pieces, or null when no claim applies.
 */
function applyGkClaim(
  board: Board,
  pieces: Piece[],
  dribbleImmuneCarrierId: string | null,
): { pieces: Piece[]; by: string; from: string } | null {
  const carrier = pieces.find((p) => p.hasBall);
  if (!carrier || dribbleImmuneCarrierId === carrier.id) return null;
  const defending = otherTeam(carrier.team);
  if (!board.inDefensiveBox(carrier.spotId, defending)) return null;
  const gk = adjacentOpponents(board, pieces, carrier).find((p) => p.isGK);
  if (!gk) return null;
  return {
    pieces: pieces.map((p) =>
      p.id === carrier.id ? { ...p, hasBall: false } : p.id === gk.id ? { ...p, hasBall: true } : p,
    ),
    by: gk.id,
    from: carrier.id,
  };
}

/**
 * Executes a move if legal. Returns the next state, or null if the move is
 * not among the piece's valid moves (states are never mutated).
 */
export function applyMove(state: GameState, pieceId: string, targetSpotId: string): GameState | null {
  const move = getValidMoves(state, pieceId).find((m) => m.spotId === targetSpotId);
  if (!move) return null;

  const board = getBoard(state.boardId);
  const jumpedPiece = move.jumpedOver ? state.pieces.find((p) => p.id === move.jumpedOver) : undefined;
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
  const seq = state.seq + 1;
  let events = state.events;
  if (stealsBall) {
    events = [...events, { seq, type: 'STEAL', by: pieceId, from: move.jumpedOver! }];
  }

  // Dribble-immunity bookkeeping: a jump by the carrier grants it; any
  // non-jump action by the carrier spends it.
  let immune = state.dribbleImmuneCarrierId;
  if (mover.hasBall) {
    immune = move.type === 'jump' ? mover.id : immune === mover.id ? null : immune;
  }

  const scored = mover.hasBall && board.getSpot(targetSpotId).type === 'goal';
  if (scored) {
    const newScore = { ...state.score, [mover.team]: state.score[mover.team] + 1 };
    // First-to-N (Classic) ends the match outright; otherwise a goal pauses
    // for a kickoff (continueAfterGoal / halves decide the rest).
    const matchOver = state.targetGoals !== null && newScore[mover.team] >= state.targetGoals;
    events = [...events, { seq, type: 'GOAL', team: mover.team, by: pieceId }];
    const completed = completeTurn(state, pieces, pieceId, immune, seq, events, true);
    return {
      ...state,
      ...completed,
      isFirstMove: false,
      phase: matchOver ? 'FULL_TIME' : 'GOAL_SCORED',
      score: newScore,
      lastGoalBy: mover.team,
    };
  }

  // GK box claim (opt-in) fires the moment adjacency arises without dribble
  // cover — whether the carrier walked in or the keeper stepped up.
  if (state.gkClaim) {
    const claimed = applyGkClaim(board, pieces, immune);
    if (claimed) {
      pieces = claimed.pieces;
      immune = null;
      events = [...events, { seq, type: 'GK_CLAIM', by: claimed.by, from: claimed.from }];
    }
  }

  if (move.type === 'jump') {
    return {
      ...state,
      seq,
      events,
      pieces,
      isFirstMove: false,
      jumpChainPieceId: pieceId,
      chainJumpedIds: move.jumpedOver ? [...state.chainJumpedIds, move.jumpedOver] : state.chainJumpedIds,
      dribbleImmuneCarrierId: immune,
    };
  }

  return {
    ...state,
    ...completeTurn(state, pieces, pieceId, immune, seq, events),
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
    ...completeTurn(
      state,
      state.pieces,
      state.jumpChainPieceId,
      state.dribbleImmuneCarrierId,
      state.seq + 1,
      state.events,
    ),
  };
}

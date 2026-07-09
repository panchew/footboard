import { getBoard, type BoardId } from './board';
import { ENGINE_VERSION, mergeRules, type RulesOverrides } from './config';
import type { GameState, Piece, Role, Team, Variation } from './types';

/**
 * Per-board squad layout: a GK, 4 D, 3 M, 2 F and a striker per side. HOME
 * occupies the bottom half attacking the top goal; AWAY mirrors. The
 * kicking-off team's striker starts on the center spot with the ball; the
 * other striker waits a couple of lanes back on its own side. Column/row
 * choices are hand-tuned per board so nothing overlaps in either kickoff.
 */
interface Formation {
  gkRow: number; // rows offset from own end line (1 = one lane in)
  defRow: number;
  defCols: number[];
  midRow: number;
  midCols: number[];
  fwdRow: number;
  fwdCols: number[];
  centerCol: number; // kickoff spot column (on the center row)
  waitOffset: number; // non-kicking striker's lanes back from center
  waitCol: number;
}

const FORMATIONS: Record<BoardId, Formation> = {
  LARGE: {
    gkRow: 1,
    defRow: 3,
    defCols: [1, 3, 5, 7],
    midRow: 5,
    midCols: [2, 4, 6],
    fwdRow: 8,
    fwdCols: [3, 6],
    centerCol: 4,
    waitOffset: 3,
    waitCol: 4,
  },
  SMALL: {
    gkRow: 1,
    defRow: 2,
    defCols: [1, 3, 4, 6],
    midRow: 3,
    midCols: [1, 3, 5],
    fwdRow: 4,
    fwdCols: [2, 5],
    centerCol: 3,
    waitOffset: 1,
    waitCol: 3,
  },
};

export function initialPieces(
  boardId: BoardId,
  kickoffTeam: Team = 'HOME',
  staminaMax = 100,
): Piece[] {
  const board = getBoard(boardId);
  const rows = board.config.rows;
  const centerRow = (rows - 1) / 2;
  const f = FORMATIONS[boardId];
  const pieces: Piece[] = [];

  const mk = (team: Team, role: Role, index: number | null, spotId: string, hasBall = false): Piece => ({
    id: index === null ? `${team}-${role}` : `${team}-${role}-${index}`,
    team,
    role,
    isGK: role === 'GK',
    spotId,
    hasBall,
    stamina: staminaMax,
    maxStamina: staminaMax,
  });

  const placeSquad = (team: Team) => {
    const isHome = team === 'HOME';
    const dir = isHome ? -1 : 1; // HOME counts down from the bottom end line
    const base = isHome ? rows - 1 : 0;
    const kicksOff = team === kickoffTeam;
    const row = (offset: number) => base + dir * offset;

    pieces.push(mk(team, 'GK', null, `f-${row(f.gkRow)}-${f.centerCol}`));
    f.defCols.forEach((c, i) => pieces.push(mk(team, 'D', i, `f-${row(f.defRow)}-${c}`)));
    f.midCols.forEach((c, i) => pieces.push(mk(team, 'M', i, `f-${row(f.midRow)}-${c}`)));
    f.fwdCols.forEach((c, i) => pieces.push(mk(team, 'F', i, `f-${row(f.fwdRow)}-${c}`)));

    // Non-kicking striker waits a few lanes back into its OWN half (toward
    // the base end line), i.e. against the attack direction.
    const waitRow = centerRow - dir * f.waitOffset;
    pieces.push(
      mk(team, 'ST', null, kicksOff ? `f-${centerRow}-${f.centerCol}` : `f-${waitRow}-${f.waitCol}`, kicksOff),
    );
  };

  placeSquad('HOME');
  placeSquad('AWAY');
  return pieces;
}

export interface MatchOptions {
  rules?: RulesOverrides;
  /** Turbo Classic — jump over any adjacent piece. */
  jumpAnyPiece?: boolean;
  /** Classic first-to-N target (default 5). Ignored for Advanced. */
  targetGoals?: number;
  /** Classic opt-in (default off). Advanced forces both on. */
  pressureTurnover?: boolean;
  gkClaim?: boolean;
}

export function createMatch(variation: Variation, options: MatchOptions = {}): GameState {
  const rules = mergeRules(options.rules);
  const advanced = variation === 'ADVANCED';
  const boardId: BoardId = advanced ? 'LARGE' : 'SMALL';

  return {
    engineVersion: ENGINE_VERSION,
    seq: 0,
    events: [{ seq: 0, type: 'KICKOFF', team: 'HOME' }],
    variation,
    boardId,
    jumpAnyPiece: advanced ? false : options.jumpAnyPiece ?? false,
    pressureTurnover: advanced ? true : options.pressureTurnover ?? false,
    gkClaim: advanced ? true : options.gkClaim ?? false,
    targetGoals: advanced ? null : options.targetGoals ?? 5,
    rules,
    phase: 'PLAYING',
    turn: 'HOME',
    half: 1,
    turnsTaken: { HOME: 0, AWAY: 0 },
    isFirstMove: true,
    jumpChainPieceId: null,
    chainJumpedIds: [],
    pressuredCarrierId: null,
    dribbleImmuneCarrierId: null,
    forfeitedBy: null,
    pieces: initialPieces(boardId, 'HOME', rules.stamina.max),
    score: { HOME: 0, AWAY: 0 },
    lastGoalBy: null,
  };
}

/**
 * Fresh kickoff positions, carrying each piece's current stamina over
 * (formations reset after goals and at halftime; fatigue does not).
 */
export function kickoffPieces(state: GameState, kickoffTeam: Team): Piece[] {
  const staminaById = new Map(state.pieces.map((p) => [p.id, p.stamina]));
  return initialPieces(state.boardId, kickoffTeam, state.rules.stamina.max).map((p) => ({
    ...p,
    stamina: staminaById.get(p.id) ?? p.stamina,
  }));
}

export function getPiece(state: GameState, pieceId: string): Piece {
  const piece = state.pieces.find((p) => p.id === pieceId);
  if (!piece) throw new Error(`Unknown piece id: ${pieceId}`);
  return piece;
}

export function pieceAtSpot(state: GameState, spotId: string): Piece | undefined {
  return state.pieces.find((p) => p.spotId === spotId);
}

export function ballCarrier(state: GameState): Piece | undefined {
  return state.pieces.find((p) => p.hasBall);
}

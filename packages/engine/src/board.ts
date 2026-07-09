import type { Direction, Spot } from './types';

/**
 * Board topology, fully logical (no pixel geometry — rendering owns that),
 * and parameterized so each mode can use a different pitch. LARGE is the
 * Advanced board (tuned there); SMALL is the compact Classic board that
 * resembles the original physical game — fewer spots, so goal comes quicker.
 *
 * Field: `rows` rows in a hex-like mesh. Even rows have `evenCols` spots,
 * odd rows `oddCols` (offset by half a column). Each spot links to up to 6
 * neighbors: L, R, UL, UR, DL, DR. Goal spots sit behind each end row at
 * pseudo-rows -1 (top `gt-*`) and `rows` (bottom `gb-*`); goal g is
 * reachable only from the two gate cells it sits between.
 */
export type BoardId = 'SMALL' | 'LARGE';

export interface BoardConfig {
  id: BoardId;
  rows: number;
  evenCols: number;
  oddCols: number;
  /** First gate cell column on an end row (gate cells span gateMinCol..gateMinCol+goals). */
  gateMinCol: number;
  /** Goal spots per end. */
  goals: number;
  /** Penalty-box depth in rows from each end line (inclusive of the end row). */
  boxDepth: number;
}

export interface Board {
  config: BoardConfig;
  spots: Spot[];
  getSpot(id: string): Spot;
  hasSpot(id: string): boolean;
  neighborsByDir(id: string): Partial<Record<Direction, Spot>>;
  adjacentGoalSpots(id: string): Spot[];
  inDefensiveBox(id: string, defendingTeam: 'HOME' | 'AWAY'): boolean;
  edges: Array<[Spot, Spot]>;
}

export const BOARD_CONFIGS: Record<BoardId, BoardConfig> = {
  LARGE: { id: 'LARGE', rows: 21, evenCols: 10, oddCols: 9, gateMinCol: 3, goals: 3, boxDepth: 4 },
  SMALL: { id: 'SMALL', rows: 13, evenCols: 8, oddCols: 7, gateMinCol: 2, goals: 3, boxDepth: 3 },
};

function buildBoard(config: BoardConfig): Board {
  const { rows, evenCols, oddCols, gateMinCol, goals, boxDepth } = config;
  const gateMaxCol = gateMinCol + goals; // inclusive

  const spots: Spot[] = [];
  for (let row = 0; row < rows; row++) {
    const cols = row % 2 === 0 ? evenCols : oddCols;
    for (let col = 0; col < cols; col++) {
      const isEndRow = row === 0 || row === rows - 1;
      const isGate = isEndRow && col >= gateMinCol && col <= gateMaxCol;
      spots.push({ id: `f-${row}-${col}`, row, col, type: isGate ? 'gate' : 'standard' });
    }
  }
  for (let g = 0; g < goals; g++) {
    spots.push({ id: `gt-${g}`, row: -1, col: gateMinCol + 0.5 + g, type: 'goal' });
    spots.push({ id: `gb-${g}`, row: rows, col: gateMinCol + 0.5 + g, type: 'goal' });
  }

  const byId = new Map<string, Spot>(spots.map((s) => [s.id, s]));
  const byCoord = new Map<string, Spot>(
    spots.filter((s) => s.type !== 'goal').map((s) => [`${s.row}:${s.col}`, s]),
  );

  const getSpot = (id: string): Spot => {
    const s = byId.get(id);
    if (!s) throw new Error(`Unknown spot id: ${id}`);
    return s;
  };

  const neighborsByDir = (id: string): Partial<Record<Direction, Spot>> => {
    const s = getSpot(id);
    if (s.type === 'goal') return {};
    const { row: r, col: c } = s;
    const even = r % 2 === 0;
    const coords: Record<Direction, { r: number; c: number }> = {
      L: { r, c: c - 1 },
      R: { r, c: c + 1 },
      UL: { r: r - 1, c: even ? c - 1 : c },
      UR: { r: r - 1, c: even ? c : c + 1 },
      DL: { r: r + 1, c: even ? c - 1 : c },
      DR: { r: r + 1, c: even ? c : c + 1 },
    };
    const res: Partial<Record<Direction, Spot>> = {};
    for (const [dir, { r: nr, c: nc }] of Object.entries(coords) as [
      Direction,
      { r: number; c: number },
    ][]) {
      const found = byCoord.get(`${nr}:${nc}`);
      if (found) res[dir] = found;
    }
    return res;
  };

  const adjacentGoalSpots = (id: string): Spot[] => {
    const s = getSpot(id);
    if (s.row !== 0 && s.row !== rows - 1) return [];
    const prefix = s.row === 0 ? 'gt' : 'gb';
    const out: Spot[] = [];
    // Goal g sits at col gateMinCol+0.5+g, between cells (gateMinCol+g) and (+g+1).
    for (const g of [s.col - gateMinCol - 1, s.col - gateMinCol]) {
      if (g >= 0 && g < goals) out.push(getSpot(`${prefix}-${g}`));
    }
    return out;
  };

  const inDefensiveBox = (id: string, defendingTeam: 'HOME' | 'AWAY'): boolean => {
    const s = getSpot(id);
    if (s.type === 'goal') return false;
    const inRows =
      defendingTeam === 'HOME' ? s.row >= rows - boxDepth && s.row <= rows - 1 : s.row >= 0 && s.row <= boxDepth - 1;
    if (!inRows) return false;
    const rowCols = s.row % 2 === 0 ? evenCols : oddCols;
    return s.col >= 1 && s.col <= rowCols - 2;
  };

  const edges: Array<[Spot, Spot]> = [];
  for (const s of spots) {
    for (const other of Object.values(neighborsByDir(s.id))) {
      if (s.id < other.id) edges.push([s, other]);
    }
  }

  return {
    config,
    spots,
    getSpot,
    hasSpot: (id) => byId.has(id),
    neighborsByDir,
    adjacentGoalSpots,
    inDefensiveBox,
    edges,
  };
}

export const BOARDS: Record<BoardId, Board> = {
  LARGE: buildBoard(BOARD_CONFIGS.LARGE),
  SMALL: buildBoard(BOARD_CONFIGS.SMALL),
};

export function getBoard(id: BoardId): Board {
  return BOARDS[id];
}

import type { Direction, Spot } from './types';

/**
 * Board topology, fully logical (no pixel geometry — rendering owns that).
 *
 * Field: 21 rows in a hex-like mesh. Even rows have 10 spots, odd rows 9
 * (offset by half a column). Each spot connects to up to 6 neighbors:
 * L, R, UL, UR, DL, DR.
 *
 * Goals: 3 goal spots behind each end row (top `gt-0..2` at pseudo-row -1,
 * bottom `gb-0..2` at pseudo-row 21), sitting between field columns.
 * Goal spot g is reachable only from end-row columns {3+g, 4+g} — the
 * logical equivalent of the prototype's pixel-distance check. Pieces on a
 * goal spot have no outgoing moves (scoring ends the possession).
 */

export const ROWS = 21;
export const EVEN_COLS = 10;
export const ODD_COLS = 9;
export const GOALS_PER_END = 3;
const GATE_MIN_COL = 3;
const GATE_MAX_COL = 6;

function buildGrid(): Spot[] {
  const spots: Spot[] = [];
  for (let row = 0; row < ROWS; row++) {
    const cols = row % 2 === 0 ? EVEN_COLS : ODD_COLS;
    for (let col = 0; col < cols; col++) {
      const isEndRow = row === 0 || row === ROWS - 1;
      const isGate = isEndRow && col >= GATE_MIN_COL && col <= GATE_MAX_COL;
      spots.push({
        id: `f-${row}-${col}`,
        row,
        col,
        type: isGate ? 'gate' : 'standard',
      });
    }
  }
  for (let g = 0; g < GOALS_PER_END; g++) {
    spots.push({ id: `gt-${g}`, row: -1, col: 3.5 + g, type: 'goal' });
    spots.push({ id: `gb-${g}`, row: ROWS, col: 3.5 + g, type: 'goal' });
  }
  return spots;
}

export const GRID: readonly Spot[] = buildGrid();

const spotById = new Map<string, Spot>(GRID.map((s) => [s.id, s]));
const spotByCoord = new Map<string, Spot>(
  GRID.filter((s) => s.type !== 'goal').map((s) => [`${s.row}:${s.col}`, s]),
);

export function getSpot(id: string): Spot {
  const spot = spotById.get(id);
  if (!spot) throw new Error(`Unknown spot id: ${id}`);
  return spot;
}

export function hasSpot(id: string): boolean {
  return spotById.has(id);
}

/**
 * Neighbor lookup along the 6 logical mesh directions. Even rows shift
 * up/down-left to col-1; odd rows shift up/down-right to col+1.
 * Goal spots have no neighbors.
 */
export function neighborsByDir(spotId: string): Partial<Record<Direction, Spot>> {
  const s = getSpot(spotId);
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

  const result: Partial<Record<Direction, Spot>> = {};
  for (const [dir, { r: nr, c: nc }] of Object.entries(coords) as [
    Direction,
    { r: number; c: number },
  ][]) {
    const found = spotByCoord.get(`${nr}:${nc}`);
    if (found) result[dir] = found;
  }
  return result;
}

/**
 * Goal spots enterable from a given field spot. Only end-row gate columns
 * qualify: goal g (at col 3.5+g) is adjacent to cols 3+g and 4+g.
 */
export function adjacentGoalSpots(spotId: string): Spot[] {
  const s = getSpot(spotId);
  if (s.row !== 0 && s.row !== ROWS - 1) return [];
  const prefix = s.row === 0 ? 'gt' : 'gb';
  const goals: Spot[] = [];
  for (const g of [s.col - 4, s.col - 3]) {
    if (g >= 0 && g < GOALS_PER_END) goals.push(getSpot(`${prefix}-${g}`));
  }
  return goals;
}

/**
 * Penalty-box spots of the given defending team (the drawn box: 3.5 rows
 * deep from the end line, spanning the central columns). HOME defends the
 * bottom end (rows 17-20), AWAY the top (rows 0-3).
 */
export function inDefensiveBox(spotId: string, defendingTeam: 'HOME' | 'AWAY'): boolean {
  const s = getSpot(spotId);
  if (s.type === 'goal') return false;
  const inRows = defendingTeam === 'HOME' ? s.row >= 17 && s.row <= 20 : s.row >= 0 && s.row <= 3;
  if (!inRows) return false;
  const maxCol = s.row % 2 === 0 ? 8 : 7;
  return s.col >= 1 && s.col <= maxCol;
}

/** Every mesh edge exactly once (for rendering link lines). */
export function allEdges(): Array<[Spot, Spot]> {
  const edges: Array<[Spot, Spot]> = [];
  for (const s of GRID) {
    const n = neighborsByDir(s.id);
    for (const other of Object.values(n)) {
      if (s.id < other.id) edges.push([s, other]);
    }
  }
  return edges;
}

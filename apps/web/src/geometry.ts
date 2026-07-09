import { getBoard, type BoardId, type Spot } from '@footboard/engine';

/**
 * Pixel layout of the logical board — a pure view concern; the engine
 * knows nothing about pixels. Vertical spacing is fixed; horizontal
 * spacing is derived per board so the pitch keeps the prototype's
 * golden-ratio proportions on any grid size (Classic plays on the small
 * board, Advanced on the large one).
 */
export const BASE_SPACING = 85;
export const V_SPACING = BASE_SPACING * 0.866;
const PHI = 1.618;
export const PITCH_X = 250;
export const PITCH_Y = 350;
export const SPOT_RADIUS = 11;

export interface BoardGeometry {
  hSpacing: number;
  vSpacing: number;
  fieldW: number;
  fieldH: number;
  svgW: number;
  svgH: number;
  /** Center-circle radius. */
  circleR: number;
  /** Penalty-box rectangle (x/width shared by both ends; heights from each end line). */
  boxX: number;
  boxW: number;
  boxH: number;
  /** Goal-net rectangle: posts sit between cells, outside the gate band. */
  netX: number;
  netW: number;
  netH: number;
  spotXY(spot: Spot): { x: number; y: number };
}

const cache = new Map<BoardId, BoardGeometry>();

export function boardGeometry(boardId: BoardId): BoardGeometry {
  const cached = cache.get(boardId);
  if (cached) return cached;

  const { rows, evenCols, gateMinCol, goals, boxDepth } = getBoard(boardId).config;
  const rowGaps = rows - 1;
  const colGaps = evenCols - 1;
  // Golden-ratio pitch: width = height / phi, spread over the column gaps.
  const hSpacing = (rowGaps * V_SPACING) / PHI / colGaps;
  const fieldW = colGaps * hSpacing;
  const fieldH = rowGaps * V_SPACING;

  const geo: BoardGeometry = {
    hSpacing,
    vSpacing: V_SPACING,
    fieldW,
    fieldH,
    svgW: fieldW + 500,
    svgH: fieldH + 750,
    circleR: V_SPACING * (boardId === 'LARGE' ? 2 : 1.5),
    boxX: PITCH_X + 1 * hSpacing,
    boxW: (evenCols - 3) * hSpacing,
    boxH: (boxDepth - 0.5) * V_SPACING,
    netX: PITCH_X + (gateMinCol - 0.5) * hSpacing,
    netW: (goals + 1) * hSpacing,
    netH: V_SPACING * 1.5,
    spotXY(spot: Spot) {
      if (spot.type === 'goal') {
        return {
          x: spot.col * hSpacing + PITCH_X,
          y: spot.row === -1 ? PITCH_Y - V_SPACING : PITCH_Y + fieldH + V_SPACING,
        };
      }
      const offset = spot.row % 2 !== 0 ? hSpacing / 2 : 0;
      return {
        x: spot.col * hSpacing + offset + PITCH_X,
        y: spot.row * V_SPACING + PITCH_Y,
      };
    },
  };
  cache.set(boardId, geo);
  return geo;
}

export const COLORS = {
  grassDark: '#14532d',
  grassLight: '#166534',
  home: '#3b82f6',
  homeGK: '#60a5fa',
  away: '#ef4444',
  awayGK: '#f87171',
  spotStandard: '#22c55e',
  spotGate: '#facc15',
  spotGoal: '#ef4444',
  linkLines: 'rgba(255, 255, 255, 0.15)',
} as const;

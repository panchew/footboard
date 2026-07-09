import { BOARDS } from './board';
import type { Direction, Spot } from './types';

/**
 * Back-compat shim over the LARGE board. New engine code takes the board
 * from `getBoard(state.boardId)`; these module-level helpers keep older
 * call sites (and tests written against the 21×10/9 board) working.
 */
const L = BOARDS.LARGE;

export const GRID: readonly Spot[] = L.spots;
export const ROWS = L.config.rows;
export const EVEN_COLS = L.config.evenCols;
export const ODD_COLS = L.config.oddCols;
export const GOALS_PER_END = L.config.goals;

export function getSpot(id: string): Spot {
  return L.getSpot(id);
}
export function hasSpot(id: string): boolean {
  return L.hasSpot(id);
}
export function neighborsByDir(id: string): Partial<Record<Direction, Spot>> {
  return L.neighborsByDir(id);
}
export function adjacentGoalSpots(id: string): Spot[] {
  return L.adjacentGoalSpots(id);
}
export function inDefensiveBox(id: string, defendingTeam: 'HOME' | 'AWAY'): boolean {
  return L.inDefensiveBox(id, defendingTeam);
}
export function allEdges(): Array<[Spot, Spot]> {
  return L.edges;
}

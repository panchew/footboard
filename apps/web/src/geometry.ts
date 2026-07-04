import type { Spot } from '@footboard/engine';

/**
 * Pixel layout of the logical board — a pure view concern; the engine
 * knows nothing about pixels. Constants match the prototype's proportions
 * (golden-ratio derived horizontal spacing over a 0.866 hex vertical).
 */
export const BASE_SPACING = 85;
export const V_SPACING = BASE_SPACING * 0.866;
const PHI = 1.618;
export const H_SPACING = (20 * V_SPACING) / PHI / 9;
export const PITCH_X = 250;
export const PITCH_Y = 350;
export const SPOT_RADIUS = 11;
export const FIELD_W = 9 * H_SPACING;
export const FIELD_H = 20 * V_SPACING;
export const SVG_W = FIELD_W + 500;
export const SVG_H = FIELD_H + 750;

export function spotXY(spot: Spot): { x: number; y: number } {
  if (spot.type === 'goal') {
    return {
      x: spot.col * H_SPACING + PITCH_X,
      y: spot.row === -1 ? PITCH_Y - V_SPACING : PITCH_Y + FIELD_H + V_SPACING,
    };
  }
  const offset = spot.row % 2 !== 0 ? H_SPACING / 2 : 0;
  return {
    x: spot.col * H_SPACING + offset + PITCH_X,
    y: spot.row * V_SPACING + PITCH_Y,
  };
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

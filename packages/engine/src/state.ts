import { mergeRules, type RulesOverrides } from './config';
import type { GameState, Piece, Role, Team, Variation } from './types';

/**
 * Squad layout, ported from prototype v10: per team a GK, 4 D, 3 M, 2 F
 * and a striker. HOME occupies the bottom half attacking the top goal;
 * AWAY mirrors. The kicking-off team's striker starts on the center spot
 * (f-10-4) with the ball; the other striker waits one lane back on its
 * own side (row 7 for AWAY, mirrored row 13 for HOME).
 */
export function initialPieces(kickoffTeam: Team = 'HOME', staminaMax = 100): Piece[] {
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
    const dir = isHome ? -1 : 1;
    const base = isHome ? 20 : 0;
    const kicksOff = team === kickoffTeam;

    pieces.push(mk(team, 'GK', null, `f-${base + dir}-4`));
    [1, 3, 5, 7].forEach((c, i) => pieces.push(mk(team, 'D', i, `f-${base + dir * 3}-${c}`)));
    [2, 4, 6].forEach((c, i) => pieces.push(mk(team, 'M', i, `f-${base + dir * 5}-${c}`)));
    [3, 6].forEach((c, i) => pieces.push(mk(team, 'F', i, `f-${base + dir * 8}-${c}`)));
    pieces.push(mk(team, 'ST', null, kicksOff ? 'f-10-4' : isHome ? 'f-13-4' : 'f-7-4', kicksOff));
  };

  placeSquad('HOME');
  placeSquad('AWAY');
  return pieces;
}

export function createMatch(variation: Variation, overrides?: RulesOverrides): GameState {
  const rules = mergeRules(overrides);
  return {
    variation,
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
    pieces: initialPieces('HOME', rules.stamina.max),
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
  return initialPieces(kickoffTeam, state.rules.stamina.max).map((p) => ({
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

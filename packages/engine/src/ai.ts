import { getSpot } from './grid';
import { getValidMoves } from './moves';
import { ballCarrier, getPiece } from './state';
import type { GameState, Move } from './types';

export interface CpuAction {
  pieceId: string;
  spotId: string;
}

/**
 * Heuristic CPU ported from prototype v10, generalized to play either team:
 * move the ball carrier forward if we have it; otherwise prefer a steal
 * jump; otherwise advance a random outfielder. Returns null when no action
 * is possible (caller should finish the turn). After a jump the CPU does
 * not chain — it finishes its move, like the prototype.
 */
export function chooseCpuAction(
  state: GameState,
  rng: () => number = Math.random,
): CpuAction | null {
  if (state.phase !== 'PLAYING') return null;
  // Prototype CPU never chains jumps; a pending chain just gets finished.
  if (state.jumpChainPieceId !== null) return null;

  const team = state.turn;
  const squad = state.pieces.filter((p) => p.team === team);
  const carrier = ballCarrier(state);

  let actor: string | null = null;
  let chosenMove: Move | null = null;

  if (state.isFirstMove) {
    actor = carrier && carrier.team === team ? carrier.id : null;
  } else if (carrier && carrier.team === team) {
    actor = carrier.id;
  } else {
    const candidates = squad
      .filter((p) => !p.isGK && getValidMoves(state, p.id).length > 0)
      .sort(() => rng() - 0.5);
    for (const p of candidates) {
      const steal = getValidMoves(state, p.id).find(
        (m) =>
          m.type === 'jump' &&
          state.pieces.find((o) => o.id === m.jumpedOver)?.hasBall === true,
      );
      if (steal) {
        actor = p.id;
        chosenMove = steal;
        break;
      }
    }
    if (!actor && candidates.length > 0) actor = candidates[0]!.id;
    if (!actor) {
      // Fall back to any piece (including GK) rather than stalling.
      const any = squad.find((p) => getValidMoves(state, p.id).length > 0);
      actor = any?.id ?? null;
    }
  }

  if (!actor) return null;

  const moves = getValidMoves(state, actor);
  if (moves.length === 0) return null;

  // HOME attacks the top goals (row -1), AWAY the bottom ones (row 21),
  // so "forward" is decreasing rows for HOME and increasing for AWAY.
  const attackSign = getPiece(state, actor).team === 'AWAY' ? 1 : -1;
  const finalMove =
    chosenMove ??
    [...moves].sort(
      (a, b) => attackSign * (getSpot(b.spotId).row - getSpot(a.spotId).row),
    )[0]!;

  return { pieceId: actor, spotId: finalMove.spotId };
}

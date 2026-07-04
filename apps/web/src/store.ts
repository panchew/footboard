import {
  applyMove,
  continueAfterGoal,
  createMatch,
  finishTurn,
  startSecondHalf,
  type GameState,
  type Team,
  type Variation,
} from '@footboard/engine';
import { create } from 'zustand';

export type GameMode = 'CPU' | 'LOCAL';

export const MATCH_LENGTHS = [
  { label: 'Short', turnsPerHalf: 20 },
  { label: 'Standard', turnsPerHalf: 30 },
  { label: 'Long', turnsPerHalf: 45 },
] as const;

interface AppStore {
  screen: 'MENU' | 'GAME';
  variation: Variation | null;
  gameMode: GameMode | null;
  turnsPerHalf: number;
  game: GameState | null;
  selectVariation: (v: Variation) => void;
  selectLength: (turnsPerHalf: number) => void;
  startMatch: (mode: GameMode) => void;
  backToMenu: () => void;
  /** Attempts a move; returns false if illegal (drop snaps back). */
  tryMove: (pieceId: string, spotId: string) => boolean;
  /**
   * Ends a jump chain / passes the turn. `asTeam` guards against stale
   * async callers (e.g. a lingering CPU timer): the call is ignored unless
   * it is still that team's turn.
   */
  finishChain: (asTeam: Team) => void;
  /** Kickoff after a goal (or into halftime/full time if turns ran out). */
  resumeAfterGoal: () => void;
  beginSecondHalf: () => void;
}

export const useAppStore = create<AppStore>((set, get) => ({
  screen: 'MENU',
  variation: null,
  gameMode: null,
  turnsPerHalf: 30,
  game: null,

  selectVariation: (variation) => set({ variation }),

  selectLength: (turnsPerHalf) => set({ turnsPerHalf }),

  startMatch: (mode) => {
    const { variation, turnsPerHalf } = get();
    if (!variation) return;
    set({
      screen: 'GAME',
      gameMode: mode,
      game: createMatch(variation, { match: { turnsPerHalf } }),
    });
  },

  backToMenu: () => set({ screen: 'MENU', variation: null, gameMode: null, game: null }),

  tryMove: (pieceId, spotId) => {
    const { game } = get();
    if (!game) return false;
    const next = applyMove(game, pieceId, spotId);
    if (!next) return false;
    set({ game: next });
    return true;
  },

  finishChain: (asTeam) => {
    const { game } = get();
    if (!game || game.turn !== asTeam) return;
    set({ game: finishTurn(game) });
  },

  resumeAfterGoal: () => {
    const { game } = get();
    if (!game) return;
    set({ game: continueAfterGoal(game) });
  },

  beginSecondHalf: () => {
    const { game } = get();
    if (!game) return;
    set({ game: startSecondHalf(game) });
  },
}));

declare global {
  interface Window {
    __footboardStore?: typeof useAppStore;
  }
}

if (import.meta.env.DEV) {
  window.__footboardStore = useAppStore;
}

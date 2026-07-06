import {
  applyMove,
  continueAfterGoal,
  createMatch,
  endHalf,
  finishTurn,
  startSecondHalf,
  type GameState,
  type Team,
  type Variation,
} from '@footboard/engine';
import { create } from 'zustand';

export type GameMode = 'CPU' | 'LOCAL';

/**
 * Match timing (app-layer concern; the engine stays clock-free): halves
 * last a chosen number of real minutes, and an always-on turn timer keeps
 * the pace — running out of turn time skips the turn, so stalling to burn
 * the half clock never pays.
 */
export const HALF_LENGTH_OPTIONS = [5, 10, 15, 30, 45] as const; // minutes
export const TURN_TIMER_OPTIONS = [5, 10, 15, 30] as const; // seconds
export const DEFAULT_HALF_MINUTES = 10;
export const DEFAULT_TURN_SECONDS = 15;

interface AppStore {
  screen: 'MENU' | 'GAME';
  variation: Variation | null;
  gameMode: GameMode | null;
  halfMinutes: number;
  turnSeconds: number;
  game: GameState | null;
  /** Seconds left in the current half. */
  halfTimeLeft: number;
  /** Seconds left in the current turn. */
  turnTimeLeft: number;
  selectVariation: (v: Variation) => void;
  selectHalfLength: (minutes: number) => void;
  selectTurnSeconds: (seconds: number) => void;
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
  /** Kickoff after a goal. */
  resumeAfterGoal: () => void;
  beginSecondHalf: () => void;
  /** Advances both clocks by dt seconds; skips the turn / ends the half on expiry. */
  tickTimers: (dt: number) => void;
}

export const useAppStore = create<AppStore>((set, get) => {
  /** Every game transition resets the per-turn countdown. */
  const setGame = (game: GameState | null) => set({ game, turnTimeLeft: get().turnSeconds });

  return {
    screen: 'MENU',
    variation: null,
    gameMode: null,
    halfMinutes: DEFAULT_HALF_MINUTES,
    turnSeconds: DEFAULT_TURN_SECONDS,
    game: null,
    halfTimeLeft: DEFAULT_HALF_MINUTES * 60,
    turnTimeLeft: DEFAULT_TURN_SECONDS,

    selectVariation: (variation) => set({ variation }),

    selectHalfLength: (halfMinutes) => set({ halfMinutes }),

    selectTurnSeconds: (turnSeconds) => set({ turnSeconds }),

    startMatch: (mode) => {
      const { variation, halfMinutes, turnSeconds } = get();
      if (!variation) return;
      set({
        screen: 'GAME',
        gameMode: mode,
        game: createMatch(variation),
        halfTimeLeft: halfMinutes * 60,
        turnTimeLeft: turnSeconds,
      });
    },

    backToMenu: () => set({ screen: 'MENU', variation: null, gameMode: null, game: null }),

    tryMove: (pieceId, spotId) => {
      const { game } = get();
      if (!game) return false;
      const next = applyMove(game, pieceId, spotId);
      if (!next) return false;
      setGame(next);
      return true;
    },

    finishChain: (asTeam) => {
      const { game } = get();
      if (!game || game.turn !== asTeam) return;
      setGame(finishTurn(game));
    },

    resumeAfterGoal: () => {
      const { game } = get();
      if (!game) return;
      setGame(continueAfterGoal(game));
    },

    beginSecondHalf: () => {
      const { game, halfMinutes } = get();
      if (!game) return;
      setGame(startSecondHalf(game));
      set({ halfTimeLeft: halfMinutes * 60 });
    },

    tickTimers: (dt) => {
      const { game, halfTimeLeft, turnTimeLeft } = get();
      if (!game || game.phase !== 'PLAYING') return;

      // Half clock first: the whistle overrides everything.
      const halfLeft = halfTimeLeft - dt;
      if (halfLeft <= 0) {
        set({ halfTimeLeft: 0 });
        setGame(endHalf(game));
        return;
      }
      set({ halfTimeLeft: halfLeft });

      // Turn timer: time out and the turn is lost (open chains close).
      const turnLeft = turnTimeLeft - dt;
      if (turnLeft <= 0) {
        setGame(finishTurn(game));
      } else {
        set({ turnTimeLeft: turnLeft });
      }
    },
  };
});

declare global {
  interface Window {
    __footboardStore?: typeof useAppStore;
  }
}

if (import.meta.env.DEV) {
  window.__footboardStore = useAppStore;
}

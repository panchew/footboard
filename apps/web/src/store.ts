import {
  applyMove,
  continueAfterGoal,
  createMatch,
  finishTurn,
  forfeitMatch,
  startSecondHalf,
  type GameState,
  type Team,
  type Variation,
} from '@footboard/engine';
import { create } from 'zustand';

export type GameMode = 'CPU' | 'LOCAL';

export type TimerMode = 'NONE' | 'TURN' | 'CLOCK';

export const MATCH_LENGTHS = [
  { label: 'Short', turnsPerHalf: 20 },
  { label: 'Standard', turnsPerHalf: 30 },
  { label: 'Long', turnsPerHalf: 45 },
] as const;

/** Timer defaults (app-layer concern; the engine stays clock-free). */
export const TURN_SECONDS = 30;
export const CLOCK_SECONDS = 600;

interface AppStore {
  screen: 'MENU' | 'GAME';
  variation: Variation | null;
  gameMode: GameMode | null;
  turnsPerHalf: number;
  timerMode: TimerMode;
  game: GameState | null;
  /** Seconds left in the current turn (TURN mode). */
  turnTimeLeft: number;
  /** Whole-match chess clocks in seconds (CLOCK mode). */
  clocks: Record<Team, number>;
  selectVariation: (v: Variation) => void;
  selectLength: (turnsPerHalf: number) => void;
  selectTimerMode: (mode: TimerMode) => void;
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
  /** Advances the clocks by dt seconds; skips the turn / forfeits on expiry. */
  tickTimers: (dt: number) => void;
}

export const useAppStore = create<AppStore>((set, get) => {
  /** Every game transition resets the per-turn countdown. */
  const setGame = (game: GameState | null) => set({ game, turnTimeLeft: TURN_SECONDS });

  return {
    screen: 'MENU',
    variation: null,
    gameMode: null,
    turnsPerHalf: 30,
    timerMode: 'NONE',
    game: null,
    turnTimeLeft: TURN_SECONDS,
    clocks: { HOME: CLOCK_SECONDS, AWAY: CLOCK_SECONDS },

    selectVariation: (variation) => set({ variation }),

    selectLength: (turnsPerHalf) => set({ turnsPerHalf }),

    selectTimerMode: (timerMode) => set({ timerMode }),

    startMatch: (mode) => {
      const { variation, turnsPerHalf } = get();
      if (!variation) return;
      set({
        screen: 'GAME',
        gameMode: mode,
        game: createMatch(variation, { match: { turnsPerHalf } }),
        turnTimeLeft: TURN_SECONDS,
        clocks: { HOME: CLOCK_SECONDS, AWAY: CLOCK_SECONDS },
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
      const { game } = get();
      if (!game) return;
      setGame(startSecondHalf(game));
    },

    tickTimers: (dt) => {
      const { game, timerMode, turnTimeLeft, clocks } = get();
      if (!game || game.phase !== 'PLAYING' || timerMode === 'NONE') return;

      if (timerMode === 'TURN') {
        const left = turnTimeLeft - dt;
        if (left <= 0) {
          // Time's up: the turn is lost (also closes an open jump chain).
          setGame(finishTurn(game));
        } else {
          set({ turnTimeLeft: left });
        }
        return;
      }

      // CLOCK: the active team's clock runs; flag fall loses the match.
      const team = game.turn;
      const left = clocks[team] - dt;
      if (left <= 0) {
        set({ clocks: { ...clocks, [team]: 0 } });
        setGame(forfeitMatch(game, team));
      } else {
        set({ clocks: { ...clocks, [team]: left } });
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

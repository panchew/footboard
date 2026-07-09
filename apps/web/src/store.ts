import {
  applyAction,
  createMatch,
  type GameAction,
  type GameState,
  type Team,
} from '@footboard/engine';
import { create } from 'zustand';

export type GameMode = 'CPU' | 'LOCAL';

/**
 * The three playable modes. Classic (Simple/Turbo) is the pure original:
 * small board, no stamina, no clocks, first-to-N goals; Turbo additionally
 * lets pieces jump over ANY adjacent piece to travel. Advanced is the full
 * tactical game: large board, stamina economy, real-time halves + turn
 * timer, pressure turnover and keeper claim always on.
 */
export type UiMode = 'CLASSIC_SIMPLE' | 'CLASSIC_TURBO' | 'ADVANCED';

export const TARGET_GOALS_OPTIONS = [3, 5, 7] as const;

/** Advanced timing (app-layer concern; the engine stays clock-free). */
export const HALF_LENGTH_OPTIONS = [5, 10, 15, 30, 45] as const; // minutes
export const TURN_TIMER_OPTIONS = [5, 10, 15, 30] as const; // seconds
export const DEFAULT_HALF_MINUTES = 10;
export const DEFAULT_TURN_SECONDS = 15;

interface AppStore {
  screen: 'MENU' | 'GAME';
  mode: UiMode | null;
  gameMode: GameMode | null;
  // Classic options
  targetGoals: number;
  optPressure: boolean;
  optGkClaim: boolean;
  // Advanced options
  halfMinutes: number;
  turnSeconds: number;
  game: GameState | null;
  /** Seconds left in the current half (Advanced only). */
  halfTimeLeft: number;
  /** Seconds left in the current turn (Advanced only). */
  turnTimeLeft: number;
  selectMode: (m: UiMode) => void;
  selectTargetGoals: (n: number) => void;
  toggleOptPressure: () => void;
  toggleOptGkClaim: () => void;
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
  /** Advances the Advanced clocks by dt seconds; skips the turn / ends the half on expiry. */
  tickTimers: (dt: number) => void;
}

export const useAppStore = create<AppStore>((set, get) => {
  /** Every game transition resets the per-turn countdown. */
  const setGame = (game: GameState | null) => set({ game, turnTimeLeft: get().turnSeconds });

  /**
   * Single choke point for all match mutations — the exact action protocol
   * an online server will validate and relay. Returns false when the
   * engine rejects the action (illegal move, wrong phase, wrong actor).
   */
  const dispatch = (action: GameAction): boolean => {
    const { game } = get();
    if (!game) return false;
    const next = applyAction(game, action);
    if (!next) return false;
    setGame(next);
    return true;
  };

  return {
    screen: 'MENU',
    mode: null,
    gameMode: null,
    targetGoals: 5,
    optPressure: false,
    optGkClaim: false,
    halfMinutes: DEFAULT_HALF_MINUTES,
    turnSeconds: DEFAULT_TURN_SECONDS,
    game: null,
    halfTimeLeft: DEFAULT_HALF_MINUTES * 60,
    turnTimeLeft: DEFAULT_TURN_SECONDS,

    selectMode: (mode) => set({ mode }),
    selectTargetGoals: (targetGoals) => set({ targetGoals }),
    toggleOptPressure: () => set((s) => ({ optPressure: !s.optPressure })),
    toggleOptGkClaim: () => set((s) => ({ optGkClaim: !s.optGkClaim })),
    selectHalfLength: (halfMinutes) => set({ halfMinutes }),
    selectTurnSeconds: (turnSeconds) => set({ turnSeconds }),

    startMatch: (gameMode) => {
      const { mode, targetGoals, optPressure, optGkClaim, halfMinutes, turnSeconds } = get();
      if (!mode) return;
      const game =
        mode === 'ADVANCED'
          ? createMatch('ADVANCED')
          : createMatch('CLASSIC', {
              jumpAnyPiece: mode === 'CLASSIC_TURBO',
              targetGoals,
              pressureTurnover: optPressure,
              gkClaim: optGkClaim,
            });
      set({
        screen: 'GAME',
        gameMode,
        game,
        halfTimeLeft: halfMinutes * 60,
        turnTimeLeft: turnSeconds,
      });
    },

    backToMenu: () => set({ screen: 'MENU', mode: null, gameMode: null, game: null }),

    tryMove: (pieceId, spotId) => dispatch({ type: 'MOVE', pieceId, spotId }),

    finishChain: (asTeam) => {
      dispatch({ type: 'FINISH_TURN', actor: asTeam });
    },

    resumeAfterGoal: () => {
      dispatch({ type: 'CONTINUE_AFTER_GOAL' });
    },

    beginSecondHalf: () => {
      if (dispatch({ type: 'START_SECOND_HALF' })) {
        set({ halfTimeLeft: get().halfMinutes * 60 });
      }
    },

    tickTimers: (dt) => {
      const { game, halfTimeLeft, turnTimeLeft } = get();
      // Classic has no clocks at all — pure movement, like the board game.
      if (!game || game.phase !== 'PLAYING' || game.variation !== 'ADVANCED') return;

      // Half clock first: the whistle overrides everything.
      const halfLeft = halfTimeLeft - dt;
      if (halfLeft <= 0) {
        set({ halfTimeLeft: 0 });
        dispatch({ type: 'END_HALF' });
        return;
      }
      set({ halfTimeLeft: halfLeft });

      // Turn timer: time out and the turn is lost (open chains close).
      const turnLeft = turnTimeLeft - dt;
      if (turnLeft <= 0) {
        dispatch({ type: 'FINISH_TURN' });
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

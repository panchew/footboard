/**
 * Engine rules version. Bump whenever a change alters legal moves or state
 * transitions (rule tweaks, weights are fine to leave). Online matches are
 * only valid between peers on the SAME version — the server enforces it.
 */
export const ENGINE_VERSION = '0.3.0';

/**
 * All rule numbers live here so playtesting can tune them without touching
 * game logic. Movement costs match prototype v10 ("Arena DGP") for parity;
 * match structure and stamina recovery follow the spec agreed 2026-07-03.
 */
export interface RulesConfig {
  costs: {
    shift: number;
    jump: number;
    /** Burst landing at step s costs burstBase + s * burstPerStep (superlinear per distance). */
    burstBase: number;
    burstPerStep: number;
    /** Extra cost per action while carrying the ball (dribbling tires you faster). */
    carrierTax: number;
  };
  burst: {
    /** Furthest reachable step (prototype: steps 2..5). */
    maxStep: number;
  };
  stamina: {
    max: number;
    /** Regained at end of their team's turn by pieces that did not act ("walking"). */
    idleRecovery: number;
    /** Fraction of *missing* stamina restored at halftime (never back to full). */
    halftimeRecoveryFraction: number;
    /** Below this, a piece cannot burst (too tired for long runs). */
    noBurstThreshold: number;
    /** Below this, a piece cannot jump (too tired to dribble/tackle). Shifts are always possible. */
    noJumpThreshold: number;
  };
}

export const DEFAULT_RULES: RulesConfig = {
  costs: {
    shift: 5,
    jump: 10,
    burstBase: 5,
    burstPerStep: 5,
    carrierTax: 2,
  },
  burst: {
    maxStep: 5,
  },
  stamina: {
    max: 100,
    idleRecovery: 3,
    halftimeRecoveryFraction: 0.5,
    noBurstThreshold: 25,
    noJumpThreshold: 10,
  },
};

/** Deep-ish merge of per-section overrides onto the defaults. */
export function mergeRules(overrides?: {
  [K in keyof RulesConfig]?: Partial<RulesConfig[K]>;
}): RulesConfig {
  if (!overrides) return DEFAULT_RULES;
  return {
    costs: { ...DEFAULT_RULES.costs, ...overrides.costs },
    burst: { ...DEFAULT_RULES.burst, ...overrides.burst },
    stamina: { ...DEFAULT_RULES.stamina, ...overrides.stamina },
  };
}

export type RulesOverrides = Parameters<typeof mergeRules>[0];

export function burstCost(step: number, rules: RulesConfig = DEFAULT_RULES): number {
  return rules.costs.burstBase + step * rules.costs.burstPerStep;
}

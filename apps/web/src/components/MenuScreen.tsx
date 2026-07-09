import { Cpu, Hand, Hourglass, Shield, Target, Timer, Trophy, Users, Zap } from 'lucide-react';
import {
  HALF_LENGTH_OPTIONS,
  TARGET_GOALS_OPTIONS,
  TURN_TIMER_OPTIONS,
  useAppStore,
  type UiMode,
} from '../store';

const MODES: Array<{ mode: UiMode; icon: typeof Users; title: string; blurb: string; accent: string }> = [
  {
    mode: 'CLASSIC_SIMPLE',
    icon: Users,
    title: 'Classic',
    blurb: 'The original. Small pitch, pure movement, jumps only with the ball.',
    accent: 'bg-green-600 border-green-400',
  },
  {
    mode: 'CLASSIC_TURBO',
    icon: Hand,
    title: 'Classic Turbo',
    blurb: 'Small pitch, jump over ANY piece to fly around, chain to travel.',
    accent: 'bg-yellow-600 border-yellow-400',
  },
  {
    mode: 'ADVANCED',
    icon: Zap,
    title: 'Advanced',
    blurb: 'Full economy. Big pitch, stamina, bursts, pressure & timed halves.',
    accent: 'bg-blue-600 border-blue-400',
  },
];

const MenuScreen = () => {
  const mode = useAppStore((s) => s.mode);
  const selectMode = useAppStore((s) => s.selectMode);
  const targetGoals = useAppStore((s) => s.targetGoals);
  const selectTargetGoals = useAppStore((s) => s.selectTargetGoals);
  const optPressure = useAppStore((s) => s.optPressure);
  const toggleOptPressure = useAppStore((s) => s.toggleOptPressure);
  const optGkClaim = useAppStore((s) => s.optGkClaim);
  const toggleOptGkClaim = useAppStore((s) => s.toggleOptGkClaim);
  const halfMinutes = useAppStore((s) => s.halfMinutes);
  const selectHalfLength = useAppStore((s) => s.selectHalfLength);
  const turnSeconds = useAppStore((s) => s.turnSeconds);
  const selectTurnSeconds = useAppStore((s) => s.selectTurnSeconds);
  const startMatch = useAppStore((s) => s.startMatch);

  const isClassic = mode === 'CLASSIC_SIMPLE' || mode === 'CLASSIC_TURBO';

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-[#020617] text-white p-6 font-sans text-center">
      <div className="max-w-2xl w-full bg-zinc-900/50 backdrop-blur-2xl p-10 rounded-[3.5rem] border border-white/10 shadow-2xl space-y-8">
        <div className="space-y-4">
          <Trophy size={72} className="text-yellow-500 mx-auto mb-2" />
          <h1 className="text-5xl font-black italic tracking-tighter uppercase leading-none text-white">
            Foot<span className="text-green-500 font-black">board</span>
          </h1>
          <p className="text-zinc-500 text-xs font-mono tracking-[0.3em] uppercase">
            Tactical Board Engine
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-4">
          {MODES.map(({ mode: m, icon: Icon, title, blurb, accent }) => (
            <button
              key={m}
              onClick={() => selectMode(m)}
              className={`p-5 rounded-[2rem] border transition-all text-left space-y-2 ${
                mode === m ? `${accent} scale-105 shadow-glow` : 'bg-zinc-800/50 border-white/5 opacity-70'
              }`}
            >
              <Icon size={22} className="mb-1" />
              <h3 className="text-lg font-black italic uppercase text-white leading-none">{title}</h3>
              <p className="text-[10px] uppercase font-bold text-zinc-300">{blurb}</p>
            </button>
          ))}
        </div>

        {isClassic && (
          <div className="pt-6 border-t border-white/10 space-y-5">
            <div className="space-y-3">
              <p className="text-[10px] uppercase font-black text-zinc-500 tracking-widest flex items-center justify-center gap-2">
                <Target size={12} /> First to
              </p>
              <div className="grid grid-cols-3 gap-2">
                {TARGET_GOALS_OPTIONS.map((n) => (
                  <button
                    key={n}
                    onClick={() => selectTargetGoals(n)}
                    className={`p-3 rounded-xl border text-sm font-black transition-all ${
                      targetGoals === n
                        ? 'bg-green-600 border-green-400 text-white'
                        : 'bg-zinc-800/50 border-white/5 text-zinc-400'
                    }`}
                  >
                    {n} goals
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-3">
              <p className="text-[10px] uppercase font-black text-zinc-500 tracking-widest flex items-center justify-center gap-2">
                <Shield size={12} /> House rules (optional)
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={toggleOptPressure}
                  className={`p-3 rounded-xl border text-xs font-black uppercase transition-all ${
                    optPressure
                      ? 'bg-orange-600 border-orange-400 text-white'
                      : 'bg-zinc-800/50 border-white/5 text-zinc-400'
                  }`}
                >
                  Pressure turnover
                  <span className="block text-[10px] font-mono opacity-70 normal-case">
                    {optPressure ? 'On' : 'Off'} — escape a marker or lose the ball
                  </span>
                </button>
                <button
                  onClick={toggleOptGkClaim}
                  className={`p-3 rounded-xl border text-xs font-black uppercase transition-all ${
                    optGkClaim
                      ? 'bg-orange-600 border-orange-400 text-white'
                      : 'bg-zinc-800/50 border-white/5 text-zinc-400'
                  }`}
                >
                  Keeper claims
                  <span className="block text-[10px] font-mono opacity-70 normal-case">
                    {optGkClaim ? 'On' : 'Off'} — GK wins the ball in his box
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}

        {mode === 'ADVANCED' && (
          <div className="pt-6 border-t border-white/10 space-y-5">
            <div className="space-y-3">
              <p className="text-[10px] uppercase font-black text-zinc-500 tracking-widest flex items-center justify-center gap-2">
                <Hourglass size={12} /> Half length (minutes)
              </p>
              <div className="grid grid-cols-5 gap-2">
                {HALF_LENGTH_OPTIONS.map((m) => (
                  <button
                    key={m}
                    onClick={() => selectHalfLength(m)}
                    className={`p-3 rounded-xl border text-sm font-black transition-all ${
                      halfMinutes === m
                        ? 'bg-green-600 border-green-400 text-white'
                        : 'bg-zinc-800/50 border-white/5 text-zinc-400'
                    }`}
                  >
                    {m}′
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-3">
              <p className="text-[10px] uppercase font-black text-zinc-500 tracking-widest flex items-center justify-center gap-2">
                <Timer size={12} /> Turn timer (seconds)
              </p>
              <div className="grid grid-cols-4 gap-2">
                {TURN_TIMER_OPTIONS.map((sec) => (
                  <button
                    key={sec}
                    onClick={() => selectTurnSeconds(sec)}
                    className={`p-3 rounded-xl border text-sm font-black transition-all ${
                      turnSeconds === sec
                        ? 'bg-blue-600 border-blue-400 text-white'
                        : 'bg-zinc-800/50 border-white/5 text-zinc-400'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {mode && (
          <div className="pt-6 border-t border-white/10 grid grid-cols-2 gap-4">
            <button
              onClick={() => startMatch('CPU')}
              className="p-5 bg-white text-black rounded-2xl font-black uppercase text-xs hover:bg-zinc-200 transition-all shadow-lg active:scale-95"
            >
              <Cpu className="inline mr-2" size={16} /> Solo vs AI
            </button>
            <button
              onClick={() => startMatch('LOCAL')}
              className="p-5 bg-zinc-800 text-white rounded-2xl font-black uppercase text-xs hover:bg-zinc-700 transition-all border border-white/10 shadow-lg active:scale-95"
            >
              <Users className="inline mr-2" size={16} /> Local PVP
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default MenuScreen;

import { Cpu, Hourglass, Timer, Trophy, Users, Zap } from 'lucide-react';
import { CLOCK_SECONDS, MATCH_LENGTHS, TURN_SECONDS, useAppStore, type TimerMode } from '../store';

const TIMER_MODES: Array<{ mode: TimerMode; label: string; hint: string }> = [
  { mode: 'NONE', label: 'No timer', hint: 'Relaxed' },
  { mode: 'TURN', label: 'Turn timer', hint: `${TURN_SECONDS}s or skip` },
  { mode: 'CLOCK', label: 'Chess clock', hint: `${CLOCK_SECONDS / 60}min, flag = loss` },
];

const MenuScreen = () => {
  const variation = useAppStore((s) => s.variation);
  const selectVariation = useAppStore((s) => s.selectVariation);
  const turnsPerHalf = useAppStore((s) => s.turnsPerHalf);
  const selectLength = useAppStore((s) => s.selectLength);
  const timerMode = useAppStore((s) => s.timerMode);
  const selectTimerMode = useAppStore((s) => s.selectTimerMode);
  const startMatch = useAppStore((s) => s.startMatch);

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-[#020617] text-white p-6 font-sans text-center">
      <div className="max-w-xl w-full bg-zinc-900/50 backdrop-blur-2xl p-10 rounded-[3.5rem] border border-white/10 shadow-2xl space-y-10">
        <div className="space-y-4">
          <Trophy size={80} className="text-yellow-500 mx-auto mb-2" />
          <h1 className="text-5xl font-black italic tracking-tighter uppercase leading-none text-white">
            Foot<span className="text-green-500 font-black">board</span>
          </h1>
          <p className="text-zinc-500 text-xs font-mono tracking-[0.3em] uppercase">
            Tactical Board Engine
          </p>
        </div>
        <div className="grid md:grid-cols-2 gap-6">
          <button
            onClick={() => selectVariation('CLASSIC')}
            className={`p-6 rounded-[2rem] border transition-all text-left space-y-3 ${
              variation === 'CLASSIC'
                ? 'bg-green-600 border-green-400 scale-105 shadow-glow'
                : 'bg-zinc-800/50 border-white/5 opacity-70'
            }`}
          >
            <Users size={24} className="mb-2" />
            <h3 className="text-xl font-black italic uppercase text-white">Classic</h3>
            <p className="text-[10px] uppercase font-bold text-zinc-300">
              Simplified strategy. No stamina limits.
            </p>
          </button>
          <button
            onClick={() => selectVariation('ADVANCED')}
            className={`p-6 rounded-[2rem] border transition-all text-left space-y-3 ${
              variation === 'ADVANCED'
                ? 'bg-blue-600 border-blue-400 scale-105 shadow-glow'
                : 'bg-zinc-800/50 border-white/5 opacity-70'
            }`}
          >
            <Zap size={24} className="mb-2" />
            <h3 className="text-xl font-black italic uppercase text-white">Advanced</h3>
            <p className="text-[10px] uppercase font-bold text-zinc-300">
              Full economy. Stamina & burst runs.
            </p>
          </button>
        </div>
        {variation && (
          <div className="pt-6 border-t border-white/10 space-y-3">
            <p className="text-[10px] uppercase font-black text-zinc-500 tracking-widest flex items-center justify-center gap-2">
              <Timer size={12} /> Match length (turns per half)
            </p>
            <div className="grid grid-cols-3 gap-3">
              {MATCH_LENGTHS.map((l) => (
                <button
                  key={l.turnsPerHalf}
                  onClick={() => selectLength(l.turnsPerHalf)}
                  className={`p-3 rounded-xl border text-xs font-black uppercase transition-all ${
                    turnsPerHalf === l.turnsPerHalf
                      ? 'bg-green-600 border-green-400 text-white'
                      : 'bg-zinc-800/50 border-white/5 text-zinc-400'
                  }`}
                >
                  {l.label}
                  <span className="block text-[10px] font-mono opacity-70">2×{l.turnsPerHalf}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        {variation && (
          <div className="space-y-3">
            <p className="text-[10px] uppercase font-black text-zinc-500 tracking-widest flex items-center justify-center gap-2">
              <Hourglass size={12} /> Time control
            </p>
            <div className="grid grid-cols-3 gap-3">
              {TIMER_MODES.map((t) => (
                <button
                  key={t.mode}
                  onClick={() => selectTimerMode(t.mode)}
                  className={`p-3 rounded-xl border text-xs font-black uppercase transition-all ${
                    timerMode === t.mode
                      ? 'bg-blue-600 border-blue-400 text-white'
                      : 'bg-zinc-800/50 border-white/5 text-zinc-400'
                  }`}
                >
                  {t.label}
                  <span className="block text-[10px] font-mono opacity-70 normal-case">{t.hint}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        {variation && (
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

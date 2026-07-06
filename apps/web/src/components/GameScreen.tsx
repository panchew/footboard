import { chooseCpuAction, leader } from '@footboard/engine';
import {
  CheckCircle2,
  Cpu,
  Flag,
  Hash,
  Hourglass,
  RotateCcw,
  Shield,
  Trophy,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAppStore } from '../store';
import Board from './Board';

const CPU_THINK_MS = 1200;

const GameScreen = () => {
  const game = useAppStore((s) => s.game);
  const gameMode = useAppStore((s) => s.gameMode);
  const backToMenu = useAppStore((s) => s.backToMenu);
  const tryMove = useAppStore((s) => s.tryMove);
  const finishChain = useAppStore((s) => s.finishChain);
  const resumeAfterGoal = useAppStore((s) => s.resumeAfterGoal);
  const beginSecondHalf = useAppStore((s) => s.beginSecondHalf);
  const timerMode = useAppStore((s) => s.timerMode);
  const turnTimeLeft = useAppStore((s) => s.turnTimeLeft);
  const clocks = useAppStore((s) => s.clocks);
  const tickTimers = useAppStore((s) => s.tickTimers);

  const [zoom, setZoom] = useState(0.6);
  const [showCoords, setShowCoords] = useState(false);

  const isCpuTurn = gameMode === 'CPU' && game?.turn === 'AWAY';
  const inChain = game?.jumpChainPieceId !== null && game?.jumpChainPieceId !== undefined;

  // CPU loop: after a "thinking" delay play one action. A jump re-triggers
  // this effect; chooseCpuAction then returns null (CPU never chains) and
  // the chain is finished, passing the turn.
  useEffect(() => {
    if (!game || game.phase !== 'PLAYING' || !isCpuTurn) return;
    const delay = game.jumpChainPieceId ? 400 : CPU_THINK_MS;
    const timer = setTimeout(() => {
      const action = chooseCpuAction(game);
      if (action) {
        tryMove(action.pieceId, action.spotId);
      } else {
        finishChain(game.turn);
      }
    }, delay);
    return () => clearTimeout(timer);
  }, [game, isCpuTurn, tryMove, finishChain]);

  // Match timers tick only during open play; overlays pause the clock.
  useEffect(() => {
    if (!game || game.phase !== 'PLAYING' || timerMode === 'NONE') return;
    const interval = setInterval(() => tickTimers(0.25), 250);
    return () => clearInterval(interval);
  }, [game, timerMode, tickTimers]);

  if (!game) return null;

  const turnNumber = Math.min(game.turnsTaken[game.turn] + 1, game.rules.match.turnsPerHalf);
  const winner = leader(game);
  const mmss = (s: number) => {
    const t = Math.max(0, Math.ceil(s));
    return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  };

  return (
    <div className="flex flex-col items-center min-h-screen bg-[#020617] text-white p-4 font-sans overflow-hidden select-none">
      <div className="w-full max-w-6xl mb-4 flex justify-between items-center bg-zinc-900/95 backdrop-blur-2xl p-4 rounded-3xl border border-white/10 z-10 shadow-2xl relative">
        <div className="flex items-center gap-4">
          <div
            className={`p-4 rounded-2xl shadow-lg transition-all ${
              game.turn === 'HOME' ? 'bg-blue-600' : 'bg-red-600'
            } ${inChain ? 'animate-pulse ring-4 ring-white/30' : ''}`}
          >
            {isCpuTurn ? <Cpu size={24} /> : <Shield className="text-white" size={24} />}
          </div>
          <div>
            <h1 className="text-xl font-black italic tracking-tighter uppercase leading-none text-white">
              {game.turn}{' '}
              <span className="text-zinc-500">
                {game.isFirstMove ? 'KICKOFF' : inChain ? 'DRIBBLING...' : 'TURN'}
              </span>
            </h1>
            <p className="mt-1 text-[10px] font-black uppercase text-zinc-500 tracking-tighter">
              {game.isFirstMove
                ? 'Only ball carrier can move'
                : `H${game.half} · TURN ${turnNumber}/${game.rules.match.turnsPerHalf} · ${game.score.HOME} - ${game.score.AWAY}`}
              {game.pressuredCarrierId !== null &&
                game.pieces.find((p) => p.id === game.pressuredCarrierId)?.team === game.turn && (
                  <span className="text-orange-500"> · CARRIER UNDER PRESSURE — ESCAPE OR LOSE IT</span>
                )}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {timerMode === 'TURN' && game.phase === 'PLAYING' && (
            <div
              className={`px-4 py-2 rounded-2xl font-mono font-black text-sm border ${
                turnTimeLeft <= 10
                  ? 'bg-red-950 border-red-500 text-red-400 animate-pulse'
                  : 'bg-black/60 border-white/5 text-zinc-300'
              }`}
            >
              ⏳ {Math.max(0, Math.ceil(turnTimeLeft))}s
            </div>
          )}
          {timerMode === 'CLOCK' && (
            <div className="flex items-center gap-2 font-mono font-black text-xs">
              <span
                className={`px-3 py-2 rounded-xl border ${
                  game.turn === 'HOME'
                    ? 'bg-blue-950 border-blue-500 text-blue-300'
                    : 'bg-black/60 border-white/5 text-zinc-500'
                }`}
              >
                H {mmss(clocks.HOME)}
              </span>
              <span
                className={`px-3 py-2 rounded-xl border ${
                  game.turn === 'AWAY'
                    ? 'bg-red-950 border-red-500 text-red-300'
                    : 'bg-black/60 border-white/5 text-zinc-500'
                }`}
              >
                A {mmss(clocks.AWAY)}
              </span>
            </div>
          )}
          {inChain && !isCpuTurn && (
            <button
              onClick={() => finishChain(game.turn)}
              className="px-6 py-2 bg-green-500 text-black font-black text-xs rounded-xl flex items-center gap-2 shadow-lg animate-bounce"
            >
              <CheckCircle2 size={16} /> FINISH MOVE
            </button>
          )}
          <button
            onClick={() => setShowCoords((v) => !v)}
            className={`p-3 rounded-2xl ${showCoords ? 'bg-green-600 shadow-glow' : 'bg-zinc-800'}`}
          >
            <Hash size={20} />
          </button>
          <button onClick={backToMenu} className="p-3 bg-zinc-800 rounded-2xl transition-all">
            <RotateCcw size={20} />
          </button>
          <div className="flex items-center gap-2 bg-black/60 p-2 rounded-2xl border border-white/5 shadow-inner">
            <button
              onClick={() => setZoom((z) => Math.max(0.3, z - 0.1))}
              className="p-2 hover:bg-zinc-800 rounded-lg"
            >
              <ZoomOut size={18} />
            </button>
            <button
              onClick={() => setZoom((z) => Math.min(1.2, z + 0.1))}
              className="p-2 hover:bg-zinc-800 rounded-lg"
            >
              <ZoomIn size={18} />
            </button>
          </div>
        </div>
      </div>

      <div className="relative w-full flex-1 bg-zinc-950 rounded-[3rem] border border-white/5 overflow-hidden flex justify-center items-center shadow-2xl">
        {game.phase === 'GOAL_SCORED' && (
          <div className="absolute inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col items-center justify-center">
            <Trophy size={120} className="text-yellow-500 mb-4 animate-bounce" />
            <h2 className="text-7xl font-black italic text-white mb-4 tracking-tighter uppercase underline decoration-green-500 underline-offset-8 text-center px-4">
              {game.lastGoalBy} GOAL!
            </h2>
            <p className="text-2xl font-black text-zinc-400 mb-8">
              HOME {game.score.HOME} - {game.score.AWAY} AWAY
            </p>
            <div className="flex gap-4">
              <button
                onClick={resumeAfterGoal}
                className="px-16 py-5 bg-green-500 text-white font-black text-xl rounded-2xl uppercase shadow-2xl"
              >
                Kick Off
              </button>
              <button
                onClick={backToMenu}
                className="px-8 py-5 bg-zinc-800 text-white font-black text-xl rounded-2xl uppercase border border-white/10"
              >
                Menu
              </button>
            </div>
          </div>
        )}

        {game.phase === 'HALFTIME' && (
          <div className="absolute inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col items-center justify-center">
            <Hourglass size={100} className="text-blue-400 mb-6" />
            <h2 className="text-6xl font-black italic text-white mb-4 tracking-tighter uppercase text-center">
              Half Time
            </h2>
            <p className="text-2xl font-black text-zinc-400 mb-3">
              HOME {game.score.HOME} - {game.score.AWAY} AWAY
            </p>
            {game.variation === 'ADVANCED' && (
              <p className="text-xs font-black uppercase text-zinc-500 mb-8 tracking-widest">
                Players recover part of their stamina
              </p>
            )}
            <button
              onClick={beginSecondHalf}
              className="px-16 py-5 bg-blue-500 text-white font-black text-xl rounded-2xl uppercase shadow-2xl"
            >
              Start Second Half
            </button>
          </div>
        )}

        {game.phase === 'FULL_TIME' && (
          <div className="absolute inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col items-center justify-center">
            <Flag size={100} className="text-green-500 mb-6" />
            <h2 className="text-6xl font-black italic text-white mb-4 tracking-tighter uppercase text-center">
              Full Time
            </h2>
            <p className="text-3xl font-black text-white mb-2">
              HOME {game.score.HOME} - {game.score.AWAY} AWAY
            </p>
            <p className="text-sm font-black uppercase text-zinc-400 mb-8 tracking-widest">
              {game.forfeitedBy
                ? `${game.forfeitedBy} ran out of time — ${winner} wins`
                : winner
                  ? `${winner} wins the match`
                  : 'Draw'}
            </p>
            <button
              onClick={backToMenu}
              className="px-16 py-5 bg-green-500 text-white font-black text-xl rounded-2xl uppercase shadow-2xl"
            >
              Main Menu
            </button>
          </div>
        )}

        <Board
          game={game}
          humanTurn={!isCpuTurn}
          showCoords={showCoords}
          zoom={zoom}
          onMove={tryMove}
        />
      </div>
    </div>
  );
};

export default GameScreen;

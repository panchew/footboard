import {
  getBoard,
  getValidMoves,
  type GameState,
  type Piece,
  type Spot,
} from '@footboard/engine';
import { useMemo, useRef, useState } from 'react';
import { boardGeometry, COLORS, PITCH_X, PITCH_Y, SPOT_RADIUS } from '../geometry';
import BallIcon from './BallIcon';

interface BoardProps {
  game: GameState;
  /** True when the side to move is controlled by a human. */
  humanTurn: boolean;
  showCoords: boolean;
  zoom: number;
  onMove: (pieceId: string, spotId: string) => void;
}

const STAMINA_RING_R = SPOT_RADIUS + 22;
const STAMINA_RING_C = 2 * Math.PI * STAMINA_RING_R;

const Board = ({ game, humanTurn, showCoords, zoom, onMove }: BoardProps) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragPos, setDragPos] = useState({ x: 0, y: 0 });
  const [hoveredSpotId, setHoveredSpotId] = useState<string | null>(null);

  const board = getBoard(game.boardId);
  const geo = boardGeometry(game.boardId);
  const { spotXY } = geo;

  // Connectors from each goal-line gate cell to the goal spots it feeds,
  // so the goal cells read as reachable extensions of the pitch.
  const goalLinks = useMemo(() => {
    const links: Array<[Spot, Spot]> = [];
    for (const s of board.spots) {
      if (s.type !== 'gate') continue;
      for (const goal of board.adjacentGoalSpots(s.id)) links.push([s, goal]);
    }
    return links;
  }, [board]);

  const advanced = game.variation === 'ADVANCED';

  const validMoves = useMemo(
    () => (draggedId ? getValidMoves(game, draggedId) : []),
    [game, draggedId],
  );

  const toSvgPoint = (e: React.PointerEvent): { x: number; y: number } => {
    const svg = svgRef.current!;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM()!.inverse());
    return { x: p.x, y: p.y };
  };

  const handlePointerDown = (e: React.PointerEvent, piece: Piece) => {
    if (!humanTurn || game.phase !== 'PLAYING') return;
    if (getValidMoves(game, piece.id).length === 0) return;
    setDraggedId(piece.id);
    setDragPos(toSvgPoint(e));
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!draggedId) return;
    const p = toSvgPoint(e);
    setDragPos(p);
    const nearest = board.spots.find((s) => {
      const { x, y } = spotXY(s);
      return Math.hypot(x - p.x, y - p.y) < 40;
    });
    setHoveredSpotId(nearest?.id ?? null);
  };

  const handlePointerUp = () => {
    if (draggedId && hoveredSpotId) onMove(draggedId, hoveredSpotId);
    setDraggedId(null);
    setHoveredSpotId(null);
  };

  return (
    <div className="overflow-auto w-full h-full flex justify-center p-24">
      <div
        style={{
          transform: `scale(${zoom})`,
          transformOrigin: 'top center',
          transition: 'transform 0.4s cubic-bezier(0.2, 0, 0, 1)',
        }}
      >
        <svg
          ref={svgRef}
          width={geo.svgW}
          height={geo.svgH}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          style={{ touchAction: 'none' }}
        >
          <defs>
            <pattern
              id="grass"
              width={geo.fieldW}
              height={geo.vSpacing * 2}
              patternUnits="userSpaceOnUse"
            >
              <rect width={geo.fieldW} height={geo.vSpacing} fill={COLORS.grassLight} />
              <rect y={geo.vSpacing} width={geo.fieldW} height={geo.vSpacing} fill={COLORS.grassDark} />
            </pattern>
            <linearGradient id="goalNet" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="white" stopOpacity="0.3" />
              <stop offset="100%" stopColor="white" stopOpacity="0.05" />
            </linearGradient>
          </defs>

          <rect x="0" y="0" width={geo.svgW} height={geo.svgH} fill="#050505" rx="150" />
          <rect
            x={PITCH_X - 10}
            y={PITCH_Y - 10}
            width={geo.fieldW + 20}
            height={geo.fieldH + 20}
            fill="url(#grass)"
            rx="10"
          />
          <rect
            x={PITCH_X}
            y={PITCH_Y}
            width={geo.fieldW}
            height={geo.fieldH}
            fill="none"
            stroke="white"
            strokeWidth="6"
          />
          <line
            x1={PITCH_X}
            y1={PITCH_Y + geo.fieldH / 2}
            x2={PITCH_X + geo.fieldW}
            y2={PITCH_Y + geo.fieldH / 2}
            stroke="white"
            strokeWidth="6"
          />
          <circle
            cx={PITCH_X + geo.fieldW / 2}
            cy={PITCH_Y + geo.fieldH / 2}
            r={geo.circleR}
            fill="none"
            stroke="white"
            strokeWidth="6"
          />
          <rect
            x={geo.boxX}
            y={PITCH_Y + geo.fieldH - geo.boxH}
            width={geo.boxW}
            height={geo.boxH}
            fill="none"
            stroke="white"
            strokeWidth="6"
          />
          <rect
            x={geo.boxX}
            y={PITCH_Y}
            width={geo.boxW}
            height={geo.boxH}
            fill="none"
            stroke="white"
            strokeWidth="6"
          />
          {/* Goal mouth spans the gate cells; posts sit in the gaps outside them. */}
          <rect
            x={geo.netX}
            y={PITCH_Y - geo.netH}
            width={geo.netW}
            height={geo.netH}
            fill="url(#goalNet)"
            stroke="white"
            strokeWidth="2"
            strokeDasharray="5 2"
          />
          <rect
            x={geo.netX}
            y={PITCH_Y + geo.fieldH}
            width={geo.netW}
            height={geo.netH}
            fill="url(#goalNet)"
            stroke="white"
            strokeWidth="2"
            strokeDasharray="5 2"
          />

          <g stroke={COLORS.linkLines} strokeWidth="1.5">
            {board.edges.map(([a, b]) => {
              const pa = spotXY(a);
              const pb = spotXY(b);
              return <line key={`${a.id}-${b.id}`} x1={pa.x} y1={pa.y} x2={pb.x} y2={pb.y} />;
            })}
          </g>

          <g stroke={COLORS.spotGoal} strokeOpacity={0.5} strokeWidth="2">
            {goalLinks.map(([a, b]) => {
              const pa = spotXY(a);
              const pb = spotXY(b);
              return <line key={`gl-${a.id}-${b.id}`} x1={pa.x} y1={pa.y} x2={pb.x} y2={pb.y} />;
            })}
          </g>

          {board.spots.map((s) => {
            const { x, y } = spotXY(s);
            const isValid = draggedId !== null && validMoves.some((m) => m.spotId === s.id);
            const isHovered = hoveredSpotId === s.id && isValid;
            const fill =
              s.type === 'gate'
                ? COLORS.spotGate
                : s.type === 'goal'
                  ? COLORS.spotGoal
                  : COLORS.spotStandard;
            return (
              <g key={s.id} className="pointer-events-none">
                <circle cx={x} cy={y} r={SPOT_RADIUS} fill={fill} fillOpacity={0.25} />
                {isValid && (
                  <circle
                    cx={x}
                    cy={y}
                    r={SPOT_RADIUS + 20}
                    fill="white"
                    fillOpacity={0.8}
                    className={isHovered ? 'animate-pulse' : ''}
                  />
                )}
                {showCoords && (
                  <text x={x} y={y - 18} textAnchor="middle" fill="white" fontSize="9" className="font-mono">
                    {s.id.replace('f-', '')}
                  </text>
                )}
              </g>
            );
          })}

          {game.pieces.map((p) => {
            const spot = board.getSpot(p.spotId);
            const { x, y } = spotXY(spot);
            const isDragged = draggedId === p.id;
            const dX = isDragged ? dragPos.x : x;
            const dY = isDragged ? dragPos.y : y;
            const color =
              p.team === 'HOME'
                ? p.isGK
                  ? COLORS.homeGK
                  : COLORS.home
                : p.isGK
                  ? COLORS.awayGK
                  : COLORS.away;
            const isKickoffCarrier = game.isFirstMove && p.hasBall && p.team === game.turn;
            return (
              <g
                key={p.id}
                transform={`translate(${dX}, ${dY})`}
                onPointerDown={(e) => handlePointerDown(e, p)}
                className="transition-all duration-75"
                style={{ cursor: humanTurn && p.team === game.turn ? 'grab' : 'default' }}
              >
                {advanced && (
                  <>
                    <circle r={STAMINA_RING_R} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="4" />
                    <circle
                      r={STAMINA_RING_R}
                      fill="none"
                      stroke={p.stamina < 20 ? '#ef4444' : '#22c55e'}
                      strokeWidth="4"
                      strokeDasharray={`${(p.stamina / p.maxStamina) * STAMINA_RING_C} ${STAMINA_RING_C}`}
                      transform="rotate(-90)"
                    />
                  </>
                )}
                {game.pressuredCarrierId === p.id && p.hasBall && (
                  <circle
                    r={SPOT_RADIUS + 28}
                    fill="none"
                    stroke="#f97316"
                    strokeWidth="3"
                    strokeDasharray="6 4"
                    className="animate-pulse"
                  />
                )}
                {isKickoffCarrier && (
                  <circle
                    r={SPOT_RADIUS + 25}
                    fill="none"
                    stroke="white"
                    strokeWidth="2"
                    strokeDasharray="4 4"
                    className="animate-spin-slow"
                  />
                )}
                <circle
                  r={SPOT_RADIUS + 16}
                  fill={color}
                  className={`transition-all ${
                    isDragged
                      ? 'stroke-white stroke-[8px] scale-125 opacity-80'
                      : 'stroke-black/20 stroke-2'
                  }`}
                />
                {p.isGK && (
                  <text y="6" textAnchor="middle" fill="white" fontSize="12" fontWeight="900">
                    GK
                  </text>
                )}
                {p.hasBall && <BallIcon size={32} />}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

export default Board;

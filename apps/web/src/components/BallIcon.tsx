/** Geodesic soccer ball, rendered inside an SVG <g> at the piece origin. */
const BallIcon = ({ size = 32 }: { size?: number }) => {
  const half = size / 2;
  return (
    <g transform={`translate(-${half}, -${half})`} className="pointer-events-none">
      <circle cx={half} cy={half} r={half - 1} fill="white" stroke="#000" strokeWidth="1.5" />
      <path
        d={`M ${half} ${half - 7} L ${half + 6} ${half - 2} V ${half + 5} L ${half} ${half + 9} L ${half - 6} ${half + 5} V ${half - 2} Z`}
        fill="#000"
      />
      <g stroke="#000" strokeWidth="0.8" fill="none">
        <line x1={half} y1={half - 7} x2={half} y2={1} />
        <line x1={half + 6} y1={half - 2} x2={size - 1} y2={half - 6} />
        <line x1={half + 6} y1={half + 5} x2={size - 6} y2={size - 2} />
        <line x1={half - 6} y1={half + 5} x2={6} y2={size - 2} />
        <line x1={half - 6} y1={half - 2} x2={1} y2={half - 6} />
        <line x1={half} y1={half + 9} x2={half} y2={size - 1} />
      </g>
      <circle cx={half} cy={half} r={half - 1} fill="none" stroke="rgba(0,0,0,0.1)" strokeWidth="4" />
    </g>
  );
};

export default BallIcon;

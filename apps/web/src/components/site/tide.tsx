/** Cross-section of the river: the tide goes out and the iron-tipped stakes appear. */
export function Tide({ className }: { className?: string }) {
  const stakes = Array.from({ length: 17 }, (_, i) => ({
    x: 40 + i * 70 + (i % 3) * 9,
    top: 96 + ((i * 7) % 5) * 7,
    lean: ((i * 5) % 7) - 3,
  }));
  return (
    <svg
      viewBox="0 0 1200 240"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden
      className={className}
    >
      {stakes.map((s) => (
        <g key={s.x} transform={`rotate(${s.lean} ${s.x} 240)`}>
          <rect x={s.x - 7} y={s.top + 24} width="14" height="180" fill="#7d5936" />
          <path
            d={`M${s.x - 8} ${s.top + 26} L${s.x} ${s.top} L${s.x + 8} ${s.top + 26}Z`}
            fill="#c4ced0"
          />
        </g>
      ))}
      <g className="tide">
        <path
          d="M0 150 Q75 138 150 150 T300 150 T450 150 T600 150 T750 150 T900 150 T1050 150 T1200 150 V300 H0Z"
          fill="#5d8a8a"
          fillOpacity="0.82"
        />
        <path
          d="M0 176 Q100 164 200 176 T400 176 T600 176 T800 176 T1000 176 T1200 176 V300 H0Z"
          fill="#2f6566"
          fillOpacity="0.85"
        />
      </g>
    </svg>
  );
}

import { TERRITORIES, CONTINENTS } from './gameData';

const CONT_COLORS = {
  northAmerica: '#b8920f',
  southAmerica: '#b05520',
  europe:       '#3a6fa0',
  africa:       '#9a7220',
  asia:         '#6a4d9a',
  australia:    '#2a8e40',
};

export default function RiskMap({ gameState, onTerritoryClick }) {
  const { territories, players, currentPlayer, phase, attackFrom, selectedTerritory } = gameState;

  const isAttackable = (tid) =>
    attackFrom &&
    TERRITORIES[attackFrom].n.includes(tid) &&
    territories[tid].owner !== currentPlayer &&
    territories[tid].owner !== undefined;

  const isFortifiable = (tid) =>
    phase === 'fortify' &&
    selectedTerritory &&
    TERRITORIES[selectedTerritory].n.includes(tid) &&
    territories[tid].owner === currentPlayer &&
    tid !== selectedTerritory;

  const isSelected = (tid) => attackFrom === tid || selectedTerritory === tid;

  // Build connection lines, deduplicated
  const lines = [];
  const drawn = new Set();
  for (const [tid, t] of Object.entries(TERRITORIES)) {
    for (const nid of t.n) {
      const key = [tid, nid].sort().join('|');
      if (drawn.has(key)) continue;
      drawn.add(key);
      const nb = TERRITORIES[nid];
      if (!nb) continue;
      if (Math.abs(t.x - nb.x) > 360) continue; // skip wrap-around
      lines.push({ x1: t.x, y1: t.y, x2: nb.x, y2: nb.y, key });
    }
  }

  return (
    <svg
      viewBox="0 0 860 490"
      style={{ width: '100%', height: '100%', display: 'block' }}
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Ocean background */}
      <defs>
        <radialGradient id="ocean" cx="50%" cy="50%" r="70%">
          <stop offset="0%" stopColor="#1a3a5c" />
          <stop offset="100%" stopColor="#0d1f35" />
        </radialGradient>
        <filter id="glow">
          <feGaussianBlur stdDeviation="2" result="coloredBlur"/>
          <feMerge><feMergeNode in="coloredBlur"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
      </defs>
      <rect width="860" height="490" fill="url(#ocean)" rx="8" />

      {/* Continent zone backgrounds */}
      {Object.entries(CONTINENTS).map(([cKey, cont]) => {
        const pts = cont.territories.map(tid => TERRITORIES[tid]).filter(Boolean);
        if (!pts.length) return null;
        const minX = Math.min(...pts.map(p => p.x)) - 30;
        const minY = Math.min(...pts.map(p => p.y)) - 30;
        const maxX = Math.max(...pts.map(p => p.x)) + 30;
        const maxY = Math.max(...pts.map(p => p.y)) + 30;
        return (
          <g key={cKey}>
            <rect x={minX} y={minY} width={maxX-minX} height={maxY-minY}
              fill={CONT_COLORS[cKey]} opacity={0.1} rx={12} />
            <text x={cont.labelX} y={cont.labelY}
              textAnchor="middle" fontSize="9" fontWeight="700"
              fill={CONT_COLORS[cKey]} opacity={0.75} fontFamily="Cinzel, serif" letterSpacing="1">
              {cont.name.toUpperCase()} +{cont.bonus}
            </text>
          </g>
        );
      })}

      {/* Connection lines */}
      {lines.map(l => (
        <line key={l.key} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2}
          stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
      ))}

      {/* Territories */}
      {Object.entries(TERRITORIES).map(([tid, tData]) => {
        const terr = territories[tid];
        if (!terr) return null;
        const owner = terr.owner;
        const color = owner != null ? players[owner]?.color : '#555';
        const sel = isSelected(tid);
        const target = isAttackable(tid);
        const fort = isFortifiable(tid);
        const isCurrentOwner = owner === currentPlayer;

        return (
          <g key={tid} onClick={() => onTerritoryClick(tid)} style={{ cursor: 'pointer' }}>
            {/* Pulse ring for selected */}
            {sel && (
              <circle cx={tData.x} cy={tData.y} r="26"
                fill="none" stroke="rgba(255,255,255,0.6)" strokeWidth="1.5"
                strokeDasharray="5 3"
                style={{ animation: 'pulse-ring 1.5s ease-out infinite' }} />
            )}
            {/* Target glow */}
            {target && (
              <circle cx={tData.x} cy={tData.y} r="24"
                fill="rgba(220,50,50,0.15)" stroke="#ff4444" strokeWidth="1.5"
                strokeDasharray="4 3" />
            )}
            {fort && (
              <circle cx={tData.x} cy={tData.y} r="24"
                fill="rgba(50,200,80,0.1)" stroke="#44dd66" strokeWidth="1.5"
                strokeDasharray="4 3" />
            )}

            {/* Main circle shadow */}
            <circle cx={tData.x} cy={tData.y + 2} r="20" fill="rgba(0,0,0,0.4)" />

            {/* Main circle */}
            <circle cx={tData.x} cy={tData.y} r="20"
              fill={color} fillOpacity={sel ? 1 : 0.82}
              stroke={sel ? '#fff' : target ? '#ff4444' : fort ? '#44dd66' : 'rgba(0,0,0,0.5)'}
              strokeWidth={sel || target || fort ? 2.5 : 1.5}
            />

            {/* Highlight shine */}
            <circle cx={tData.x - 5} cy={tData.y - 5} r="6"
              fill="white" fillOpacity={0.12} />

            {/* Army count */}
            <text x={tData.x} y={tData.y + 1} textAnchor="middle" dominantBaseline="middle"
              fontSize="12" fontWeight="700" fill="white"
              style={{ textShadow: '0 1px 3px rgba(0,0,0,0.9)', pointerEvents: 'none' }}>
              {terr.armies}
            </text>

            {/* Territory name */}
            <text x={tData.x} y={tData.y + 14} textAnchor="middle"
              fontSize="6.5" fill="rgba(255,255,255,0.7)"
              fontFamily="Cinzel, serif"
              style={{ pointerEvents: 'none' }}>
              {tData.name.substring(0, 10)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

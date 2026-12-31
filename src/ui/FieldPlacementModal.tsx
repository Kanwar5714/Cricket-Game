import { useRef, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { FIELD } from '../data/constants';
import { FORMATION_LIST } from '../data/fielding';
import { useGameStore } from '../store/gameStore';

/**
 * Interactive mouse-draggable tactical field placement map.
 * Displays the authentic ICC oval, 30-yard Powerplay circle, pitch, bowler/keeper,
 * and all 9 outfielders (drag any fielder with mouse to reposition live on the 3D ground!).
 */
export function FieldPlacementModal() {
  const showFieldMap = useGameStore((s) => s.showFieldMap);
  const toggleFieldMap = useGameStore((s) => s.toggleFieldMap);
  const fieldFormation = useGameStore((s) => s.fieldFormation);
  const setFieldFormation = useGameStore((s) => s.setFieldFormation);
  const fieldPlacements = useGameStore((s) => s.fieldPlacements);
  const moveFielderPlacement = useGameStore((s) => s.moveFielderPlacement);
  const applyRecommendedFormation = useGameStore((s) => s.applyRecommendedFormation);

  const svgRef = useRef<SVGSVGElement>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  if (!showFieldMap) return null;

  const insideCircleCount = fieldPlacements.filter(
    (f) => Math.hypot(f.x, f.z) <= FIELD.INNER_CIRCLE_RADIUS + 0.5,
  ).length;
  const outsideCount = fieldPlacements.length - insideCircleCount;

  const hovered = fieldPlacements.find((f) => f.id === (draggingId ?? hoveredId));

  const clientToWorld = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    // SVG viewBox is -76 -80 152 160; broadcast convention: +X (off-side) is LEFT on map!
    const nx = (clientX - rect.left) / rect.width;
    const ny = (clientY - rect.top) / rect.height;
    const sx = -76 + nx * 152;
    const sy = -80 + ny * 160;
    // Flip X so map matches TV Broadcast screen orientation (Off-side Left, Leg-side Right, Straight Up!)
    return { x: -sx, z: sy };
  };

  return (
    <div className="modal-backdrop" onClick={toggleFieldMap}>
      <div className="modal-card field-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <div className="modal-eyebrow">TACTICAL FIELD EDITOR • DRAG FIELDERS</div>
            <h3>Field Placement ({insideCircleCount} IN / {outsideCount} OUT)</h3>
          </div>
          <button className="icon-btn" onClick={toggleFieldMap}>
            <X size={18} />
          </button>
        </div>

        <div className="field-modal-body">
          <div className="field-svg-wrap">
            <svg
              ref={svgRef}
              viewBox="-76 -80 152 160"
              className="field-editor-svg"
              onPointerMove={(e) => {
                if (!draggingId) return;
                const w = clientToWorld(e.clientX, e.clientY);
                if (w) moveFielderPlacement(draggingId, w.x, w.z);
              }}
              onPointerUp={() => setDraggingId(null)}
              onPointerLeave={() => setDraggingId(null)}
            >
              {/* Outfield oval */}
              <ellipse
                cx="0"
                cy="0"
                rx={FIELD.BOUNDARY_RADIUS_X}
                ry={FIELD.BOUNDARY_RADIUS_Z}
                fill="#1f4c29"
                stroke="#f8fafc"
                strokeWidth="1.5"
              />
              {/* 30-yard circle */}
              <circle
                cx="0"
                cy="0"
                r={FIELD.INNER_CIRCLE_RADIUS}
                fill="none"
                stroke="rgba(255,255,255,0.45)"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
              {/* Active 22-yard pitch */}
              <rect x="-2.2" y="-11.3" width="4.4" height="22.6" fill="#c7ad7e" rx="0.8" />
              {/* Side labels */}
              <text x="-52" y="-68" fill="rgba(255,255,255,0.55)" fontSize="5" fontWeight="700">
                OFF SIDE (←)
              </text>
              <text x="20" y="-68" fill="rgba(255,255,255,0.55)" fontSize="5" fontWeight="700">
                LEG SIDE (→)
              </text>
              <text x="-13" y="-73" fill="#facc15" fontSize="4.6" fontWeight="700">
                STRAIGHT (↑)
              </text>

              {/* Fixed Keeper & Bowler markers */}
              <circle cx="0" cy="14" r="2.8" fill="#0ea5e9" stroke="#fff" strokeWidth="0.7" />
              <text x="-3.5" y="20.5" fill="#bae6fd" fontSize="4" fontWeight="700">WK</text>
              <circle cx="0.6" cy="-12.5" r="2.5" fill="#38bdf8" stroke="#fff" strokeWidth="0.6" />
              <text x="-3.2" y="-16" fill="#bae6fd" fontSize="3.6" fontWeight="700">B</text>

              {/* Striker batsman marker */}
              <circle cx="-0.4" cy="8.8" r="2.6" fill="#facc15" stroke="#081221" strokeWidth="0.7" />

              {/* 9 Draggable Outfielders */}
              {fieldPlacements.map((f) => {
                // Flip X for TV Broadcast visual consistency
                const px = -f.x;
                const py = f.z;
                const isActive = draggingId === f.id || hoveredId === f.id;
                return (
                  <g
                    key={f.id}
                    style={{ cursor: 'grab' }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      (e.currentTarget as SVGGElement).setPointerCapture?.(e.pointerId);
                      setDraggingId(f.id);
                    }}
                    onPointerEnter={() => setHoveredId(f.id)}
                    onPointerLeave={() => setHoveredId(null)}
                  >
                    <circle
                      cx={px}
                      cy={py}
                      r={isActive ? 5.2 : 4.1}
                      fill={f.role === 'boundary' ? '#10b981' : f.role === 'slip' ? '#f97316' : '#f8fafc'}
                      stroke="#081221"
                      strokeWidth="1"
                    />
                    <text
                      x={px}
                      y={py + 8.5}
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize="3.8"
                      fontWeight="700"
                      style={{ pointerEvents: 'none' }}
                    >
                      {f.label.split(' ').pop()?.toUpperCase()}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="field-sidebar">
            <div className="setting-block">
              <label>Preset Formations</label>
              <div className="formation-list">
                {FORMATION_LIST.map((fm) => (
                  <button
                    key={fm.id}
                    className={`pitch-chip ${fieldFormation === fm.id ? 'active' : ''}`}
                    onClick={() => setFieldFormation(fm.id)}
                  >
                    <strong>{fm.label}</strong>
                    <small>{fm.description}</small>
                  </button>
                ))}
              </div>
            </div>

            <button className="auto-tactics-btn" onClick={applyRecommendedFormation}>
              <Sparkles size={14} /> AI Auto-Tactics (Match Situation)
            </button>

            <div className="fielder-inspector">
              {hovered ? (
                <>
                  <div className="fi-title">
                    {hovered.name} • <span>{hovered.label}</span>
                  </div>
                  <div className="fi-stats">
                    <span>SPRINT: {hovered.attributes.sprintSpeed.toFixed(1)} m/s</span>
                    <span>CATCH: {hovered.attributes.catchingAbility}</span>
                    <span>FIELD: {hovered.attributes.fieldingSkill}</span>
                    <span>THROW: {hovered.attributes.throwingAccuracy}</span>
                    <span>REACT: {Math.round(hovered.attributes.reactionDelaySec * 1000)}ms</span>
                    <span>AWARE: {hovered.attributes.awareness}</span>
                  </div>
                </>
              ) : (
                <div className="fi-empty">Hover or drag any fielder on the oval to inspect skills & adjust position.</div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

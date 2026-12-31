import {
  Camera,
  Eye,
  EyeOff,
  Home,
  LayoutGrid,
  RotateCcw,
  Settings,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { TEAMS } from '../data/teams';
import { audioEngine } from '../engine/audio/audioEngine';
import { resolveDirectionalShot } from '../engine/batting/battingEngine';
import { DELIVERY_PRESETS } from '../engine/bowling/bowlingEngine';
import { useGameStore } from '../store/gameStore';
import type { BowlerArchetype, CameraMode, DeliveryKind, ShotDirection, ShotModifier } from '../types/cricket';
import { ShotTelemetryHUD } from './ShotTelemetryHUD';
import { TimingMeter } from './TimingMeter';

const CAMERA_CYCLE: { id: CameraMode; label: string }[] = [
  { id: 'broadcast', label: 'TV Broadcast' },
  { id: 'batsman', label: 'Batsman' },
  { id: 'side', label: 'Side-On' },
  { id: 'bowler', label: 'Bowler' },
  { id: 'orbit', label: 'Stadium Orbit' },
];

/**
 * Compact Wagon Wheel SVG plotting real physics hit/landing trajectories.
 */
function WagonWheelMini() {
  const recentBalls = useGameStore((s) => s.recentBalls);
  const shots = recentBalls.filter((b) => b.landingPoint && b.runs >= 0 && b.outcome !== 'bowled' && b.outcome !== 'wide').slice(0, 14);

  return (
    <div className="wagon-mini">
      <svg viewBox="-76 -76 152 152" width="84" height="84">
        <circle cx="0" cy="0" r="70" fill="rgba(16,42,24,0.88)" stroke="rgba(255,255,255,0.28)" strokeWidth="2" />
        <circle cx="0" cy="0" r="30" fill="none" stroke="rgba(255,255,255,0.22)" strokeDasharray="3 3" strokeWidth="1" />
        <rect x="-2" y="-11" width="4" height="22" fill="#c9a24c" opacity="0.7" />
        {shots.map((s) => {
          const lp = s.landingPoint!;
          const px = Math.max(-68, Math.min(68, lp.x));
          const py = Math.max(-68, Math.min(68, lp.z));
          const color =
            s.outcome === 'six'
              ? '#facc15'
              : s.outcome === 'four'
                ? '#38bdf8'
                : s.runs > 0
                  ? '#4ade80'
                  : '#94a3b8';
          return (
            <g key={s.id}>
              <line x1="0" y1="8" x2={px} y2={py} stroke={color} strokeWidth={s.runs >= 4 ? '2.2' : '1.4'} opacity="0.92" />
              <circle cx={px} cy={py} r={s.runs >= 4 ? 3 : 2} fill={color} />
            </g>
          );
        })}
      </svg>
      <span className="wagon-caption">WAGON</span>
    </div>
  );
}

export function BroadcastHUD() {
  const screen = useGameStore((s) => s.screen);
  const mode = useGameStore((s) => s.mode);
  const runs = useGameStore((s) => s.runs);
  const wickets = useGameStore((s) => s.wickets);
  const ballsBowled = useGameStore((s) => s.ballsBowled);
  const maxOvers = useGameStore((s) => s.maxOvers);
  const inningsComplete = useGameStore((s) => s.inningsComplete);
  const strikerIndex = useGameStore((s) => s.strikerIndex);
  const activeBowlerIndex = useGameStore((s) => s.activeBowlerIndex);
  const batterStats = useGameStore((s) => s.batterStats);
  const bowlerStats = useGameStore((s) => s.bowlerStats);
  const recentBalls = useGameStore((s) => s.recentBalls);

  const ballPhase = useGameStore((s) => s.ballPhase);
  const shotDirection = useGameStore((s) => s.shotDirection);
  const setShotDirection = useGameStore((s) => s.setShotDirection);
  const shotModifier = useGameStore((s) => s.shotModifier);
  const setShotModifier = useGameStore((s) => s.setShotModifier);
  const setSelectedShot = useGameStore((s) => s.setSelectedShot);
  const fieldFormation = useGameStore((s) => s.fieldFormation);
  const toggleFieldMap = useGameStore((s) => s.toggleFieldMap);
  const bowlerArchetype = useGameStore((s) => s.bowlerArchetype);
  const setBowlerArchetype = useGameStore((s) => s.setBowlerArchetype);
  const selectedDeliveryKind = useGameStore((s) => s.selectedDeliveryKind);
  const setSelectedDeliveryKind = useGameStore((s) => s.setSelectedDeliveryKind);
  const cameraMode = useGameStore((s) => s.cameraMode);
  const setCameraMode = useGameStore((s) => s.setCameraMode);
  const showTrajectoryAid = useGameStore((s) => s.showTrajectoryAid);
  const toggleTrajectoryAid = useGameStore((s) => s.toggleTrajectoryAid);
  const muted = useGameStore((s) => s.muted);
  const toggleMute = useGameStore((s) => s.toggleMute);
  const setPaused = useGameStore((s) => s.setPaused);
  const setScreen = useGameStore((s) => s.setScreen);
  const resetMatch = useGameStore((s) => s.resetMatch);

  const lastSpeedKmh = useGameStore((s) => s.lastSpeedKmh);
  const lastExitSpeedKmh = useGameStore((s) => s.lastExitSpeedKmh);
  const lastTiming = useGameStore((s) => s.lastTiming);
  const lastTimingErrorMs = useGameStore((s) => s.lastTimingErrorMs);
  const timingGaugeActive = useGameStore((s) => s.timingGaugeActive);
  const timingMarkerPct = useGameStore((s) => s.timingMarkerPct);
  const timingFrozen = useGameStore((s) => s.timingFrozen);
  const timingActiveZone = useGameStore((s) => s.timingActiveZone);
  const timingCallout = useGameStore((s) => s.timingCallout);
  const timingThresholds = useGameStore((s) => s.timingThresholds);
  const commentary = useGameStore((s) => s.commentary);
  const banner = useGameStore((s) => s.banner);
  const shotTelemetry = useGameStore((s) => s.shotTelemetry);
  const aimOffset = useGameStore((s) => s.aimOffset);
  const setAimOffset = useGameStore((s) => s.setAimOffset);
  const batterOffsetX = useGameStore((s) => s.batterOffsetX);
  const nudgeBatterX = useGameStore((s) => s.nudgeBatterX);
  const resetBatterGuard = useGameStore((s) => s.resetBatterGuard);

  const requestNextDelivery = useGameStore((s) => s.requestNextDelivery);
  const triggerShotInput = useGameStore((s) => s.triggerShotInput);

  if (screen !== 'match') return null;

  const striker = batterStats[strikerIndex];
  const bowler = bowlerStats[activeBowlerIndex];
  const oversStr = `${Math.floor(ballsBowled / 6)}.${ballsBowled % 6}`;
  const runRate = ballsBowled > 0 ? ((runs / ballsBowled) * 6).toFixed(2) : '0.00';

  const canBowl = (ballPhase === 'ready' || ballPhase === 'dead') && !(inningsComplete && mode === 'match');
  const canSwing = ballPhase === 'in_flight' || ballPhase === 'bounced';

  const cycleCamera = () => {
    const idx = CAMERA_CYCLE.findIndex((c) => c.id === cameraMode);
    const next = CAMERA_CYCLE[(idx + 1) % CAMERA_CYCLE.length];
    setCameraMode(next.id);
  };

  return (
    <div className="hud-root">
      {/* Top Broadcast Control Ribbon */}
      <div className="hud-top">
        <div className="hud-commentary-bar">
          <span className="live-dot" />
          <span className="comm-mode">{mode === 'nets' ? 'PRACTICE NETS' : `CROWN SERIES • ${maxOvers} OV`}</span>
          <span className="comm-text">{commentary}</span>
        </div>

        <div className="hud-actions">
          <button className="icon-btn" title="Field Placement Map (F)" onClick={toggleFieldMap}>
            <LayoutGrid size={15} />
            <span>Field: {fieldFormation.toUpperCase()}</span>
          </button>
          <button className="icon-btn" title="Switch Camera (C)" onClick={cycleCamera}>
            <Camera size={15} />
            <span>{CAMERA_CYCLE.find((c) => c.id === cameraMode)?.label}</span>
          </button>
          <button
            className="icon-btn"
            title="Toggle Pitch Landing Marker"
            onClick={toggleTrajectoryAid}
          >
            {showTrajectoryAid ? <Eye size={15} /> : <EyeOff size={15} />}
          </button>
          <button
            className="icon-btn"
            title="Mute / Unmute"
            onClick={() => {
              audioEngine.unlock();
              audioEngine.setMuted(!muted);
              toggleMute();
            }}
          >
            {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>
          <button className="icon-btn" title="Match Settings" onClick={() => setPaused(true)}>
            <Settings size={15} />
          </button>
          <button className="icon-btn" title="Restart" onClick={resetMatch}>
            <RotateCcw size={15} />
          </button>
          <button className="icon-btn" title="Main Menu" onClick={() => setScreen('menu')}>
            <Home size={15} />
          </button>
        </div>
      </div>

      {/* Practice Nets Bowler & Delivery Selector */}
      {mode === 'nets' && (
        <div className="nets-dock">
          <div className="nets-row">
            <span className="nets-label">BOWLER</span>
            {(['fast', 'spin'] as BowlerArchetype[]).map((a) => (
              <button
                key={a}
                className={`mini-pill ${bowlerArchetype === a ? 'active' : ''}`}
                onClick={() => {
                  setBowlerArchetype(a);
                  setSelectedDeliveryKind('auto');
                }}
              >
                {a === 'fast' ? 'PACE (140+ km/h)' : 'SPIN (85 km/h)'}
              </button>
            ))}
          </div>
          <div className="nets-row">
            <span className="nets-label">BALL</span>
            <button
              className={`mini-pill ${selectedDeliveryKind === 'auto' ? 'active' : ''}`}
              onClick={() => setSelectedDeliveryKind('auto')}
            >
              Auto Mix
            </button>
            {(Object.keys(DELIVERY_PRESETS) as DeliveryKind[])
              .filter((k) => DELIVERY_PRESETS[k].archetype === bowlerArchetype)
              .map((k) => (
                <button
                  key={k}
                  className={`mini-pill ${selectedDeliveryKind === k ? 'active' : ''}`}
                  onClick={() => setSelectedDeliveryKind(k)}
                >
                  {DELIVERY_PRESETS[k].label.split(' ')[0]}
                </button>
              ))}
          </div>
        </div>
      )}

      {/* Right Side Telemetry Stack (Speed Radar + Wagon Wheel) */}
      <div className="hud-right-telemetry">
        <div className="radar-card">
          <span className="radar-label">SPEED GUN</span>
          <strong className="radar-value">
            {lastSpeedKmh > 0 ? lastSpeedKmh.toFixed(1) : '--.-'}
            <small>KM/H</small>
          </strong>
          {lastExitSpeedKmh > 0 && (
            <div className="radar-exit">BAT EXIT: {lastExitSpeedKmh.toFixed(0)} km/h</div>
          )}
          {lastTiming && (
            <div className={`timing-chip timing-${lastTiming}`}>
              {lastTiming.toUpperCase()}
              {lastTimingErrorMs !== null && ` (${lastTimingErrorMs > 0 ? '+' : ''}${lastTimingErrorMs}ms)`}
            </div>
          )}
        </div>
        <WagonWheelMini />
      </div>

      {/* Compact Real-Time Broadcast Shot Trajectory Telemetry Card */}
      <ShotTelemetryHUD telemetry={shotTelemetry} />

      {/* Big Broadcast Outcome Banner (FOUR / SIX / BOWLED) */}
      {banner && (
        <div key={banner.id} className={`outcome-banner tone-${banner.tone}`}>
          <div className="outcome-title">{banner.title}</div>
          <div className="outcome-sub">{banner.subtitle}</div>
        </div>
      )}

      {/* Match Over Summary Card */}
      {inningsComplete && mode === 'match' && (
        <div className="innings-summary-overlay">
          <div className="innings-card">
            <div className="summary-eyebrow">INNINGS COMPLETE</div>
            <h2>
              {TEAMS.albion.name} {runs}/{wickets}
            </h2>
            <p>
              Overs {oversStr} • Run Rate {runRate}
            </p>
            <div className="summary-actions">
              <button className="cta-btn primary" onClick={resetMatch}>
                PLAY AGAIN
              </button>
              <button className="cta-btn ghost" onClick={() => setScreen('menu')}>
                MAIN MENU
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Professional 5-Zone Batting Timing Meter */}
      <TimingMeter
        visible={timingGaugeActive}
        markerPct={timingMarkerPct}
        frozen={timingFrozen}
        activeZone={timingActiveZone}
        callout={timingCallout}
        errorMs={lastTimingErrorMs}
        thresholds={timingThresholds}
      />

      {/* Bottom Broadcast Scorebug & Shot Controls */}
      <div className="hud-bottom">
        {/* Classic Ashes-style Scorebug */}
        <div className="scorebug">
          <div className="scorebug-team">
            <span className="team-swatch" style={{ background: TEAMS.albion.primaryColor }} />
            <span className="team-code">{TEAMS.albion.code}</span>
            <span className="team-score">
              {runs}
              <span className="score-slash">/</span>
              {wickets}
            </span>
          </div>
          <div className="scorebug-meta">
            <div className="meta-line">
              <span className="meta-lbl">OV</span>
              <span className="meta-val">
                {oversStr}
                {mode === 'match' ? `/${maxOvers}` : ''}
              </span>
            </div>
            <div className="meta-line">
              <span className="meta-lbl">RR</span>
              <span className="meta-val">{runRate}</span>
            </div>
          </div>
          <div className="scorebug-players">
            <div className="player-line">
              <span className="player-name">*{striker?.name}</span>
              <span className="player-fig">
                {striker?.runs}({striker?.balls})
              </span>
            </div>
            <div className="player-line bowler">
              <span className="player-name">{bowler?.name}</span>
              <span className="player-fig">
                {bowler?.wickets}-{bowler?.runsConceded}
              </span>
            </div>
          </div>
          <div className="recent-balls">
            {recentBalls
              .slice(0, 6)
              .reverse()
              .map((b) => (
                <span
                  key={b.id}
                  className={`ball-dot dot-${b.outcome === 'bowled' ? 'w' : b.outcome === 'six' ? '6' : b.outcome === 'four' ? '4' : b.outcome === 'wide' ? 'wd' : b.runs > 0 ? 'r' : '0'}`}
                >
                  {b.outcome === 'bowled' ? 'W' : b.outcome === 'wide' ? 'WD' : b.runs}
                </span>
              ))}
          </div>
        </div>

        {/* Directional Batting Controls (Arrows + Z Lofted / X Grounded) */}
        <div className="directional-dock">
          <div className="dir-dpad">
            {(['up', 'down', 'left', 'right'] as ShotDirection[]).map((dir) => {
              const glyph = dir === 'up' ? '↑' : dir === 'down' ? '↓' : dir === 'left' ? '←' : '→';
              const active = shotDirection === dir;
              return (
                <button
                  key={dir}
                  className={`dir-btn dir-${dir} ${active ? 'active' : ''}`}
                  title={`Shot Direction: ${dir.toUpperCase()}`}
                  onClick={() => {
                    const resolved = resolveDirectionalShot(dir, shotModifier, cameraMode);
                    setShotDirection(dir);
                    setSelectedShot(resolved.shotType);
                    if (canSwing) {
                      triggerShotInput(resolved.shotType, dir, shotModifier);
                    }
                  }}
                >
                  {glyph}
                </button>
              );
            })}
          </div>

          <div className="mod-column">
            <div className="mod-row">
              {(
                [
                  { id: 'lofted', key: 'Z', label: 'LOFT' },
                  { id: 'balanced', key: 'B', label: 'BAL' },
                  { id: 'grounded', key: 'X', label: 'GROUND' },
                ] as { id: ShotModifier; key: string; label: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  className={`mod-btn mod-${m.id} ${shotModifier === m.id ? 'active' : ''}`}
                  onClick={() => {
                    setShotModifier(m.id);
                    const resolved = resolveDirectionalShot(shotDirection, m.id, cameraMode);
                    setSelectedShot(resolved.shotType);
                  }}
                >
                  <kbd>{m.key}</kbd> {m.label}
                </button>
              ))}
            </div>
            <div className="active-shot-readout">
              {resolveDirectionalShot(shotDirection, shotModifier, cameraMode).label}
            </div>
          </div>
        </div>

        {/* Primary Action, Batsman Move & Manual Aim */}
        <div className="action-cluster">
          <div className="move-control">
            <button
              className="move-btn"
              title="Move Batsman Left (Hold A)"
              onClick={() => nudgeBatterX(cameraMode === 'batsman' ? -0.22 : 0.22)}
            >
              ◀
            </button>
            <button
              className="move-guard-badge"
              title="Reset Guard (R)"
              onClick={resetBatterGuard}
            >
              {batterOffsetX > 0.16 ? 'OFF' : batterOffsetX < -0.16 ? 'LEG' : 'MID'}
            </button>
            <button
              className="move-btn"
              title="Move Batsman Right (Hold D)"
              onClick={() => nudgeBatterX(cameraMode === 'batsman' ? 0.22 : -0.22)}
            >
              ▶
            </button>
          </div>
          <div className="aim-control">
            <span className="aim-lbl">AIM</span>
            <input
              type="range"
              min={-1}
              max={1}
              step={0.1}
              value={aimOffset}
              onChange={(e) => setAimOffset(parseFloat(e.target.value))}
            />
          </div>
          <button
            className={`primary-play-btn ${canSwing ? 'swing' : canBowl ? 'bowl' : 'wait'}`}
            onClick={() => {
              if (canSwing) triggerShotInput();
              else if (canBowl) requestNextDelivery();
            }}
          >
            {canSwing ? 'SWING (SPACE)' : canBowl ? 'BOWL (SPACE)' : 'IN PLAY...'}
          </button>
        </div>
      </div>
    </div>
  );
}

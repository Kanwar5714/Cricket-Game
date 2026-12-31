import type { ShotTelemetrySnapshot } from '../engine/physics/trajectoryTelemetry';

interface ShotTelemetryHUDProps {
  telemetry: ShotTelemetrySnapshot | null;
}

/**
 * Compact dark-translucent AAA broadcast shot trajectory card.
 * Displays live physics-computed values with zero clutter over gameplay.
 */
export function ShotTelemetryHUD({ telemetry }: ShotTelemetryHUDProps) {
  if (!telemetry || telemetry.state === 'idle') return null;

  const badgeTone =
    telemetry.projectedResult === 'POSSIBLE SIX'
      ? 'res-six'
      : telemetry.projectedResult === 'BOUNDARY LINE'
        ? 'res-four'
        : telemetry.projectedResult === 'CATCH CHANCE'
          ? 'res-catch'
          : telemetry.projectedResult === 'FIELDED'
            ? 'res-fielded'
            : 'res-gap';

  return (
    <div className={`tele-card state-${telemetry.state}`}>
      <div className="tele-header">
        <span className="tele-phase">{telemetry.state.toUpperCase()}</span>
        <span className={`tele-mod mod-pill-${telemetry.shotType}`}>
          {telemetry.shotType.toUpperCase()}
        </span>
      </div>

      <div className="tele-grid">
        <div className="tele-cell">
          <small>DIRECTION</small>
          <strong>{telemetry.directionLabel}</strong>
        </div>
        <div className="tele-cell">
          <small>BALL SPEED</small>
          <strong>
            {telemetry.ballSpeedKmh.toFixed(1)} <em>km/h</em>
          </strong>
        </div>
        <div className="tele-cell">
          <small>SHOT DIST</small>
          <strong>
            {telemetry.shotDistanceM.toFixed(1)} <em>m</em>
          </strong>
        </div>
        <div className="tele-cell">
          <small>MAX HEIGHT</small>
          <strong>
            {telemetry.maxHeightM.toFixed(1)} <em>m</em>
          </strong>
        </div>
        <div className="tele-cell">
          <small>LANDING</small>
          <strong>
            {telemetry.landingDistanceM.toFixed(1)} <em>m</em>
          </strong>
        </div>
        <div className="tele-cell">
          <small>NEAREST</small>
          <strong>
            {telemetry.nearestFielderName ? `${telemetry.nearestFielderDistM.toFixed(0)}m` : '--'}
          </strong>
        </div>
      </div>

      <div className={`tele-result ${badgeTone}`}>{telemetry.projectedResult}</div>
    </div>
  );
}

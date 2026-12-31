import { getTimingBarZoneWidths, type TimingThresholds } from '../engine/batting/timingEngine';
import type { TimingZone } from '../types/cricket';

interface TimingMeterProps {
  visible: boolean;
  markerPct: number; // 0..100 (50% = exact 0ms PERFECT center)
  frozen: boolean;
  activeZone: TimingZone | null;
  callout: string | null;
  errorMs: number | null;
  thresholds: TimingThresholds;
}

/**
 * Professional 5-Zone Cricket Broadcast Batting Timing Meter:
 *   TOO EARLY  |  EARLY  |  PERFECT  |  LATE  |  TOO LATE
 *
 * Zone widths scale dynamically with difficulty, delivery speed, swing, seam, spin,
 * pitch surface, and batsman skill — 100% synced to real bat-ball contact physics!
 */
export function TimingMeter({
  visible,
  markerPct,
  frozen,
  activeZone,
  callout,
  errorMs,
  thresholds,
}: TimingMeterProps) {
  if (!visible && !frozen) return null;

  const w = getTimingBarZoneWidths(thresholds);

  return (
    <div className={`tm-wrap ${frozen ? 'is-frozen' : ''} ${activeZone ? `hit-${activeZone}` : ''}`}>
      {/* Big readable timing feedback pop immediately on contact */}
      {frozen && callout && (
        <div className={`tm-callout zone-${activeZone ?? 'early'}`}>
          <strong>{callout}</strong>
          {errorMs !== null && (
            <span>{errorMs > 0 ? `+${errorMs} ms` : `${errorMs} ms`}</span>
          )}
        </div>
      )}

      <div className="tm-bar-shell">
        <div className="tm-track">
          <div
            className={`tm-seg seg-too-early ${frozen && activeZone === 'too_early' ? 'lit' : ''}`}
            style={{ width: `${w.tooEarlyPct}%` }}
          >
            <span>TOO EARLY</span>
          </div>
          <div
            className={`tm-seg seg-early ${frozen && activeZone === 'early' ? 'lit' : ''}`}
            style={{ width: `${w.earlyPct}%` }}
          >
            <span>EARLY</span>
          </div>
          <div
            className={`tm-seg seg-perfect ${frozen && activeZone === 'perfect' ? 'lit' : ''}`}
            style={{ width: `${w.perfectPct}%` }}
          >
            <span>PERFECT</span>
          </div>
          <div
            className={`tm-seg seg-late ${frozen && activeZone === 'late' ? 'lit' : ''}`}
            style={{ width: `${w.latePct}%` }}
          >
            <span>LATE</span>
          </div>
          <div
            className={`tm-seg seg-too-late ${frozen && activeZone === 'too_late' ? 'lit' : ''}`}
            style={{ width: `${w.tooLatePct}%` }}
          >
            <span>TOO LATE</span>
          </div>

          {/* Exact ideal 0ms centerline tick */}
          <div className="tm-center-tick" />

          {/* Moving / frozen contact timing needle */}
          <div
            className={`tm-needle ${frozen ? 'frozen' : 'live'}`}
            style={{ left: `${Math.max(1.5, Math.min(98.5, markerPct))}%` }}
          />
        </div>
      </div>

      <div className="tm-submeta">
        <span>-{thresholds.earlyLateMs}ms</span>
        <span className="tm-sweet-spec">PERFECT ±{thresholds.perfectMs}ms</span>
        <span>+{thresholds.earlyLateMs}ms</span>
      </div>
    </div>
  );
}

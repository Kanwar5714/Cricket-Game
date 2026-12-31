import { X } from 'lucide-react';
import { PITCH_LIST } from '../data/pitches';
import { audioEngine } from '../engine/audio/audioEngine';
import { useGameStore } from '../store/gameStore';
import type { DifficultyLevel, GraphicsQuality, WeatherType } from '../types/cricket';

export function PauseSettingsModal() {
  const paused = useGameStore((s) => s.paused);
  const setPaused = useGameStore((s) => s.setPaused);
  const weather = useGameStore((s) => s.weather);
  const setWeather = useGameStore((s) => s.setWeather);
  const pitchType = useGameStore((s) => s.pitchType);
  const setPitchType = useGameStore((s) => s.setPitchType);
  const difficulty = useGameStore((s) => s.difficulty);
  const setDifficulty = useGameStore((s) => s.setDifficulty);
  const graphics = useGameStore((s) => s.graphics);
  const setGraphics = useGameStore((s) => s.setGraphics);
  const volume = useGameStore((s) => s.volume);
  const setVolume = useGameStore((s) => s.setVolume);
  const bowlerArchetype = useGameStore((s) => s.bowlerArchetype);
  const setBowlerArchetype = useGameStore((s) => s.setBowlerArchetype);
  const maxOvers = useGameStore((s) => s.maxOvers);
  const setMaxOvers = useGameStore((s) => s.setMaxOvers);

  if (!paused) return null;

  return (
    <div className="modal-backdrop" onClick={() => setPaused(false)}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <div className="modal-eyebrow">MATCH CONFIGURATION</div>
            <h3>Settings & Environment</h3>
          </div>
          <button className="icon-btn" onClick={() => setPaused(false)}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div className="setting-block">
            <label>Weather & Lighting</label>
            <div className="chip-grid">
              {(['sunny', 'cloudy', 'overcast', 'evening', 'night'] as WeatherType[]).map((w) => (
                <button
                  key={w}
                  className={`setting-chip ${weather === w ? 'active' : ''}`}
                  onClick={() => setWeather(w)}
                >
                  {w.charAt(0).toUpperCase() + w.slice(1)}
                </button>
              ))}
            </div>
          </div>

          <div className="setting-block">
            <label>Pitch Surface Archetype</label>
            <div className="pitch-grid">
              {PITCH_LIST.map((p) => (
                <button
                  key={p.id}
                  className={`pitch-chip ${pitchType === p.id ? 'active' : ''}`}
                  onClick={() => setPitchType(p.id)}
                >
                  <strong>{p.label}</strong>
                  <small>{p.description}</small>
                </button>
              ))}
            </div>
          </div>

          <div className="setting-block">
            <label>Batting Timing Difficulty</label>
            <div className="chip-grid">
              {(
                [
                  { id: 'beginner', label: 'Beginner' },
                  { id: 'amateur', label: 'Amateur' },
                  { id: 'professional', label: 'Professional' },
                  { id: 'world_class', label: 'World Class' },
                  { id: 'legendary', label: 'Legendary' },
                ] as { id: DifficultyLevel; label: string }[]
              ).map((d) => (
                <button
                  key={d.id}
                  className={`setting-chip ${difficulty === d.id ? 'active' : ''}`}
                  onClick={() => setDifficulty(d.id)}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          <div className="setting-row-2">
            <div className="setting-block">
              <label>Graphics Preset</label>
              <div className="chip-grid">
                {(['low', 'medium', 'high', 'ultra'] as GraphicsQuality[]).map((g) => (
                  <button
                    key={g}
                    className={`setting-chip ${graphics === g ? 'active' : ''}`}
                    onClick={() => setGraphics(g)}
                  >
                    {g.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>

            <div className="setting-block">
              <label>Active Bowler Style</label>
              <div className="chip-grid">
                <button
                  className={`setting-chip ${bowlerArchetype === 'fast' ? 'active' : ''}`}
                  onClick={() => setBowlerArchetype('fast')}
                >
                  Fast Pace
                </button>
                <button
                  className={`setting-chip ${bowlerArchetype === 'spin' ? 'active' : ''}`}
                  onClick={() => setBowlerArchetype('spin')}
                >
                  Spin Wizard
                </button>
              </div>
            </div>
          </div>

          <div className="setting-row-2">
            <div className="setting-block">
              <label>Match Overs (Play Match)</label>
              <div className="chip-grid">
                {[2, 5, 10, 20].map((ov) => (
                  <button
                    key={ov}
                    className={`setting-chip ${maxOvers === ov ? 'active' : ''}`}
                    onClick={() => setMaxOvers(ov)}
                  >
                    {ov} OV
                  </button>
                ))}
              </div>
            </div>

            <div className="setting-block">
              <label>Master Audio ({Math.round(volume * 100)}%)</label>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={volume}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  setVolume(v);
                  audioEngine.setVolume(v);
                }}
                className="vol-slider"
              />
            </div>
          </div>

          <div className="controls-guide">
            <div className="guide-item"><kbd>↑ ↓ ← →</kbd> Directional batting shot</div>
            <div className="guide-item"><kbd>Z</kbd> Lofted • <kbd>X</kbd> Grounded • <kbd>B</kbd> Balanced</div>
            <div className="guide-item"><kbd>A / D</kbd> Move batsman left / right • <kbd>R</kbd> Reset guard</div>
            <div className="guide-item"><kbd>SPACE</kbd> Bowl / Swing • <kbd>F</kbd> Field Map • <kbd>C</kbd> Camera</div>
          </div>
        </div>

        <div className="modal-footer">
          <button className="cta-btn primary" onClick={() => setPaused(false)}>
            RESUME
          </button>
        </div>
      </div>
    </div>
  );
}

import {
  ChevronRight,
  Crosshair,
  Globe,
  Play,
  Settings,
  Shield,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import { audioEngine } from '../engine/audio/audioEngine';
import { useGameStore } from '../store/gameStore';
import type { PitchType, WeatherType } from '../types/cricket';

interface MenuOption {
  id: string;
  label: string;
  desc: string;
  icon: React.ReactNode;
  live: boolean;
  stageTag?: string;
  onClick: () => void;
}

export function CinematicMenu() {
  const screen = useGameStore((s) => s.screen);
  const startGame = useGameStore((s) => s.startGame);
  const setScreen = useGameStore((s) => s.setScreen);
  const setPaused = useGameStore((s) => s.setPaused);
  const weather = useGameStore((s) => s.weather);
  const setWeather = useGameStore((s) => s.setWeather);
  const pitchType = useGameStore((s) => s.pitchType);
  const setPitchType = useGameStore((s) => s.setPitchType);

  if (screen === 'intro') {
    return (
      <div
        className="intro-overlay"
        onClick={() => {
          audioEngine.unlock();
          setScreen('menu');
        }}
      >
        <div className="intro-fade-veil" />
        <div className="intro-brand">
          <div className="intro-eyebrow">ORIGINAL CRICKET SIMULATION</div>
          <h1 className="intro-title">CROWN SERIES</h1>
          <div className="intro-subtitle">TEST MATCH EDITION</div>
        </div>
        <button
          className="intro-skip-btn"
          onClick={(e) => {
            e.stopPropagation();
            audioEngine.unlock();
            setScreen('menu');
          }}
        >
          SKIP INTRO <ChevronRight size={15} />
        </button>
      </div>
    );
  }

  if (screen !== 'menu') return null;

  const options: MenuOption[] = [
    {
      id: 'play',
      label: 'Play Match',
      desc: '5-Over Crown Series shootout with full 3D physics & scoring',
      icon: <Play size={18} />,
      live: true,
      onClick: () => {
        audioEngine.unlock();
        audioEngine.playCrowdReaction('cheer');
        startGame('match');
      },
    },
    {
      id: 'nets',
      label: 'Practice Nets',
      desc: 'Select any fast or spin variation & dial in bat-ball timing',
      icon: <Crosshair size={18} />,
      live: true,
      onClick: () => {
        audioEngine.unlock();
        startGame('nets');
      },
    },
    {
      id: 'career',
      label: 'Career Mode',
      desc: 'Create a cricketer and rise from domestic to Test arenas',
      icon: <UserPlus size={18} />,
      live: false,
      stageTag: 'STAGE 5',
      onClick: () => {},
    },
    {
      id: 'tournament',
      label: 'Tournament',
      desc: 'World Cup groups, T20 leagues, knockouts & NRR tables',
      icon: <Trophy size={18} />,
      live: false,
      stageTag: 'STAGE 5',
      onClick: () => {},
    },
    {
      id: 'multiplayer',
      label: 'Multiplayer',
      desc: 'Authoritative head-to-head online match architecture',
      icon: <Globe size={18} />,
      live: false,
      stageTag: 'STAGE 5',
      onClick: () => {},
    },
    {
      id: 'teams',
      label: 'Team Management',
      desc: 'Lineups, bowling orders & match tactics',
      icon: <Users size={18} />,
      live: false,
      stageTag: 'STAGE 5',
      onClick: () => {},
    },
    {
      id: 'academy',
      label: 'Player Academy',
      desc: 'Customize kits, bats, helmets & player attributes',
      icon: <Shield size={18} />,
      live: false,
      stageTag: 'STAGE 5',
      onClick: () => {},
    },
    {
      id: 'settings',
      label: 'Settings',
      desc: 'Graphics presets, lighting, pitch & audio controls',
      icon: <Settings size={18} />,
      live: true,
      onClick: () => {
        audioEngine.unlock();
        setPaused(true);
      },
    },
  ];

  return (
    <div className="menu-overlay">
      <div className="menu-gradient-left" />

      <div className="menu-panel">
        <div className="menu-header">
          <div className="brand-badge">
            <span className="brand-dot" />
            STAGE 1 • PHYSICS VERTICAL SLICE
          </div>
          <h1 className="menu-title">
            CROWN <span>SERIES</span>
          </h1>
          <p className="menu-tagline">
            240 Hz aerodynamic ball physics • Articulated 3D players • Authentic ICC oval
          </p>
        </div>

        {/* Live Match Conditions Quick Bar */}
        <div className="menu-quick-strip">
          <div className="quick-group">
            <span className="quick-label">CONDITIONS</span>
            <div className="quick-pills">
              {(['sunny', 'overcast', 'evening', 'night'] as WeatherType[]).map((w) => (
                <button
                  key={w}
                  className={`pill-btn ${weather === w ? 'active' : ''}`}
                  onClick={() => setWeather(w)}
                >
                  {w.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
          <div className="quick-group">
            <span className="quick-label">PITCH</span>
            <div className="quick-pills">
              {(['green', 'bouncy', 'dry', 'flat'] as PitchType[]).map((p) => (
                <button
                  key={p}
                  className={`pill-btn ${pitchType === p ? 'active' : ''}`}
                  onClick={() => setPitchType(p)}
                >
                  {p.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Menu Navigation List */}
        <nav className="menu-nav">
          {options.map((opt) => (
            <button
              key={opt.id}
              className={`menu-item ${opt.live ? 'live' : 'locked'}`}
              disabled={!opt.live}
              onClick={opt.onClick}
            >
              <span className="menu-item-icon">{opt.icon}</span>
              <span className="menu-item-text">
                <strong>{opt.label}</strong>
                <small>{opt.desc}</small>
              </span>
              {opt.live ? (
                <ChevronRight size={16} className="menu-item-arrow" />
              ) : (
                <span className="stage-chip">{opt.stageTag}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="menu-footer">
          Albion Lions vs Southern Cross • <kbd>↑↓←→</kbd> Shot Dir • <kbd>Z</kbd> Loft / <kbd>X</kbd> Ground • <kbd>A/D</kbd> Move • <kbd>F</kbd> Field • <kbd>SPACE</kbd> Bowl
        </div>
      </div>
    </div>
  );
}

import { useEffect } from 'react';
import { CricketCanvas } from './game/CricketCanvas';
import { BroadcastHUD } from './ui/BroadcastHUD';
import { CinematicMenu } from './ui/CinematicMenu';
import { PauseSettingsModal } from './ui/PauseSettingsModal';
import { useGameStore } from './store/gameStore';
import type { CameraMode, ShotType } from './types/cricket';

const HOTKEY_SHOT_MAP: Record<string, ShotType> = {
  '0': 'leave',
  '1': 'defensive',
  '2': 'straight_drive',
  '3': 'cover_drive',
  '4': 'on_drive',
  '5': 'back_foot_punch',
  '6': 'cut',
  '7': 'pull',
  '8': 'hook',
  '9': 'sweep',
  e: 'lofted_drive',
  E: 'lofted_drive',
};

const CAMERA_ORDER: CameraMode[] = ['broadcast', 'batsman', 'side', 'bowler', 'orbit'];

export function App() {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const s = useGameStore.getState();

      if (e.key === 'Escape') {
        if (s.screen === 'intro') {
          s.setScreen('menu');
        } else {
          s.setPaused(!s.paused);
        }
        return;
      }

      if (s.screen !== 'match' || s.paused) return;

      if (e.code === 'Space') {
        e.preventDefault();
        if (s.ballPhase === 'in_flight' || s.ballPhase === 'bounced') {
          s.triggerShotInput();
        } else if (s.ballPhase === 'ready' || s.ballPhase === 'dead') {
          s.requestNextDelivery();
        }
        return;
      }

      if (e.key in HOTKEY_SHOT_MAP) {
        const shot = HOTKEY_SHOT_MAP[e.key];
        s.setSelectedShot(shot);
        if (s.ballPhase === 'in_flight' || s.ballPhase === 'bounced') {
          s.triggerShotInput(shot);
        }
        return;
      }

      if (e.key === 'z' || e.key === 'Z') {
        s.setAimOffset(s.aimOffset + 0.25);
        return;
      }
      if (e.key === 'x' || e.key === 'X') {
        s.setAimOffset(s.aimOffset - 0.25);
        return;
      }
      if (e.key === 'r' || e.key === 'R') {
        s.resetBatterGuard();
        return;
      }
      if (e.key === 'c' || e.key === 'C') {
        const idx = CAMERA_ORDER.indexOf(s.cameraMode);
        s.setCameraMode(CAMERA_ORDER[(idx + 1) % CAMERA_ORDER.length]);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="app-root">
      <CricketCanvas />
      <CinematicMenu />
      <BroadcastHUD />
      <PauseSettingsModal />
    </div>
  );
}

export default App;

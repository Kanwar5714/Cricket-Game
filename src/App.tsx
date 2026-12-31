import { useEffect, useRef } from 'react';
import { CricketCanvas } from './game/CricketCanvas';
import { BroadcastHUD } from './ui/BroadcastHUD';
import { CinematicMenu } from './ui/CinematicMenu';
import { FieldPlacementModal } from './ui/FieldPlacementModal';
import { PauseSettingsModal } from './ui/PauseSettingsModal';
import { resolveDirectionalShot } from './engine/batting/battingEngine';
import { useGameStore } from './store/gameStore';
import type { CameraMode, ShotDirection, ShotModifier, ShotType } from './types/cricket';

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

const ARROW_DIR_MAP: Record<string, ShotDirection> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
};

const CAMERA_ORDER: CameraMode[] = ['broadcast', 'batsman', 'side', 'bowler', 'orbit'];

export function App() {
  // Track held Z (lofted) / X (grounded) modifiers so UP+Z, LEFT+X etc. work seamlessly
  const heldModifiersRef = useRef<{ z: boolean; x: boolean }>({ z: false, x: false });

  useEffect(() => {
    const getActiveModifier = (): ShotModifier => {
      if (heldModifiersRef.current.z) return 'lofted';
      if (heldModifiersRef.current.x) return 'grounded';
      return useGameStore.getState().shotModifier;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const s = useGameStore.getState();

      if (e.key === 'Escape') {
        if (s.screen === 'intro') {
          s.setScreen('menu');
        } else if (s.showFieldMap) {
          s.toggleFieldMap();
        } else {
          s.setPaused(!s.paused);
        }
        return;
      }

      if (s.screen !== 'match' || s.paused) return;

      // Toggle interactive Field Placement Map (F)
      if (e.key === 'f' || e.key === 'F') {
        s.toggleFieldMap();
        return;
      }

      if (s.showFieldMap) return;

      // Shot modifiers: Z = Lofted, X = Grounded (modifies directional shot!)
      if (e.key === 'z' || e.key === 'Z') {
        heldModifiersRef.current.z = true;
        heldModifiersRef.current.x = false;
        const nextMod: ShotModifier = 'lofted';
        s.setShotModifier(nextMod);
        const resolved = resolveDirectionalShot(s.shotDirection, nextMod, s.cameraMode);
        s.setSelectedShot(resolved.shotType);
        return;
      }
      if (e.key === 'x' || e.key === 'X') {
        heldModifiersRef.current.x = true;
        heldModifiersRef.current.z = false;
        const nextMod: ShotModifier = 'grounded';
        s.setShotModifier(nextMod);
        const resolved = resolveDirectionalShot(s.shotDirection, nextMod, s.cameraMode);
        s.setSelectedShot(resolved.shotType);
        return;
      }

      // Directional Batting Controls (Arrow Keys: UP / DOWN / LEFT / RIGHT)
      if (e.key in ARROW_DIR_MAP) {
        e.preventDefault();
        const dir = ARROW_DIR_MAP[e.key];
        const mod = getActiveModifier();
        const resolved = resolveDirectionalShot(dir, mod, s.cameraMode);
        s.setShotDirection(dir);
        s.setShotModifier(mod);
        s.setSelectedShot(resolved.shotType);
        if (s.ballPhase === 'in_flight' || s.ballPhase === 'bounced') {
          s.triggerShotInput(resolved.shotType, dir, mod);
        }
        return;
      }

      // Space: Bowl next delivery or swing active directional shot + modifier
      if (e.code === 'Space') {
        e.preventDefault();
        if (s.ballPhase === 'in_flight' || s.ballPhase === 'bounced') {
          const mod = getActiveModifier();
          const resolved = resolveDirectionalShot(s.shotDirection, mod, s.cameraMode);
          s.triggerShotInput(resolved.shotType, s.shotDirection, mod);
        } else if (s.ballPhase === 'ready' || s.ballPhase === 'dead') {
          s.requestNextDelivery();
        }
        return;
      }

      // Classic numbered shot hotkeys preserved
      if (e.key in HOTKEY_SHOT_MAP) {
        const shot = HOTKEY_SHOT_MAP[e.key];
        const mod = getActiveModifier();
        s.setSelectedShot(shot);
        if (s.ballPhase === 'in_flight' || s.ballPhase === 'bounced') {
          s.triggerShotInput(shot, s.shotDirection, mod);
        }
        return;
      }

      if (e.key === 'r' || e.key === 'R') {
        s.resetBatterGuard();
        return;
      }

      if (e.key === 'b' || e.key === 'B') {
        // Quick toggle balanced modifier
        heldModifiersRef.current.z = false;
        heldModifiersRef.current.x = false;
        s.setShotModifier('balanced');
        return;
      }

      if (e.key === 'c' || e.key === 'C') {
        const idx = CAMERA_ORDER.indexOf(s.cameraMode);
        s.setCameraMode(CAMERA_ORDER[(idx + 1) % CAMERA_ORDER.length]);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'z' || e.key === 'Z') {
        heldModifiersRef.current.z = false;
      }
      if (e.key === 'x' || e.key === 'X') {
        heldModifiersRef.current.x = false;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  return (
    <div className="app-root">
      <CricketCanvas />
      <CinematicMenu />
      <BroadcastHUD />
      <FieldPlacementModal />
      <PauseSettingsModal />
    </div>
  );
}

export default App;

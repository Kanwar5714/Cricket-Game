import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { BallSimulationState, CameraMode, GameScreen } from '../../types/cricket';

interface CameraDirectorProps {
  screen: GameScreen;
  cameraMode: CameraMode;
  ballRef: React.MutableRefObject<BallSimulationState>;
  introProgressRef: React.MutableRefObject<number>; // 0..1 cinematic flyover
}

const TARGET_POS = new THREE.Vector3();
const TARGET_LOOK = new THREE.Vector3();
const CUR_LOOK = new THREE.Vector3(0, 1, 6);

/**
 * Dynamic Broadcast & Cinematic Camera Director.
 * Drives:
 *   - Opening flyover sequence (high stadium sweep -> floodlights -> pitch reveal)
 *   - Living menu hero camera hovering smoothly behind the pitch
 *   - Broadcast camera (iconic behind-bowler TV angle)
 *   - Batsman close-up / behind-the-stumps view
 *   - Side-on batting mechanics camera
 *   - Dynamic ball-follow camera after contact (zooms out to chase sixes & fours!)
 */
export function CameraDirector({
  screen,
  cameraMode,
  ballRef,
  introProgressRef,
}: CameraDirectorProps) {
  const { camera } = useThree();
  const initializedRef = useRef(false);

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = clock.elapsedTime;
    const b = ballRef.current;

    if (screen === 'intro') {
      // Smooth 6-second aerial flyover plunging toward the floodlit pitch
      const p = Math.min(1, introProgressRef.current);
      const ease = 1 - Math.pow(1 - p, 2.2);
      const angle = -0.95 + ease * 0.95;
      const radius = 92 - ease * 64;
      const height = 46 - ease * 40.5;
      TARGET_POS.set(Math.sin(angle) * radius, height, -Math.cos(angle) * radius);
      TARGET_LOOK.set(0, 1.4, ease * 6.5);
    } else if (screen === 'menu') {
      // Slow regal sweeping orbit around the live stadium & pitch
      const angle = Math.sin(t * 0.14) * 0.42;
      const radius = 29;
      TARGET_POS.set(Math.sin(angle) * radius, 6.2 + Math.sin(t * 0.25) * 0.8, -Math.cos(angle) * radius);
      TARGET_LOOK.set(0, 1.2, 6.0);
    } else if (b.phase === 'hit' && b.wasHit) {
      // Dramatic dynamic ball-follow broadcast chase camera!
      const bx = b.position.x;
      const by = b.position.y;
      const bz = b.position.z;
      const dist = Math.hypot(bx, bz);
      if (b.outcome === 'six' || by > 5.5 || dist > 22) {
        TARGET_POS.set(bx * 0.36 + 10, Math.max(7.5, by * 0.65 + 4.8), bz * 0.32 - 22);
        TARGET_LOOK.set(bx * 0.85, Math.max(1.2, by * 0.72), bz * 0.85);
      } else {
        TARGET_POS.set(0.4, 3.8, -17.5);
        TARGET_LOOK.set(bx * 0.7, Math.max(0.8, by * 0.5), Math.max(-10, bz * 0.85));
      }
    } else if (b.phase === 'dead' && b.hitStumps) {
      // Dramatic stump-shatter close-up!
      TARGET_POS.set(3.2, 1.85, 6.2);
      TARGET_LOOK.set(0, 0.55, 10.06);
    } else {
      switch (cameraMode) {
        case 'batsman':
          // Over-the-keeper / batsman perspective for crisp shot timing & nets practice
          TARGET_POS.set(0.55, 2.35, 15.2);
          TARGET_LOOK.set(0.05, 0.95, 1.0);
          break;
        case 'side':
          // Pure side-on coaching/replay angle (shows bounce height & footwork!)
          TARGET_POS.set(16.5, 2.4, 6.5);
          TARGET_LOOK.set(0, 1.0, 6.5);
          break;
        case 'bowler':
          TARGET_POS.set(-0.85, 2.35, -14.8);
          TARGET_LOOK.set(0.15, 0.85, 8.8);
          break;
        case 'follow':
          TARGET_POS.set(b.position.x * 0.25 + 1.2, 3.4, Math.min(-6, b.position.z - 14));
          TARGET_LOOK.set(b.position.x * 0.5, Math.max(0.8, b.position.y), b.position.z);
          break;
        case 'orbit': {
          const ang = t * 0.3;
          TARGET_POS.set(Math.sin(ang) * 26, 8.5, Math.cos(ang) * 26);
          TARGET_LOOK.set(0, 1.0, 4.0);
          break;
        }
        case 'broadcast':
        default:
          // Iconic Ashes TV Broadcast camera elevated behind bowler's mark & umpire
          TARGET_POS.set(-0.85, 5.25, -24.5);
          TARGET_LOOK.set(0.05, 0.95, 8.2);
          break;
      }
    }

    if (!initializedRef.current) {
      camera.position.copy(TARGET_POS);
      CUR_LOOK.copy(TARGET_LOOK);
      camera.lookAt(CUR_LOOK);
      initializedRef.current = true;
      return;
    }

    const posLerp = screen === 'intro' ? 4.5 * dt : 5.2 * dt;
    camera.position.lerp(TARGET_POS, Math.min(1, posLerp));
    CUR_LOOK.lerp(TARGET_LOOK, Math.min(1, 6.0 * dt));
    camera.lookAt(CUR_LOOK);
  });

  return null;
}

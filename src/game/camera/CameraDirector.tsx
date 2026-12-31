import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { BallSimulationState, CameraMode, GameScreen } from '../../types/cricket';

interface CameraDirectorProps {
  screen: GameScreen;
  cameraMode: CameraMode;
  ballRef: React.MutableRefObject<BallSimulationState>;
  introProgressRef: React.MutableRefObject<number>;
}

const TARGET_POS = new THREE.Vector3();
const TARGET_LOOK = new THREE.Vector3();
const CUR_LOOK = new THREE.Vector3(0, 1, 6);

/**
 * Dynamic Distance- & Height-Aware Broadcast Camera Director:
 *   - Smoothly chases struck balls with zero sudden jumps
 *   - Wider high-arc framing for Lofted (Z) sixes & deep aerial shots
 *   - Lower turf-hugging broadcast tracking for Grounded (X) gap drives
 *   - Dramatic close hero framing for wickets (`bowled`) & catches (`caught`)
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
      const p = Math.min(1, introProgressRef.current);
      const ease = 1 - Math.pow(1 - p, 2.2);
      const angle = -0.95 + ease * 0.95;
      const radius = 92 - ease * 64;
      const height = 46 - ease * 40.5;
      TARGET_POS.set(Math.sin(angle) * radius, height, -Math.cos(angle) * radius);
      TARGET_LOOK.set(0, 1.4, ease * 6.5);
    } else if (screen === 'menu') {
      const angle = Math.sin(t * 0.14) * 0.42;
      const radius = 29;
      TARGET_POS.set(Math.sin(angle) * radius, 6.2 + Math.sin(t * 0.25) * 0.8, -Math.cos(angle) * radius);
      TARGET_LOOK.set(0, 1.2, 6.0);
    } else if (b.phase === 'hit' && b.wasHit) {
      const bx = b.position.x;
      const by = b.position.y;
      const bz = b.position.z;
      const dist = Math.hypot(bx, bz);
      const isLofted = b.shotModifier === 'lofted' || by > 4.2;

      if (isLofted) {
        // Wider cinematic parabola framing keeping ball, arc & deep fielder clearly visible
        const zoomOut = Math.min(18, dist * 0.24 + by * 0.35);
        TARGET_POS.set(
          bx * 0.34 + (bx >= 0 ? 10 : -10),
          Math.max(8.5, by * 0.62 + 5.8),
          bz * 0.28 - 22 - zoomOut * 0.45,
        );
        TARGET_LOOK.set(bx * 0.88, Math.max(1.2, by * 0.72), bz * 0.88);
      } else {
        // Lower broadcast tracking angle hugging grounded carpet drives through gaps
        TARGET_POS.set(
          bx * 0.28 - 0.6,
          Math.max(3.6, 3.2 + dist * 0.045),
          -20.5 + Math.min(6, dist * 0.1),
        );
        TARGET_LOOK.set(bx * 0.78, Math.max(0.45, by * 0.45), Math.max(-68, bz * 0.92));
      }
    } else if (b.phase === 'dead' && b.hitStumps) {
      // Dramatic stump-shatter close-up!
      TARGET_POS.set(3.4, 1.85, 6.1);
      TARGET_LOOK.set(0, 0.55, 10.06);
    } else if (b.phase === 'dead' && b.outcome === 'caught') {
      // Hero slow-hold angle on the catcher!
      TARGET_POS.set(b.position.x * 0.72 + 4.8, 3.2, b.position.z * 0.72 + 5.2);
      TARGET_LOOK.set(b.position.x, 1.35, b.position.z);
    } else if (b.phase === 'dead' && b.outcome === 'six' && b.deadTimer < 2.4) {
      // Wide cinematic celebration pan for a monster SIX!
      TARGET_POS.set(b.position.x * 0.42 + 12, 11.5, b.position.z * 0.32 - 18);
      TARGET_LOOK.set(b.position.x * 0.85, 2.0, b.position.z * 0.85);
    } else {
      switch (cameraMode) {
        case 'batsman':
          TARGET_POS.set(0.55, 2.35, 15.2);
          TARGET_LOOK.set(0.05, 0.95, 1.0);
          break;
        case 'side':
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

    const posLerp = screen === 'intro' ? 4.5 * dt : b.phase === 'hit' ? 3.8 * dt : 5.0 * dt;
    const lookLerp = b.phase === 'hit' ? 6.8 * dt : 5.8 * dt;
    camera.position.lerp(TARGET_POS, Math.min(1, posLerp));
    CUR_LOOK.lerp(TARGET_LOOK, Math.min(1, lookLerp));
    camera.lookAt(CUR_LOOK);
  });

  return null;
}

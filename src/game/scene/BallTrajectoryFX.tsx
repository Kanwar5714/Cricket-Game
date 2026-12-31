import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { ShotTelemetrySnapshot } from '../../engine/physics/trajectoryTelemetry';
import type { BallSimulationState, FielderRuntimeState, Vec3 } from '../../types/cricket';

interface BallTrajectoryFXProps {
  ballRef: React.MutableRefObject<BallSimulationState>;
  fieldersRef: React.MutableRefObject<FielderRuntimeState[]>;
  telemetryRef: React.MutableRefObject<ShotTelemetrySnapshot>;
  contactBurstRef: React.MutableRefObject<{ pos: Vec3; age: number; active: boolean }>;
  impactBurstRef: React.MutableRefObject<{ pos: Vec3; age: number; active: boolean }>;
}

const MAX_ACTUAL_PTS = 96;
const MAX_PRED_PTS = 80;
const PARTICLE_COUNT = 24;

/**
 * AAA Real-Time 3D Ball Trajectory Visualization & Impact Effects:
 *   - Glowing actual-path trajectory ribbon (gold for LOFTED Z, emerald for GROUNDED X)
 *   - Dashed physics-predicted future arc recalculated dynamically on bounce/deflection
 *   - Pulsing projected landing target marker + fielding interception highlight ring
 *   - Expanding ground impact ripple ring
 *   - Pooled bat-contact sparks & turf dust/grass landing particle bursts
 */
export function BallTrajectoryFX({
  ballRef,
  fieldersRef,
  telemetryRef,
  contactBurstRef,
  impactBurstRef,
}: BallTrajectoryFXProps) {
  const actualLineObj = useMemo(() => {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_ACTUAL_PTS * 3), 3));
    geom.setDrawRange(0, 0);
    const mat = new THREE.LineBasicMaterial({
      color: '#facc15',
      transparent: true,
      opacity: 0.92,
      linewidth: 2,
    });
    return new THREE.Line(geom, mat);
  }, []);

  const predLineObj = useMemo(() => {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_PRED_PTS * 3), 3));
    geom.setDrawRange(0, 0);
    const mat = new THREE.LineDashedMaterial({
      color: '#fde68a',
      dashSize: 0.9,
      gapSize: 0.55,
      transparent: true,
      opacity: 0.68,
    });
    return new THREE.Line(geom, mat);
  }, []);

  const landingMarkerRef = useRef<THREE.Group>(null);
  const interceptRingRef = useRef<THREE.Mesh>(null);
  const rippleMeshRef = useRef<THREE.Mesh>(null);
  const sparkInstancedRef = useRef<THREE.InstancedMesh>(null);
  const dustInstancedRef = useRef<THREE.InstancedMesh>(null);

  const sparkSeeds = useMemo(
    () =>
      Array.from({ length: PARTICLE_COUNT }, () => ({
        vx: (Math.random() - 0.5) * 6.5,
        vy: 1.5 + Math.random() * 5.0,
        vz: (Math.random() - 0.5) * 6.5,
      })),
    [],
  );

  const dustSeeds = useMemo(
    () =>
      Array.from({ length: PARTICLE_COUNT }, () => ({
        vx: (Math.random() - 0.5) * 4.2,
        vy: 0.8 + Math.random() * 2.8,
        vz: (Math.random() - 0.5) * 4.2,
      })),
    [],
  );

  const tempObj = useMemo(() => new THREE.Object3D(), []);

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const b = ballRef.current;
    const tele = telemetryRef.current;
    const visible = b.wasHit && tele.state !== 'idle';

    // Color theme strictly matches shot modifier (Z=Lofted gold/amber, X=Grounded emerald/cyan)
    const accentHex =
      b.shotModifier === 'lofted'
        ? '#f59e0b'
        : b.shotModifier === 'grounded'
          ? '#10b981'
          : '#38bdf8';
    const softHex =
      b.shotModifier === 'lofted'
        ? '#fef08a'
        : b.shotModifier === 'grounded'
          ? '#6ee7b7'
          : '#bae6fd';

    // 1. Actual ball trajectory path
    const aAttr = actualLineObj.geometry.getAttribute('position') as THREE.BufferAttribute;
    const aArr = aAttr.array as Float32Array;
    const aCount = visible ? Math.min(b.trail.length, MAX_ACTUAL_PTS) : 0;
    for (let i = 0; i < aCount; i++) {
      aArr[i * 3] = b.trail[i].x;
      aArr[i * 3 + 1] = Math.max(0.06, b.trail[i].y);
      aArr[i * 3 + 2] = b.trail[i].z;
    }
    aAttr.needsUpdate = true;
    actualLineObj.geometry.setDrawRange(0, aCount);
    actualLineObj.visible = aCount >= 2;
    const aMat = actualLineObj.material as THREE.LineBasicMaterial;
    aMat.color.set(accentHex);
    aMat.opacity = tele.state === 'completed' ? Math.max(0, 0.85 - b.deadTimer * 0.38) : 0.94;

    // 2. Live physics-predicted future trajectory path
    const pAttr = predLineObj.geometry.getAttribute('position') as THREE.BufferAttribute;
    const pArr = pAttr.array as Float32Array;
    const showPred =
      visible &&
      (tele.state === 'contact' || tele.state === 'travelling' || tele.state === 'approaching') &&
      tele.predictedPath.length >= 2;
    const pCount = showPred ? Math.min(tele.predictedPath.length, MAX_PRED_PTS) : 0;
    for (let i = 0; i < pCount; i++) {
      pArr[i * 3] = tele.predictedPath[i].x;
      pArr[i * 3 + 1] = Math.max(0.07, tele.predictedPath[i].y);
      pArr[i * 3 + 2] = tele.predictedPath[i].z;
    }
    pAttr.needsUpdate = true;
    predLineObj.geometry.setDrawRange(0, pCount);
    predLineObj.visible = pCount >= 2;
    if (pCount >= 2) {
      predLineObj.computeLineDistances();
    }
    (predLineObj.material as THREE.LineDashedMaterial).color.set(softHex);

    // 3. Pulsing projected landing marker ring
    if (landingMarkerRef.current) {
      const lp = tele.projectedLanding;
      const showLanding = visible && lp !== null && tele.state !== 'completed';
      landingMarkerRef.current.visible = showLanding;
      if (showLanding && lp) {
        landingMarkerRef.current.position.set(lp.x, 0.04, lp.z);
        const pulse = 1 + Math.sin(clock.elapsedTime * 9) * 0.16;
        landingMarkerRef.current.scale.set(pulse, 1, pulse);
        const markerColor =
          tele.projectedResult === 'POSSIBLE SIX'
            ? '#facc15'
            : tele.projectedResult === 'CATCH CHANCE'
              ? '#ef4444'
              : accentHex;
        landingMarkerRef.current.children.forEach((child) => {
          const m = (child as THREE.Mesh).material as THREE.MeshBasicMaterial;
          if (m && 'color' in m) m.color.set(markerColor);
        });
      }
    }

    // 4. Fielding interception ring highlighting primary chaser closing in!
    if (interceptRingRef.current) {
      const primary = fieldersRef.current.find((f) => f.isPrimary);
      const showInt = Boolean(visible && primary && tele.state !== 'completed');
      interceptRingRef.current.visible = showInt;
      if (showInt && primary) {
        interceptRingRef.current.position.set(primary.position.x, 0.035, primary.position.z);
        const p = 1 + Math.sin(clock.elapsedTime * 12) * 0.1;
        interceptRingRef.current.scale.set(p, p, 1);
      }
    }

    // 5. Bat-contact spark burst (pooled InstancedMesh, zero GC!)
    const cb = contactBurstRef.current;
    if (sparkInstancedRef.current) {
      if (cb.active) {
        cb.age += dt;
        const fade = Math.max(0, 1 - cb.age / 0.48);
        sparkInstancedRef.current.visible = fade > 0.02;
        if (fade > 0.02) {
          for (let i = 0; i < PARTICLE_COUNT; i++) {
            const s = sparkSeeds[i];
            tempObj.position.set(
              cb.pos.x + s.vx * cb.age,
              cb.pos.y + s.vy * cb.age - 4.9 * cb.age * cb.age,
              cb.pos.z + s.vz * cb.age,
            );
            tempObj.scale.setScalar(fade * 0.085);
            tempObj.updateMatrix();
            sparkInstancedRef.current.setMatrixAt(i, tempObj.matrix);
          }
          sparkInstancedRef.current.instanceMatrix.needsUpdate = true;
        } else {
          cb.active = false;
        }
      } else {
        sparkInstancedRef.current.visible = false;
      }
    }

    // 6. Ground landing dust/grass burst + expanding ripple
    const ib = impactBurstRef.current;
    if (dustInstancedRef.current && rippleMeshRef.current) {
      if (ib.active) {
        ib.age += dt;
        const fade = Math.max(0, 1 - ib.age / 0.72);
        dustInstancedRef.current.visible = fade > 0.02;
        rippleMeshRef.current.visible = fade > 0.02;
        if (fade > 0.02) {
          rippleMeshRef.current.position.set(ib.pos.x, 0.03, ib.pos.z);
          rippleMeshRef.current.scale.setScalar(1 + ib.age * 7.5);
          (rippleMeshRef.current.material as THREE.MeshBasicMaterial).opacity = fade * 0.65;

          for (let i = 0; i < PARTICLE_COUNT; i++) {
            const s = dustSeeds[i];
            tempObj.position.set(
              ib.pos.x + s.vx * ib.age,
              Math.max(0.04, ib.pos.y + s.vy * ib.age - 4.5 * ib.age * ib.age),
              ib.pos.z + s.vz * ib.age,
            );
            tempObj.scale.setScalar(fade * 0.14);
            tempObj.updateMatrix();
            dustInstancedRef.current.setMatrixAt(i, tempObj.matrix);
          }
          dustInstancedRef.current.instanceMatrix.needsUpdate = true;
        } else {
          ib.active = false;
        }
      } else {
        dustInstancedRef.current.visible = false;
        rippleMeshRef.current.visible = false;
      }
    }
  });

  return (
    <group>
      <primitive object={actualLineObj} />
      <primitive object={predLineObj} />

      {/* Projected landing target ring */}
      <group ref={landingMarkerRef} visible={false}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.85, 1.15, 36]} />
          <meshBasicMaterial color="#facc15" transparent opacity={0.9} depthWrite={false} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.6, 1.78, 36]} />
          <meshBasicMaterial color="#facc15" transparent opacity={0.45} depthWrite={false} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.28, 24]} />
          <meshBasicMaterial color="#facc15" transparent opacity={0.75} depthWrite={false} />
        </mesh>
      </group>

      {/* Primary fielder interception ring */}
      <mesh ref={interceptRingRef} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.72, 0.92, 24]} />
        <meshBasicMaterial color="#38bdf8" transparent opacity={0.78} depthWrite={false} />
      </mesh>

      {/* Expanding ground impact ripple */}
      <mesh ref={rippleMeshRef} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.4, 0.65, 32]} />
        <meshBasicMaterial color="#e2e8f0" transparent opacity={0.5} depthWrite={false} />
      </mesh>

      {/* Bat-contact willow spark burst */}
      <instancedMesh ref={sparkInstancedRef} args={[undefined, undefined, PARTICLE_COUNT]} visible={false}>
        <sphereGeometry args={[1, 6, 6]} />
        <meshBasicMaterial color="#fde047" transparent opacity={0.95} />
      </instancedMesh>

      {/* Ground impact grass / dust particle burst */}
      <instancedMesh ref={dustInstancedRef} args={[undefined, undefined, PARTICLE_COUNT]} visible={false}>
        <sphereGeometry args={[1, 6, 6]} />
        <meshBasicMaterial color="#cbb892" transparent opacity={0.7} />
      </instancedMesh>
    </group>
  );
}

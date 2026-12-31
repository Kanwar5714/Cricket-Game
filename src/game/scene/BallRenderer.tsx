import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BALL_SPEC } from '../../data/constants';
import type { BallSimulationState, DeliverySpec } from '../../types/cricket';
import { createBallLeatherTexture } from '../textures/proceduralTextures';

interface BallRendererProps {
  ballRef: React.MutableRefObject<BallSimulationState>;
  deliveryRef: React.MutableRefObject<DeliverySpec | null>;
  showMarker: boolean;
  isWhiteBall?: boolean;
}

const MAX_TRAIL_POINTS = 90;

/**
 * Renders the stitched leather cricket ball, dynamic speed trail ribbon,
 * soft contact ground shadow, and real aerodynamic pitch landing marker.
 */
export function BallRenderer({
  ballRef,
  deliveryRef,
  showMarker,
  isWhiteBall = false,
}: BallRendererProps) {
  const ballMeshRef = useRef<THREE.Mesh>(null);
  const shadowMeshRef = useRef<THREE.Mesh>(null);
  const markerGroupRef = useRef<THREE.Group>(null);
  const trailLineRef = useRef<THREE.Line>(null);

  const leatherTex = useMemo(() => createBallLeatherTexture(isWhiteBall), [isWhiteBall]);

  const trailGeometry = useMemo(() => {
    const geom = new THREE.BufferGeometry();
    const positions = new Float32Array(MAX_TRAIL_POINTS * 3);
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setDrawRange(0, 0);
    return geom;
  }, []);

  const trailLineObj = useMemo(() => {
    const mat = new THREE.LineBasicMaterial({
      color: isWhiteBall ? '#fff6cc' : '#ff5544',
      transparent: true,
      opacity: 0.72,
    });
    return new THREE.Line(trailGeometry, mat);
  }, [trailGeometry, isWhiteBall]);

  useFrame(({ clock }) => {
    const b = ballRef.current;

    // 1. Sync cricket ball position & spin orientation
    if (ballMeshRef.current) {
      ballMeshRef.current.position.set(b.position.x, b.position.y, b.position.z);
      ballMeshRef.current.rotation.set(b.orientation.x, b.orientation.y, b.orientation.z);
    }

    // 2. Ground contact shadow directly below ball (critical depth perception!)
    if (shadowMeshRef.current) {
      shadowMeshRef.current.position.set(b.position.x, 0.015, b.position.z);
      const height = Math.max(0, b.position.y - BALL_SPEC.RADIUS);
      const scale = Math.max(0.45, 1.15 - height * 0.08);
      shadowMeshRef.current.scale.set(scale, scale, 1);
      const mat = shadowMeshRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0.08, 0.42 - height * 0.045);
    }

    // 3. Real aerodynamic pitch landing marker (color-coded by delivery length)
    if (markerGroupRef.current) {
      const pred = b.landingPrediction;
      const visible =
        showMarker &&
        pred !== null &&
        (b.phase === 'runup' || b.phase === 'in_flight') &&
        !b.wasHit;
      markerGroupRef.current.visible = visible;
      if (visible && pred) {
        markerGroupRef.current.position.set(pred.x, 0.022, pred.z);
        const pulse = 1 + Math.sin(clock.elapsedTime * 11) * 0.14;
        markerGroupRef.current.scale.set(pulse, 1, pulse);
        const ringColor =
          pred.z >= 7.0
            ? '#ef4444' // yorker (red)
            : pred.z >= 4.9
              ? '#f97316' // full (orange)
              : pred.z >= 2.0
                ? '#22c55e' // good length (green)
                : '#38bdf8'; // short / bouncer (cyan)
        markerGroupRef.current.children.forEach((child) => {
          const mesh = child as THREE.Mesh;
          const m = mesh.material as THREE.MeshBasicMaterial;
          if (m && 'color' in m) {
            m.color.set(ringColor);
          }
        });
        // Update line opacity for fast vs spin
        const d = deliveryRef.current;
        if (d) {
          const lineMat = trailLineObj.material as THREE.LineBasicMaterial;
          lineMat.color.set(b.wasHit ? '#facc15' : d.archetype === 'spin' ? '#38bdf8' : '#ff4d4d');
        }
      }
    }

    // 4. Update trail buffer
    const pts = b.trail;
    const posAttr = trailGeometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const showTrail = b.phase === 'in_flight' || b.phase === 'bounced' || b.phase === 'hit' || b.phase === 'dead';
    const count = showTrail ? Math.min(pts.length, MAX_TRAIL_POINTS) : 0;

    for (let i = 0; i < count; i++) {
      arr[i * 3] = pts[i].x;
      arr[i * 3 + 1] = pts[i].y;
      arr[i * 3 + 2] = pts[i].z;
    }
    posAttr.needsUpdate = true;
    trailGeometry.setDrawRange(0, count);
    if (trailLineRef.current) {
      trailLineRef.current.visible = count >= 2;
    }
  });

  return (
    <group>
      {/* Stitched leather ball (slightly scaled visually for TV readability at 18m broadcast distance) */}
      <mesh ref={ballMeshRef} castShadow>
        <sphereGeometry args={[BALL_SPEC.RADIUS * 1.42, 20, 16]} />
        <meshStandardMaterial
          map={leatherTex}
          roughness={isWhiteBall ? 0.34 : 0.28}
          metalness={0.08}
        />
      </mesh>

      {/* Soft ground shadow blob for crisp height reading */}
      <mesh ref={shadowMeshRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]}>
        <circleGeometry args={[0.14, 16]} />
        <meshBasicMaterial color="#000000" transparent opacity={0.35} depthWrite={false} />
      </mesh>

      {/* Pitch landing marker */}
      <group ref={markerGroupRef} visible={false}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.22, 0.31, 32]} />
          <meshBasicMaterial color="#22c55e" transparent opacity={0.92} depthWrite={false} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.09, 24]} />
          <meshBasicMaterial color="#22c55e" transparent opacity={0.55} depthWrite={false} />
        </mesh>
      </group>

      {/* Ball motion trail */}
      <primitive ref={trailLineRef} object={trailLineObj} />
    </group>
  );
}

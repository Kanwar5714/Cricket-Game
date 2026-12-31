import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { STUMP_SPEC } from '../../data/constants';
import type { StumpRigidState } from '../../types/cricket';

interface WicketsProps {
  stumpsRef: React.MutableRefObject<StumpRigidState[]>;
}

/**
 * Renders 3 authentic English ash stumps + 2 bails, driven directly every frame
 * from our rigid-body physics state ref so BOWLED collisions scatter timber realistically.
 */
export function Wickets({ stumpsRef }: WicketsProps) {
  const meshRefs = useRef<(THREE.Mesh | null)[]>([]);

  useFrame(() => {
    const stumps = stumpsRef.current;
    for (let i = 0; i < stumps.length; i++) {
      const m = meshRefs.current[i];
      const s = stumps[i];
      if (!m || !s) continue;
      m.position.set(s.position.x, s.position.y, s.position.z);
      m.rotation.set(s.rotation.x, s.rotation.y, s.rotation.z);
    }
  });

  return (
    <group>
      {stumpsRef.current.map((s, idx) => (
        <mesh
          key={s.id}
          ref={(el) => {
            meshRefs.current[idx] = el;
          }}
          position={[s.basePosition.x, s.basePosition.y, s.basePosition.z]}
          rotation={[0, 0, s.isBail ? Math.PI / 2 : 0]}
          castShadow
          receiveShadow
        >
          {s.isBail ? (
            <cylinderGeometry args={[STUMP_SPEC.BAIL_RADIUS, STUMP_SPEC.BAIL_RADIUS, STUMP_SPEC.BAIL_LENGTH, 10]} />
          ) : (
            <cylinderGeometry args={[STUMP_SPEC.RADIUS * 0.96, STUMP_SPEC.RADIUS, STUMP_SPEC.HEIGHT, 12]} />
          )}
          <meshStandardMaterial
            color={s.isBail ? '#e6c57a' : '#edd29c'}
            roughness={0.44}
            metalness={0.04}
          />
        </mesh>
      ))}
    </group>
  );
}

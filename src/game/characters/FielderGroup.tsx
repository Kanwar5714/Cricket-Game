import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { TEAMS } from '../../data/teams';
import type { FielderRuntimeState } from '../../types/cricket';
import { getFielderPose } from './animations';
import { CricketerModel } from './CricketerModel';

interface FielderGroupProps {
  fieldersRef: React.MutableRefObject<FielderRuntimeState[]>;
  castShadow?: boolean;
}

/**
 * Renders a single articulated fielder synced directly to its runtime AI state ref
 * so 9 fielders sprint, dive, slide, catch, and throw smoothly at 60+ fps.
 */
function FielderInstance({
  fieldersRef,
  index,
  castShadow,
}: {
  fieldersRef: React.MutableRefObject<FielderRuntimeState[]>;
  index: number;
  castShadow: boolean;
}) {
  const posProxyRef = useRef<{ x: number; y: number; z: number }>({ x: 0, y: 0, z: 0 });
  const init = fieldersRef.current[index];

  useFrame(() => {
    const f = fieldersRef.current[index];
    if (!f) return;
    posProxyRef.current.x = f.position.x;
    posProxyRef.current.y = f.position.y;
    posProxyRef.current.z = f.position.z;
  });

  if (!init) return null;

  return (
    <CricketerModel
      role="bowler"
      jerseyColor={TEAMS.southern.secondaryColor}
      trouserColor={TEAMS.southern.secondaryColor}
      accentColor={TEAMS.southern.primaryColor}
      helmetColor={TEAMS.southern.capColor}
      skinTone={init.skinTone}
      hairColor={init.hairColor}
      hasCap
      worldPos={posProxyRef}
      castShadow={castShadow}
      poseGetter={(clock) => {
        const f = fieldersRef.current[index];
        if (!f) return getFielderPose('ready', 0, 0, clock, index);
        const spd = Math.hypot(f.velocity.x, f.velocity.z);
        return getFielderPose(f.action, f.yaw, spd, clock, index * 0.9);
      }}
    />
  );
}

export function FielderGroup({ fieldersRef, castShadow = true }: FielderGroupProps) {
  return (
    <group>
      {fieldersRef.current.map((f, idx) => (
        <FielderInstance
          key={f.id}
          fieldersRef={fieldersRef}
          index={idx}
          castShadow={castShadow}
        />
      ))}
    </group>
  );
}

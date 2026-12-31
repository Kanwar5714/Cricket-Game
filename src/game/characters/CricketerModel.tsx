import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { CricketerPose } from './animations';

export interface CricketerModelProps {
  role: 'batter' | 'bowler' | 'keeper' | 'umpire';
  jerseyColor: string;
  trouserColor: string;
  accentColor: string;
  helmetColor?: string;
  skinTone?: string;
  hairColor?: string;
  hasPads?: boolean;
  hasHelmet?: boolean;
  hasBat?: boolean;
  hasGloves?: boolean;
  hasCap?: boolean;
  poseGetter: (clock: number) => CricketerPose;
  worldPos?: { x: number; y: number; z: number } | React.MutableRefObject<{ x: number; y: number; z: number }>;
  scale?: number;
  castShadow?: boolean;
}

/**
 * Articulated hierarchical 3D cricketer with realistic proportions (~1.82m tall):
 *   - Pelvis -> Spine -> Chest -> Collar -> Neck -> Head -> Helmet + Face Grille / Cap
 *   - Shoulders -> Upper Arms -> Elbows -> Forearms -> Batting/Keeper Gloves -> Bat
 *   - Hips -> Thighs -> Knees -> Shins -> Protective Pads with Knee Rolls -> Cricket Shoes
 */
export function CricketerModel({
  role,
  jerseyColor,
  trouserColor,
  accentColor,
  helmetColor = '#132440',
  skinTone = '#dfa983',
  hairColor = '#2a1d14',
  hasPads = false,
  hasHelmet = false,
  hasBat = false,
  hasGloves = false,
  hasCap = false,
  poseGetter,
  worldPos,
  scale = 1,
  castShadow = true,
}: CricketerModelProps) {
  const rootRef = useRef<THREE.Group>(null);
  const pelvisRef = useRef<THREE.Group>(null);
  const spineRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const leftShoulderRef = useRef<THREE.Group>(null);
  const leftElbowRef = useRef<THREE.Group>(null);
  const rightShoulderRef = useRef<THREE.Group>(null);
  const rightElbowRef = useRef<THREE.Group>(null);
  const batPivotRef = useRef<THREE.Group>(null);
  const leftHipRef = useRef<THREE.Group>(null);
  const leftKneeRef = useRef<THREE.Group>(null);
  const rightHipRef = useRef<THREE.Group>(null);
  const rightKneeRef = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    const pose = poseGetter(clock.elapsedTime);
    if (rootRef.current) {
      let wx = 0;
      let wy = 0;
      let wz = 0;
      if (worldPos) {
        if ('current' in worldPos) {
          wx = worldPos.current.x;
          wy = worldPos.current.y;
          wz = worldPos.current.z;
        } else {
          wx = worldPos.x;
          wy = worldPos.y;
          wz = worldPos.z;
        }
      }
      rootRef.current.position.set(
        wx + pose.rootOffset.x,
        wy + pose.rootOffset.y,
        wz + pose.rootOffset.z,
      );
      rootRef.current.rotation.y = pose.rootYaw;
    }

    pelvisRef.current?.rotation.set(pose.pelvisTilt.x, pose.pelvisTilt.y, pose.pelvisTilt.z);
    spineRef.current?.rotation.set(pose.spine.x, pose.spine.y, pose.spine.z);
    headRef.current?.rotation.set(pose.head.x, pose.head.y, pose.head.z);

    leftShoulderRef.current?.rotation.set(pose.leftShoulder.x, pose.leftShoulder.y, pose.leftShoulder.z);
    leftElbowRef.current?.rotation.set(pose.leftElbow, 0, 0);
    rightShoulderRef.current?.rotation.set(pose.rightShoulder.x, pose.rightShoulder.y, pose.rightShoulder.z);
    rightElbowRef.current?.rotation.set(pose.rightElbow, 0, 0);

    leftHipRef.current?.rotation.set(pose.leftHip.x, pose.leftHip.y, pose.leftHip.z);
    leftKneeRef.current?.rotation.set(pose.leftKnee, 0, 0);
    rightHipRef.current?.rotation.set(pose.rightHip.x, pose.rightHip.y, pose.rightHip.z);
    rightKneeRef.current?.rotation.set(pose.rightKnee, 0, 0);

    if (batPivotRef.current) {
      batPivotRef.current.rotation.set(pose.batPitch, pose.batYaw, pose.batRoll);
    }
  });

  const isUmpire = role === 'umpire';

  return (
    <group ref={rootRef} scale={[scale, scale, scale]}>
      {/* Pelvis root at realistic hip height (0.94m) */}
      <group ref={pelvisRef} position={[0, 0.94, 0]}>
        <mesh castShadow={castShadow} receiveShadow>
          <boxGeometry args={[0.31, 0.16, 0.21]} />
          <meshStandardMaterial color={trouserColor} roughness={0.78} />
        </mesh>

        {/* Belt / waist accent */}
        <mesh position={[0, 0.06, 0]}>
          <boxGeometry args={[0.318, 0.035, 0.218]} />
          <meshStandardMaterial color={isUmpire ? '#1a1d24' : accentColor} roughness={0.55} />
        </mesh>

        {/* Spine & Torso */}
        <group ref={spineRef} position={[0, 0.08, 0]}>
          {/* Lower torso */}
          <mesh position={[0, 0.17, 0]} castShadow={castShadow} receiveShadow>
            <boxGeometry args={[0.3, 0.28, 0.195]} />
            <meshStandardMaterial color={jerseyColor} roughness={0.72} />
          </mesh>
          {/* Upper chest / shoulders */}
          <mesh position={[0, 0.36, 0.01]} castShadow={castShadow} receiveShadow>
            <boxGeometry args={[0.36, 0.22, 0.21]} />
            <meshStandardMaterial color={jerseyColor} roughness={0.72} />
          </mesh>
          {/* Accent chest stripe */}
          {!isUmpire && (
            <mesh position={[0, 0.37, 0.118]}>
              <boxGeometry args={[0.34, 0.055, 0.01]} />
              <meshStandardMaterial color={accentColor} roughness={0.48} />
            </mesh>
          )}
          {/* Polo collar */}
          <mesh position={[0, 0.48, 0]} castShadow={castShadow}>
            <cylinderGeometry args={[0.078, 0.092, 0.06, 12]} />
            <meshStandardMaterial color={isUmpire ? '#ffffff' : accentColor} roughness={0.68} />
          </mesh>

          {/* Neck & Head */}
          <group ref={headRef} position={[0, 0.51, 0]}>
            <mesh position={[0, 0.05, 0]}>
              <cylinderGeometry args={[0.052, 0.058, 0.1, 10]} />
              <meshStandardMaterial color={skinTone} roughness={0.62} />
            </mesh>
            {/* Head cranium */}
            <mesh position={[0, 0.17, 0.01]} castShadow={castShadow}>
              <sphereGeometry args={[0.112, 16, 14]} />
              <meshStandardMaterial color={skinTone} roughness={0.58} />
            </mesh>
            {/* Eyes / brow shadow */}
            <mesh position={[-0.036, 0.18, 0.105]}>
              <sphereGeometry args={[0.012, 8, 8]} />
              <meshStandardMaterial color="#181210" roughness={0.3} />
            </mesh>
            <mesh position={[0.036, 0.18, 0.105]}>
              <sphereGeometry args={[0.012, 8, 8]} />
              <meshStandardMaterial color="#181210" roughness={0.3} />
            </mesh>

            {/* Hair (if no helmet) */}
            {!hasHelmet && (
              <mesh position={[0, 0.21, -0.015]} castShadow={castShadow}>
                <sphereGeometry args={[0.114, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
                <meshStandardMaterial color={hairColor} roughness={0.85} />
              </mesh>
            )}

            {/* Protective Batting Helmet + Visor + Steel Grille */}
            {hasHelmet && (
              <group position={[0, 0.19, 0.005]}>
                <mesh castShadow={castShadow}>
                  <sphereGeometry args={[0.128, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.64]} />
                  <meshStandardMaterial color={helmetColor} roughness={0.32} metalness={0.18} />
                </mesh>
                {/* Peak visor */}
                <mesh position={[0, 0.018, 0.128]} rotation={[0.18, 0, 0]}>
                  <boxGeometry args={[0.16, 0.016, 0.075]} />
                  <meshStandardMaterial color={helmetColor} roughness={0.35} />
                </mesh>
                {/* Steel faceguard bars */}
                <mesh position={[0, -0.035, 0.128]}>
                  <boxGeometry args={[0.155, 0.01, 0.01]} />
                  <meshStandardMaterial color="#c9cdd4" metalness={0.85} roughness={0.22} />
                </mesh>
                <mesh position={[0, -0.068, 0.122]}>
                  <boxGeometry args={[0.145, 0.01, 0.01]} />
                  <meshStandardMaterial color="#c9cdd4" metalness={0.85} roughness={0.22} />
                </mesh>
                <mesh position={[-0.045, -0.048, 0.126]}>
                  <boxGeometry args={[0.008, 0.07, 0.008]} />
                  <meshStandardMaterial color="#c9cdd4" metalness={0.85} roughness={0.22} />
                </mesh>
                <mesh position={[0.045, -0.048, 0.126]}>
                  <boxGeometry args={[0.008, 0.07, 0.008]} />
                  <meshStandardMaterial color="#c9cdd4" metalness={0.85} roughness={0.22} />
                </mesh>
              </group>
            )}

            {/* Classic Cricket Cap / Umpire Sun Hat */}
            {hasCap && !hasHelmet && (
              <group position={[0, 0.24, 0]}>
                {isUmpire ? (
                  <>
                    {/* Wide-brim umpire sun hat */}
                    <mesh castShadow={castShadow}>
                      <cylinderGeometry args={[0.24, 0.26, 0.016, 20]} />
                      <meshStandardMaterial color="#f5f5f2" roughness={0.82} />
                    </mesh>
                    <mesh position={[0, 0.055, 0]} castShadow={castShadow}>
                      <cylinderGeometry args={[0.105, 0.12, 0.1, 16]} />
                      <meshStandardMaterial color="#f5f5f2" roughness={0.82} />
                    </mesh>
                  </>
                ) : (
                  <>
                    <mesh castShadow={castShadow}>
                      <sphereGeometry args={[0.118, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52]} />
                      <meshStandardMaterial color={helmetColor} roughness={0.78} />
                    </mesh>
                    <mesh position={[0, -0.005, 0.12]} rotation={[0.15, 0, 0]}>
                      <boxGeometry args={[0.15, 0.014, 0.09]} />
                      <meshStandardMaterial color={helmetColor} roughness={0.78} />
                    </mesh>
                  </>
                )}
              </group>
            )}
          </group>

          {/* Left Arm */}
          <group ref={leftShoulderRef} position={[0.225, 0.42, 0]}>
            {/* Short jersey sleeve */}
            <mesh position={[0, -0.08, 0]} castShadow={castShadow}>
              <capsuleGeometry args={[0.055, 0.1, 6, 10]} />
              <meshStandardMaterial color={jerseyColor} roughness={0.72} />
            </mesh>
            {/* Upper arm skin */}
            <mesh position={[0, -0.19, 0]} castShadow={castShadow}>
              <capsuleGeometry args={[0.044, 0.1, 6, 10]} />
              <meshStandardMaterial color={skinTone} roughness={0.62} />
            </mesh>
            <group ref={leftElbowRef} position={[0, -0.27, 0]}>
              <mesh position={[0, -0.13, 0]} castShadow={castShadow}>
                <capsuleGeometry args={[0.039, 0.18, 6, 10]} />
                <meshStandardMaterial color={skinTone} roughness={0.62} />
              </mesh>
              {/* Hand / Glove */}
              <mesh position={[0, -0.28, 0.01]} castShadow={castShadow}>
                <boxGeometry args={hasGloves ? [0.095, 0.115, 0.085] : [0.068, 0.085, 0.052]} />
                <meshStandardMaterial
                  color={hasGloves ? '#f3f5f8' : skinTone}
                  roughness={hasGloves ? 0.5 : 0.62}
                />
              </mesh>
            </group>
          </group>

          {/* Right Arm (+ Bat attachment for striker/non-striker) */}
          <group ref={rightShoulderRef} position={[-0.225, 0.42, 0]}>
            <mesh position={[0, -0.08, 0]} castShadow={castShadow}>
              <capsuleGeometry args={[0.055, 0.1, 6, 10]} />
              <meshStandardMaterial color={jerseyColor} roughness={0.72} />
            </mesh>
            <mesh position={[0, -0.19, 0]} castShadow={castShadow}>
              <capsuleGeometry args={[0.044, 0.1, 6, 10]} />
              <meshStandardMaterial color={skinTone} roughness={0.62} />
            </mesh>
            <group ref={rightElbowRef} position={[0, -0.27, 0]}>
              <mesh position={[0, -0.13, 0]} castShadow={castShadow}>
                <capsuleGeometry args={[0.039, 0.18, 6, 10]} />
                <meshStandardMaterial color={skinTone} roughness={0.62} />
              </mesh>
              {/* Hand / Glove */}
              <mesh position={[0, -0.28, 0.01]} castShadow={castShadow}>
                <boxGeometry args={hasGloves ? [0.095, 0.115, 0.085] : [0.068, 0.085, 0.052]} />
                <meshStandardMaterial
                  color={hasGloves ? '#f3f5f8' : skinTone}
                  roughness={hasGloves ? 0.5 : 0.62}
                />
              </mesh>

              {/* English Willow Cricket Bat */}
              {hasBat && (
                <group ref={batPivotRef} position={[0.06, -0.28, 0.06]}>
                  {/* Rubber-gripped handle */}
                  <mesh position={[0, -0.12, 0]} castShadow={castShadow}>
                    <cylinderGeometry args={[0.017, 0.019, 0.28, 10]} />
                    <meshStandardMaterial color="#181b22" roughness={0.85} />
                  </mesh>
                  {/* Grip stripe */}
                  <mesh position={[0, -0.05, 0]}>
                    <cylinderGeometry args={[0.0185, 0.0185, 0.06, 10]} />
                    <meshStandardMaterial color={accentColor} roughness={0.6} />
                  </mesh>
                  {/* Willow Blade */}
                  <mesh position={[0, -0.54, 0]} castShadow={castShadow} receiveShadow>
                    <boxGeometry args={[0.108, 0.56, 0.044]} />
                    <meshStandardMaterial color="#dfbf8b" roughness={0.46} />
                  </mesh>
                  {/* Subtle sticker brand band on back */}
                  <mesh position={[0, -0.45, -0.024]}>
                    <boxGeometry args={[0.09, 0.16, 0.005]} />
                    <meshStandardMaterial color="#0d1b36" roughness={0.4} />
                  </mesh>
                </group>
              )}
            </group>
          </group>
        </group>

        {/* Left Leg */}
        <group ref={leftHipRef} position={[0.105, -0.07, 0]}>
          <mesh position={[0, -0.21, 0]} castShadow={castShadow} receiveShadow>
            <capsuleGeometry args={[0.078, 0.28, 6, 10]} />
            <meshStandardMaterial color={trouserColor} roughness={0.78} />
          </mesh>
          <group ref={leftKneeRef} position={[0, -0.42, 0]}>
            <mesh position={[0, -0.22, 0]} castShadow={castShadow} receiveShadow>
              <capsuleGeometry args={[0.062, 0.3, 6, 10]} />
              <meshStandardMaterial color={trouserColor} roughness={0.78} />
            </mesh>
            {/* Batting / Keeping Pads */}
            {hasPads && (
              <group position={[0, -0.17, 0.055]}>
                <mesh castShadow={castShadow}>
                  <boxGeometry args={[0.132, 0.48, 0.075]} />
                  <meshStandardMaterial color="#f2f4f7" roughness={0.55} />
                </mesh>
                {/* Classic knee roll horizontal bolsters */}
                <mesh position={[0, 0.18, 0.04]} rotation={[0, 0, Math.PI / 2]}>
                  <cylinderGeometry args={[0.024, 0.024, 0.13, 10]} />
                  <meshStandardMaterial color="#e4e7ec" roughness={0.52} />
                </mesh>
                <mesh position={[0, 0.125, 0.042]} rotation={[0, 0, Math.PI / 2]}>
                  <cylinderGeometry args={[0.024, 0.024, 0.13, 10]} />
                  <meshStandardMaterial color="#e4e7ec" roughness={0.52} />
                </mesh>
                {/* Accent brand stripe on pad top */}
                <mesh position={[0, 0.225, 0.04]}>
                  <boxGeometry args={[0.12, 0.025, 0.008]} />
                  <meshStandardMaterial color={accentColor} roughness={0.45} />
                </mesh>
              </group>
            )}
            {/* Cricket Shoe */}
            <mesh position={[0, -0.43, 0.048]} castShadow={castShadow}>
              <boxGeometry args={[0.1, 0.07, 0.22]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.62} />
            </mesh>
          </group>
        </group>

        {/* Right Leg */}
        <group ref={rightHipRef} position={[-0.105, -0.07, 0]}>
          <mesh position={[0, -0.21, 0]} castShadow={castShadow} receiveShadow>
            <capsuleGeometry args={[0.078, 0.28, 6, 10]} />
            <meshStandardMaterial color={trouserColor} roughness={0.78} />
          </mesh>
          <group ref={rightKneeRef} position={[0, -0.42, 0]}>
            <mesh position={[0, -0.22, 0]} castShadow={castShadow} receiveShadow>
              <capsuleGeometry args={[0.062, 0.3, 6, 10]} />
              <meshStandardMaterial color={trouserColor} roughness={0.78} />
            </mesh>
            {hasPads && (
              <group position={[0, -0.17, 0.055]}>
                <mesh castShadow={castShadow}>
                  <boxGeometry args={[0.132, 0.48, 0.075]} />
                  <meshStandardMaterial color="#f2f4f7" roughness={0.55} />
                </mesh>
                <mesh position={[0, 0.18, 0.04]} rotation={[0, 0, Math.PI / 2]}>
                  <cylinderGeometry args={[0.024, 0.024, 0.13, 10]} />
                  <meshStandardMaterial color="#e4e7ec" roughness={0.52} />
                </mesh>
                <mesh position={[0, 0.125, 0.042]} rotation={[0, 0, Math.PI / 2]}>
                  <cylinderGeometry args={[0.024, 0.024, 0.13, 10]} />
                  <meshStandardMaterial color="#e4e7ec" roughness={0.52} />
                </mesh>
                <mesh position={[0, 0.225, 0.04]}>
                  <boxGeometry args={[0.12, 0.025, 0.008]} />
                  <meshStandardMaterial color={accentColor} roughness={0.45} />
                </mesh>
              </group>
            )}
            <mesh position={[0, -0.43, 0.048]} castShadow={castShadow}>
              <boxGeometry args={[0.1, 0.07, 0.22]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.62} />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  );
}

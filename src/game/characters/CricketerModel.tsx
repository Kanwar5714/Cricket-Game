import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { eulerXYZToAxes, solveTwoBoneArmIK } from '../../engine/batting/batPhysics';
import type { Vec3 } from '../../types/cricket';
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

const UPPER_ARM_LEN = 0.34;
const FOREARM_LEN = 0.325;
const UP_VEC = new THREE.Vector3(0, 1, 0);
const TMP_START = new THREE.Vector3();
const TMP_END = new THREE.Vector3();
const TMP_DIR = new THREE.Vector3();
const TMP_QUAT = new THREE.Quaternion();

/**
 * Aligns a capsule limb mesh cleanly between two 3D points (a -> b) inside character local space!
 */
function alignSegmentMesh(mesh: THREE.Object3D | null, a: Vec3, b: Vec3): void {
  if (!mesh) return;
  TMP_START.set(a.x, a.y, a.z);
  TMP_END.set(b.x, b.y, b.z);
  mesh.position.addVectors(TMP_START, TMP_END).multiplyScalar(0.5);
  TMP_DIR.subVectors(TMP_END, TMP_START);
  const len = TMP_DIR.length();
  if (len > 1e-4) {
    TMP_DIR.multiplyScalar(1 / len);
    TMP_QUAT.setFromUnitVectors(UP_VEC, TMP_DIR);
    mesh.quaternion.copy(TMP_QUAT);
  }
}

/**
 * Upgraded AAA Articulated 3D Cricketer (~1.82m tall):
 *   - Rounded athletic shoulders, tapered torso, muscular arms/forearms, natural neck & jaw
 *   - When `hasBat` is true, uses **real analytical 2-bone arm IK** pinning BOTH gloved hands
 *     directly onto the cricket bat handle (top hand + bottom hand separation) so hands NEVER
 *     float, twist, or separate from the bat on any shot!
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

  // FK limb refs (for bowlers, fielders, keepers, umpires)
  const leftShoulderRef = useRef<THREE.Group>(null);
  const leftElbowRef = useRef<THREE.Group>(null);
  const rightShoulderRef = useRef<THREE.Group>(null);
  const rightElbowRef = useRef<THREE.Group>(null);

  // Legs
  const leftHipRef = useRef<THREE.Group>(null);
  const leftKneeRef = useRef<THREE.Group>(null);
  const rightHipRef = useRef<THREE.Group>(null);
  const rightKneeRef = useRef<THREE.Group>(null);

  // TWO-HAND IK Bat & Arms refs (for batters holding a bat!)
  const ikBatGroupRef = useRef<THREE.Group>(null);
  const ikLeftUpperRef = useRef<THREE.Group>(null);
  const ikLeftForeRef = useRef<THREE.Group>(null);
  const ikRightUpperRef = useRef<THREE.Group>(null);
  const ikRightForeRef = useRef<THREE.Group>(null);
  const ikLeftElbowCapRef = useRef<THREE.Mesh>(null);
  const ikRightElbowCapRef = useRef<THREE.Mesh>(null);

  const isUmpire = role === 'umpire';
  const useTwoHandIK = hasBat && role === 'batter';

  const shoulderOffsets = useMemo(
    () => ({
      left: { x: 0.225, y: 1.44, z: 0.02 },
      right: { x: -0.225, y: 1.44, z: 0.02 },
    }),
    [],
  );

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

    leftHipRef.current?.rotation.set(pose.leftHip.x, pose.leftHip.y, pose.leftHip.z);
    leftKneeRef.current?.rotation.set(pose.leftKnee, 0, 0);
    rightHipRef.current?.rotation.set(pose.rightHip.x, pose.rightHip.y, pose.rightHip.z);
    rightKneeRef.current?.rotation.set(pose.rightKnee, 0, 0);

    if (useTwoHandIK && pose.batGripLocal && pose.batEulerLocal) {
      const grip = pose.batGripLocal;
      const eul = pose.batEulerLocal;
      const vib = pose.impactVibration ?? 0;

      // Exact same axes used by `computeBatWorldOBB`!
      const axes = eulerXYZToAxes(eul.x, eul.y, eul.z + vib);

      if (ikBatGroupRef.current) {
        ikBatGroupRef.current.position.set(grip.x, grip.y, grip.z);
        ikBatGroupRef.current.rotation.set(eul.x, eul.y, eul.z + vib);
      }

      // Compute exact top-hand (left) and bottom-hand (right) grip positions on handle
      const topGrip: Vec3 = {
        x: grip.x + axes.y.x * 0.068,
        y: grip.y + axes.y.y * 0.068,
        z: grip.z + axes.y.z * 0.068,
      };
      const bottomGrip: Vec3 = {
        x: grip.x - axes.y.x * 0.055,
        y: grip.y - axes.y.y * 0.055,
        z: grip.z - axes.y.z * 0.055,
      };

      // Account for spine lean when placing anatomical shoulder sockets
      const lShoulder: Vec3 = {
        x: shoulderOffsets.left.x + Math.sin(pose.spine.y) * 0.08,
        y: shoulderOffsets.left.y - (1 - Math.cos(pose.spine.x)) * 0.35,
        z: shoulderOffsets.left.z + Math.sin(pose.spine.x) * 0.24,
      };
      const rShoulder: Vec3 = {
        x: shoulderOffsets.right.x - Math.sin(pose.spine.y) * 0.08,
        y: shoulderOffsets.right.y - (1 - Math.cos(pose.spine.x)) * 0.35,
        z: shoulderOffsets.right.z + Math.sin(pose.spine.x) * 0.24,
      };

      // Solve exact 2-bone IK so elbows bend naturally outward & both hands lock onto handle!
      const leftIK = solveTwoBoneArmIK(
        lShoulder,
        topGrip,
        UPPER_ARM_LEN,
        FOREARM_LEN,
        { x: 0.9, y: -0.3, z: 0.35 },
      );
      const rightIK = solveTwoBoneArmIK(
        rShoulder,
        bottomGrip,
        UPPER_ARM_LEN,
        FOREARM_LEN,
        { x: -0.9, y: -0.35, z: 0.25 },
      );

      alignSegmentMesh(ikLeftUpperRef.current, lShoulder, leftIK.elbow);
      alignSegmentMesh(ikLeftForeRef.current, leftIK.elbow, leftIK.hand);
      alignSegmentMesh(ikRightUpperRef.current, rShoulder, rightIK.elbow);
      alignSegmentMesh(ikRightForeRef.current, rightIK.elbow, rightIK.hand);
      ikLeftElbowCapRef.current?.position.set(leftIK.elbow.x, leftIK.elbow.y, leftIK.elbow.z);
      ikRightElbowCapRef.current?.position.set(rightIK.elbow.x, rightIK.elbow.y, rightIK.elbow.z);
    } else {
      leftShoulderRef.current?.rotation.set(pose.leftShoulder.x, pose.leftShoulder.y, pose.leftShoulder.z);
      leftElbowRef.current?.rotation.set(pose.leftElbow, 0, 0);
      rightShoulderRef.current?.rotation.set(pose.rightShoulder.x, pose.rightShoulder.y, pose.rightShoulder.z);
      rightElbowRef.current?.rotation.set(pose.rightElbow, 0, 0);
    }
  });

  return (
    <group ref={rootRef} scale={[scale, scale, scale]}>
      {/* Pelvis root at natural athletic hip height (0.94m) */}
      <group ref={pelvisRef} position={[0, 0.94, 0]}>
        <mesh castShadow={castShadow} receiveShadow>
          <capsuleGeometry args={[0.105, 0.14, 6, 12]} />
          <meshStandardMaterial color={trouserColor} roughness={0.78} />
        </mesh>
        <mesh position={[0, 0.055, 0]}>
          <cylinderGeometry args={[0.165, 0.16, 0.036, 16]} />
          <meshStandardMaterial color={isUmpire ? '#1a1d24' : accentColor} roughness={0.55} />
        </mesh>

        {/* Spine & Athletic Tapered Torso */}
        <group ref={spineRef} position={[0, 0.08, 0]}>
          {/* Lower waist / core */}
          <mesh position={[0, 0.16, 0]} castShadow={castShadow} receiveShadow>
            <cylinderGeometry args={[0.162, 0.148, 0.28, 16]} />
            <meshStandardMaterial color={jerseyColor} roughness={0.72} />
          </mesh>
          {/* Upper chest / athletic ribcage */}
          <mesh position={[0, 0.35, 0.01]} castShadow={castShadow} receiveShadow>
            <cylinderGeometry args={[0.195, 0.165, 0.23, 18]} />
            <meshStandardMaterial color={jerseyColor} roughness={0.72} />
          </mesh>
          {/* Rounded deltoid shoulder caps */}
          <mesh position={[0.21, 0.42, 0.01]} castShadow={castShadow}>
            <sphereGeometry args={[0.072, 12, 10]} />
            <meshStandardMaterial color={jerseyColor} roughness={0.72} />
          </mesh>
          <mesh position={[-0.21, 0.42, 0.01]} castShadow={castShadow}>
            <sphereGeometry args={[0.072, 12, 10]} />
            <meshStandardMaterial color={jerseyColor} roughness={0.72} />
          </mesh>
          {/* Team accent chest stripe */}
          {!isUmpire && (
            <mesh position={[0, 0.36, 0.185]} rotation={[0.08, 0, 0]}>
              <boxGeometry args={[0.24, 0.048, 0.014]} />
              <meshStandardMaterial color={accentColor} roughness={0.48} />
            </mesh>
          )}
          {/* Crisp polo collar */}
          <mesh position={[0, 0.485, 0]} castShadow={castShadow}>
            <cylinderGeometry args={[0.078, 0.095, 0.058, 14]} />
            <meshStandardMaterial color={isUmpire ? '#ffffff' : accentColor} roughness={0.68} />
          </mesh>

          {/* Neck & Head */}
          <group ref={headRef} position={[0, 0.51, 0]}>
            <mesh position={[0, 0.055, 0]}>
              <cylinderGeometry args={[0.052, 0.058, 0.11, 12]} />
              <meshStandardMaterial color={skinTone} roughness={0.6} />
            </mesh>
            {/* Sculpted head cranium */}
            <mesh position={[0, 0.175, 0.01]} castShadow={castShadow}>
              <sphereGeometry args={[0.112, 18, 16]} />
              <meshStandardMaterial color={skinTone} roughness={0.56} />
            </mesh>
            {/* Subtle chin/jaw */}
            <mesh position={[0, 0.125, 0.042]}>
              <sphereGeometry args={[0.078, 12, 10]} />
              <meshStandardMaterial color={skinTone} roughness={0.58} />
            </mesh>
            {/* Eyes */}
            <mesh position={[-0.036, 0.184, 0.105]}>
              <sphereGeometry args={[0.011, 8, 8]} />
              <meshStandardMaterial color="#181210" roughness={0.3} />
            </mesh>
            <mesh position={[0.036, 0.184, 0.105]}>
              <sphereGeometry args={[0.011, 8, 8]} />
              <meshStandardMaterial color="#181210" roughness={0.3} />
            </mesh>

            {!hasHelmet && (
              <mesh position={[0, 0.21, -0.015]} castShadow={castShadow}>
                <sphereGeometry args={[0.114, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
                <meshStandardMaterial color={hairColor} roughness={0.85} />
              </mesh>
            )}

            {/* Protective Batting Helmet + Ear Guards + Curved Steel Grille */}
            {hasHelmet && (
              <group position={[0, 0.19, 0.005]}>
                <mesh castShadow={castShadow}>
                  <sphereGeometry args={[0.129, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.65]} />
                  <meshStandardMaterial color={helmetColor} roughness={0.3} metalness={0.22} />
                </mesh>
                {/* Ear flaps */}
                <mesh position={[0.116, -0.025, 0.01]}>
                  <boxGeometry args={[0.024, 0.085, 0.09]} />
                  <meshStandardMaterial color={helmetColor} roughness={0.35} />
                </mesh>
                <mesh position={[-0.116, -0.025, 0.01]}>
                  <boxGeometry args={[0.024, 0.085, 0.09]} />
                  <meshStandardMaterial color={helmetColor} roughness={0.35} />
                </mesh>
                {/* Peak visor */}
                <mesh position={[0, 0.016, 0.128]} rotation={[0.18, 0, 0]}>
                  <boxGeometry args={[0.165, 0.016, 0.075]} />
                  <meshStandardMaterial color={helmetColor} roughness={0.32} />
                </mesh>
                {/* Steel faceguard grille */}
                <mesh position={[0, -0.032, 0.13]}>
                  <boxGeometry args={[0.16, 0.01, 0.01]} />
                  <meshStandardMaterial color="#d4d8df" metalness={0.88} roughness={0.2} />
                </mesh>
                <mesh position={[0, -0.068, 0.123]}>
                  <boxGeometry args={[0.15, 0.01, 0.01]} />
                  <meshStandardMaterial color="#d4d8df" metalness={0.88} roughness={0.2} />
                </mesh>
                <mesh position={[-0.045, -0.048, 0.128]}>
                  <boxGeometry args={[0.009, 0.075, 0.009]} />
                  <meshStandardMaterial color="#d4d8df" metalness={0.88} roughness={0.2} />
                </mesh>
                <mesh position={[0.045, -0.048, 0.128]}>
                  <boxGeometry args={[0.009, 0.075, 0.009]} />
                  <meshStandardMaterial color="#d4d8df" metalness={0.88} roughness={0.2} />
                </mesh>
              </group>
            )}

            {/* Classic Cap / Umpire Sun Hat */}
            {hasCap && !hasHelmet && (
              <group position={[0, 0.24, 0]}>
                {isUmpire ? (
                  <>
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

          {/* Standard FK Arms (Bowler, Fielder, Keeper, Umpire) */}
          {!useTwoHandIK && (
            <>
              <group ref={leftShoulderRef} position={[0.225, 0.42, 0]}>
                <mesh position={[0, -0.08, 0]} castShadow={castShadow}>
                  <capsuleGeometry args={[0.052, 0.1, 6, 10]} />
                  <meshStandardMaterial color={jerseyColor} roughness={0.72} />
                </mesh>
                <mesh position={[0, -0.19, 0]} castShadow={castShadow}>
                  <capsuleGeometry args={[0.042, 0.1, 6, 10]} />
                  <meshStandardMaterial color={skinTone} roughness={0.6} />
                </mesh>
                <group ref={leftElbowRef} position={[0, -0.27, 0]}>
                  <mesh position={[0, -0.13, 0]} castShadow={castShadow}>
                    <capsuleGeometry args={[0.037, 0.18, 6, 10]} />
                    <meshStandardMaterial color={skinTone} roughness={0.6} />
                  </mesh>
                  <mesh position={[0, -0.27, 0.01]} castShadow={castShadow}>
                    <capsuleGeometry args={hasGloves ? [0.048, 0.055, 6, 10] : [0.034, 0.045, 6, 10]} />
                    <meshStandardMaterial color={hasGloves ? '#f3f5f8' : skinTone} roughness={0.5} />
                  </mesh>
                </group>
              </group>

              <group ref={rightShoulderRef} position={[-0.225, 0.42, 0]}>
                <mesh position={[0, -0.08, 0]} castShadow={castShadow}>
                  <capsuleGeometry args={[0.052, 0.1, 6, 10]} />
                  <meshStandardMaterial color={jerseyColor} roughness={0.72} />
                </mesh>
                <mesh position={[0, -0.19, 0]} castShadow={castShadow}>
                  <capsuleGeometry args={[0.042, 0.1, 6, 10]} />
                  <meshStandardMaterial color={skinTone} roughness={0.6} />
                </mesh>
                <group ref={rightElbowRef} position={[0, -0.27, 0]}>
                  <mesh position={[0, -0.13, 0]} castShadow={castShadow}>
                    <capsuleGeometry args={[0.037, 0.18, 6, 10]} />
                    <meshStandardMaterial color={skinTone} roughness={0.6} />
                  </mesh>
                  <mesh position={[0, -0.27, 0.01]} castShadow={castShadow}>
                    <capsuleGeometry args={hasGloves ? [0.048, 0.055, 6, 10] : [0.034, 0.045, 6, 10]} />
                    <meshStandardMaterial color={hasGloves ? '#f3f5f8' : skinTone} roughness={0.5} />
                  </mesh>
                </group>
              </group>
            </>
          )}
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
            {hasPads && (
              <group position={[0, -0.17, 0.056]}>
                <mesh castShadow={castShadow}>
                  <boxGeometry args={[0.136, 0.48, 0.076]} />
                  <meshStandardMaterial color="#f2f4f7" roughness={0.52} />
                </mesh>
                <mesh position={[0, 0.18, 0.04]} rotation={[0, 0, Math.PI / 2]}>
                  <cylinderGeometry args={[0.025, 0.025, 0.132, 10]} />
                  <meshStandardMaterial color="#e4e7ec" roughness={0.5} />
                </mesh>
                <mesh position={[0, 0.125, 0.042]} rotation={[0, 0, Math.PI / 2]}>
                  <cylinderGeometry args={[0.025, 0.025, 0.132, 10]} />
                  <meshStandardMaterial color="#e4e7ec" roughness={0.5} />
                </mesh>
                <mesh position={[0, 0.225, 0.042]}>
                  <boxGeometry args={[0.122, 0.025, 0.008]} />
                  <meshStandardMaterial color={accentColor} roughness={0.44} />
                </mesh>
              </group>
            )}
            <mesh position={[0, -0.43, 0.048]} castShadow={castShadow}>
              <capsuleGeometry args={[0.046, 0.12, 6, 10]} />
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
              <group position={[0, -0.17, 0.056]}>
                <mesh castShadow={castShadow}>
                  <boxGeometry args={[0.136, 0.48, 0.076]} />
                  <meshStandardMaterial color="#f2f4f7" roughness={0.52} />
                </mesh>
                <mesh position={[0, 0.18, 0.04]} rotation={[0, 0, Math.PI / 2]}>
                  <cylinderGeometry args={[0.025, 0.025, 0.132, 10]} />
                  <meshStandardMaterial color="#e4e7ec" roughness={0.5} />
                </mesh>
                <mesh position={[0, 0.125, 0.042]} rotation={[0, 0, Math.PI / 2]}>
                  <cylinderGeometry args={[0.025, 0.025, 0.132, 10]} />
                  <meshStandardMaterial color="#e4e7ec" roughness={0.5} />
                </mesh>
                <mesh position={[0, 0.225, 0.042]}>
                  <boxGeometry args={[0.122, 0.025, 0.008]} />
                  <meshStandardMaterial color={accentColor} roughness={0.44} />
                </mesh>
              </group>
            )}
            <mesh position={[0, -0.43, 0.048]} castShadow={castShadow}>
              <capsuleGeometry args={[0.046, 0.12, 6, 10]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.62} />
            </mesh>
          </group>
        </group>
      </group>

      {/* ==================== TWO-HAND IK BAT + LOCKED GLOVED ARMS ==================== */}
      {useTwoHandIK && (
        <>
          {/* Left Upper Arm & Forearm (IK pinned to top grip!) */}
          <group ref={ikLeftUpperRef}>
            <mesh castShadow={castShadow}>
              <capsuleGeometry args={[0.044, 0.19, 6, 10]} />
              <meshStandardMaterial color={skinTone} roughness={0.6} />
            </mesh>
            <mesh position={[0, 0.06, 0]} castShadow={castShadow}>
              <capsuleGeometry args={[0.052, 0.08, 6, 10]} />
              <meshStandardMaterial color={jerseyColor} roughness={0.72} />
            </mesh>
          </group>
          <mesh ref={ikLeftElbowCapRef} castShadow={castShadow}>
            <sphereGeometry args={[0.042, 10, 10]} />
            <meshStandardMaterial color={skinTone} roughness={0.6} />
          </mesh>
          <group ref={ikLeftForeRef}>
            <mesh castShadow={castShadow}>
              <capsuleGeometry args={[0.038, 0.19, 6, 10]} />
              <meshStandardMaterial color={skinTone} roughness={0.6} />
            </mesh>
          </group>

          {/* Right Upper Arm & Forearm (IK pinned to bottom grip!) */}
          <group ref={ikRightUpperRef}>
            <mesh castShadow={castShadow}>
              <capsuleGeometry args={[0.044, 0.19, 6, 10]} />
              <meshStandardMaterial color={skinTone} roughness={0.6} />
            </mesh>
            <mesh position={[0, 0.06, 0]} castShadow={castShadow}>
              <capsuleGeometry args={[0.052, 0.08, 6, 10]} />
              <meshStandardMaterial color={jerseyColor} roughness={0.72} />
            </mesh>
          </group>
          <mesh ref={ikRightElbowCapRef} castShadow={castShadow}>
            <sphereGeometry args={[0.042, 10, 10]} />
            <meshStandardMaterial color={skinTone} roughness={0.6} />
          </mesh>
          <group ref={ikRightForeRef}>
            <mesh castShadow={castShadow}>
              <capsuleGeometry args={[0.038, 0.19, 6, 10]} />
              <meshStandardMaterial color={skinTone} roughness={0.6} />
            </mesh>
          </group>

          {/* Authentic English Willow Cricket Bat WITH Both Wrapped Gloved Hands */}
          <group ref={ikBatGroupRef}>
            {/* Cane handle + rubber grip */}
            <mesh position={[0, 0, 0]} castShadow={castShadow}>
              <cylinderGeometry args={[0.0175, 0.0195, 0.3, 12]} />
              <meshStandardMaterial color="#181c24" roughness={0.86} />
            </mesh>
            {/* Accent handle tape collar */}
            <mesh position={[0, 0.125, 0]}>
              <cylinderGeometry args={[0.0205, 0.0205, 0.035, 12]} />
              <meshStandardMaterial color={accentColor} roughness={0.5} />
            </mesh>

            {/* TOP HAND (LEFT) GLOVE WRAPPED AROUND UPPER HANDLE */}
            <group position={[0.014, 0.068, 0]}>
              <mesh castShadow={castShadow}>
                <cylinderGeometry args={[0.044, 0.042, 0.072, 12]} />
                <meshStandardMaterial color="#f5f7fa" roughness={0.48} />
              </mesh>
              <mesh position={[0, 0, 0.032]} rotation={[0, 0, Math.PI / 2]}>
                <capsuleGeometry args={[0.015, 0.04, 6, 8]} />
                <meshStandardMaterial color={accentColor} roughness={0.48} />
              </mesh>
            </group>

            {/* BOTTOM HAND (RIGHT) GLOVE WRAPPED DIRECTLY BELOW */}
            <group position={[-0.014, -0.055, 0]}>
              <mesh castShadow={castShadow}>
                <cylinderGeometry args={[0.044, 0.042, 0.072, 12]} />
                <meshStandardMaterial color="#f5f7fa" roughness={0.48} />
              </mesh>
              <mesh position={[0, 0, 0.032]} rotation={[0, 0, Math.PI / 2]}>
                <capsuleGeometry args={[0.015, 0.04, 6, 8]} />
                <meshStandardMaterial color={accentColor} roughness={0.48} />
              </mesh>
            </group>

            {/* Shoulder splice taper */}
            <mesh position={[0, -0.17, -0.004]} castShadow={castShadow}>
              <boxGeometry args={[0.092, 0.07, 0.034]} />
              <meshStandardMaterial color="#e6c893" roughness={0.44} />
            </mesh>

            {/* Main English Willow Blade (aligned EXACTLY to `computeBatWorldOBB` center at y = -0.43!) */}
            <mesh position={[0, -0.43, 0]} castShadow={castShadow} receiveShadow>
              <boxGeometry args={[0.108, 0.56, 0.042]} />
              <meshStandardMaterial color="#dfc08b" roughness={0.42} />
            </mesh>

            {/* Raised spine ridge along back of bat */}
            <mesh position={[0, -0.46, -0.024]} castShadow={castShadow}>
              <boxGeometry args={[0.042, 0.44, 0.016]} />
              <meshStandardMaterial color="#cfa96f" roughness={0.46} />
            </mesh>

            {/* Original Crown Series brand sticker on back */}
            <mesh position={[0, -0.37, -0.034]}>
              <boxGeometry args={[0.088, 0.16, 0.004]} />
              <meshStandardMaterial color={accentColor} roughness={0.36} />
            </mesh>

            {/* Protective black toe guard */}
            <mesh position={[0, -0.712, 0]}>
              <boxGeometry args={[0.108, 0.016, 0.043]} />
              <meshStandardMaterial color="#1f242c" roughness={0.78} />
            </mesh>
          </group>
        </>
      )}
    </group>
  );
}

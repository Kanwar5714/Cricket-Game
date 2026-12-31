import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { FIELD } from '../../data/constants';
import { PITCH_PROFILES } from '../../data/pitches';
import type { GraphicsQuality, PitchType, WeatherType } from '../../types/cricket';
import {
  createOutfieldTexture,
  createPitchTexture,
  createScoreboardTexture,
  createSponsorStripTexture,
} from '../textures/proceduralTextures';

interface CricketStadiumProps {
  pitchType: PitchType;
  weather: WeatherType;
  graphics: GraphicsQuality;
  floodlightIntensity?: number;
  crowdExcitement?: number; // 0..1 wave/jump cheer boost
  scoreboard?: {
    teamCode: string;
    runs: number;
    wickets: number;
    oversStr: string;
    lastEvent: string;
  };
  isNets?: boolean;
}

const FLOODLIGHT_TOWERS: [number, number][] = [
  [59, 64],
  [-59, 64],
  [59, -64],
  [-59, -64],
];

const CROWD_COLORS = [
  '#1f3b73',
  '#0f4c36',
  '#e2e8f0',
  '#c9a24c',
  '#8b1d2c',
  '#2c5282',
  '#f59e0b',
  '#374151',
  '#dbeafe',
  '#065f46',
];

/**
 * Complete AAA 3D Cricket Ground & Bowl Stadium:
 *   - Elliptical mowed turf outfield with concentric + striped mow pattern
 *   - Authentic 22-yard clay pitch with painted creases, footmarks & cracks
 *   - 30-yard fielding circle white discs & thick padded boundary rope
 *   - Continuous curved LED sponsor perimeter boards (original fictional brands)
 *   - Twin sight screens behind both bowler's arms
 *   - Classic tiered seating bowl, cantilevered stadium roof, and heritage Pavilion
 *   - Live dynamic jumbotron scoreboard canvas texture
 *   - 4 floodlight pylons with emissive LED lamp banks (progressive turn-on)
 *   - Instanced animated crowd spectators responding to match events
 */
export function CricketStadium({
  pitchType,
  weather,
  graphics,
  floodlightIntensity = 1,
  crowdExcitement = 0.15,
  scoreboard,
  isNets = false,
}: CricketStadiumProps) {
  const pitchProfile = PITCH_PROFILES[pitchType];
  const crowdRef = useRef<THREE.InstancedMesh>(null);

  const outfieldTex = useMemo(() => createOutfieldTexture(pitchProfile.grassTint), [pitchProfile.grassTint]);
  const pitchTex = useMemo(() => createPitchTexture(pitchProfile), [pitchProfile]);
  const sponsorTex = useMemo(() => createSponsorStripTexture(), []);

  const scoreboardTex = useMemo(
    () =>
      createScoreboardTexture(
        scoreboard?.teamCode ?? 'ALB',
        scoreboard?.runs ?? 0,
        scoreboard?.wickets ?? 0,
        scoreboard?.oversStr ?? '0.0',
        scoreboard?.lastEvent ?? 'LIVE TEST',
      ),
    [scoreboard?.teamCode, scoreboard?.runs, scoreboard?.wickets, scoreboard?.oversStr, scoreboard?.lastEvent],
  );

  // Dispose textures cleanly on swap
  useEffect(() => () => outfieldTex.dispose(), [outfieldTex]);
  useEffect(() => () => pitchTex.dispose(), [pitchTex]);
  useEffect(() => () => sponsorTex.dispose(), [sponsorTex]);
  useEffect(() => () => scoreboardTex.dispose(), [scoreboardTex]);

  // Boundary rope geometry (elliptical torus extruded as tube)
  const boundaryTubeGeo = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    const segs = 128;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push(
        new THREE.Vector3(
          Math.cos(a) * FIELD.BOUNDARY_RADIUS_X,
          0.11,
          Math.sin(a) * FIELD.BOUNDARY_RADIUS_Z,
        ),
      );
    }
    const curve = new THREE.CatmullRomCurve3(pts, true);
    return new THREE.TubeGeometry(curve, 160, 0.14, 8, true);
  }, []);

  // Perimeter LED sponsor board wall (curved elliptical ribbon)
  const adWallGeo = useMemo(() => {
    const rx = FIELD.BOUNDARY_RADIUS_X + 3.2;
    const rz = FIELD.BOUNDARY_RADIUS_Z + 3.2;
    const segs = 96;
    const h = 1.25;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const a = t * Math.PI * 2;
      const x = Math.cos(a) * rx;
      const z = Math.sin(a) * rz;
      positions.push(x, 0, z, x, h, z);
      uvs.push(t, 0, t, 1);
      if (i < segs) {
        const b = i * 2;
        indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }, []);

  // 30-yard fielding circle markers
  const innerCircleDiscs = useMemo(() => {
    const discs: [number, number][] = [];
    const count = 48;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      discs.push([
        Math.cos(a) * FIELD.INNER_CIRCLE_RADIUS,
        Math.sin(a) * FIELD.INNER_CIRCLE_RADIUS,
      ]);
    }
    return discs;
  }, []);

  // Instanced crowd metadata (scaled smoothly by graphics preset)
  const crowdData = useMemo(() => {
    const count =
      graphics === 'ultra' ? 2400 : graphics === 'high' ? 1600 : graphics === 'medium' ? 900 : 400;
    const items: {
      x: number;
      y: number;
      z: number;
      yaw: number;
      phase: number;
      scaleY: number;
      color: THREE.Color;
    }[] = [];

    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      // Skip directly behind the sight screen slots
      const sinA = Math.sin(a);
      const cosA = Math.cos(a);
      if (Math.abs(cosA) < 0.14 && Math.abs(sinA) > 0.96) continue;

      const tier = Math.floor(Math.random() * 2); // Lower & upper seating bowls
      const row = Math.random();
      const rx = FIELD.STADIUM_BOWL_INNER_X + 2.5 + row * 12.5 + tier * 5.2;
      const rz = FIELD.STADIUM_BOWL_INNER_Z + 2.5 + row * 12.5 + tier * 5.2;
      const y = tier === 0 ? 1.8 + row * 9.5 : 13.5 + row * 9.8;

      const x = cosA * rx;
      const z = sinA * rz;
      items.push({
        x,
        y,
        z,
        yaw: Math.atan2(-x, -z),
        phase: Math.random() * Math.PI * 2,
        scaleY: 0.9 + Math.random() * 0.25,
        color: new THREE.Color(CROWD_COLORS[Math.floor(Math.random() * CROWD_COLORS.length)]),
      });
    }
    return items;
  }, [graphics]);

  const tempObj = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    const mesh = crowdRef.current;
    if (!mesh) return;
    crowdData.forEach((c, idx) => {
      tempObj.position.set(c.x, c.y, c.z);
      tempObj.rotation.set(0, c.yaw, 0);
      tempObj.scale.set(1, c.scaleY, 1);
      tempObj.updateMatrix();
      mesh.setMatrixAt(idx, tempObj.matrix);
      mesh.setColorAt(idx, c.color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [crowdData, tempObj]);

  // Subtle living crowd motion (amplified when 4 / 6 / Wicket happens!)
  useFrame(({ clock }) => {
    const mesh = crowdRef.current;
    if (!mesh) return;
    const t = clock.elapsedTime;
    const amp = 0.04 + crowdExcitement * 0.36;
    const freq = 2.0 + crowdExcitement * 7.5;
    // Update every 2nd spectator per frame for silky 60+ fps efficiency
    const step = graphics === 'low' ? 4 : 2;
    const start = Math.floor(t * 60) % step;
    for (let i = start; i < crowdData.length; i += step) {
      const c = crowdData[i];
      const bob = Math.max(0, Math.sin(t * freq + c.phase)) * amp;
      tempObj.position.set(c.x, c.y + bob, c.z);
      tempObj.rotation.set(0, c.yaw, 0);
      tempObj.scale.set(1, c.scaleY, 1);
      tempObj.updateMatrix();
      mesh.setMatrixAt(i, tempObj.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  const floodOn = weather === 'evening' || weather === 'night' || weather === 'cloudy' || weather === 'overcast';
  const lampEmissive = floodOn ? 0.5 + floodlightIntensity * 3.8 : 0.08;

  return (
    <group>
      {/* Distant surrounding meadow/ground skirt */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.08, 0]} receiveShadow>
        <circleGeometry args={[280, 48]} />
        <meshStandardMaterial color="#1f341b" roughness={0.95} />
      </mesh>

      {/* Main elliptical mowed cricket outfield */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0, 0]}
        scale={[FIELD.BOUNDARY_RADIUS_X + 7.5, FIELD.BOUNDARY_RADIUS_Z + 7.5, 1]}
        receiveShadow
      >
        <circleGeometry args={[1, 96]} />
        <meshStandardMaterial map={outfieldTex} roughness={0.88} metalness={0.02} />
      </mesh>

      {/* 30-yard oval fielding circle discs */}
      {!isNets &&
        innerCircleDiscs.map(([dx, dz], idx) => (
          <mesh key={idx} rotation={[-Math.PI / 2, 0, 0]} position={[dx, 0.012, dz]}>
            <circleGeometry args={[0.16, 8]} />
            <meshBasicMaterial color="#f0f4ee" transparent opacity={0.78} />
          </mesh>
        ))}

      {/* Inner square cut grass apron around the pitch strip */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]} receiveShadow>
        <planeGeometry args={[16, 26]} />
        <meshStandardMaterial color="#587e3c" roughness={0.85} />
      </mesh>

      {/* Authentic 22-yard cricket pitch surface */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} receiveShadow>
        <planeGeometry args={[FIELD.PITCH_WIDTH, FIELD.PITCH_LENGTH]} />
        <meshStandardMaterial map={pitchTex} roughness={0.84} metalness={0.02} />
      </mesh>

      {/* Thick padded elliptical boundary rope */}
      <mesh geometry={boundaryTubeGeo} castShadow receiveShadow>
        <meshStandardMaterial color="#f4f6f8" roughness={0.55} />
      </mesh>

      {/* Optional Practice Nets enclosure */}
      {isNets && (
        <group>
          {[-4.2, 4.2].map((nx) => (
            <mesh key={nx} position={[nx, 2.2, -1.5]}>
              <boxGeometry args={[0.06, 4.4, 24]} />
              <meshStandardMaterial color="#1f2937" transparent opacity={0.28} wireframe />
            </mesh>
          ))}
          <mesh position={[0, 4.4, -1.5]}>
            <boxGeometry args={[8.4, 0.06, 24]} />
            <meshStandardMaterial color="#1f2937" transparent opacity={0.22} wireframe />
          </mesh>
        </group>
      )}

      {/* Perimeter curved LED sponsor boards */}
      <mesh geometry={adWallGeo} receiveShadow>
        <meshStandardMaterial
          map={sponsorTex}
          side={THREE.DoubleSide}
          roughness={0.45}
          emissive="#ffffff"
          emissiveMap={sponsorTex}
          emissiveIntensity={weather === 'night' || weather === 'evening' ? 0.55 : 0.16}
        />
      </mesh>

      {/* Twin Sight Screens behind both ends */}
      {[FIELD.BOUNDARY_RADIUS_Z + 1.8, -(FIELD.BOUNDARY_RADIUS_Z + 1.8)].map((sz, i) => (
        <group key={i} position={[0, 0, sz]}>
          <mesh position={[0, 4.2, 0]} castShadow receiveShadow>
            <boxGeometry args={[18, 7.6, 0.45]} />
            <meshStandardMaterial color="#f6f7f9" roughness={0.55} />
          </mesh>
          {/* Steel legs */}
          {[-8, 0, 8].map((lx) => (
            <mesh key={lx} position={[lx, 2.0, sz > 0 ? 0.35 : -0.35]}>
              <boxGeometry args={[0.35, 4.2, 0.35]} />
              <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.4} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Grand Multi-Tier Stadium Seating Bowl */}
      <group scale={[1.0, 1.0, FIELD.STADIUM_BOWL_INNER_Z / FIELD.STADIUM_BOWL_INNER_X]}>
        {/* Lower bowl concrete rake */}
        <mesh position={[0, 5.4, 0]} rotation={[0, 0, 0]} receiveShadow>
          <cylinderGeometry args={[92, 72, 11.2, 64, 1, true]} />
          <meshStandardMaterial color="#1d283a" roughness={0.85} side={THREE.DoubleSide} />
        </mesh>
        {/* Lower deck facade ribbon */}
        <mesh position={[0, 11.3, 0]}>
          <cylinderGeometry args={[90, 90, 1.4, 64, 1, true]} />
          <meshStandardMaterial color="#0f1b2e" roughness={0.6} side={THREE.DoubleSide} />
        </mesh>
        {/* Upper bowl seating tier */}
        <mesh position={[0, 17.5, 0]} receiveShadow>
          <cylinderGeometry args={[102, 86, 11.8, 64, 1, true]} />
          <meshStandardMaterial color="#25344d" roughness={0.82} side={THREE.DoubleSide} />
        </mesh>
        {/* Iconic cantilevered white stadium roof halo */}
        <mesh position={[0, 26.5, 0]}>
          <cylinderGeometry args={[106, 80, 1.2, 64, 1, true]} />
          <meshStandardMaterial color="#d8dde4" roughness={0.5} metalness={0.2} side={THREE.DoubleSide} />
        </mesh>
        {/* Outer exterior architectural shell */}
        <mesh position={[0, 13.5, 0]}>
          <cylinderGeometry args={[105, 102, 27, 48, 1, true]} />
          <meshStandardMaterial color="#152033" roughness={0.75} />
        </mesh>
      </group>

      {/* Instanced Animated Spectators */}
      <instancedMesh ref={crowdRef} args={[undefined, undefined, crowdData.length]}>
        <boxGeometry args={[0.68, 1.05, 0.5]} />
        <meshStandardMaterial roughness={0.82} />
      </instancedMesh>

      {/* Heritage Pavilion Member's Stand (behind the bowler's end, iconic Ashes-style silhouette) */}
      <group position={[0, 0, -90]}>
        <mesh position={[0, 6.5, 0]} castShadow receiveShadow>
          <boxGeometry args={[38, 13, 12]} />
          <meshStandardMaterial color="#e8e2d5" roughness={0.75} />
        </mesh>
        {/* Classic sloped roof */}
        <mesh position={[0, 14.5, 0]} castShadow>
          <boxGeometry args={[41, 3.2, 14]} />
          <meshStandardMaterial color="#2b3d4f" roughness={0.58} />
        </mesh>
        {/* Glass media & dressing-room viewing boxes */}
        <mesh position={[0, 7.6, 6.1]}>
          <boxGeometry args={[32, 3.8, 0.25]} />
          <meshStandardMaterial color="#1f3b5c" metalness={0.65} roughness={0.18} />
        </mesh>
        <mesh position={[0, 2.4, 6.1]}>
          <boxGeometry args={[32, 2.8, 0.25]} />
          <meshStandardMaterial color="#27405c" metalness={0.6} roughness={0.22} />
        </mesh>
        {/* Gold crown emblem strip */}
        <mesh position={[0, 12.6, 6.15]}>
          <boxGeometry args={[28, 0.65, 0.2]} />
          <meshStandardMaterial color="#c9a24c" metalness={0.65} roughness={0.28} />
        </mesh>
      </group>

      {/* Live Jumbotron Scoreboard (Square Leg / Extra Cover Grandstand) */}
      <group position={[-66, 23, -38]} rotation={[0, 0.95, 0]}>
        <mesh castShadow>
          <boxGeometry args={[24, 12.5, 1.4]} />
          <meshStandardMaterial color="#0b1220" metalness={0.5} roughness={0.45} />
        </mesh>
        <mesh position={[0, 0, 0.78]}>
          <planeGeometry args={[22.2, 11]} />
          <meshBasicMaterial map={scoreboardTex} />
        </mesh>
      </group>

      {/* 4 Iconic Stadium Floodlight Towers */}
      {FLOODLIGHT_TOWERS.map(([tx, tz], idx) => (
        <group
          key={idx}
          position={[tx, 0, tz]}
          rotation={[0, Math.atan2(-tx, -tz), 0]}
        >
          {/* Tapered steel pylon mast */}
          <mesh position={[0, 23, 0]} castShadow>
            <cylinderGeometry args={[0.9, 1.85, 46, 8]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.55} roughness={0.42} />
          </mesh>
          {/* Diagonal headframe support */}
          <mesh position={[0, 47, 1.4]} rotation={[0.25, 0, 0]}>
            <boxGeometry args={[12.8, 7.6, 1.4]} />
            <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.45} />
          </mesh>
          {/* Emissive LED Floodlight Lamp Bank */}
          <mesh position={[0, 47.2, 2.25]} rotation={[0.25, 0, 0]}>
            <planeGeometry args={[11.6, 6.4]} />
            <meshStandardMaterial
              color="#fff8e7"
              emissive="#fff2cf"
              emissiveIntensity={lampEmissive}
              roughness={0.2}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

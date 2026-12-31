import { useMemo } from 'react';
import { Sky, Stars } from '@react-three/drei';
import type { GraphicsQuality, WeatherType } from '../../types/cricket';

interface EnvironmentRigProps {
  weather: WeatherType;
  graphics: GraphicsQuality;
  floodlightIntensity?: number; // 0..1 progressive switch-on during cinematic intro
}

const WEATHER_PRESETS: Record<
  WeatherType,
  {
    bg: string;
    fogColor: string;
    fogNear: number;
    fogFar: number;
    sunPos: [number, number, number];
    sunColor: string;
    sunIntensity: number;
    hemiSky: string;
    hemiGround: string;
    hemiIntensity: number;
    ambientIntensity: number;
    floodlightsOn: boolean;
    useSky: boolean;
    turbidity: number;
    rayleigh: number;
    showStars: boolean;
  }
> = {
  sunny: {
    bg: '#8cc4e8',
    fogColor: '#b8dcf0',
    fogNear: 120,
    fogFar: 320,
    sunPos: [55, 82, -45],
    sunColor: '#fff5dc',
    sunIntensity: 2.35,
    hemiSky: '#a8d8ff',
    hemiGround: '#3d5c2b',
    hemiIntensity: 0.72,
    ambientIntensity: 0.25,
    floodlightsOn: false,
    useSky: true,
    turbidity: 4,
    rayleigh: 1.4,
    showStars: false,
  },
  cloudy: {
    bg: '#9fb0be',
    fogColor: '#9fb0be',
    fogNear: 110,
    fogFar: 290,
    sunPos: [30, 75, -25],
    sunColor: '#eef3f8',
    sunIntensity: 1.25,
    hemiSky: '#c6d4e1',
    hemiGround: '#3d4f33',
    hemiIntensity: 0.85,
    ambientIntensity: 0.35,
    floodlightsOn: true,
    useSky: true,
    turbidity: 10,
    rayleigh: 0.6,
    showStars: false,
  },
  overcast: {
    bg: '#6d7b89',
    fogColor: '#6d7b89',
    fogNear: 85,
    fogFar: 250,
    sunPos: [15, 65, -20],
    sunColor: '#dce4ec',
    sunIntensity: 0.85,
    hemiSky: '#8fa0b0',
    hemiGround: '#2f3d28',
    hemiIntensity: 0.75,
    ambientIntensity: 0.32,
    floodlightsOn: true,
    useSky: false,
    turbidity: 12,
    rayleigh: 0.3,
    showStars: false,
  },
  evening: {
    bg: '#1c243b',
    fogColor: '#2d3550',
    fogNear: 105,
    fogFar: 300,
    sunPos: [-78, 16, -42],
    sunColor: '#ff9d5c',
    sunIntensity: 1.45,
    hemiSky: '#586d9e',
    hemiGround: '#24301f',
    hemiIntensity: 0.58,
    ambientIntensity: 0.22,
    floodlightsOn: true,
    useSky: true,
    turbidity: 14,
    rayleigh: 3.2,
    showStars: true,
  },
  night: {
    bg: '#091121',
    fogColor: '#0e172c',
    fogNear: 95,
    fogFar: 270,
    sunPos: [20, 60, -30],
    sunColor: '#a6c4ff',
    sunIntensity: 0.42,
    hemiSky: '#1e355e',
    hemiGround: '#1a2718',
    hemiIntensity: 0.45,
    ambientIntensity: 0.2,
    floodlightsOn: true,
    useSky: false,
    turbidity: 8,
    rayleigh: 0.2,
    showStars: true,
  },
};

export function EnvironmentRig({
  weather,
  graphics,
  floodlightIntensity = 1,
}: EnvironmentRigProps) {
  const cfg = WEATHER_PRESETS[weather];
  const shadowSize = useMemo(() => {
    if (graphics === 'ultra') return 4096;
    if (graphics === 'high') return 2048;
    if (graphics === 'medium') return 1024;
    return 512;
  }, [graphics]);

  const floodPower = cfg.floodlightsOn ? floodlightIntensity : 0;

  return (
    <>
      <color attach="background" args={[cfg.bg]} />
      <fog attach="fog" args={[cfg.fogColor, cfg.fogNear, cfg.fogFar]} />

      {cfg.useSky && (
        <Sky
          distance={450000}
          sunPosition={cfg.sunPos}
          turbidity={cfg.turbidity}
          rayleigh={cfg.rayleigh}
          mieCoefficient={0.008}
          mieDirectionalG={0.85}
        />
      )}

      {cfg.showStars && (
        <Stars
          radius={190}
          depth={60}
          count={weather === 'night' ? 2200 : 700}
          factor={3.2}
          fade
          speed={0.4}
        />
      )}

      <ambientLight intensity={cfg.ambientIntensity} />
      <hemisphereLight args={[cfg.hemiSky, cfg.hemiGround, cfg.hemiIntensity]} />

      {/* Key directional sun/sky light with tight crisp pitch shadows */}
      <directionalLight
        position={cfg.sunPos}
        color={cfg.sunColor}
        intensity={cfg.sunIntensity}
        castShadow={graphics !== 'low'}
        shadow-mapSize-width={shadowSize}
        shadow-mapSize-height={shadowSize}
        shadow-camera-near={10}
        shadow-camera-far={240}
        shadow-camera-left={-36}
        shadow-camera-right={36}
        shadow-camera-top={36}
        shadow-camera-bottom={-36}
        shadow-bias={-0.0004}
        shadow-normalBias={0.025}
      />

      {/* Four Stadium Floodlight Illumination Banks */}
      {floodPower > 0.02 && (
        <>
          <pointLight
            position={[56, 48, 60]}
            color="#fff4e0"
            intensity={floodPower * (weather === 'night' ? 950 : 480)}
            distance={185}
            decay={1.45}
          />
          <pointLight
            position={[-56, 48, 60]}
            color="#fff4e0"
            intensity={floodPower * (weather === 'night' ? 950 : 480)}
            distance={185}
            decay={1.45}
          />
          <pointLight
            position={[56, 48, -60]}
            color="#fff0d8"
            intensity={floodPower * (weather === 'night' ? 880 : 420)}
            distance={185}
            decay={1.45}
          />
          <pointLight
            position={[-56, 48, -60]}
            color="#fff0d8"
            intensity={floodPower * (weather === 'night' ? 880 : 420)}
            distance={185}
            decay={1.45}
          />
          {/* Subtle central pitch broadcast fill so batsman & seam shine crisply at night */}
          <directionalLight
            position={[-22, 34, 24]}
            color="#e9f2ff"
            intensity={floodPower * (weather === 'night' ? 1.15 : 0.45)}
          />
        </>
      )}
    </>
  );
}

"use client";
import React, { Component, Suspense, useEffect, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { Environment, OrbitControls, Sparkles } from "@react-three/drei";
import * as THREE from "three";
import { SnowParticles } from "./SnowParticles";

interface ErrorBoundaryState {
  hasError: boolean;
}

class SceneErrorBoundary extends Component<{ children: React.ReactNode; fallback: React.ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };
  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

function hasWebGL(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(window.WebGLRenderingContext && (canvas.getContext("webgl2") || canvas.getContext("webgl")));
  } catch {
    return false;
  }
}

interface ChristmasSceneProps {
  children: React.ReactNode;
  cameraPosition?: [number, number, number];
  fov?: number;
  enableOrbit?: boolean;
  dimmed?: boolean;
  className?: string;
  fallback?: React.ReactNode;
}

export function ChristmasScene({
  children,
  cameraPosition = [0, 3.2, 8.8],
  fov = 44,
  enableOrbit = true,
  dimmed = false,
  className = "h-full w-full",
  fallback,
}: ChristmasSceneProps) {
  const [supported, setSupported] = useState(true);

  useEffect(() => {
    setSupported(hasWebGL());
  }, []);

  const defaultFallback = fallback ?? (
    <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_top,_rgba(212,175,98,0.18),_#101B19_70%)] p-8 text-center">
      <div className="max-w-md rounded-2xl border border-gold/30 bg-midnight/80 p-6 backdrop-blur">
        <p className="font-display text-xl text-gold">Festive 3D Scene</p>
        <p className="mt-2 text-sm text-snow/75">
          Interactive 3D rendering is unavailable on this device. All Secret Santa features remain fully available.
        </p>
      </div>
    </div>
  );

  if (!supported) return <div className={className}>{defaultFallback}</div>;

  return (
    <div className={className}>
      <SceneErrorBoundary fallback={defaultFallback}>
        <Canvas
          shadows
          dpr={[1, 1.75]}
          camera={{ position: cameraPosition, fov, near: 0.1, far: 80 }}
          gl={{
            antialias: true,
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: dimmed ? 0.72 : 1.08,
          }}
        >
          <color attach="background" args={[dimmed ? "#09100E" : "#101B19"]} />
          <fog attach="fog" args={[dimmed ? "#09100E" : "#101B19", 10, 26]} />

          {/* Warm Christmas Lighting */}
          <ambientLight intensity={dimmed ? 0.22 : 0.42} color="#FFF3DC" />
          <directionalLight
            position={[5, 9, 6]}
            intensity={dimmed ? 0.75 : 1.65}
            color="#FFE2B3"
            castShadow
            shadow-mapSize={[1024, 1024]}
          />
          <pointLight position={[-5, 4, -3]} intensity={1.1} color="#9E1B32" distance={14} />
          <pointLight position={[5, 3, 4]} intensity={1.2} color="#D4AF62" distance={14} />

          <Suspense fallback={null}>
            {/* Subtle Reflective Festive Floor */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.2, 0]} receiveShadow>
              <circleGeometry args={[18, 64]} />
              <meshStandardMaterial color="#0D1715" roughness={0.45} metalness={0.25} />
            </mesh>

            <SnowParticles count={280} goldCount={80} />
            <Sparkles count={45} scale={[12, 6, 12]} size={2.2} speed={0.35} color="#D4AF62" opacity={0.55} />
            {children}
            <Environment preset="night" />
          </Suspense>

          {enableOrbit && (
            <OrbitControls
              enablePan={false}
              minDistance={4.2}
              maxDistance={14}
              minPolarAngle={Math.PI / 5}
              maxPolarAngle={Math.PI / 2.12}
              autoRotate={false}
            />
          )}
        </Canvas>
      </SceneErrorBoundary>
    </div>
  );
}

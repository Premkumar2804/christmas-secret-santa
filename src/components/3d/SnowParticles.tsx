"use client";
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

interface SnowParticlesProps {
  count?: number;
  goldCount?: number;
  spread?: number;
  height?: number;
}

export function SnowParticles({ count = 320, goldCount = 90, spread = 24, height = 14 }: SnowParticlesProps) {
  const snowRef = useRef<THREE.Points>(null);
  const goldRef = useRef<THREE.Points>(null);

  const snowData = useMemo(() => {
    const positions = new Float32Array(count * 3);
    const speeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * spread;
      positions[i * 3 + 1] = Math.random() * height;
      positions[i * 3 + 2] = (Math.random() - 0.5) * spread;
      speeds[i] = 0.4 + Math.random() * 0.9;
    }
    return { positions, speeds };
  }, [count, spread, height]);

  const goldData = useMemo(() => {
    const positions = new Float32Array(goldCount * 3);
    const phases = new Float32Array(goldCount);
    for (let i = 0; i < goldCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * (spread * 0.65);
      positions[i * 3 + 1] = 0.4 + Math.random() * (height * 0.55);
      positions[i * 3 + 2] = (Math.random() - 0.5) * (spread * 0.65);
      phases[i] = Math.random() * Math.PI * 2;
    }
    return { positions, phases };
  }, [goldCount, spread, height]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;

    if (snowRef.current) {
      const attr = snowRef.current.geometry.attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < count; i++) {
        arr[i * 3 + 1] -= snowData.speeds[i] * dt;
        arr[i * 3] += Math.sin(t * 0.6 + i) * 0.004;
        if (arr[i * 3 + 1] < -0.5) {
          arr[i * 3 + 1] = height;
          arr[i * 3] = (Math.random() - 0.5) * spread;
        }
      }
      attr.needsUpdate = true;
    }

    if (goldRef.current) {
      const attr = goldRef.current.geometry.attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < goldCount; i++) {
        arr[i * 3 + 1] += Math.sin(t * 0.9 + goldData.phases[i]) * 0.0025;
      }
      attr.needsUpdate = true;
    }
  });

  return (
    <group>
      <points ref={snowRef}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" count={count} array={snowData.positions} itemSize={3} />
        </bufferGeometry>
        <pointsMaterial
          color="#F8F7F2"
          size={0.09}
          transparent
          opacity={0.78}
          sizeAttenuation
          depthWrite={false}
        />
      </points>

      <points ref={goldRef}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" count={goldCount} array={goldData.positions} itemSize={3} />
        </bufferGeometry>
        <pointsMaterial
          color="#D4AF62"
          size={0.11}
          transparent
          opacity={0.7}
          sizeAttenuation
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </points>
    </group>
  );
}

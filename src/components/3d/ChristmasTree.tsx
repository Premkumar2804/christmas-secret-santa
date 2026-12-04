"use client";
import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

interface ChristmasTreeProps {
  position?: [number, number, number];
  scale?: number;
}

export function ChristmasTree({ position = [0, 0, 0], scale = 1 }: ChristmasTreeProps) {
  const starRef = useRef<THREE.Mesh>(null);
  const lightsRef = useRef<THREE.Group>(null);

  const tiers = useMemo(
    () => [
      { y: 1.4, radius: 1.85, height: 1.75 },
      { y: 2.35, radius: 1.5, height: 1.55 },
      { y: 3.25, radius: 1.15, height: 1.35 },
      { y: 4.05, radius: 0.82, height: 1.15 },
      { y: 4.72, radius: 0.48, height: 0.9 },
    ],
    [],
  );

  const ornaments = useMemo(() => {
    const items: { pos: [number, number, number]; color: string; size: number; isLight: boolean; phase: number }[] = [];
    tiers.forEach((tier, ti) => {
      const count = 10 - ti;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + ti * 0.45;
        const r = tier.radius * 0.78;
        const y = tier.y - tier.height * 0.28 + (i % 2) * 0.16;
        const isLight = i % 2 === 0;
        items.push({
          pos: [Math.cos(angle) * r, y, Math.sin(angle) * r],
          color: isLight ? "#FFE4A3" : i % 3 === 0 ? "#9E1B32" : "#D4AF62",
          size: isLight ? 0.055 : 0.095,
          isLight,
          phase: i * 0.9 + ti,
        });
      }
    });
    return items;
  }, [tiers]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (starRef.current) {
      starRef.current.rotation.y = t * 0.45;
    }
    if (lightsRef.current) {
      lightsRef.current.children.forEach((child, idx) => {
        const mesh = child as THREE.Mesh;
        const mat = mesh.material as THREE.MeshStandardMaterial;
        if (mat && ornaments[idx]?.isLight) {
          mat.emissiveIntensity = 1.1 + Math.sin(t * 2.4 + ornaments[idx].phase) * 0.65;
        }
      });
    }
  });

  return (
    <group position={position} scale={scale}>
      {/* Tree Trunk */}
      <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.24, 0.34, 1.0, 14]} />
        <meshStandardMaterial color="#3B2314" roughness={0.92} />
      </mesh>

      {/* Pine Foliage Tiers */}
      {tiers.map((tier, idx) => (
        <mesh key={idx} position={[0, tier.y, 0]} castShadow receiveShadow>
          <coneGeometry args={[tier.radius, tier.height, 24]} />
          <meshStandardMaterial
            color={idx % 2 === 0 ? "#123D2D" : "#0E3325"}
            roughness={0.86}
            metalness={0.04}
          />
        </mesh>
      ))}

      {/* Ornaments & Animated Warm Fairy Lights */}
      <group ref={lightsRef}>
        {ornaments.map((o, idx) => (
          <mesh key={idx} position={o.pos} castShadow={!o.isLight}>
            <sphereGeometry args={[o.size, 14, 14]} />
            {o.isLight ? (
              <meshStandardMaterial
                color="#FFF3D1"
                emissive="#FFB94E"
                emissiveIntensity={1.4}
                roughness={0.2}
              />
            ) : (
              <meshStandardMaterial color={o.color} metalness={0.85} roughness={0.18} />
            )}
          </mesh>
        ))}
      </group>

      {/* Golden Star Topper */}
      <mesh ref={starRef} position={[0, 5.38, 0]}>
        <octahedronGeometry args={[0.28, 0]} />
        <meshStandardMaterial
          color="#F5D77F"
          emissive="#D4AF62"
          emissiveIntensity={1.5}
          metalness={0.9}
          roughness={0.15}
        />
      </mesh>
      <pointLight position={[0, 5.38, 0]} color="#FFD98E" intensity={2.2} distance={7} />
      <pointLight position={[0, 2.8, 0.8]} color="#FFBE6B" intensity={1.6} distance={8} />
    </group>
  );
}

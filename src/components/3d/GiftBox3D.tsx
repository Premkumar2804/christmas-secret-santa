"use client";
import { useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Html, Text } from "@react-three/drei";
import * as THREE from "three";

export type GiftTheme = "red" | "green" | "gold";
export type RevealStage = "closed" | "opening" | "opened";

interface GiftBox3DProps {
  number?: number;
  position?: [number, number, number];
  rotationY?: number;
  scale?: number;
  theme?: GiftTheme;
  taken?: boolean;
  mine?: boolean;
  selected?: boolean;
  interactive?: boolean;
  revealStage?: RevealStage;
  recipientName?: string | null;
  onSelect?: (giftNumber: number) => void;
}

const THEME_COLORS: Record<GiftTheme, { box: string; lid: string; roughness: number; metalness: number }> = {
  red: { box: "#9E1B32", lid: "#B0203A", roughness: 0.78, metalness: 0.08 },
  green: { box: "#123D2D", lid: "#174B38", roughness: 0.78, metalness: 0.08 },
  gold: { box: "#B89143", lid: "#D4AF62", roughness: 0.36, metalness: 0.65 },
};

export function GiftBox3D({
  number,
  position = [0, 0, 0],
  rotationY = 0,
  scale = 1,
  theme,
  taken = false,
  mine = false,
  selected = false,
  interactive = true,
  revealStage = "closed",
  recipientName = null,
  onSelect,
}: GiftBox3DProps) {
  const groupRef = useRef<THREE.Group>(null);
  const lidRef = useRef<THREE.Group>(null);
  const ribbonLoopRef = useRef<THREE.Group>(null);
  const glowRef = useRef<THREE.PointLight>(null);
  const [hovered, setHovered] = useState(false);

  const resolvedTheme: GiftTheme = useMemo(() => {
    if (theme) return theme;
    if (mine) return "gold";
    if (!number) return "red";
    return number % 2 === 1 ? "red" : "green";
  }, [theme, mine, number]);

  const palette = THEME_COLORS[resolvedTheme];
  const label = number !== undefined ? String(number).padStart(2, "0") : null;
  const isDisabled = taken && !mine;

  // Target reveal progress: 0 = closed, 1 = opened
  const revealProgress = useRef(revealStage === "opened" ? 1 : 0);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;

    if (groupRef.current) {
      const targetScale =
        scale * (selected ? 1.14 : hovered && interactive && !isDisabled ? 1.09 : 1);
      groupRef.current.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), dt * 7);

      if (hovered && interactive && !isDisabled && revealStage === "closed") {
        groupRef.current.rotation.y += dt * 0.65;
      } else if (selected && revealStage === "closed") {
        groupRef.current.rotation.y += dt * 0.45;
      } else {
        groupRef.current.rotation.y = THREE.MathUtils.lerp(
          groupRef.current.rotation.y,
          rotationY + Math.sin(t * 0.6 + (number ?? 0)) * 0.03,
          dt * 4,
        );
      }
    }

    const targetOpen = revealStage === "opening" || revealStage === "opened" ? 1 : 0;
    revealProgress.current = THREE.MathUtils.lerp(revealProgress.current, targetOpen, dt * 2.2);
    const p = revealProgress.current;

    if (lidRef.current) {
      lidRef.current.position.y = 0.56 + p * 0.72;
      lidRef.current.position.z = -p * 0.42;
      lidRef.current.rotation.x = -p * 0.78;
    }

    if (ribbonLoopRef.current) {
      const loosen = 1 + p * 0.28;
      ribbonLoopRef.current.scale.set(loosen, 1 - p * 0.2, loosen);
      ribbonLoopRef.current.rotation.y = p * 0.35;
    }

    if (glowRef.current) {
      glowRef.current.intensity = p * 4.5 + (hovered && !isDisabled ? 1.2 : 0) + (mine ? 0.6 : 0);
    }
  });

  const ribbonColor = isDisabled ? "#6B6860" : "#D4AF62";
  const boxOpacity = isDisabled ? 0.52 : 1;

  return (
    <group
      ref={groupRef}
      position={position}
      rotation={[0, rotationY, 0]}
      onPointerOver={(e) => {
        if (!interactive || isDisabled) return;
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = "auto";
      }}
      onClick={(e) => {
        if (!interactive || isDisabled || number === undefined) return;
        e.stopPropagation();
        onSelect?.(number);
      }}
    >
      {/* Box Base */}
      <mesh position={[0, 0.25, 0]} castShadow receiveShadow>
        <boxGeometry args={[1, 0.9, 1]} />
        <meshStandardMaterial
          color={isDisabled ? "#2A3230" : palette.box}
          roughness={palette.roughness}
          metalness={palette.metalness}
          transparent={isDisabled}
          opacity={boxOpacity}
        />
      </mesh>

      {/* Vertical Cross Ribbons on Base */}
      <mesh position={[0, 0.25, 0]} castShadow>
        <boxGeometry args={[1.02, 0.905, 0.16]} />
        <meshStandardMaterial color={ribbonColor} metalness={0.86} roughness={0.22} />
      </mesh>
      <mesh position={[0, 0.25, 0]} castShadow>
        <boxGeometry args={[0.16, 0.905, 1.02]} />
        <meshStandardMaterial color={ribbonColor} metalness={0.86} roughness={0.22} />
      </mesh>

      {/* Warm Inner Golden Glow (illuminates during reveal) */}
      <pointLight ref={glowRef} position={[0, 0.55, 0]} color="#FFD479" intensity={0} distance={5.5} />
      {revealStage !== "closed" && (
        <mesh position={[0, 0.45, 0]}>
          <sphereGeometry args={[0.32, 16, 16]} />
          <meshStandardMaterial
            color="#FFE8A3"
            emissive="#D4AF62"
            emissiveIntensity={2.4}
            transparent
            opacity={0.75}
          />
        </mesh>
      )}

      {/* Box Lid + Bow */}
      <group ref={lidRef} position={[0, 0.56, 0]}>
        <mesh position={[0, 0.16, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.08, 0.22, 1.08]} />
          <meshStandardMaterial
            color={isDisabled ? "#343D3B" : palette.lid}
            roughness={palette.roughness}
            metalness={palette.metalness}
            transparent={isDisabled}
            opacity={boxOpacity}
          />
        </mesh>
        {/* Lid Ribbons */}
        <mesh position={[0, 0.165, 0]}>
          <boxGeometry args={[1.1, 0.225, 0.16]} />
          <meshStandardMaterial color={ribbonColor} metalness={0.86} roughness={0.22} />
        </mesh>
        <mesh position={[0, 0.165, 0]}>
          <boxGeometry args={[0.16, 0.225, 1.1]} />
          <meshStandardMaterial color={ribbonColor} metalness={0.86} roughness={0.22} />
        </mesh>

        {/* Sculpted 3D Bow */}
        <group ref={ribbonLoopRef} position={[0, 0.32, 0]}>
          <mesh position={[0, 0, 0]}>
            <sphereGeometry args={[0.085, 14, 14]} />
            <meshStandardMaterial color={ribbonColor} metalness={0.9} roughness={0.18} />
          </mesh>
          {[0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2].map((ang, i) => (
            <mesh key={i} position={[Math.cos(ang) * 0.16, 0.04, Math.sin(ang) * 0.16]} rotation={[0, -ang, 0.45]}>
              <torusGeometry args={[0.13, 0.038, 10, 22]} />
              <meshStandardMaterial color={ribbonColor} metalness={0.9} roughness={0.18} />
            </mesh>
          ))}
        </group>
      </group>

      {/* Number Tag on Front */}
      {label && (
        <group position={[0, 0.25, 0.525]}>
          <mesh>
            <planeGeometry args={[0.42, 0.24]} />
            <meshStandardMaterial
              color={mine ? "#D4AF62" : "#101B19"}
              metalness={0.4}
              roughness={0.4}
            />
          </mesh>
          <Text
            position={[0, 0, 0.01]}
            fontSize={0.13}
            color={mine ? "#101B19" : isDisabled ? "#8C8A82" : "#D4AF62"}
            anchorX="center"
            anchorY="middle"
            fontWeight="bold"
          >
            {label}
          </Text>
        </group>
      )}

      {/* Hover / Mine Floating Badge */}
      {(hovered || selected) && label && revealStage === "closed" && (
        <Html position={[0, 1.18, 0]} center distanceFactor={8}>
          <div className="pointer-events-none whitespace-nowrap rounded-full border border-gold/60 bg-midnight/90 px-3 py-1 text-xs font-medium tracking-wider text-gold shadow-lg backdrop-blur">
            {mine ? `Your Gift #${label}` : isDisabled ? `Gift #${label} • Claimed` : `Gift #${label}`}
          </div>
        </Html>
      )}

      {/* Rising Name Card during Reveal */}
      {revealStage !== "closed" && recipientName && (
        <Html position={[0, 1.35, 0]} center distanceFactor={6}>
          <div className="w-64 animate-fade-in rounded-xl border border-gold/70 bg-midnight/95 px-5 py-4 text-center shadow-[0_0_40px_rgba(212,175,98,0.45)] backdrop-blur-md">
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-gold/85">
              Your Secret Santa Recipient
            </p>
            <p className="mt-2 font-display text-2xl font-bold text-snow">{recipientName}</p>
            <p className="mt-1.5 text-xs text-gold/90">Make their Christmas unforgettable!</p>
          </div>
        </Html>
      )}
    </group>
  );
}

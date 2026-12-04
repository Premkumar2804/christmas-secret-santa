"use client";
import { motion } from "framer-motion";
import { useMemo } from "react";

export function ConfettiBurst({ active }: { active: boolean }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: 36 }, (_, i) => ({
        id: i,
        x: (Math.random() - 0.5) * 520,
        y: -140 - Math.random() * 240,
        rot: Math.random() * 540 - 270,
        color: i % 3 === 0 ? "#D4AF62" : i % 3 === 1 ? "#9E1B32" : "#F8F7F2",
        size: 6 + (i % 4) * 2,
        delay: (i % 6) * 0.04,
      })),
    [],
  );

  if (!active) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center overflow-hidden">
      {pieces.map((p) => (
        <motion.span
          key={p.id}
          initial={{ opacity: 1, x: 0, y: 40, scale: 0.4, rotate: 0 }}
          animate={{ opacity: 0, x: p.x, y: p.y, scale: 1, rotate: p.rot }}
          transition={{ duration: 1.8, delay: p.delay, ease: "easeOut" }}
          style={{
            position: "absolute",
            width: p.size,
            height: p.size * 0.65,
            backgroundColor: p.color,
            borderRadius: 2,
          }}
        />
      ))}
    </div>
  );
}

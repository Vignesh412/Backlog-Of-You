import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Scene1 } from "./video_scenes/Scene1";
import { Scene2 } from "./video_scenes/Scene2";
import { Scene3 } from "./video_scenes/Scene3";
import { Scene4 } from "./video_scenes/Scene4";
import { Scene5 } from "./video_scenes/Scene5";

// Scene durations in ms — varied pacing: weight(6s) forgetting(5s) curator(7s) relief(5.5s) name(7s)
const SCENE_DURATIONS: Record<string, number> = {
  weight:    6000,
  forgetting: 5000,
  curator:   7000,
  relief:    5500,
  name:      7000,
};

const SCENE_KEYS = Object.keys(SCENE_DURATIONS);

// Persistent background orbital positions for each scene
const ORBITAL_POS = [
  { x: "45%", y: "30%", scale: 2.2, opacity: 0.12 },
  { x: "20%", y: "60%", scale: 1.5, opacity: 0.08 },
  { x: "70%", y: "20%", scale: 1.8, opacity: 0.14 },
  { x: "60%", y: "55%", scale: 1.2, opacity: 0.09 },
  { x: "40%", y: "45%", scale: 2.0, opacity: 0.11 },
];

export function VideoTemplate() {
  const [currentScene, setCurrentScene] = useState(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let idx = 0;

    function advance() {
      idx = (idx + 1) % SCENE_KEYS.length;
      setCurrentScene(idx);
      scheduleNext(idx);
    }

    function scheduleNext(i: number) {
      timerRef.current = setTimeout(advance, SCENE_DURATIONS[SCENE_KEYS[i]]);
    }

    scheduleNext(0);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const orbital = ORBITAL_POS[currentScene];

  return (
    <div className="relative w-full overflow-hidden" style={{ height: "100dvh" }}>

      {/* ───── PERSISTENT PAPER BACKGROUND ───── */}
      <div
        className="absolute inset-0"
        style={{
          background: "linear-gradient(160deg, #f8f5f1 0%, #f2ece3 40%, #ede5d8 100%)",
        }}
      />

      {/* Grain texture overlay */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.04'/%3E%3C/svg%3E")`,
          opacity: 0.6,
        }}
      />

      {/* ───── PERSISTENT ORBITAL AMBER GLOW ───── */}
      <motion.div
        className="absolute rounded-full pointer-events-none"
        style={{
          width: "60vw",
          height: "60vw",
          background: "radial-gradient(circle, rgba(211,140,69,0.15) 0%, transparent 70%)",
          translateX: "-50%",
          translateY: "-50%",
        }}
        animate={{
          left: orbital.x,
          top: orbital.y,
          scale: orbital.scale,
          opacity: orbital.opacity * 8,
        }}
        transition={{ duration: 1.8, ease: [0.16, 1, 0.3, 1] }}
      />

      {/* ───── PERSISTENT FLOATING DUST ORBS ───── */}
      {[
        { w: 180, h: 180, l: "8%",  t: "15%", dur: 14 },
        { w: 120, h: 120, l: "78%", t: "8%",  dur: 11 },
        { w: 80,  h: 80,  l: "55%", t: "75%", dur: 16 },
        { w: 60,  h: 60,  l: "20%", t: "80%", dur: 9  },
      ].map((orb, i) => (
        <motion.div
          key={`orb-${i}`}
          className="absolute rounded-full pointer-events-none"
          style={{
            width: orb.w,
            height: orb.h,
            left: orb.l,
            top: orb.t,
            background: "radial-gradient(circle, rgba(211,140,69,0.06) 0%, transparent 70%)",
          }}
          animate={{
            y: [0, -30, 10, -20, 0],
            x: [0, 15, -10, 20, 0],
            scale: [1, 1.1, 0.95, 1.05, 1],
          }}
          transition={{
            duration: orb.dur,
            repeat: Infinity,
            ease: "easeInOut",
            delay: i * 2.5,
          }}
        />
      ))}

      {/* ───── PERSISTENT AMBER ACCENT LINE ───── */}
      <motion.div
        className="absolute pointer-events-none"
        style={{
          height: "1px",
          background: "linear-gradient(90deg, transparent, rgba(211,140,69,0.5), transparent)",
        }}
        animate={{
          top: ["20%", "78%", "35%", "65%", "50%"][currentScene],
          left: ["10%", "5%", "60%", "20%", "35%"][currentScene],
          width: ["30%", "45%", "20%", "55%", "28%"][currentScene],
          opacity: [0.7, 0.4, 0.8, 0.5, 0.6][currentScene],
        }}
        transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }}
      />

      {/* ───── SCENE FOREGROUND (AnimatePresence) ───── */}
      <AnimatePresence mode="popLayout">
        {currentScene === 0 && <Scene1 key="weight" />}
        {currentScene === 1 && <Scene2 key="forgetting" />}
        {currentScene === 2 && <Scene3 key="curator" />}
        {currentScene === 3 && <Scene4 key="relief" />}
        {currentScene === 4 && <Scene5 key="name" />}
      </AnimatePresence>
    </div>
  );
}

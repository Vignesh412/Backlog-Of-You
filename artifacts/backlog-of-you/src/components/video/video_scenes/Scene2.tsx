import { useState, useEffect } from "react";
import { motion } from "framer-motion";

// Scene 2: The Forgetting — items slip away unread
// Duration: ~5000ms
// Mood: wistful, the passing of time, dust settling

const FADING_ITEMS = [
  { label: "The Manager's Path", rot: -3, x: "15%", y: "20%" },
  { label: "Feynman Lectures", rot: 4, x: "60%", y: "15%" },
  { label: "Mountain bike restoration guide", rot: -5, x: "78%", y: "40%" },
  { label: "letterboxd.com/watchlist", rot: 2, x: "10%", y: "58%" },
  { label: "Nadia Rahman on boundaries", rot: 6, x: "50%", y: "70%" },
  { label: "github.com/awesome-rust", rot: -2, x: "30%", y: "82%" },
];

export function Scene2() {
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    const timers = [
      setTimeout(() => setPhase(1), 100),
      setTimeout(() => setPhase(2), 800),
      setTimeout(() => setPhase(3), 2200),
      setTimeout(() => setPhase(4), 3600),
    ];
    return () => timers.forEach(clearTimeout);
  }, []);

  return (
    <motion.div
      className="absolute inset-0 overflow-hidden flex items-center justify-center"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 1.0, ease: "easeInOut" }}
    >
      {/* Atmospheric haze — deepens as things fade */}
      <motion.div
        className="absolute inset-0"
        style={{
          background: "radial-gradient(ellipse 100% 80% at 50% 60%, rgba(245,241,235,0.0) 0%, rgba(245,241,235,0.95) 100%)",
        }}
        animate={{ opacity: phase >= 3 ? 1 : 0 }}
        transition={{ duration: 2.0 }}
      />

      {/* Fading items floating then dissolving */}
      {FADING_ITEMS.map((item, i) => (
        <motion.div
          key={i}
          className="absolute font-sans text-xs font-medium rounded-lg px-3 py-1.5"
          style={{
            left: item.x,
            top: item.y,
            color: "#8d8a86",
            background: "rgba(248,245,241,0.7)",
            border: "1px solid rgba(231,226,218,0.6)",
            rotate: item.rot,
            whiteSpace: "nowrap",
          }}
          initial={{ opacity: 0, filter: "blur(0px)" }}
          animate={{
            opacity: phase >= 1 ? (phase >= 3 ? 0 : 0.7) : 0,
            filter: phase >= 3 ? "blur(8px)" : "blur(0px)",
            y: phase >= 3 ? -12 : 0,
          }}
          transition={{
            duration: phase >= 3 ? 1.8 : 0.8,
            delay: phase >= 1 ? i * 0.12 : 0,
            ease: "easeOut",
          }}
        >
          {item.label}
        </motion.div>
      ))}

      {/* Time counter — months passing */}
      <div className="relative z-10 text-center">
        <motion.div
          className="font-serif"
          style={{
            fontSize: "clamp(3rem, 8vw, 7rem)",
            color: "#3d3a38",
            fontWeight: 300,
            letterSpacing: "-0.03em",
            lineHeight: 1,
          }}
          initial={{ opacity: 0 }}
          animate={{ opacity: phase >= 2 ? 1 : 0 }}
          transition={{ duration: 1.2 }}
        >
          <motion.span
            animate={
              phase >= 2
                ? {
                    opacity: [1, 0.4, 1, 0.4, 1],
                  }
                : {}
            }
            transition={{ duration: 3.5, ease: "easeInOut" }}
          >
            3 months ago
          </motion.span>
        </motion.div>

        <motion.p
          className="font-sans mt-4"
          style={{
            fontSize: "clamp(0.85rem, 1.5vw, 1rem)",
            color: "#8d8a86",
            letterSpacing: "0.05em",
          }}
          initial={{ opacity: 0 }}
          animate={{ opacity: phase >= 2 ? 0.75 : 0 }}
          transition={{ duration: 1.0, delay: 0.4 }}
        >
          you saved something with the best of intentions
        </motion.p>

        <motion.p
          className="font-serif mt-6"
          style={{
            fontSize: "clamp(1.1rem, 2.2vw, 1.6rem)",
            color: "#d38c45",
            fontWeight: 300,
            fontStyle: "italic",
          }}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: phase >= 4 ? 1 : 0, y: phase >= 4 ? 0 : 8 }}
          transition={{ duration: 1.2 }}
        >
          It's still waiting.
        </motion.p>
      </div>

      {/* Slow amber dust particles floating upward */}
      {[...Array(6)].map((_, i) => (
        <motion.div
          key={`dust-${i}`}
          className="absolute rounded-full"
          style={{
            width: `${4 + i * 2}px`,
            height: `${4 + i * 2}px`,
            background: "rgba(211,140,69,0.3)",
            left: `${15 + i * 14}%`,
            bottom: "10%",
          }}
          animate={{
            y: [0, -(80 + i * 30), -(160 + i * 40)],
            opacity: [0, 0.5, 0],
            x: [0, (i % 2 === 0 ? 1 : -1) * (10 + i * 5), 0],
          }}
          transition={{
            duration: 4 + i * 0.8,
            repeat: Infinity,
            delay: i * 0.7,
            ease: "easeOut",
          }}
        />
      ))}
    </motion.div>
  );
}

import { useState, useEffect } from "react";
import { motion } from "framer-motion";

// Scene 4: The Relief — not overwhelmed, just one
// Duration: ~5500ms
// Mood: spacious, exhale, quiet joy

const TIME_OPTIONS = [
  { label: "10 minutes", desc: "a quick read" },
  { label: "1 hour", desc: "something deeper" },
  { label: "the afternoon", desc: "a rabbit hole" },
];

export function Scene4() {
  const [phase, setPhase] = useState(0);
  const [activeTime, setActiveTime] = useState<number | null>(null);

  useEffect(() => {
    const timers = [
      setTimeout(() => setPhase(1), 200),
      setTimeout(() => setPhase(2), 900),
      setTimeout(() => setPhase(3), 2000),
      setTimeout(() => { setPhase(4); setActiveTime(0); }, 3000),
      setTimeout(() => setActiveTime(1), 3600),
      setTimeout(() => setActiveTime(2), 4200),
      setTimeout(() => { setActiveTime(null); setPhase(5); }, 4900),
    ];
    return () => timers.forEach(clearTimeout);
  }, []);

  return (
    <motion.div
      className="absolute inset-0 overflow-hidden"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.02 }}
      transition={{ duration: 0.9 }}
    >
      {/* Warm paper background */}
      <div
        className="absolute inset-0"
        style={{ background: "linear-gradient(170deg, #f8f5f1 0%, #f2ece3 60%, #ede5d8 100%)" }}
      />

      {/* Slow amber gradient pulse */}
      <motion.div
        className="absolute"
        style={{
          width: "80vw",
          height: "80vw",
          borderRadius: "50%",
          background: "radial-gradient(circle, rgba(211,140,69,0.08) 0%, transparent 70%)",
          top: "50%",
          left: "50%",
          x: "-50%",
          y: "-50%",
        }}
        animate={{ scale: [1, 1.15, 1] }}
        transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
      />

      {/* Main content */}
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        {/* Subhead */}
        <motion.p
          className="font-sans text-center"
          style={{
            fontSize: "clamp(0.7rem, 1.2vw, 0.8rem)",
            color: "#8d8a86",
            letterSpacing: "0.18em",
            textTransform: "uppercase",
          }}
          initial={{ opacity: 0 }}
          animate={{ opacity: phase >= 1 ? 0.8 : 0 }}
          transition={{ duration: 0.8 }}
        >
          Or tell it what you have
        </motion.p>

        {/* "I've got some time" */}
        <motion.h2
          className="font-serif text-center mt-3"
          style={{
            fontSize: "clamp(1.8rem, 4.5vw, 3.5rem)",
            color: "#3d3a38",
            fontWeight: 300,
            letterSpacing: "-0.02em",
            lineHeight: 1.1,
          }}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: phase >= 2 ? 1 : 0, y: phase >= 2 ? 0 : 12 }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        >
          "I've got some time."
        </motion.h2>

        {/* Time option pills */}
        <motion.div
          className="flex flex-col items-center gap-3 mt-8"
          initial={{ opacity: 0 }}
          animate={{ opacity: phase >= 3 ? 1 : 0 }}
          transition={{ duration: 0.8 }}
        >
          {TIME_OPTIONS.map((opt, i) => (
            <motion.div
              key={i}
              className="flex items-center gap-3"
              style={{ width: "clamp(200px, 28vw, 320px)" }}
            >
              <motion.div
                className="flex-1 rounded-xl px-5 py-3 font-sans"
                style={{
                  background:
                    activeTime === i
                      ? "rgba(211,140,69,0.12)"
                      : "rgba(248,245,241,0.95)",
                  border:
                    activeTime === i
                      ? "1.5px solid rgba(211,140,69,0.45)"
                      : "1.5px solid rgba(231,226,218,0.8)",
                  boxShadow: activeTime === i
                    ? "0 4px 16px rgba(211,140,69,0.12)"
                    : "0 2px 8px rgba(61,58,56,0.05)",
                  transition: "all 0.4s ease",
                }}
                animate={
                  activeTime === i
                    ? { scale: 1.02 }
                    : { scale: 1 }
                }
              >
                <p
                  className="font-medium"
                  style={{
                    fontSize: "clamp(0.85rem, 1.3vw, 0.95rem)",
                    color: activeTime === i ? "#d38c45" : "#3d3a38",
                    transition: "color 0.4s ease",
                  }}
                >
                  {opt.label}
                </p>
                <p
                  style={{
                    fontSize: "clamp(0.7rem, 1vw, 0.78rem)",
                    color: "#8d8a86",
                    marginTop: "2px",
                  }}
                >
                  {opt.desc}
                </p>
              </motion.div>
            </motion.div>
          ))}
        </motion.div>

        {/* Closing line */}
        <motion.p
          className="font-serif text-center mt-10"
          style={{
            fontSize: "clamp(1rem, 2vw, 1.4rem)",
            color: "#d38c45",
            fontWeight: 300,
            fontStyle: "italic",
          }}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: phase >= 5 ? 1 : 0, y: phase >= 5 ? 0 : 8 }}
          transition={{ duration: 1.0 }}
        >
          Not overwhelmed. Just one thing.
        </motion.p>
      </div>

      {/* Floating amber orbs — breathing calm */}
      {[...Array(4)].map((_, i) => (
        <motion.div
          key={`orb-${i}`}
          className="absolute rounded-full pointer-events-none"
          style={{
            width: `${30 + i * 20}px`,
            height: `${30 + i * 20}px`,
            background: `rgba(211,140,69,${0.06 + i * 0.02})`,
            left: `${10 + i * 25}%`,
            top: `${15 + i * 20}%`,
          }}
          animate={{
            y: [0, -20, 0],
            x: [0, (i % 2 === 0 ? 8 : -8), 0],
          }}
          transition={{
            duration: 5 + i,
            repeat: Infinity,
            ease: "easeInOut",
            delay: i * 0.8,
          }}
        />
      ))}
    </motion.div>
  );
}

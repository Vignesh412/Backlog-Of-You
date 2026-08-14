import { useState, useEffect } from "react";
import { motion } from "framer-motion";

// Scene 3: The Quiet Intervention — one item surfaces each day
// Duration: ~7000ms
// Mood: intimate, like receiving a letter; the curator chooses one thing

export function Scene3() {
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    const timers = [
      setTimeout(() => setPhase(1), 300),
      setTimeout(() => setPhase(2), 1000),
      setTimeout(() => setPhase(3), 2200),
      setTimeout(() => setPhase(4), 3600),
      setTimeout(() => setPhase(5), 5000),
    ];
    return () => timers.forEach(clearTimeout);
  }, []);

  return (
    <motion.div
      className="absolute inset-0 overflow-hidden flex items-center justify-center"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ duration: 1.0 }}
    >
      {/* Deep warm background */}
      <div
        className="absolute inset-0"
        style={{
          background: "linear-gradient(160deg, #2c2521 0%, #3d3228 40%, #2c2521 100%)",
        }}
      />

      {/* Atmospheric curator image behind the card */}
      <motion.div
        className="absolute inset-0 flex items-center justify-center pointer-events-none"
        initial={{ opacity: 0 }}
        animate={{ opacity: phase >= 1 ? 0.08 : 0 }}
        transition={{ duration: 2.0 }}
      >
        <img
          src={`${import.meta.env.BASE_URL}images/curator-card.png`}
          alt=""
          className="w-full h-full object-contain"
          style={{ filter: "sepia(20%) blur(2px)" }}
        />
      </motion.div>

      {/* Ambient amber glow behind the card */}
      <motion.div
        className="absolute"
        style={{
          width: "50vw",
          height: "50vw",
          borderRadius: "50%",
          background: "radial-gradient(circle, rgba(211,140,69,0.18) 0%, transparent 70%)",
          top: "50%",
          left: "50%",
          transform: "translate(-50%, -50%)",
        }}
        animate={{ scale: [1, 1.08, 1], opacity: [0.6, 1, 0.6] }}
        transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
      />

      {/* Tiny label: AI Curator */}
      <motion.div
        className="absolute font-sans"
        style={{
          top: "28%",
          left: "50%",
          x: "-50%",
          fontSize: "clamp(0.6rem, 1vw, 0.75rem)",
          color: "rgba(211,140,69,0.7)",
          letterSpacing: "0.2em",
          textTransform: "uppercase",
        }}
        initial={{ opacity: 0 }}
        animate={{ opacity: phase >= 1 ? 1 : 0 }}
        transition={{ duration: 1.0 }}
      >
        Today's item
      </motion.div>

      {/* The surfaced card */}
      <motion.div
        className="relative z-10"
        style={{ width: "clamp(280px, 40vw, 480px)" }}
        initial={{ opacity: 0, y: 24, scale: 0.96 }}
        animate={
          phase >= 2
            ? { opacity: 1, y: 0, scale: 1 }
            : { opacity: 0, y: 24, scale: 0.96 }
        }
        transition={{ duration: 1.0, ease: [0.22, 1, 0.36, 1] }}
      >
        <div
          className="rounded-2xl overflow-hidden"
          style={{
            background: "rgba(248,245,241,0.96)",
            boxShadow:
              "0 0 0 1px rgba(211,140,69,0.15), 0 24px 48px rgba(0,0,0,0.28), 0 8px 16px rgba(0,0,0,0.16)",
          }}
        >
          {/* Card header */}
          <div
            className="px-6 pt-5 pb-4"
            style={{ borderBottom: "1px solid rgba(231,226,218,0.8)" }}
          >
            <div className="flex items-center gap-2 mb-3">
              <div
                className="w-2 h-2 rounded-full"
                style={{ background: "#d38c45" }}
              />
              <span
                className="font-sans text-xs font-medium uppercase tracking-widest"
                style={{ color: "#8d8a86" }}
              >
                Article · saved 4 months ago
              </span>
            </div>
            <motion.h2
              className="font-serif"
              style={{
                fontSize: "clamp(1.1rem, 2vw, 1.4rem)",
                color: "#3d3a38",
                fontWeight: 400,
                lineHeight: 1.3,
              }}
              initial={{ opacity: 0 }}
              animate={{ opacity: phase >= 3 ? 1 : 0 }}
              transition={{ duration: 0.8 }}
            >
              The Feynman Technique: Learning Anything Faster
            </motion.h2>
          </div>

          {/* Curator's note */}
          <motion.div
            className="px-6 py-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: phase >= 4 ? 1 : 0 }}
            transition={{ duration: 0.9 }}
          >
            <p
              className="font-sans text-xs uppercase tracking-widest mb-2"
              style={{ color: "#d38c45" }}
            >
              Why today
            </p>
            <p
              className="font-sans"
              style={{
                fontSize: "clamp(0.78rem, 1.2vw, 0.875rem)",
                color: "#8d8a86",
                lineHeight: 1.7,
                fontStyle: "italic",
              }}
            >
              "You've been thinking about picking up a new skill. This might be the right place to start."
            </p>
          </motion.div>

          {/* Time indicator */}
          <motion.div
            className="px-6 pb-5"
            initial={{ opacity: 0 }}
            animate={{ opacity: phase >= 5 ? 1 : 0 }}
            transition={{ duration: 0.8 }}
          >
            <div
              className="flex items-center gap-1.5"
              style={{ color: "#8d8a86" }}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10"/>
                <polyline points="12 6 12 12 16 14"/>
              </svg>
              <span className="font-sans text-xs">About 8 minutes to read</span>
            </div>
          </motion.div>
        </div>
      </motion.div>

      {/* Descriptor beneath */}
      <motion.p
        className="absolute font-sans text-center"
        style={{
          bottom: "26%",
          left: "50%",
          x: "-50%",
          width: "clamp(260px, 36vw, 440px)",
          fontSize: "clamp(0.75rem, 1.2vw, 0.875rem)",
          color: "rgba(245,241,235,0.45)",
          lineHeight: 1.8,
        }}
        initial={{ opacity: 0 }}
        animate={{ opacity: phase >= 5 ? 1 : 0 }}
        transition={{ duration: 1.2, delay: 0.3 }}
      >
        One item. Every morning. Chosen because it fits where you are right now.
      </motion.p>
    </motion.div>
  );
}

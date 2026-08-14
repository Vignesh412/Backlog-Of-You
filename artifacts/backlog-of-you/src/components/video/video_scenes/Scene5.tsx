import { useState, useEffect } from "react";
import { motion } from "framer-motion";

// Scene 5: The Name — "The Backlog of You"
// Duration: ~7000ms
// Mood: still, resolved, identity — the quiet reveal of the name

const TITLE_WORDS = ["The", "Backlog", "of", "You"];

export function Scene5() {
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    const timers = [
      setTimeout(() => setPhase(1), 400),
      setTimeout(() => setPhase(2), 1000),
      setTimeout(() => setPhase(3), 2400),
      setTimeout(() => setPhase(4), 4000),
      setTimeout(() => setPhase(5), 5500),
      setTimeout(() => setPhase(6), 6200),
    ];
    return () => timers.forEach(clearTimeout);
  }, []);

  return (
    <motion.div
      className="absolute inset-0 overflow-hidden flex flex-col items-center justify-center"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 1.2 }}
    >
      {/* Deep warm paper */}
      <div
        className="absolute inset-0"
        style={{ background: "linear-gradient(180deg, #f5f1eb 0%, #ede7dc 50%, #e8e0d2 100%)" }}
      />

      {/* Thin amber horizon line */}
      <motion.div
        className="absolute"
        style={{
          top: "50%",
          left: 0,
          right: 0,
          height: "1px",
          background: "linear-gradient(90deg, transparent 0%, rgba(211,140,69,0.4) 30%, rgba(211,140,69,0.4) 70%, transparent 100%)",
        }}
        initial={{ scaleX: 0, opacity: 0 }}
        animate={{
          scaleX: phase >= 1 ? 1 : 0,
          opacity: phase >= 1 ? (phase >= 5 ? 0 : 1) : 0,
        }}
        transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
      />

      {/* Large ambient glow */}
      <motion.div
        className="absolute pointer-events-none"
        style={{
          width: "70vw",
          height: "70vw",
          borderRadius: "50%",
          background: "radial-gradient(circle, rgba(211,140,69,0.10) 0%, transparent 70%)",
          top: "50%",
          left: "50%",
          x: "-50%",
          y: "-50%",
        }}
        animate={{ scale: phase >= 2 ? [1, 1.12, 1] : 1 }}
        transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
      />

      {/* Title words — each drops in, staggered */}
      <div className="relative z-10 text-center">
        <div className="flex flex-wrap justify-center items-baseline gap-x-4 gap-y-0">
          {TITLE_WORDS.map((word, i) => (
            <motion.span
              key={word}
              className="font-serif block"
              style={{
                fontSize:
                  word === "Backlog"
                    ? "clamp(3rem, 9vw, 8rem)"
                    : word === "You"
                    ? "clamp(2.4rem, 7.5vw, 7rem)"
                    : "clamp(1.2rem, 3.5vw, 3.2rem)",
                color: word === "You" ? "#d38c45" : "#3d3a38",
                fontWeight: 300,
                letterSpacing: "-0.03em",
                lineHeight: 0.95,
                display: "inline-block",
              }}
              initial={{ opacity: 0, y: 30, filter: "blur(12px)" }}
              animate={
                phase >= 2
                  ? { opacity: 1, y: 0, filter: "blur(0px)" }
                  : { opacity: 0, y: 30, filter: "blur(12px)" }
              }
              transition={{
                duration: 1.1,
                delay: phase >= 2 ? i * 0.18 : 0,
                ease: [0.16, 1, 0.3, 1],
              }}
            >
              {word}
            </motion.span>
          ))}
        </div>

        {/* Tagline */}
        <motion.p
          className="font-sans text-center mt-6"
          style={{
            fontSize: "clamp(0.75rem, 1.3vw, 0.9rem)",
            color: "#8d8a86",
            letterSpacing: "0.08em",
            lineHeight: 1.7,
          }}
          initial={{ opacity: 0 }}
          animate={{ opacity: phase >= 3 ? 0.8 : 0 }}
          transition={{ duration: 1.2 }}
        >
          A personal intention recovery engine
        </motion.p>

        {/* Divider */}
        <motion.div
          className="mx-auto mt-5"
          style={{
            height: "1px",
            background: "rgba(211,140,69,0.35)",
            width: "clamp(60px, 8vw, 120px)",
          }}
          initial={{ scaleX: 0 }}
          animate={{ scaleX: phase >= 3 ? 1 : 0 }}
          transition={{ duration: 0.8, delay: 0.3 }}
        />

        {/* Subtagline */}
        <motion.p
          className="font-sans text-center mt-5"
          style={{
            fontSize: "clamp(0.7rem, 1.1vw, 0.82rem)",
            color: "#8d8a86",
            opacity: 0.7,
            maxWidth: "32rem",
            lineHeight: 1.9,
            margin: "1.2rem auto 0",
          }}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: phase >= 4 ? 0.6 : 0, y: phase >= 4 ? 0 : 6 }}
          transition={{ duration: 1.0 }}
        >
          No streaks. No gamification. No hustle.<br />
          Just the things you meant to get to, surfaced when the time is right.
        </motion.p>

        {/* Amber glow pulse on the name at end */}
        <motion.div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: "radial-gradient(ellipse 60% 40% at 50% 45%, rgba(211,140,69,0.08) 0%, transparent 70%)",
          }}
          animate={{ opacity: phase >= 5 ? [0, 1, 0.6] : 0 }}
          transition={{ duration: 2.0 }}
        />
      </div>

      {/* Loop fade — gently fades out so loop back to scene 1 is seamless */}
      <motion.div
        className="absolute inset-0 pointer-events-none"
        style={{ background: "#f5f1eb" }}
        animate={{ opacity: phase >= 6 ? 1 : 0 }}
        transition={{ duration: 0.8, ease: "easeIn" }}
      />
    </motion.div>
  );
}

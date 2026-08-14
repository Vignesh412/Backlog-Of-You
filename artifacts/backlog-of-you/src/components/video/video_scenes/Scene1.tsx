import { useState, useEffect } from "react";
import { motion } from "framer-motion";

// Scene 1: The Weight — the accumulation of saved things
// Duration: ~6000ms
// Mood: quiet, heavy, the growing pile of unread things

const ITEMS = [
  { label: "How to Learn Rust", type: "article", x: "12%", y: "18%", rot: -4, delay: 0.2 },
  { label: "Linear Algebra Refresher", type: "course", x: "68%", y: "12%", rot: 3, delay: 0.5 },
  { label: "The Art of Slow Reading", type: "article", x: "38%", y: "28%", rot: -2, delay: 0.8 },
  { label: "BuildSpace — Zero to One", type: "github", x: "75%", y: "35%", rot: 5, delay: 1.1 },
  { label: "Why We Sleep", type: "book", x: "8%", y: "52%", rot: -6, delay: 1.3 },
  { label: "Tim Urban — Inside Procrastination", type: "video", x: "55%", y: "55%", rot: 2, delay: 1.6 },
  { label: "Fermat's Last Theorem", type: "article", x: "22%", y: "68%", rot: -3, delay: 1.9 },
  { label: "Deep Work — Cal Newport", type: "book", x: "80%", y: "62%", rot: 6, delay: 2.1 },
  { label: "Kaizen — small steps", type: "video", x: "44%", y: "78%", rot: -1, delay: 2.4 },
  { label: "Zettelkasten Method", type: "article", x: "15%", y: "84%", rot: 4, delay: 2.7 },
  { label: "Your Inner Fish", type: "github", x: "62%", y: "82%", rot: -5, delay: 2.9 },
  { label: "The Creative Act — Rubin", type: "book", x: "85%", y: "80%", rot: 2, delay: 3.2 },
];

const typeColors: Record<string, string> = {
  article: "#d38c45",
  course:  "#9b6b35",
  github:  "#7a8c6a",
  book:    "#c47060",
  video:   "#8b7c6a",
};

export function Scene1() {
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    const timers = [
      setTimeout(() => setPhase(1), 100),
      setTimeout(() => setPhase(2), 500),
      setTimeout(() => setPhase(3), 3800),
      setTimeout(() => setPhase(4), 5200),
    ];
    return () => timers.forEach(clearTimeout);
  }, []);

  return (
    <motion.div
      className="absolute inset-0 overflow-hidden"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.04 }}
      transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
    >
      {/* Paper texture background image */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: `url(${import.meta.env.BASE_URL}images/paper-bg.jpg)`,
          backgroundSize: "cover",
          backgroundPosition: "center",
          opacity: 0.3,
        }}
      />

      {/* Scattered items midground image */}
      <motion.div
        className="absolute inset-0 flex items-center justify-center pointer-events-none"
        initial={{ opacity: 0 }}
        animate={{ opacity: phase >= 1 ? 0.12 : 0 }}
        transition={{ duration: 1.5 }}
      >
        <img
          src={`${import.meta.env.BASE_URL}images/scattered-items.png`}
          alt=""
          className="w-full h-full object-contain"
          style={{ filter: "sepia(30%) saturate(0.8)" }}
        />
      </motion.div>

      {/* Ambient warm glow */}
      <motion.div
        className="absolute inset-0"
        style={{
          background: "radial-gradient(ellipse 80% 60% at 50% 30%, rgba(211,140,69,0.10) 0%, transparent 70%)",
        }}
        animate={{ opacity: [0.6, 1, 0.7, 1] }}
        transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
      />

      {/* Scattered saved items */}
      {ITEMS.map((item, i) => (
        <motion.div
          key={i}
          className="absolute"
          style={{ left: item.x, top: item.y }}
          initial={{ opacity: 0, scale: 0.7, rotate: 0, y: 20 }}
          animate={
            phase >= 2
              ? {
                  opacity: phase >= 4 ? 0 : 0.85,
                  scale: phase >= 4 ? 0.85 : 1,
                  rotate: item.rot,
                  y: 0,
                }
              : { opacity: 0, scale: 0.7, rotate: 0, y: 20 }
          }
          transition={{
            duration: 0.6,
            delay: item.delay,
            ease: [0.22, 1, 0.36, 1],
            opacity: phase >= 4 ? { duration: 1.2, delay: 0 } : {},
          }}
        >
          <div
            className="rounded-lg px-3 py-1.5 text-xs font-sans font-medium shadow-sm border"
            style={{
              background: "rgba(248,245,241,0.92)",
              borderColor: "rgba(231,226,218,0.8)",
              color: typeColors[item.type] || "#3d3a38",
              whiteSpace: "nowrap",
              boxShadow: "0 2px 8px rgba(61,58,56,0.08), 0 1px 2px rgba(61,58,56,0.04)",
            }}
          >
            <span
              className="inline-block w-1.5 h-1.5 rounded-full mr-1.5 align-middle"
              style={{ backgroundColor: typeColors[item.type], opacity: 0.7 }}
            />
            {item.label}
          </div>
        </motion.div>
      ))}

      {/* Central headline — appears after items pile up */}
      <div className="absolute inset-0 flex flex-col items-center justify-center z-10 pointer-events-none">
        <motion.p
          className="font-sans text-center"
          style={{
            fontSize: "clamp(0.8rem, 1.5vw, 1rem)",
            color: "#8d8a86",
            letterSpacing: "0.12em",
            textTransform: "uppercase",
          }}
          initial={{ opacity: 0 }}
          animate={{ opacity: phase >= 3 ? 0.8 : 0 }}
          transition={{ duration: 1.2, ease: "easeOut" }}
        >
          Things you meant to get to
        </motion.p>

        <motion.h1
          className="font-serif text-center leading-none mt-3"
          style={{
            fontSize: "clamp(2.4rem, 6vw, 5rem)",
            color: "#3d3a38",
            fontWeight: 300,
            letterSpacing: "-0.02em",
          }}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: phase >= 3 ? 1 : 0, y: phase >= 3 ? 0 : 16 }}
          transition={{ duration: 1.0, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
        >
          still there.
        </motion.h1>

        <motion.p
          className="font-sans text-center mt-4"
          style={{
            fontSize: "clamp(0.75rem, 1.3vw, 0.9rem)",
            color: "#8d8a86",
            maxWidth: "28rem",
            lineHeight: 1.7,
          }}
          initial={{ opacity: 0 }}
          animate={{ opacity: phase >= 3 ? 0.7 : 0 }}
          transition={{ duration: 1.0, delay: 0.5 }}
        >
          Bookmarks. Stars. Watch laters.<br />All the things you saved with the best of intentions.
        </motion.p>
      </div>
    </motion.div>
  );
}

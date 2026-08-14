/* GENERATED FROM tokens.json -- DO NOT EDIT. Run scripts/build-tokens.mjs. */
// Portable design tokens (colors as hex). Web consumes the theme via
// src/index.css; mobile (Expo) and any other platform import this object so the
// whole product shares one source of truth.
export const tokens = {
  "color": {
    "light": {
      "background": "#f5f1eb",
      "foreground": "#3d3a38",
      "border": "#e7e2da",
      "card": "#f8f5f1",
      "cardForeground": "#3d3a38",
      "popover": "#f8f5f1",
      "popoverForeground": "#3d3a38",
      "primary": "#d38c45",
      "primaryForeground": "#fcfaf8",
      "secondary": "#e7e2da",
      "secondaryForeground": "#3d3a38",
      "muted": "#e7e2da",
      "mutedForeground": "#8d8a86",
      "accent": "#ece7df",
      "accentForeground": "#3d3a38",
      "destructive": "#bf4040",
      "destructiveForeground": "#fcfaf8",
      "input": "#e7e2da",
      "ring": "#d38c45",
      "chart1": "#d38c45",
      "chart2": "#9b6b35",
      "chart3": "#c47060",
      "chart4": "#7a8c6a",
      "chart5": "#8b7c6a",
      "sidebar": "#f1ece4",
      "sidebarForeground": "#3d3a38",
      "sidebarBorder": "#e2ddd4",
      "sidebarPrimary": "#d38c45",
      "sidebarPrimaryForeground": "#fcfaf8",
      "sidebarAccent": "#e7e2da",
      "sidebarAccentForeground": "#3d3a38",
      "sidebarRing": "#d38c45"
    },
    "dark": {
      "background": "#2c2521",
      "foreground": "#f5f1eb",
      "border": "#463e39",
      "card": "#322a25",
      "cardForeground": "#f5f1eb",
      "popover": "#322a25",
      "popoverForeground": "#f5f1eb",
      "primary": "#d38c45",
      "primaryForeground": "#fcfaf8",
      "secondary": "#463e39",
      "secondaryForeground": "#f5f1eb",
      "muted": "#463e39",
      "mutedForeground": "#afa79d",
      "accent": "#413630",
      "accentForeground": "#f5f1eb",
      "destructive": "#bf4040",
      "destructiveForeground": "#fcfaf8",
      "input": "#463e39",
      "ring": "#d38c45",
      "chart1": "#d38c45",
      "chart2": "#e8a865",
      "chart3": "#d48876",
      "chart4": "#9aab8c",
      "chart5": "#a89585",
      "sidebar": "#26201c",
      "sidebarForeground": "#f5f1eb",
      "sidebarBorder": "#3e3732",
      "sidebarPrimary": "#d38c45",
      "sidebarPrimaryForeground": "#fcfaf8",
      "sidebarAccent": "#463e39",
      "sidebarAccentForeground": "#f5f1eb",
      "sidebarRing": "#d38c45"
    }
  },
  "fontFamily": {
    "sans": [
      "DM Sans",
      "sans-serif"
    ],
    "serif": [
      "Fraunces",
      "serif"
    ],
    "mono": [
      "Spline Sans Mono",
      "monospace"
    ]
  },
  "radius": "0.75rem",
  "spacing": "0.25rem"
} as const;

export type Tokens = typeof tokens;
export default tokens;

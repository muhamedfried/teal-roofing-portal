"use client";

import { useEffect, useRef } from "react";

/**
 * "Laid Courses": the brand panel's generative background.
 * Rows of shingle tabs, laid like a real roof: each course offset by half a tab,
 * tab widths drifting slightly from a seeded noise field, a few tabs catching more
 * light than others. Drawn once (no animation loop), seeded so it looks the same on
 * every visit, at device pixel ratio. If canvas fails, the panel's solid ink color shows.
 */

const SEED = 1047;
const TEAL = [20, 163, 163] as const;

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Smooth 1D value noise from the seeded generator.
function makeNoise(rand: () => number) {
  const pts = Array.from({ length: 64 }, () => rand());
  return (x: number) => {
    const i = Math.floor(x);
    const f = x - i;
    const s = f * f * (3 - 2 * f);
    const a = pts[((i % 64) + 64) % 64];
    const b = pts[(((i + 1) % 64) + 64) % 64];
    return a + (b - a) * s;
  };
}

function draw(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const { width, height } = canvas.getBoundingClientRect();
  if (!width || !height) return;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const rand = mulberry32(SEED);
  const noise = makeNoise(rand);
  const courseH = 30;
  const baseTab = 64;
  const courses = Math.ceil(height / courseH) + 2;

  for (let row = 0; row < courses; row++) {
    const y = height - row * courseH; // laid bottom-up, like a real roof
    // Fade toward the top so the headline area stays calm.
    const fade = Math.min(1, Math.max(0, (y / height - 0.15) / 0.75));
    if (fade <= 0) continue;
    let x = row % 2 === 0 ? -baseTab / 2 : -baseTab;
    let k = 0;
    while (x < width + baseTab) {
      const w = baseTab * (0.82 + 0.36 * noise(row * 0.7 + k * 0.31));
      const light = noise(row * 1.3 + k * 0.53 + 17);
      const alpha = (0.05 + 0.13 * light * light) * fade;
      ctx.strokeStyle = `rgba(${TEAL[0]},${TEAL[1]},${TEAL[2]},${alpha.toFixed(3)})`;
      ctx.lineWidth = 1.2;
      const r = 5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y - courseH + r);
      ctx.quadraticCurveTo(x, y - courseH, x + r, y - courseH);
      ctx.lineTo(x + w - r, y - courseH);
      ctx.quadraticCurveTo(x + w, y - courseH, x + w, y - courseH + r);
      ctx.lineTo(x + w, y);
      ctx.stroke();
      // A few tabs get a faint fill, like light catching granules.
      if (light > 0.82) {
        ctx.fillStyle = `rgba(${TEAL[0]},${TEAL[1]},${TEAL[2]},${(0.05 * fade).toFixed(3)})`;
        ctx.fill();
      }
      x += w;
      k++;
    }
  }
}

export default function BrandArt() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    try {
      draw(canvas);
    } catch {
      return; // solid brand color shows instead
    }
    // Redraw only when the panel changes size (static otherwise: no frame loop).
    let t: ReturnType<typeof setTimeout>;
    const ro = new ResizeObserver(() => {
      clearTimeout(t);
      t = setTimeout(() => draw(canvas), 120);
    });
    ro.observe(canvas);
    return () => {
      ro.disconnect();
      clearTimeout(t);
    };
  }, []);

  return <canvas ref={ref} aria-hidden="true" className="absolute inset-0 h-full w-full" />;
}

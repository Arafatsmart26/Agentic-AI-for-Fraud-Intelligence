import { useEffect, useRef, useState } from "react";
import DotGrid from "./DotGrid";

export function Wave({ paused }) {
  const [fallback, setFallback] = useState(false);
  if (fallback) return <CanvasWave paused={paused} />;
  return (
    <DotGrid
      className="wave"
      dotSize={3.1}
      gap={4.9}
      baseColor="#878b91"
      activeColor="#debc74"
      opacity={0.57}
      paused={paused}
      strength={0.12}
      proximity={100}
      swell={0.18}
      glow={0}
      tension={0.05}
      clickShock={false}
      intro={false}
      onUnavailable={() => setFallback(true)}
    />
  );
}

// A regular halftone screen with a travelling upper contour. Only the radius
// and luminance change, so the grid stays fixed even during animation.
function CanvasWave({ paused }) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current,
      ctx = canvas.getContext("2d");
    let width,
      height,
      frame,
      last = 0;
    const draw = (t) => {
      ctx.clearRect(0, 0, width, height);
      const gap = 8;
      for (let x = 4; x < width; x += gap) {
        const u = x / width;
        const crest =
          height *
          (0.35 +
            0.105 * Math.sin(x / 118 + t) +
            0.052 * Math.sin(x / 60 - t * 0.7) +
            0.031 * Math.cos(x / 37 + t * 0.4) -
            0.13 * u);
        for (let y = 5; y < height; y += gap) {
          const d = y - crest;
          if (d < -5) continue;
          const ripple = 0.5 + 0.5 * Math.cos(d / 24 + x / 195 - t * 0.55);
          const light =
            Math.min(1, (d + 5) / 9) *
            Math.pow(1 - y / height, 1.1) *
            (0.13 + 0.87 * Math.sin(u * Math.PI * 0.8));
          const gold = 0.5 + 0.5 * Math.sin(x / 230 + t * 0.37);
          ctx.globalAlpha = light * (0.32 + 0.36 * ripple);
          ctx.fillStyle = gold > 0.6 ? "#cfb778" : "#aaa89c";
          ctx.beginPath();
          ctx.arc(
            x,
            y,
            Math.max(0.32, 1.26 - 0.6 * Math.sin(d / 31) + 0.17 * ripple),
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
      }
    };
    const resize = () => {
      const scale = Math.min(devicePixelRatio || 1, 2);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = width * scale;
      canvas.height = height * scale;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      draw(Number(canvas.dataset.time || 0));
    };
    const loop = (now) => {
      if (now - last > 48) {
        const t =
          Number(canvas.dataset.time || 0) +
          Math.min(now - last, 100) * 0.00046;
        canvas.dataset.time = String(t);
        draw(t);
        last = now;
      }
      frame = requestAnimationFrame(loop);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    if (!paused) frame = requestAnimationFrame(loop);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [paused]);
  return <canvas aria-hidden="true" ref={ref} className="wave" />;
}

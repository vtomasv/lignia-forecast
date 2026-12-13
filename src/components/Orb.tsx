import { useEffect, useRef } from 'react';

// Surface of a sphere, drawn as undulating translucent latitude lines.
export function Orb({ active = false }: { active?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext('2d');
    if (!ctx) return;
    const motion = matchMedia('(prefers-reduced-motion: no-preference)');
    let frame = 0,
      last = -Infinity;
    function paint(time: number) {
      if (!ctx) return;
      const moving = motion.matches && active;
      if (moving) frame = requestAnimationFrame(paint);
      if (time - last < 32) return;
      last = time;
      const phase = moving ? time / 520 : 0;
      ctx.clearRect(0, 0, 240, 240);
      ctx.save();
      ctx.translate(120, 120);
      ctx.rotate(-0.4);
      ctx.beginPath();
      ctx.arc(0, 0, 101, 0, Math.PI * 2);
      ctx.clip();
      const core = ctx.createRadialGradient(-50, -65, 3, 18, 15, 137);
      ['#e5f2ef', '#84b9ca', '#4d7594', '#2a516b', '#759eab'].forEach((c, i) => core.addColorStop(i / 4, c));
      ctx.fillStyle = core;
      ctx.fillRect(-103, -103, 206, 206);
      for (let layer = 0; layer < 3; layer++) {
        const g = ctx.createLinearGradient(-96, 0, 104, 0);
        g.addColorStop(0, '#fbffffa8');
        g.addColorStop(0.48, layer === 1 ? '#dcf6ffec' : '#ffffff70');
        g.addColorStop(1, '#e7faffd9');
        ctx.strokeStyle = g;
        for (let j = 0; j < 81; j++) {
          const t = j / 80 - 0.5;
          ctx.globalAlpha = 0.08 + 0.65 * Math.pow(Math.cos(t * Math.PI), 1.9);
          ctx.lineWidth = layer === 0 ? 1.05 : 0.62;
          ctx.beginPath();
          for (let k = -102; k <= 102; k += 2) {
            const u = k / 101,
              depth = Math.sqrt(Math.max(0, 1 - u * u));
            const y =
              depth *
              (t * 95 + Math.cos(u * 3.8 + layer * 2 + phase + t * 4.6) * (26 + layer * 5) + layer * 21 - 19);
            ctx.lineTo(k, y);
          }
          ctx.stroke();
        }
      }
      const gloss = ctx.createRadialGradient(0, 0, 47, 0, 0, 102);
      gloss.addColorStop(0, '#ffffff00');
      gloss.addColorStop(0.85, '#a5f6ff22');
      gloss.addColorStop(1, '#ffffffda');
      ctx.fillStyle = gloss;
      ctx.globalAlpha = 1;
      ctx.fillRect(-102, -102, 204, 204);
      ctx.restore();
    }
    function refresh() {
      cancelAnimationFrame(frame);
      last = -Infinity;
      paint(0);
    }
    refresh();
    motion.addEventListener('change', refresh);
    return () => {
      cancelAnimationFrame(frame);
      motion.removeEventListener('change', refresh);
    };
  }, [active]);
  return <canvas aria-hidden="true" width="240" height="240" className="orb" ref={ref} />;
}

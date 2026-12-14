import { useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { ArrowUpRight, MousePointer2, X } from 'lucide-react';

export function usePlotSize() {
  const ref = useRef<HTMLDivElement>(null);
  const [{ width, height }, setSize] = useState({ width: 720, height: 310 });
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const update = () => {
      if (node.clientWidth && node.clientHeight)
        setSize({ width: node.clientWidth, height: node.clientHeight });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return { ref, width, height };
}

export function polyline(points: [number, number][]) {
  return points.map(([x, y], i) => (i ? 'L' : 'M') + x.toFixed(2) + ',' + y.toFixed(2)).join('');
}
export const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

// Choose a side that keeps the probe and the chart's reference time readable.
export function probeLeft(x: number, width: number, tip: number, pivot?: number, clearance = 36) {
  const before = x - tip - 14,
    after = x + 14;
  const options = x >= width / 2 ? [before, after] : [after, before];
  if (pivot !== undefined) options.push(pivot - clearance - tip, pivot + clearance);
  options.push(5, width - 5 - tip);
  return (
    options.find(
      (left) =>
        left >= 5 &&
        left + tip <= width - 5 &&
        (x <= left - 8 || x >= left + tip + 8) &&
        (pivot === undefined || pivot <= left - clearance || pivot >= left + tip + clearance),
    ) ?? clamp(options[0], 5, width - 5 - tip)
  );
}

// Index a series in data space so pointer, keyboard and touch reveal the same
// samples. A click pins the reading for a follow-up question.
export function useProbe({
  width,
  x,
  min,
  max,
  initial,
  disabled,
}: {
  width: number;
  x: (index: number) => number;
  min: number;
  max: number;
  initial: number;
  disabled: boolean;
}) {
  const [focus, setFocus] = useState<number | null>(null);
  const [pinned, setPinned] = useState(false);
  const at = (e: PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) * width) / rect.width;
    let start = min,
      end = max;
    while (start < end) {
      const i = Math.floor((start + end) / 2);
      if (px > (x(i) + x(i + 1)) / 2) start = i + 1;
      else end = i;
    }
    return start;
  };
  const reset = () => {
    setFocus(null);
    setPinned(false);
  };
  function key(e: KeyboardEvent<SVGSVGElement>) {
    const index = focus ?? initial;
    const target = (
      {
        ArrowLeft: index - 1,
        ArrowDown: index - 1,
        ArrowRight: index + 1,
        ArrowUp: index + 1,
        Home: min,
        End: max,
        Enter: index,
        ' ': index,
      } as Record<string, number>
    )[e.key];
    if (e.key === 'Escape') {
      reset();
      return;
    }
    if (target === undefined) return;
    e.preventDefault();
    setFocus(clamp(target, min, max));
    setPinned(true);
  }
  const events = disabled
    ? {}
    : {
        tabIndex: 0,
        role: 'slider',
        'aria-valuemin': min,
        'aria-valuemax': max,
        'aria-valuenow': focus ?? initial,
        onPointerMove: (e: PointerEvent<SVGSVGElement>) => {
          if (!pinned && e.pointerType !== 'touch') setFocus(at(e));
        },
        onPointerLeave: () => {
          if (!pinned) setFocus(null);
        },
        onPointerUp: (e: PointerEvent<SVGSVGElement>) => {
          const index = at(e);
          if (pinned && index === focus) {
            reset();
            return;
          }
          setFocus(index);
          setPinned(true);
        },
        onKeyDown: key,
      };
  return { focus: focus === null ? null : clamp(focus, min, max), pinned, events, reset };
}

export function PlotFoot({
  text,
  ask,
  reset,
  unit,
  wall,
}: {
  text?: string;
  ask: () => void;
  reset: () => void;
  unit: string;
  wall: boolean;
}) {
  const footer = useRef<HTMLDivElement>(null);
  const pinned = Boolean(text);
  useLayoutEffect(() => {
    if (pinned && footer.current?.previousElementSibling?.classList.contains('probe-inline'))
      footer.current.scrollIntoView({ block: 'nearest' });
  }, [pinned]);
  return (
    <div className="chart-footnote" ref={footer}>
      {wall ? (
        <span>{unit}</span>
      ) : text ? (
        <>
          <button className="link" onClick={ask}>
            {text} · Preguntar a Dot <ArrowUpRight size={13} />
          </button>
          <button className="icon-button" aria-label="Quitar selección" onClick={reset}>
            <X size={14} />
          </button>
        </>
      ) : (
        <>
          <span>
            <MousePointer2 size={12} />
            Toca un punto para explorar
          </span>
          <span>{unit}</span>
        </>
      )}
    </div>
  );
}

export function Pivot({
  x,
  y,
  end,
  label,
  wide = 54,
}: {
  x: number;
  y: number;
  end: number;
  label: string;
  wide?: number;
}) {
  return (
    <g className="pivot">
      <line x1={x} x2={x} y1={y} y2={end} stroke="var(--forest)" />
      <rect x={x - wide / 2} y={y - 21} width={wide} height={21} rx={10.5} fill="var(--forest)" />
      <text x={x} y={y - 6.5} textAnchor="middle">
        {label}
      </text>
    </g>
  );
}

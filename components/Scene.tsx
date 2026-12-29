import { memo, useEffect, useRef, type ReactNode } from 'react';

type Kind = 'snow' | 'petal' | 'rain' | 'leaf' | 'star';
interface Scene {
  name: string;
  title: string;
  /** Sky, top to bottom. */
  sky: string[];
  falls?: Kind;
}

export const SCENES: Scene[] = [
  { name: 'plain', title: 'Plain', sky: ['#1d3346', '#1d3346'] },
  { name: 'snow', title: 'Snow', sky: ['#5f7f9f', '#a9c0d3', '#e6edf2'], falls: 'snow' },
  { name: 'spring', title: 'Spring', sky: ['#bcd9e6', '#f3dfe2', '#fdeee6'], falls: 'petal' },
  { name: 'rain', title: 'Rain', sky: ['#41545f', '#6d838b', '#a4b4b5'], falls: 'rain' },
  { name: 'autumn', title: 'Autumn', sky: ['#d9895b', '#efb878', '#fbe3b8'], falls: 'leaf' },
  { name: 'night', title: 'Night sky', sky: ['#060a1a', '#131c3c', '#3b3a63'], falls: 'star' },
];

/** A scene that no longer exists falls back to plain. */
export const sceneOf = (name: string): Scene => SCENES.find((s) => s.name === name) ?? SCENES[0];

function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const r1 = (n: number) => Math.round(n * 10) / 10;

/** A soft ridge across the picture. `rough` gives mountains instead of hills. */
function ridge(seed: number, base: number, height: number, rough = false): string {
  const next = random(seed);
  const points: [number, number][] = [];
  const steps = rough ? 16 : 7;
  for (let i = 0; i <= steps; i++) points.push([(i / steps) * 1700 - 50, base - next() * height * (rough && i % 2 ? 1 : 0.6)]);
  let d = `M${r1(points[0][0])} ${r1(points[0][1])}`;
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1];
    const [x, y] = points[i];
    d += rough ? `L${r1(x)} ${r1(y)}` : `C${r1((x0 + x) / 2)} ${r1(y0)} ${r1((x0 + x) / 2)} ${r1(y)} ${r1(x)} ${r1(y)}`;
  }
  return `${d}V1000H-50Z`;
}

/** Pines standing along a line, thicker at the sides so the middle stays calm behind the page. */
function pines(seed: number, y: number, size: number, count: number): string {
  const next = random(seed);
  let d = '';
  for (let i = 0; i < count; i++) {
    const side = next() < 0.5 ? next() ** 1.5 * 620 : 1600 - next() ** 1.5 * 620;
    const h = size * (0.6 + next() * 0.7);
    const foot = y + next() * size * 0.35;
    for (let k = 0; k < 4; k++) {
      const top = foot - h + (k * h) / 5;
      const half = (h * (0.09 + k * 0.045));
      d += `M${r1(side)} ${r1(top)}L${r1(side + half)} ${r1(top + h / 3)}H${r1(side - half)}Z`;
    }
    d += `M${r1(side - h * 0.02)} ${r1(foot - h * 0.1)}h${r1(h * 0.04)}v${r1(h * 0.14)}h${r1(-h * 0.04)}Z`;
  }
  return d;
}

/** Round-topped trees in several colours. */
function trees(seed: number, y: number, size: number, count: number, colours: string[]): ReactNode {
  const next = random(seed);
  return Array.from({ length: count }, (_, i) => {
    const x = next() < 0.5 ? next() ** 1.4 * 600 : 1600 - next() ** 1.4 * 600;
    const h = size * (0.65 + next() * 0.7);
    const foot = y + next() * size * 0.4;
    return (
      <g key={i}>
        <path d={`M${r1(x - h * 0.025)} ${r1(foot)}l${r1(h * 0.012)} ${r1(-h * 0.55)}h${r1(h * 0.026)}l${r1(h * 0.012)} ${r1(h * 0.55)}Z`} fill="#4b2f25" />
        <ellipse cx={r1(x)} cy={r1(foot - h * 0.66)} rx={r1(h * 0.25)} ry={r1(h * 0.36)} fill={colours[Math.floor(next() * colours.length)]} />
      </g>
    );
  });
}

/** A blossoming branch reaching in from a corner. */
function Branch({ flip }: { flip?: boolean }) {
  const next = random(flip ? 21 : 8);
  const twigs: [number, number][] = [[60, 60], [150, 92], [240, 104], [330, 150], [420, 158], [200, 180], [270, 236], [120, 170], [395, 220], [480, 196], [90, 250], [330, 60]];
  return (
    <g transform={flip ? 'translate(1600 0) scale(-1 1)' : undefined}>
      <path d="M-20 20C80 60 170 96 260 108S420 150 500 200M150 90c30 50 70 100 130 150M60 60c20 70 40 130 34 200M250 106c40-20 60-30 90-50M330 126c30 40 50 70 74 98" fill="none" stroke="#5b4038" strokeWidth="9" strokeLinecap="round" />
      {twigs.flatMap(([x, y], i) =>
        Array.from({ length: 7 }, (_, k) => {
          const [cx, cy, s] = [x + (next() - 0.5) * 84, y + (next() - 0.5) * 66, 10 + next() * 9];
          const colour = ['#f6b9c8', '#fbd3dc', '#ef9fb5', '#fde6ea'][Math.floor(next() * 4)];
          return (
            <g key={`${i}-${k}`} transform={`translate(${r1(cx)} ${r1(cy)}) rotate(${Math.round(next() * 72)}) scale(${r1(s) / 10})`}>
              {[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx="0" cy="-7" rx="5" ry="7" fill={colour} transform={`rotate(${a})`} />)}
              <circle r="2.4" fill="#c9566f" />
            </g>
          );
        }),
      )}
    </g>
  );
}

const LAND: Record<string, ReactNode> = {
  snow: (
    <>
      <path d={ridge(3, 560, 260, true)} fill="#8fa9bf" />
      <path d={ridge(5, 660, 150)} fill="#b7c9d7" />
      <path d={pines(11, 730, 150, 34)} fill="#5d7b8d" />
      <path d={ridge(9, 780, 90)} fill="#d9e4eb" />
      <path d={pines(14, 860, 250, 22)} fill="#304c5c" />
      <path d={ridge(12, 930, 70)} fill="#f4f8fa" />
    </>
  ),
  spring: (
    <>
      <circle cx="1230" cy="330" r="74" fill="#fff6e6" />
      <path d={ridge(4, 640, 150)} fill="#c9d8cc" />
      <path d={ridge(6, 740, 120)} fill="#a9c6a4" />
      {trees(31, 770, 130, 16, ['#f3bcc9', '#f8d2da', '#e9a3b6'])}
      <path d={ridge(15, 860, 90)} fill="#86ae83" />
      <path d={ridge(18, 950, 60)} fill="#6a9670" />
      <Branch />
      <Branch flip />
    </>
  ),
  rain: (
    <>
      <path d={ridge(7, 560, 190)} fill="#879a9f" />
      <path d={ridge(10, 640, 130)} fill="#6b8187" />
      <path d={pines(17, 720, 150, 30)} fill="#4d646b" />
      <path d="M-50 740H1650V1000H-50Z" fill="#7f949a" />
      {[772, 806, 850, 902, 960].map((y, i) => (
        <path key={y} d={`M${120 + i * 90} ${y}h${260 + i * 40}M${980 - i * 60} ${y + 14}h${300 + i * 50}`} stroke="#a9bbbe" strokeWidth={2 + i * 0.6} strokeLinecap="round" />
      ))}
      <path d={pines(23, 1000, 290, 12)} fill="#2c4047" />
    </>
  ),
  autumn: (
    <>
      <circle cx="1240" cy="380" r="82" fill="#fff0cc" />
      <path d={ridge(2, 620, 170)} fill="#d99a68" />
      <path d={ridge(13, 720, 130)} fill="#c0744a" />
      {trees(41, 760, 170, 22, ['#b8432f', '#d8682f', '#e59a3c', '#8f3b2c'])}
      <path d={ridge(16, 870, 90)} fill="#9a5233" />
      {trees(44, 930, 290, 9, ['#a63a29', '#cf5b2b', '#de8b35'])}
      <path d={ridge(19, 965, 50)} fill="#6e3826" />
    </>
  ),
  night: (
    <>
      <filter id="haze" x="-20%" y="-80%" width="140%" height="260%"><feGaussianBlur stdDeviation="42" /></filter>
      <g transform="rotate(-24 800 330)" filter="url(#haze)">
        <ellipse cx="800" cy="330" rx="1050" ry="110" fill="#8f8fd0" opacity=".2" />
        <ellipse cx="800" cy="330" rx="900" ry="46" fill="#c9c3ee" opacity=".2" />
      </g>
      <path d={ridge(20, 760, 210, true)} fill="#252a4d" />
      <path d={ridge(22, 850, 120)} fill="#151a35" />
      <g stroke="#0a0e20" fill="none" strokeWidth="9" strokeLinecap="round">
        <path d="M1376 850l34-104 34 104M1390 806h40" />
        <path d="M1338 690c14 62 92 86 142 40Z" fill="#0a0e20" />
        <path d="M1404 716l34-54" strokeWidth="5" />
      </g>
      <path d={ridge(25, 930, 90)} fill="#0a0e20" />
    </>
  ),
};

/** The picture behind the book. */
export const Scenery = memo(function Scenery({ name }: { name: string }) {
  const scene = sceneOf(name);
  if (!LAND[scene.name]) return null;
  return (
    <div className="scenery" aria-hidden="true">
      <svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMax slice">
        <defs>
          <linearGradient id={`sky-${scene.name}`} x2="0" y2="1">
            {scene.sky.map((c, i) => <stop key={c} offset={i / (scene.sky.length - 1) * 0.75} stopColor={c} />)}
          </linearGradient>
        </defs>
        <rect width="1600" height="1000" fill={`url(#sky-${scene.name})`} />
        {LAND[scene.name]}
      </svg>
      <Falling name={scene.name} />
    </div>
  );
});

interface Bit { x: number; y: number; size: number; speed: number; sway: number; turn: number; tint: number }

/** Snow, petals, rain, leaves or stars. `front` is the faint layer that crosses the page. */
export const Falling = memo(function Falling({ name, front = false }: { name: string; front?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const kind = sceneOf(name).falls;
  const shown = kind && !(front && kind === 'star');

  useEffect(() => {
    const el = canvas.current;
    if (!el || !shown) return;
    const ctx = el.getContext('2d')!;
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    const dark = matchMedia('(prefers-color-scheme: dark)');
    const next = random(front ? 77 : 33);
    let bits: Bit[] = [];
    let [w, h] = [0, 0];
    let frame = 0;
    let last = 0;

    const colours = (): string[] => {
      // White snow would vanish on a white page.
      if (kind === 'snow') return front && !dark.matches ? ['#9db8cc'] : ['#ffffff'];
      if (kind === 'petal') return ['#f2a7bb', '#f7c3d0', '#ea8ea8'];
      if (kind === 'leaf') return ['#b8432f', '#d8682f', '#d9912f'];
      if (kind === 'rain') return [front && !dark.matches ? '#5c7c8c' : '#dbe7ea'];
      return ['#ffffff', '#cfd8ff', '#ffe9c9'];
    };

    const draw = (time: number) => {
      const seconds = Math.min(0.05, (time - last) / 1000);
      last = time;
      ctx.clearRect(0, 0, w, h);
      const tints = colours();
      for (const b of bits) {
        const t = time / 1000;
        if (kind !== 'star' && !still.matches) {
          b.y += b.speed * seconds;
          b.x += (kind === 'rain' ? -b.speed * 0.12 : Math.sin(t * 0.6 + b.sway) * 14 + (kind === 'snow' ? 4 : 16)) * seconds;
          if (b.y > h + 20) [b.y, b.x] = [-20, next() * w];
          if (b.x > w + 20) b.x = -20;
          if (b.x < -20) b.x = w + 20;
        }
        ctx.fillStyle = ctx.strokeStyle = tints[Math.floor(b.tint * tints.length)];
        ctx.globalAlpha = front ? 0.38 : kind === 'rain' ? 0.45 : kind === 'star' ? (still.matches ? 0.8 : 0.55 + 0.45 * Math.sin(t * b.speed + b.sway)) : 0.9;
        ctx.beginPath();
        if (kind === 'rain') {
          ctx.lineWidth = b.size * 0.4;
          ctx.moveTo(b.x, b.y);
          ctx.lineTo(b.x - b.size * 1.6, b.y + b.size * 13);
          ctx.stroke();
        } else if (kind === 'snow' || kind === 'star') {
          ctx.arc(b.x, b.y, b.size, 0, 7);
          ctx.fill();
        } else {
          ctx.save();
          ctx.translate(b.x, b.y);
          ctx.rotate(b.turn + (still.matches ? 0 : t * 0.5 + Math.sin(t + b.sway)));
          // Seen edge-on as it tumbles.
          ctx.scale(1, still.matches ? 0.8 : 0.45 + 0.55 * Math.abs(Math.sin(t * 0.9 + b.sway)));
          const s = b.size;
          ctx.moveTo(0, -s);
          if (kind === 'petal') {
            ctx.bezierCurveTo(s * 0.95, -s * 0.7, s * 0.7, s * 0.7, 0, s);
            ctx.bezierCurveTo(-s * 0.7, s * 0.7, -s * 0.95, -s * 0.7, 0, -s);
          } else {
            ctx.quadraticCurveTo(s * 0.9, 0, 0, s * 1.3);
            ctx.quadraticCurveTo(-s * 0.9, 0, 0, -s);
          }
          ctx.fill();
          ctx.restore();
        }
      }
      if (!still.matches) frame = requestAnimationFrame(draw);
    };

    const start = () => {
      const scale = Math.min(2, devicePixelRatio);
      [w, h] = [el.clientWidth, el.clientHeight];
      [el.width, el.height] = [w * scale, h * scale];
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      const per = { snow: 7000, petal: 20000, rain: 6500, leaf: 26000, star: 5200 }[kind];
      const total = Math.min(260, Math.round((w * h) / per / (front ? 3 : 1)));
      const [size, more, speed, faster] = {
        snow: [1.2, 2.6, 22, 34], petal: [5, 5, 24, 26], rain: [1.4, 1.6, 420, 260], leaf: [6, 6, 30, 30], star: [0.5, 1.1, 0.4, 1.2],
      }[kind];
      bits = Array.from({ length: total }, () => {
        const k = next();
        return { x: next() * w, y: next() * h * (kind === 'star' ? 0.8 : 1), size: size + k * more, speed: speed + k * faster, sway: next() * 7, turn: next() * 7, tint: next() };
      });
      cancelAnimationFrame(frame);
      last = performance.now();
      frame = requestAnimationFrame(draw);
    };
    const ro = new ResizeObserver(start);
    ro.observe(el);
    still.addEventListener('change', start);
    return () => {
      ro.disconnect();
      still.removeEventListener('change', start);
      cancelAnimationFrame(frame);
    };
  }, [front, kind, shown]);

  return shown ? <canvas ref={canvas} className={front ? 'falling front' : 'falling'} aria-hidden="true" /> : null;
});

import type { CSSProperties } from "react";

// The sign-in illustration from docs/design/screens (student-sign-in.html and
// staff-sign-in.html): the same shapes, coloured for a light card header or
// the dark sidebar panel.
type Tone = "light" | "dark";

const mix = (color: string, percent: number, base: string) =>
  `color-mix(in srgb, var(${color}) ${percent}%, var(${base}))`;

const PALETTE: Record<
  Tone,
  {
    arcs: [string, string, string];
    hills: [string, string, string];
    road: string;
    building: string;
    windows: string;
    pole: string;
  }
> = {
  light: {
    arcs: [
      mix("--brand", 8, "--card"),
      mix("--brand", 16, "--card"),
      mix("--brand", 30, "--card"),
    ],
    hills: [
      mix("--chart-3", 22, "--card"),
      mix("--chart-3", 34, "--card"),
      mix("--chart-3", 48, "--card"),
    ],
    road: mix("--brand", 22, "--card"),
    building: "var(--card)",
    windows: mix("--brand", 55, "--card"),
    pole: "var(--card)",
  },
  dark: {
    arcs: [
      mix("--brand", 12, "--sidebar"),
      mix("--brand", 22, "--sidebar"),
      mix("--brand", 40, "--sidebar"),
    ],
    hills: [
      mix("--sidebar-icon", 20, "--sidebar"),
      mix("--sidebar-icon", 12, "--sidebar"),
      "var(--sidebar-accent)",
    ],
    road: mix("--brand", 28, "--sidebar"),
    building: mix("--sidebar-icon", 34, "--sidebar"),
    windows: mix("--brand", 70, "--sidebar"),
    pole: mix("--sidebar-icon", 34, "--sidebar"),
  },
};

// Stars appear only on the dark panel: [cx, cy, r].
const STARS: readonly [number, number, number][] = [
  [70, 60, 2],
  [140, 120, 1.5],
  [520, 70, 2],
  [470, 140, 1.5],
  [40, 190, 1.5],
  [560, 210, 1.5],
  [230, 40, 1.5],
  [380, 30, 2],
];

const RAYS: readonly [number, number][] = [
  [-60, 0.75],
  [-30, 0.75],
  [0, 0.9],
  [30, 0.75],
  [60, 0.75],
];

const WINDOWS_X = [428, 440, 468, 480] as const;

const fill = (value: string, opacity?: number): CSSProperties => ({
  fill: value,
  opacity,
});

export function SunriseIllustration({
  tone,
  className,
}: {
  tone: Tone;
  className?: string;
}) {
  const p = PALETTE[tone];
  return (
    <svg
      viewBox="0 0 600 400"
      width="100%"
      role="img"
      aria-label="Illustration: the sun rising over hills, with a road leading to the school"
      preserveAspectRatio="xMidYMax slice"
      className={className}
    >
      {tone === "light" ? (
        <rect
          x="0"
          y="0"
          width="600"
          height="400"
          style={fill("var(--primary-soft)")}
        />
      ) : null}
      {tone === "dark"
        ? STARS.map(([cx, cy, r]) => (
            <circle
              key={`${cx}-${cy}`}
              cx={cx}
              cy={cy}
              r={r}
              style={fill("var(--sidebar-icon)", 0.55)}
            />
          ))
        : null}
      <path d="M90,280 A210,210 0 0 1 510,280 Z" style={fill(p.arcs[0])} />
      <path d="M140,280 A160,160 0 0 1 460,280 Z" style={fill(p.arcs[1])} />
      <path d="M188,280 A112,112 0 0 1 412,280 Z" style={fill(p.arcs[2])} />
      {RAYS.map(([angle, opacity]) => (
        <rect
          key={angle}
          x="294"
          y="130"
          width="12"
          height="34"
          rx="6"
          transform={`rotate(${angle} 300 280)`}
          style={fill("var(--brand)", opacity)}
        />
      ))}
      <path d="M230,280 A70,70 0 0 1 370,280 Z" style={fill("var(--brand)")} />
      <path
        d="M0,270 C90,230 170,234 250,272 C330,306 420,220 600,250 L600,400 L0,400 Z"
        style={fill(p.hills[0])}
      />
      <path
        d="M0,314 C120,284 210,294 300,316 C400,338 500,290 600,300 L600,400 L0,400 Z"
        style={fill(p.hills[1])}
      />
      <path
        d="M0,362 C160,346 440,350 600,364 L600,400 L0,400 Z"
        style={fill(p.hills[2])}
      />
      <path
        d="M262,400 C280,360 360,334 418,294 L432,296 C380,338 330,370 338,400 Z"
        style={fill(p.road)}
      />
      <rect
        x="418"
        y="246"
        width="76"
        height="40"
        rx="3"
        style={fill(p.building)}
      />
      <path d="M412,248 L456,224 L500,248 Z" style={fill(p.building)} />
      <rect
        x="450"
        y="264"
        width="12"
        height="22"
        rx="2"
        style={fill(p.windows)}
      />
      {WINDOWS_X.map((x) => (
        <rect
          key={x}
          x={x}
          y="258"
          width="10"
          height="9"
          rx="2"
          style={fill(p.windows)}
        />
      ))}
      <rect x="455" y="202" width="2" height="22" style={fill(p.pole)} />
      <path d="M457,202 L472,207 L457,212 Z" style={fill("var(--brand)")} />
    </svg>
  );
}

"use client";

/**
 * ClusterScatter3D
 * A lightweight SVG 3D scatter plot (perspective projection + mouse/touch orbit)
 * that mirrors the matplotlib 3D scatter in the MDIT Datathon notebook:
 *   axes: 'Employment Need (U-Rate)', 'Training Provision Constraint', 'Digital Access Constraint'
 *   colour: by cluster (3 k-means clusters)
 * Features:
 *   - Visible grid lines with values for all planes (Floor, Back Wall, Side Wall)
 *   - Exact axis names: 'Employment Need (U-Rate)', 'Training Provision Constraint', 'Digital Access Constraint'
 *   - Interactive orbit (mouse drag & touch)
 *   - Zoom in / out (wheel, pinch, and toolbar buttons)
 * No extra dependencies beyond React.
 */

import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { STATES } from "@/lib/data";
import { fmt } from "@/lib/format";
import { CHART } from "@/lib/theme";

// ── Profile colour palette matching priority bands in other dashboard sections ──
export const CLUSTER_PROFILES: Record<number, { color: string; label: string; desc: string }> = {
  0: { color: CHART.band.Lower, label: "Profile A", desc: "Moderate-Need Integrated States" },
  1: { color: CHART.band.Medium, label: "Profile B", desc: "Infrastructure-Challenged Frontier States" },
  2: { color: CHART.band.High, label: "Profile C", desc: "High-Friction Specialised Territories" },
};
export const CLUSTER_COLORS = CLUSTER_PROFILES;

// ── 3D projection helpers ──────────────────────────────────────────────────
type Vec3 = [number, number, number];

function rotateX(v: Vec3, a: number): Vec3 {
  const [x, y, z] = v;
  return [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
}
function rotateY(v: Vec3, a: number): Vec3 {
  const [x, y, z] = v;
  return [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.cos(a) + z * Math.cos(a)];
}
function project(v: Vec3, fov: number, cx: number, cy: number, zoom = 1): [number, number, number] {
  const [x, y, z] = v;
  const scale = (fov / (fov - z)) * zoom;
  return [cx + x * scale, cy - y * scale, z];
}

const STEPS = [-1, -0.5, 0, 0.5, 1];

// ── Component ─────────────────────────────────────────────────────────────
export function ClusterScatter3D({
  selected,
  onSelect,
  activeProfile,
}: {
  selected: string | null;
  onSelect: (s: string) => void;
  activeProfile?: number | null;
}) {
  // Initial orbit angles (matches notebook viewing angle closely)
  const [azimuth, setAzimuth] = useState(-0.65); // rad
  const [elevation, setElevation] = useState(0.42); // rad
  const [zoom, setZoom] = useState(1);
  const [isDragging, setIsDragging] = useState(false);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const MIN_ZOOM = 0.5;
  const MAX_ZOOM = 2.5;
  const clampZoom = (z: number) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));

  const W = 560;
  const H = 480;
  const cx = 295;
  const cy = 230;
  const FOV = 750;
  const SCALE = 115; // balanced scale fitting cube [-1,1] with full labels

  // Build point data from STATES
  const points = useMemo(() => {
    return STATES.map((s) => ({
      state: s.state,
      cluster: s.cluster,
      E: s.E_raw,
      T: s.T_constraint,
      D: s.D_raw,
    }));
  }, []);

  // Normalise to [0, 1] for plotting (scale raw values to cube [-1, 1])
  const { normPts, ranges } = useMemo(() => {
    const Es = points.map((p) => p.E);
    const Ts = points.map((p) => p.T);
    const Ds = points.map((p) => p.D);
    const minMax = (arr: number[]) => [Math.min(...arr), Math.max(...arr)] as [number, number];
    const rE = minMax(Es), rT = minMax(Ts), rD = minMax(Ds);
    const norm = (v: number, [mn, mx]: [number, number]) =>
      mx === mn ? 0.5 : (v - mn) / (mx - mn);
    return {
      normPts: points.map((p) => ({
        ...p,
        nx: norm(p.E, rE),
        ny: norm(p.T, rT),
        nz: norm(p.D, rD),
      })),
      ranges: { E: rE, T: rT, D: rD },
    };
  }, [points]);

  // Projection helper for any 3D coordinate in normalized space [-1, 1]
  const toScreen = useCallback(
    (v3: Vec3): { sx: number; sy: number; depth: number } => {
      let r = rotateX(v3, elevation);
      r = rotateY(r, azimuth);
      const [sx, sy, depth] = project([r[0] * SCALE, r[1] * SCALE, r[2] * SCALE], FOV, cx, cy, zoom);
      return { sx, sy, depth };
    },
    [elevation, azimuth, zoom]
  );

  // Project all points
  const projected = useMemo(() => {
    return normPts.map((p) => {
      // Map [0,1] → [-1,1] for symmetric cube
      const v: Vec3 = [(p.nx - 0.5) * 2, (p.ny - 0.5) * 2, (p.nz - 0.5) * 2];
      const pt = toScreen(v);
      return { ...p, ...pt };
    });
  }, [normPts, toScreen]);

  // Sort back-to-front for painter's algorithm
  const sorted = useMemo(() => [...projected].sort((a, b) => a.depth - b.depth), [projected]);

  // Helper to get raw metric value along an axis for a step t in [-1, 1]
  const valAt = useCallback((range: [number, number], t: number) => {
    const s = (t + 1) / 2;
    return range[0] + s * (range[1] - range[0]);
  }, []);

  // ── 3 Planes with visible grid lines and values ──────────────────────────
  const planesData = useMemo(() => {
    // 1. Floor plane (Y = -1): spans X [-1, 1] and Z [-1, 1]
    const floorCorners: Vec3[] = [
      [-1, -1, -1],
      [1, -1, -1],
      [1, -1, 1],
      [-1, -1, 1],
    ];
    const floorPts = floorCorners.map(toScreen);
    const floorPolygon = floorPts.map((p) => `${p.sx.toFixed(1)},${p.sy.toFixed(1)}`).join(" ");
    const floorDepth = floorPts.reduce((acc, p) => acc + p.depth, 0) / 4;

    const floorGridX = STEPS.map((t) => ({
      t,
      val: valAt(ranges.E, t),
      p1: toScreen([t, -1, -1]),
      p2: toScreen([t, -1, 1]),
      labelPt: toScreen([t, -1, 1.08]),
    }));
    const floorGridZ = STEPS.map((t) => ({
      t,
      val: valAt(ranges.D, t),
      p1: toScreen([-1, -1, t]),
      p2: toScreen([1, -1, t]),
      labelPt: toScreen([1.08, -1, t]),
    }));

    // 2. Back wall plane (Z = -1): spans X [-1, 1] and Y [-1, 1]
    const backCorners: Vec3[] = [
      [-1, -1, -1],
      [1, -1, -1],
      [1, 1, -1],
      [-1, 1, -1],
    ];
    const backPts = backCorners.map(toScreen);
    const backPolygon = backPts.map((p) => `${p.sx.toFixed(1)},${p.sy.toFixed(1)}`).join(" ");
    const backDepth = backPts.reduce((acc, p) => acc + p.depth, 0) / 4;

    const backGridX = STEPS.map((t) => ({
      t,
      val: valAt(ranges.E, t),
      p1: toScreen([t, -1, -1]),
      p2: toScreen([t, 1, -1]),
      labelPt: toScreen([t, 1.08, -1]),
    }));
    const backGridY = STEPS.map((t) => ({
      t,
      val: valAt(ranges.T, t),
      p1: toScreen([-1, t, -1]),
      p2: toScreen([1, t, -1]),
      labelPt: toScreen([-1.08, t, -1]),
    }));

    // 3. Side wall plane (X = -1): spans Z [-1, 1] and Y [-1, 1]
    const sideCorners: Vec3[] = [
      [-1, -1, -1],
      [-1, -1, 1],
      [-1, 1, 1],
      [-1, 1, -1],
    ];
    const sidePts = sideCorners.map(toScreen);
    const sidePolygon = sidePts.map((p) => `${p.sx.toFixed(1)},${p.sy.toFixed(1)}`).join(" ");
    const sideDepth = sidePts.reduce((acc, p) => acc + p.depth, 0) / 4;

    const sideGridZ = STEPS.map((t) => ({
      t,
      val: valAt(ranges.D, t),
      p1: toScreen([-1, -1, t]),
      p2: toScreen([-1, 1, t]),
      labelPt: toScreen([-1, 1.08, t]),
    }));
    const sideGridY = STEPS.map((t) => ({
      t,
      val: valAt(ranges.T, t),
      p1: toScreen([-1, t, -1]),
      p2: toScreen([-1, t, 1]),
      labelPt: toScreen([-1.08, t, -1]),
    }));

    return {
      floor: { polygon: floorPolygon, depth: floorDepth, gridX: floorGridX, gridZ: floorGridZ },
      back: { polygon: backPolygon, depth: backDepth, gridX: backGridX, gridY: backGridY },
      side: { polygon: sidePolygon, depth: sideDepth, gridZ: sideGridZ, gridY: sideGridY },
    };
  }, [toScreen, valAt, ranges]);

  // ── Exact primary axes with requested labels ────────────────────────────
  const axesData = useMemo(() => {
    const axes: {
      name: "Employment Need (U-Rate)" | "Training Provision Constraint" | "Digital Access Constraint";
      from: Vec3;
      to: Vec3;
    }[] = [
        { name: "Employment Need (U-Rate)", from: [-1, -1, -1], to: [1, -1, -1] },
        { name: "Training Provision Constraint", from: [-1, -1, -1], to: [-1, 1, -1] },
        { name: "Digital Access Constraint", from: [-1, -1, -1], to: [-1, -1, 1] },
      ];

    return axes.map((ax) => {
      const f = toScreen(ax.from);
      const t = toScreen(ax.to);
      const dx = t.sx - f.sx;
      const dy = t.sy - f.sy;
      const dist = Math.hypot(dx, dy) || 1;
      const ux = dx / dist;
      const uy = dy / dist;

      // Position label slightly past the tip
      const lx = t.sx + ux * 18;
      const ly = t.sy + uy * 18;

      const textAnchor: "start" | "middle" | "end" =
        ux > 0.25 ? "start" : ux < -0.25 ? "end" : "middle";
      const dominantBaseline: "hanging" | "middle" | "auto" =
        uy > 0.25 ? "hanging" : uy < -0.25 ? "auto" : "middle";

      return {
        name: ax.name,
        f,
        t,
        lx,
        ly,
        textAnchor,
        dominantBaseline,
      };
    });
  }, [toScreen]);

  // ── Drag handling ──────────────────────────────────────────────────────
  const onMouseDown = useCallback((e: React.MouseEvent) => {
    drag.current = { x: e.clientX, y: e.clientY };
    setIsDragging(true);
  }, []);
  const onMouseMove = useCallback((e: React.MouseEvent) => {
    if (!drag.current) return;
    const dx = e.clientX - drag.current.x;
    const dy = e.clientY - drag.current.y;
    drag.current = { x: e.clientX, y: e.clientY };
    setAzimuth((a) => a + dx * 0.01);
    setElevation((el) => Math.max(-1.4, Math.min(1.4, el - dy * 0.01)));
  }, []);
  const onMouseUp = useCallback(() => {
    drag.current = null;
    setIsDragging(false);
  }, []);

  useEffect(() => {
    const up = () => {
      drag.current = null;
      setIsDragging(false);
    };
    window.addEventListener("mouseup", up);
    return () => window.removeEventListener("mouseup", up);
  }, []);

  // Wheel zoom (non-passive so preventDefault stops page scroll)
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
      setZoom((z) => clampZoom(z * factor));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // Touch support (1-finger orbit, 2-finger pinch zoom)
  const touchRef = useRef<{ x: number; y: number } | null>(null);
  const pinchRef = useRef<number | null>(null);
  const onTouchStart = useCallback((e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      touchRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      pinchRef.current = null;
      setIsDragging(true);
    } else if (e.touches.length === 2) {
      touchRef.current = null;
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchRef.current = Math.hypot(dx, dy);
      setIsDragging(true);
    }
  }, []);
  const onTouchMove = useCallback((e: React.TouchEvent) => {
    if (e.touches.length === 1 && touchRef.current) {
      const dx = e.touches[0].clientX - touchRef.current.x;
      const dy = e.touches[0].clientY - touchRef.current.y;
      touchRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      setAzimuth((a) => a + dx * 0.012);
      setElevation((el) => Math.max(-1.4, Math.min(1.4, el - dy * 0.012)));
    } else if (e.touches.length === 2 && pinchRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      if (dist > 0) {
        const ratio = dist / pinchRef.current;
        pinchRef.current = dist;
        setZoom((z) => clampZoom(z * ratio));
      }
    }
  }, []);
  const onTouchEnd = useCallback(() => {
    touchRef.current = null;
    pinchRef.current = null;
    setIsDragging(false);
  }, []);

  const resetView = useCallback(() => {
    setAzimuth(-0.65);
    setElevation(0.42);
    setZoom(1);
  }, []);

  const hov = hovered ?? selected;

  return (
    <section
      className="rounded-lg border border-line bg-white p-4 md:p-5"
      aria-label="3D cluster scatter of state profiles"
    >
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-base font-semibold">State profiles — 3D cluster space</h2>
          <p className="mt-0.5 text-xs text-ink-3">
            K-means k=3 clusters in normalised E / T / D feature space (silhouette{" "}
            {fmt(0.54, 2)}). Axes: Employment Need (U-Rate) · Training Provision Constraint · Digital Access Constraint.
          </p>
        </div>
        <div className="no-print flex items-center gap-1">
          <button
            type="button"
            onClick={() => setZoom((z) => clampZoom(z / 1.2))}
            disabled={zoom <= MIN_ZOOM + 0.01}
            aria-label="Zoom out"
            title="Zoom out"
            className="rounded-md border border-neutral-300 px-2 py-1 text-xs hover:border-black disabled:opacity-40"
          >
            −
          </button>
          <span className="min-w-[3.2rem] text-center text-xs tabular-nums text-ink-2">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => clampZoom(z * 1.2))}
            disabled={zoom >= MAX_ZOOM - 0.01}
            aria-label="Zoom in"
            title="Zoom in"
            className="rounded-md border border-neutral-300 px-2 py-1 text-xs hover:border-black disabled:opacity-40"
          >
            +
          </button>
          <button
            type="button"
            onClick={resetView}
            aria-label="Reset 3D view"
            title="Reset orbit and zoom"
            className="rounded-md border border-neutral-300 px-2 py-1 text-xs hover:border-black"
          >
            Reset
          </button>
        </div>
      </div>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        style={{ cursor: isDragging ? "grabbing" : "grab", userSelect: "none", touchAction: "none" }}
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onMouseUp={onMouseUp}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        role="img"
        aria-label="3D scatter plot of 16 Malaysian states grouped into 3 constraint-profile clusters"
      >
        <defs>
          <marker id="arrowhead" markerWidth={7} markerHeight={7} refX={4} refY={3.5} orient="auto">
            <path d="M0,0 L7,3.5 L0,7 Z" fill="#1e293b" />
          </marker>
        </defs>

        {/* ── 3D Bounding Cage: Back Wall Plane (Z = -1) ── */}
        <g id="plane-back">
          <polygon
            points={planesData.back.polygon}
            fill="rgba(248, 250, 252, 0.65)"
            stroke="#94a3b8"
            strokeWidth={1}
          />
          {/* Back Wall Grid Lines along X */}
          {planesData.back.gridX.map((g) => (
            <line
              key={`back-x-${g.t}`}
              x1={g.p1.sx}
              y1={g.p1.sy}
              x2={g.p2.sx}
              y2={g.p2.sy}
              stroke="#cbd5e1"
              strokeWidth={1}
              strokeDasharray={g.t === 0 ? "none" : "3 3"}
            />
          ))}
          {/* Back Wall Grid Lines along Y */}
          {planesData.back.gridY.map((g) => (
            <line
              key={`back-y-${g.t}`}
              x1={g.p1.sx}
              y1={g.p1.sy}
              x2={g.p2.sx}
              y2={g.p2.sy}
              stroke="#cbd5e1"
              strokeWidth={1}
              strokeDasharray={g.t === 0 ? "none" : "3 3"}
            />
          ))}
        </g>

        {/* ── 3D Bounding Cage: Side Wall Plane (X = -1) ── */}
        <g id="plane-side">
          <polygon
            points={planesData.side.polygon}
            fill="rgba(241, 245, 249, 0.45)"
            stroke="#94a3b8"
            strokeWidth={1}
          />
          {/* Side Wall Grid Lines along Z */}
          {planesData.side.gridZ.map((g) => (
            <line
              key={`side-z-${g.t}`}
              x1={g.p1.sx}
              y1={g.p1.sy}
              x2={g.p2.sx}
              y2={g.p2.sy}
              stroke="#cbd5e1"
              strokeWidth={1}
              strokeDasharray={g.t === 0 ? "none" : "3 3"}
            />
          ))}
          {/* Side Wall Grid Lines along Y */}
          {planesData.side.gridY.map((g) => (
            <line
              key={`side-y-${g.t}`}
              x1={g.p1.sx}
              y1={g.p1.sy}
              x2={g.p2.sx}
              y2={g.p2.sy}
              stroke="#cbd5e1"
              strokeWidth={1}
              strokeDasharray={g.t === 0 ? "none" : "3 3"}
            />
          ))}
        </g>

        {/* ── 3D Bounding Cage: Floor Plane (Y = -1) ── */}
        <g id="plane-floor">
          <polygon
            points={planesData.floor.polygon}
            fill="rgba(241, 245, 249, 0.55)"
            stroke="#94a3b8"
            strokeWidth={1}
          />
          {/* Floor Grid Lines along X */}
          {planesData.floor.gridX.map((g) => (
            <line
              key={`floor-x-${g.t}`}
              x1={g.p1.sx}
              y1={g.p1.sy}
              x2={g.p2.sx}
              y2={g.p2.sy}
              stroke="#cbd5e1"
              strokeWidth={1}
              strokeDasharray={g.t === 0 ? "none" : "3 3"}
            />
          ))}
          {/* Floor Grid Lines along Z */}
          {planesData.floor.gridZ.map((g) => (
            <line
              key={`floor-z-${g.t}`}
              x1={g.p1.sx}
              y1={g.p1.sy}
              x2={g.p2.sx}
              y2={g.p2.sy}
              stroke="#cbd5e1"
              strokeWidth={1}
              strokeDasharray={g.t === 0 ? "none" : "3 3"}
            />
          ))}
        </g>

        {/* ── Plane Grid Values ── */}
        <g id="plane-values" className="pointer-events-none select-none">
          {/* Floor front edge: Employment Need (U-Rate) values */}
          {planesData.floor.gridX.map((g) => (
            <text
              key={`val-x-${g.t}`}
              x={g.labelPt.sx}
              y={g.labelPt.sy}
              fontSize={8.5}
              fill="#475569"
              textAnchor="middle"
              dominantBaseline="hanging"
            >
              {fmt(g.val, 1)}%
            </text>
          ))}

          {/* Floor right edge: Digital Access Constraint values */}
          {planesData.floor.gridZ.map((g) => (
            <text
              key={`val-z-${g.t}`}
              x={g.labelPt.sx}
              y={g.labelPt.sy}
              fontSize={8.5}
              fill="#475569"
              textAnchor="start"
              dominantBaseline="middle"
            >
              {fmt(g.val, 1)} pp
            </text>
          ))}

          {/* Back wall left edge: Training Provision Constraint values */}
          {planesData.back.gridY.map((g) => (
            <text
              key={`val-y-${g.t}`}
              x={g.labelPt.sx}
              y={g.labelPt.sy}
              fontSize={8.5}
              fill="#475569"
              textAnchor="end"
              dominantBaseline="middle"
            >
              {fmt(g.val, 1)}
            </text>
          ))}
        </g>

        {/* ── Exact Primary Axes & Axis Names ── */}
        <g id="primary-axes">
          {axesData.map((ax) => (
            <g key={ax.name}>
              <line
                x1={ax.f.sx}
                y1={ax.f.sy}
                x2={ax.t.sx}
                y2={ax.t.sy}
                stroke="#1e293b"
                strokeWidth={2}
                markerEnd="url(#arrowhead)"
              />
              <text
                x={ax.lx}
                y={ax.ly}
                fontSize={10.5}
                fontWeight="600"
                fill="#0f172a"
                textAnchor={ax.textAnchor}
                dominantBaseline={ax.dominantBaseline}
                className="select-none"
              >
                {ax.name}
              </text>
            </g>
          ))}
        </g>

        {/* ── Data Points (sorted back-to-front) ── */}
        <g id="scatter-points">
          {sorted.map((p) => {
            const meta = CLUSTER_PROFILES[p.cluster] ?? { color: CHART.benchmark, label: `Profile ${p.cluster}`, desc: "" };
            const isSel = p.state === selected;
            const isHov = p.state === hov;
            const matchesProfile = activeProfile === null || activeProfile === undefined || p.cluster === activeProfile;
            const r = isSel ? 8.5 : isHov ? 7.5 : matchesProfile ? 6 : 4.5;
            const opacity = matchesProfile ? 0.95 : 0.22;

            return (
              <g
                key={p.state}
                style={{ cursor: "pointer" }}
                onClick={() => onSelect(p.state)}
                onMouseEnter={() => setHovered(p.state)}
                onMouseLeave={() => setHovered(null)}
                role="button"
                aria-label={`${p.state}: cluster ${p.cluster}, E=${fmt(p.E)}%, T=${fmt(p.T, 2)}, D=${fmt(p.D)} pp`}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") onSelect(p.state);
                }}
              >
                <circle
                  cx={p.sx}
                  cy={p.sy}
                  r={r}
                  fill={meta.color}
                  stroke={isSel ? "#000000" : isHov ? "#334155" : "#ffffff"}
                  strokeWidth={isSel ? 2.5 : isHov ? 1.8 : 1.2}
                  opacity={opacity}
                />
                {(isHov || isSel || (matchesProfile && p.depth > SCALE * 0.25)) && (
                  <text
                    x={p.sx + r + 3}
                    y={p.sy}
                    fontSize={9.5}
                    fill={isSel ? "#000000" : "#1e293b"}
                    fontWeight={isSel ? "bold" : "500"}
                    dominantBaseline="middle"
                    opacity={matchesProfile ? 1 : 0.3}
                    style={{ pointerEvents: "none" }}
                  >
                    {p.state.replace("W.P. ", "")}
                  </text>
                )}
              </g>
            );
          })}
        </g>
      </svg>

      {/* Tooltip on hover */}
      {hov && (() => {
        const p = normPts.find((x) => x.state === hov);
        const meta = p ? CLUSTER_PROFILES[p.cluster] : null;
        if (!p || !meta) return null;
        return (
          <div
            className="mt-1 rounded border border-line bg-neutral-50 px-3 py-2 text-xs"
            style={{ borderLeftColor: meta.color, borderLeftWidth: 3 }}
          >
            <b>{p.state}</b> · {meta.label} — {meta.desc}
            <span className="ml-2 text-ink-3">
              Employment Need = {fmt(p.E)}% · Training Provision = {fmt(p.T, 2)} · Digital Access = {fmt(p.D)} pp
            </span>
          </div>
        );
      })()}

      <p className="mt-2 text-[11px] text-ink-3">
        Grid lines display values along each coordinate plane. Click or drag to orbit · scroll to zoom · select a profile in Constraint Profiles to filter.
      </p>
    </section>
  );
}

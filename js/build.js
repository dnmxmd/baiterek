/* The monument: plaza, stylobate, the hyperboloid diagrid shaft, the crown and the golden sphere. */
(function (L) {
  'use strict';
  const C = L.config, M = L.M, TAU = L.TAU, GOLDEN = L.GOLDEN;
  const U = L.util;
  const { smoothstep, mix3, clamp, interp, unit3, sheetNormals, spreadOrder, tube, bezier } = U;

  /* radius of the shaft at a given height */
  function profile(y) {
    return interp(y, C.PROFILE_Y, C.PROFILE_R);
  }

  function frac(x) { return x - Math.floor(x); }

  /* ---------------------------------------------------------------- plaza */
  function buildPlaza(points, spacing, rng) {
    const inner = 2.9, outer = C.PLAZA_RADIUS;
    const sectors = 16, bands = 3;
    for (let b = 0; b < bands; b++) {
      const r0 = inner + (outer - inner) * b / bands;
      const r1 = inner + (outer - inner) * (b + 1) / bands;
      const nr = Math.max(4, Math.floor((r1 - r0) / spacing));
      for (let s = 0; s < sectors; s++) {
        const a0 = TAU * s / sectors, a1 = TAU * (s + 1) / sectors;
        const na = Math.max(4, Math.floor(r1 * (a1 - a0) / spacing));
        const keep = [];
        for (let i = 0; i < nr; i++) {
          const r = r0 + (r1 - r0) * (i + 0.5) / nr;
          for (let j = 0; j < na; j++) {
            const a = a0 + (a1 - a0) * (j + 0.5) / na;
            /* paving: concentric joints and radial joints, fading out with distance */
            const ring = smoothstep(0.46, 0.50, Math.abs(frac(r / 0.62) - 0.5));
            const spoke = smoothstep(0.44, 0.50, Math.abs(frac(a * 48 / TAU) - 0.5));
            const joint = Math.max(ring, spoke);
            const wear = 0.18 + 0.12 * Math.sin(r * 5.1 + a * 3.0) + rng.uniform(-0.05, 0.05);
            const fade = 1.0 - smoothstep(outer * 0.30, outer * 0.92, r);
            const tone = clamp((wear + 0.42 * joint) * fade, 0, 1);
            keep.push([r * Math.sin(a), 0.0, r * Math.cos(a), tone]);
          }
        }
        const n = keep.length;
        const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), col = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) {
          pos[i * 3] = keep[i][0]; pos[i * 3 + 1] = keep[i][1]; pos[i * 3 + 2] = keep[i][2];
          nrm[i * 3 + 1] = 1;
          const c = mix3(C.PLAZA_DARK, C.PLAZA_LIGHT, keep[i][3]);
          col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
        }
        points.add(pos, nrm, col, M.PLAZA, U.flatOrder(n));
        points.close([0, 0, 0], -1.0);
      }
    }
  }

  /* ------------------------------------------------------------ stylobate */
  function buildBase(points, spacing) {
    /* three steps, then the plinth the shaft springs from */
    const steps = [[2.62, 0.00, 0.15], [2.34, 0.15, 0.28], [2.08, 0.28, 0.42]];
    for (const [r, y0, y1] of steps) {
      ringSolid(points, r, y0, y1, spacing, C.STONE_DARK, C.STONE_LIGHT, 0.55);
      deck(points, r - 0.36, r, y1, spacing, C.STONE_DARK, C.STONE_LIGHT, 0.42);
    }
    ringSolid(points, 1.86, 0.44, C.SHAFT_BOTTOM, spacing, C.STONE_DARK, C.STONE_LIGHT, 0.72);
    deck(points, profile(C.SHAFT_BOTTOM) - 0.10, 1.86, C.SHAFT_BOTTOM, spacing, C.STONE_DARK, C.STONE_LIGHT, 0.58);
  }

  /* a vertical cylindrical wall, split into wedges so the far side can be culled */
  function ringSolid(points, radius, y0, y1, spacing, dark, light, tone) {
    const wedges = 12;
    const ny = Math.max(3, Math.floor((y1 - y0) / spacing));
    for (let w = 0; w < wedges; w++) {
      const a0 = TAU * w / wedges, a1 = TAU * (w + 1) / wedges;
      const na = Math.max(4, Math.floor(radius * (a1 - a0) / spacing));
      const n = ny * na;
      const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), col = new Float32Array(n * 3);
      let at = 0;
      for (let i = 0; i < ny; i++) {
        const y = y0 + (y1 - y0) * (i + 0.5) / ny;
        const lit = tone + 0.22 * (i / ny) - 0.10;
        for (let j = 0; j < na; j++) {
          const a = a0 + (a1 - a0) * (j + 0.5) / na;
          const sa = Math.sin(a), ca = Math.cos(a);
          pos[at * 3] = radius * sa; pos[at * 3 + 1] = y; pos[at * 3 + 2] = radius * ca;
          nrm[at * 3] = sa; nrm[at * 3 + 2] = ca;
          const groove = smoothstep(0.40, 0.50, Math.abs(frac(a * 72 / TAU) - 0.5));
          const c = mix3(dark, light, clamp(lit - 0.22 * groove, 0, 1));
          col[at * 3] = c[0]; col[at * 3 + 1] = c[1]; col[at * 3 + 2] = c[2];
          at++;
        }
      }
      const mid = (a0 + a1) / 2;
      points.add(pos, nrm, col, M.STONE, spreadOrder(ny, na));
      points.close([Math.sin(mid), 0, Math.cos(mid)], -0.30);
    }
  }

  /* a horizontal annulus */
  function deck(points, r0, r1, y, spacing, dark, light, tone) {
    if (r1 <= r0) return;
    const nr = Math.max(2, Math.floor((r1 - r0) / spacing));
    const na = Math.max(8, Math.floor(TAU * r1 / spacing));
    const n = nr * na;
    const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), col = new Float32Array(n * 3);
    let at = 0;
    for (let i = 0; i < nr; i++) {
      const r = r0 + (r1 - r0) * (i + 0.5) / nr;
      for (let j = 0; j < na; j++) {
        const a = TAU * j / na;
        pos[at * 3] = r * Math.sin(a); pos[at * 3 + 1] = y; pos[at * 3 + 2] = r * Math.cos(a);
        nrm[at * 3 + 1] = 1;
        const c = mix3(dark, light, clamp(tone + 0.10 * Math.sin(a * 24), 0, 1));
        col[at * 3] = c[0]; col[at * 3 + 1] = c[1]; col[at * 3 + 2] = c[2];
        at++;
      }
    }
    points.add(pos, nrm, col, M.STONE, spreadOrder(nr, na));
    points.close([0, 1, 0], -1.0);
  }

  /* ------------------------------------------------------------ the shaft */
  function steelColour(y, shade) {
    /* white steel, cooler and darker low down where the plaza light does not reach */
    const lift = smoothstep(0.4, 6.5, y);
    const banding = 0.07 * Math.sin(y * 4.3) + 0.05 * Math.sin(y * 11.7);
    return mix3(C.STEEL_DARK, C.STEEL_LIGHT, clamp(0.26 + 0.56 * lift + shade + banding, 0, 1));
  }

  function buildShaft(points, spacing) {
    const members = C.SHAFT_MEMBERS;
    const yb = C.SHAFT_BOTTOM, yt = C.SHAFT_TOP;
    const steps = 110;
    for (const sign of [-1, 1]) {
      for (let k = 0; k < members; k++) {
        const theta0 = TAU * k / members + (sign < 0 ? TAU / (2 * members) : 0);
        const path = new Float64Array(steps * 3);
        for (let i = 0; i < steps; i++) {
          const t = i / (steps - 1);
          const y = yb + (yt - yb) * t;
          const th = theta0 + sign * C.SHAFT_TWIST * t;
          const r = profile(y);
          path[i * 3] = r * Math.sin(th); path[i * 3 + 1] = y; path[i * 3 + 2] = r * Math.cos(th);
        }
        const rad = [C.MEMBER_RADIUS, C.MEMBER_RADIUS * 0.88, C.MEMBER_RADIUS * 0.74];
        const t = tube(path, rad, spacing);
        const n = t.rows * t.cols;
        const col = new Float32Array(n * 3);
        const shade = 0.05 * Math.sin(k * 1.7 + (sign > 0 ? 0 : 1.1));
        for (let i = 0; i < t.rows; i++) {
          const c = steelColour(path[Math.min(i, steps - 1) * 3 + 1], shade);
          for (let j = 0; j < t.cols; j++) {
            const o = (i * t.cols + j) * 3;
            col[o] = c[0]; col[o + 1] = c[1]; col[o + 2] = c[2];
          }
        }
        points.add(t.pos, t.nrm, col, M.STEEL, spreadOrder(t.rows, t.cols));
        /* the lattice is see-through, so never hide a member by its facing */
        points.close([0, 0, 0], -1.0);
      }
    }

    for (let k = 0; k < C.SHAFT_RINGS; k++) {
      const y = yb + (yt - yb) * (k + 0.5) / C.SHAFT_RINGS;
      const r = profile(y);
      const n = Math.max(24, Math.floor(TAU * r / spacing));
      const path = new Float64Array((n + 1) * 3);
      for (let i = 0; i <= n; i++) {
        const a = TAU * i / n;
        path[i * 3] = r * Math.sin(a); path[i * 3 + 1] = y; path[i * 3 + 2] = r * Math.cos(a);
      }
      const t = tube(path, C.MEMBER_RADIUS * 0.60, spacing);
      const c = steelColour(y, -0.04);
      points.add(t.pos, t.nrm, c, M.STEEL, spreadOrder(t.rows, t.cols));
      points.close([0, 0, 0], -1.0);
    }
  }

  /* ------------------------------------------------- crown holding the egg */
  function buildCrown(points, spacing) {
    const n = C.CROWN_BRANCHES;
    const top = C.SHAFT_TOP;
    for (let k = 0; k < n; k++) {
      const a = TAU * k / n + TAU / (2 * n);
      const sa = Math.sin(a), ca = Math.cos(a);
      const rail = [
        [profile(top) * 0.98, top - 0.10],
        [profile(top) * 1.30, top + 0.55],
        [C.SPHERE_RADIUS * 1.24, C.SPHERE_CENTRE - 0.30],
        [C.SPHERE_RADIUS * 0.92, C.SPHERE_CENTRE + 0.30]
      ];
      const path = bezier(rail.map(([r, y]) => [r * sa, y, r * ca]), 48);
      const t = tube(path, [C.MEMBER_RADIUS * 0.95, C.MEMBER_RADIUS * 0.72, C.MEMBER_RADIUS * 0.50], spacing);
      const c = steelColour(C.SPHERE_CENTRE, 0.04 * Math.sin(k * 2.3));
      points.add(t.pos, t.nrm, c, M.STEEL, spreadOrder(t.rows, t.cols));
      points.close([0, 0, 0], -1.0);
    }
    /* a collar where the branches leave the shaft */
    const r = profile(top) * 1.12;
    const m = Math.max(28, Math.floor(TAU * r / spacing));
    const path = new Float64Array((m + 1) * 3);
    for (let i = 0; i <= m; i++) {
      const a = TAU * i / m;
      path[i * 3] = r * Math.sin(a); path[i * 3 + 1] = top + 0.18; path[i * 3 + 2] = r * Math.cos(a);
    }
    const t = tube(path, C.MEMBER_RADIUS * 0.8, spacing);
    points.add(t.pos, t.nrm, steelColour(top, 0.06), M.STEEL, spreadOrder(t.rows, t.cols));
    points.close([0, 0, 0], -1.0);
  }

  /* ----------------------------------------------------- the golden sphere */
  function buildSphere(points, spacing) {
    const R = C.SPHERE_RADIUS, cy = C.SPHERE_CENTRE;
    const count = Math.max(4000, Math.round(4 * Math.PI * R * R / (spacing * spacing)));
    const wedges = 14;
    const buckets = [];
    for (let i = 0; i < wedges; i++) buckets.push([]);
    for (let i = 0; i < count; i++) {
      const h = 1.0 - 2.0 * (i + 0.5) / count;
      const ring = Math.sqrt(Math.max(1 - h * h, 0));
      const turn = GOLDEN * i;
      const d = [ring * Math.sin(turn), h, ring * Math.cos(turn)];
      const lon = Math.atan2(d[0], d[2]);
      const lat = Math.asin(clamp(d[1], -1, 1));
      /* a diagrid of glass panels, like the real glazing */
      const u = lon * 9 / TAU + lat * 7 / Math.PI;
      const v = lon * 9 / TAU - lat * 7 / Math.PI;
      const seam = Math.max(
        smoothstep(0.40, 0.50, Math.abs(frac(u) - 0.5)),
        smoothstep(0.40, 0.50, Math.abs(frac(v) - 0.5)));
      const panel = (Math.sin(Math.floor(u) * 12.9898 + Math.floor(v) * 78.233) * 43758.5453) % 1;
      const tint = 0.52 + 0.26 * (d[1] * 0.5 + 0.5) + 0.12 * Math.abs(panel);
      let col = mix3(C.GOLD_DARK, C.GOLD_LIGHT, clamp(tint, 0, 1));
      col = mix3(col, C.GOLD_MID, 0.35);
      col = mix3(col, C.GOLD_SEAM, 0.72 * seam);
      /* the observation band just under the equator reads as lit glass */
      const band = smoothstep(0.16, 0.08, Math.abs(d[1] + 0.06));
      const material = band > 0.5 && seam < 0.5 ? M.GLASS : M.GOLD;
      if (material === M.GLASS) col = mix3(col, C.GLASS_LIGHT, 0.55);
      buckets[Math.min(wedges - 1, Math.floor(((lon + Math.PI) / TAU) * wedges))]
        .push([d[0] * R, cy + d[1] * R, d[2] * R, d[0], d[1], d[2], col[0], col[1], col[2], material]);
    }
    buckets.forEach((rows, w) => {
      const byMaterial = [M.GOLD, M.GLASS];
      for (const want of byMaterial) {
        const mine = rows.filter(r => r[9] === want);
        if (!mine.length) continue;
        const n = mine.length;
        const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), col = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) {
          for (let k = 0; k < 3; k++) {
            pos[i * 3 + k] = mine[i][k];
            nrm[i * 3 + k] = mine[i][3 + k];
            col[i * 3 + k] = mine[i][6 + k];
          }
        }
        points.add(pos, nrm, col, want, U.flatOrder(n));
      }
      const mid = -Math.PI + TAU * (w + 0.5) / wedges;
      points.close([Math.sin(mid), 0, Math.cos(mid)], -0.28);
    });
  }

  /* ----------------------------------------------------------- the mast */
  function buildSpire(points, spacing) {
    const base = C.SPHERE_CENTRE + C.SPHERE_RADIUS * 0.92;
    const top = base + C.MAST_LENGTH;
    const path = Float64Array.from([0, base, 0, 0, (base + top) / 2, 0, 0, top, 0]);
    const t = tube(path, [0.042, 0.028, 0.018], spacing * 0.8);
    points.add(t.pos, t.nrm, C.STEEL_LIGHT, M.STEEL, spreadOrder(t.rows, t.cols));
    const rng = new U.RNG(7);
    const ball = rng.unitVectors(260);
    const pos = new Float32Array(260 * 3), nrm = new Float32Array(260 * 3);
    for (let i = 0; i < 260; i++) {
      for (let k = 0; k < 3; k++) {
        nrm[i * 3 + k] = ball[i * 3 + k];
        pos[i * 3 + k] = ball[i * 3 + k] * 0.048 + (k === 1 ? base + C.MAST_LENGTH + 0.05 : 0);
      }
    }
    points.add(pos, nrm, C.LIFT_COLOR, M.LIFT, U.flatOrder(260));
    points.close([0, 0, 0], -1.0);
  }

  L.build = { profile, buildPlaza, buildBase, buildShaft, buildCrown, buildSphere, buildSpire };
})(window.LB);

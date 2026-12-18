/* Samruk birds circling the egg, the lift capsule inside the shaft, and the intro dust. */
(function (L) {
  'use strict';
  const C = L.config, M = L.M, TAU = L.TAU;
  const U = L.util;
  const { smoothstep, mix3, clamp, interp, unit3, cross3, tube } = U;

  class Birds {
    constructor(spacing) {
      const span = C.BIRD_SPAN / 2;
      const ns = Math.max(14, Math.floor(span / (spacing * 0.58)));
      const nv = Math.max(7, Math.floor(0.34 / (spacing * 0.58)));
      const xs = [], zs = [], cols = [];
      for (let i = 0; i < ns; i++) {
        const u = (i + 0.5) / ns;
        const chord = 0.34 * (1 - 0.60 * Math.pow(u, 1.4)) * Math.sqrt(Math.max(1 - Math.pow(u, 8), 0));
        const sweep = 0.26 * Math.pow(u, 1.7);
        for (let j = 0; j < nv; j++) {
          const v = nv === 1 ? 0 : -1 + 2 * j / (nv - 1);
          xs.push(u * span);
          zs.push(sweep + v * chord * 0.5);
          /* dark coverts at the root, gold through the middle, pale primaries at the tip */
          let col = mix3(C.BIRD_EDGE, C.BIRD_MID, smoothstep(0.02, 0.45, u));
          col = mix3(col, C.BIRD_LIGHT, smoothstep(0.52, 0.95, u));
          const quill = smoothstep(0.55, 0.95, Math.abs(Math.sin(u * 26.0)));
          col = mix3(col, C.BIRD_EDGE, 0.30 * quill * smoothstep(0.20, 0.70, u));
          col = mix3(col, C.BIRD_EDGE, 0.40 * smoothstep(0.55, 1.0, Math.abs(v)));
          cols.push(col);
        }
      }
      const nw = xs.length;
      this.wingX = new Float32Array(xs);
      this.wingZ = new Float32Array(zs);
      this.wingN = nw;

      /* body, neck and a fanned tail */
      const parts = [];
      parts.push(tube(Float64Array.from([
        0, 0, -0.60 * span * 2, 0, 0.012, -0.10, 0, 0.02, 0.26, 0, 0.05, 0.50
      ]), [0.020, 0.062, 0.078, 0.052, 0.030], spacing * 1.15));
      parts.push(tube(Float64Array.from([
        0, 0.05, 0.50, 0, 0.11, 0.62, 0, 0.12, 0.74
      ]), [0.026, 0.034, 0.020], spacing * 1.15));
      let bn = 0;
      for (const p of parts) bn += p.pos.length / 3;
      this.body = new Float32Array(bn * 3);
      this.bodyN = new Float32Array(bn * 3);
      let at = 0;
      for (const p of parts) { this.body.set(p.pos, at); this.bodyN.set(p.nrm, at); at += p.pos.length; }
      this.bodyCount = bn;

      const n = nw * 2 + bn;
      this.count = n;
      this.color = new Float32Array(n * 3);
      this.material = new Int8Array(n).fill(M.BIRD);
      for (let i = 0; i < nw; i++) {
        for (let k = 0; k < 3; k++) {
          this.color[i * 3 + k] = cols[i][k];
          this.color[(nw + i) * 3 + k] = cols[i][k];
        }
      }
      for (let i = 0; i < bn; i++) {
        const o = (2 * nw + i) * 3;
        this.color[o] = C.BIRD_MID[0] * 0.72;
        this.color[o + 1] = C.BIRD_MID[1] * 0.72;
        this.color[o + 2] = C.BIRD_MID[2] * 0.72;
      }
      this.pos = new Float32Array(n * 3);
      this.nrm = new Float32Array(n * 3);
    }

    static get BASE() {
      return { phase: 0, radiusX: 2.65, radiusZ: 2.15, height: 8.45, scale: 1.0, flaps: C.BIRD_FLAPS, tint: [1, 1, 1] };
    }

    static flights(count) {
      const out = [Birds.BASE];
      const rng = new U.RNG(23);
      const tints = [[1.06, 0.98, 0.88], [0.90, 0.96, 1.08], [1.10, 1.04, 0.92], [0.96, 1.00, 1.02]];
      for (let i = 1; i < count; i++) {
        out.push({
          phase: TAU * i / count + rng.uniform(-0.45, 0.45),
          radiusX: rng.uniform(1.75, 3.55),
          radiusZ: rng.uniform(1.45, 2.95),
          height: rng.uniform(7.35, 9.65),
          scale: rng.uniform(0.60, 1.05),
          flaps: C.BIRD_FLAPS * rng.uniform(0.80, 1.35),
          tint: tints[(i - 1) % tints.length]
        });
      }
      return out;
    }

    static path(seconds, flight) {
      const f = flight || Birds.BASE;
      const phase = TAU * seconds / C.LOOP_SECONDS + f.phase;
      const early = C.INTRO_SECONDS > 0 ? Math.max(0.0, -seconds / C.INTRO_SECONDS) : 0.0;
      const orbit = phase - TAU * C.INTRO_TURNS * Math.pow(early, 1.6);
      const height = f.height + 0.30 * Math.sin(2 * phase + 0.6) + 0.12 * Math.sin(5 * phase);
      return [
        f.radiusX * Math.sin(orbit) - 7.0 * Math.pow(early, 7),
        height - 7.4 * Math.pow(early, 1.4),
        (f.radiusZ + 0.6 * early) * Math.cos(orbit)
      ];
    }

    pose(seconds, flight) {
      const f = flight || Birds.BASE;
      const k = f.scale;
      const phase = TAU * seconds / C.LOOP_SECONDS + f.phase;
      const beat = Math.sin(f.flaps * phase);
      /* a bird's downstroke is sharper than its recovery */
      const shaped = Math.sign(beat) * Math.pow(Math.abs(beat), 0.72);
      const flap = (-14 + 48 * shaped) * Math.PI / 180;
      const c = Math.cos(flap), s = Math.sin(flap);
      const p0 = Birds.path(seconds + 0.05, f), p1 = Birds.path(seconds - 0.05, f);
      const ahead = unit3([(p0[0] - p1[0]), (p0[1] - p1[1]) * 0.7, (p0[2] - p1[2])]);
      const side = unit3(cross3([0.0, 1.0, 0.0], ahead));
      const mid = cross3(ahead, side);
      const frame = [side, mid, ahead];
      const here = Birds.path(seconds, f);
      const where = [here[0], here[1] - 0.06 * shaped * k, here[2]];
      const nw = this.wingN, bn = this.bodyCount;
      const pos = this.pos, nrm = this.nrm;
      const place = (i, lx, ly, lz, nx, ny, nz) => {
        const o = i * 3;
        for (let q = 0; q < 3; q++) {
          pos[o + q] = lx * frame[0][q] + ly * frame[1][q] + lz * frame[2][q] + where[q];
          nrm[o + q] = nx * frame[0][q] + ny * frame[1][q] + nz * frame[2][q];
        }
      };
      for (let i = 0; i < nw; i++) {
        const x = this.wingX[i] * k, z = this.wingZ[i] * k;
        place(i, x * c, x * s, z, -s, c, 0);
        place(nw + i, -x * c, x * s, z, s, c, 0);
      }
      for (let i = 0; i < bn; i++) {
        place(2 * nw + i, this.body[i * 3] * k, this.body[i * 3 + 1] * k, this.body[i * 3 + 2] * k,
          this.bodyN[i * 3], this.bodyN[i * 3 + 1], this.bodyN[i * 3 + 2]);
      }
      return { pos, nrm };
    }
  }

  /* the lift that runs up the inside of the shaft to the observation deck */
  class Capsule {
    constructor(spacing) {
      const t = tube(Float64Array.from([0, -0.20, 0, 0, 0, 0, 0, 0.20, 0]), [0.10, 0.17, 0.10], spacing);
      this.local = t.pos;
      this.localN = t.nrm;
      this.count = t.pos.length / 3;
      this.color = new Float32Array(this.count * 3);
      this.material = new Int8Array(this.count).fill(M.LIFT);
      for (let i = 0; i < this.count; i++) {
        const glow = 0.70 + 0.30 * Math.sin(i * 0.7);
        for (let k = 0; k < 3; k++) this.color[i * 3 + k] = C.LIFT_COLOR[k] * glow;
      }
      this.pos = new Float32Array(this.count * 3);
      this.nrm = new Float32Array(this.count * 3);
    }

    static height(seconds) {
      const u = 0.5 - 0.5 * Math.cos(TAU * seconds / C.LOOP_SECONDS);
      const eased = u * u * (3 - 2 * u);
      return C.SHAFT_BOTTOM + 0.55 + (C.SPHERE_CENTRE - 1.35 - C.SHAFT_BOTTOM - 0.55) * eased;
    }

    pose(seconds) {
      const y = Capsule.height(seconds);
      for (let i = 0; i < this.count; i++) {
        this.pos[i * 3] = this.local[i * 3];
        this.pos[i * 3 + 1] = this.local[i * 3 + 1] + y;
        this.pos[i * 3 + 2] = this.local[i * 3 + 2];
        this.nrm[i * 3] = this.localN[i * 3];
        this.nrm[i * 3 + 1] = this.localN[i * 3 + 1];
        this.nrm[i * 3 + 2] = this.localN[i * 3 + 2];
      }
      return { pos: this.pos, nrm: this.nrm };
    }
  }

  class Intro {
    constructor(size, arrive, weight, trail, dots) {
      const rng = new U.RNG(5);
      this.size = size;
      const n = arrive.length;
      this.arrive = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const jitter = rng.uniform(-0.03, 0.03);
        this.arrive[i] = C.INTRO_FLIGHT + clamp(arrive[i] + jitter, 0, 1) * (0.98 - C.INTRO_FLIGHT);
      }
      const want = Math.floor(dots * Math.min(1.0, 1.2 * size[0] / C.WIDTH));
      const key = new Float64Array(n);
      for (let i = 0; i < n; i++) key[i] = rng.random() / weight[i];
      const sorted = Array.from({ length: n }, (_, i) => i).sort((a, b) => key[a] - key[b]);
      this.pick = Int32Array.from(sorted.slice(0, Math.min(want, n)));

      const m = this.pick.length;
      const steps = trail.length / 2;
      const moments = new Float64Array(steps);
      for (let i = 0; i < steps; i++) moments[i] = steps === 1 ? 0 : i / (steps - 1);
      const tx = new Float64Array(steps), ty = new Float64Array(steps);
      for (let i = 0; i < steps; i++) { tx[i] = trail[i * 2]; ty[i] = trail[i * 2 + 1]; }
      this.start = new Float32Array(m * 2);
      this.drift = new Float32Array(m * 2);
      for (let i = 0; i < m; i++) {
        const launch = this.arrive[this.pick[i]] - C.INTRO_FLIGHT;
        this.start[i * 2] = interp(launch, moments, tx) + rng.normal() * 0.022 * size[0];
        this.start[i * 2 + 1] = interp(launch, moments, ty) + rng.normal() * 0.022 * size[0];
      }
      for (let i = 0; i < m; i++) this.drift[i * 2] = rng.normal() * 0.10 * size[0];
      for (let i = 0; i < m; i++) this.drift[i * 2 + 1] = rng.uniform(0.02, 0.16) * size[0];
    }

    ageOf(t, id) { return (t - this.arrive[id]) * C.INTRO_SECONDS; }

    flying(t) {
      const out = [];
      for (let i = 0; i < this.pick.length; i++) {
        const p = 1.0 + (t - this.arrive[this.pick[i]]) / C.INTRO_FLIGHT;
        if (p > 0 && p < 1) out.push([i, p]);
      }
      out.sort((a, b) => this.pick[a[0]] - this.pick[b[0]]);
      return out;
    }

    draw(image, W, H, flying, targets, tints) {
      const dot = Math.max(1, Math.round(C.INTRO_DOT_SIZE * this.size[0] / C.WIDTH));
      const data = image.data;
      for (let i = 0; i < flying.length; i++) {
        const slot = flying[i][0], p = flying[i][1];
        const ease = smoothstep(0.0, 1.0, p);
        const dx = this.start[slot * 2] * (1 - ease) + targets[i * 2] * ease
          + this.drift[slot * 2] * Math.sin(Math.PI * p);
        const dy = this.start[slot * 2 + 1] * (1 - ease) + targets[i * 2 + 1] * ease
          + this.drift[slot * 2 + 1] * Math.sin(Math.PI * p);
        const x = Math.round(dx), y = Math.round(dy);
        if (x < 0 || y < 0 || x >= W - dot || y >= H - dot) continue;
        const k = 0.85 * Math.pow(1.0 - p, 1.5);
        const r = clamp(tints[i * 3] + (C.DUST_COLOR[0] - tints[i * 3]) * k, 0, 255);
        const g = clamp(tints[i * 3 + 1] + (C.DUST_COLOR[1] - tints[i * 3 + 1]) * k, 0, 255);
        const b = clamp(tints[i * 3 + 2] + (C.DUST_COLOR[2] - tints[i * 3 + 2]) * k, 0, 255);
        for (let ox = 0; ox < dot; ox++) {
          for (let oy = 0; oy < dot; oy++) {
            const o = ((y + oy) * W + (x + ox)) * 4;
            data[o] = r; data[o + 1] = g; data[o + 2] = b; data[o + 3] = 255;
          }
        }
      }
    }
  }

  /* The flag of Kazakhstan, flown from the mast: sky field, a 32-rayed sun over the
     steppe eagle, and the ornament band along the hoist. */
  class Flag {
    constructor(spacing) {
      const W = C.FLAG_WIDTH, H = C.FLAG_HEIGHT;
      this.W = W; this.H = H;
      this.cols = Math.max(16, Math.floor(W / spacing));
      this.rows = Math.max(10, Math.floor(H / spacing));
      const n = this.cols * this.rows;
      this.count = n;
      this.u = new Float32Array(n);
      this.v = new Float32Array(n);
      this.color = new Float32Array(n * 3);
      this.material = new Int8Array(n).fill(M.FLAG);
      for (let i = 0; i < this.rows; i++) {
        const v = this.rows === 1 ? 0 : i / (this.rows - 1);
        for (let j = 0; j < this.cols; j++) {
          const u = this.cols === 1 ? 0 : j / (this.cols - 1);
          const idx = i * this.cols + j;
          this.u[idx] = u; this.v[idx] = v;
          const c = Flag.colourAt(u * W, v * H, W, H);
          this.color[idx * 3] = c[0]; this.color[idx * 3 + 1] = c[1]; this.color[idx * 3 + 2] = c[2];
        }
      }
      const base = C.SPHERE_CENTRE + C.SPHERE_RADIUS * 0.92;
      this.top = base + C.MAST_LENGTH - 0.10;
      this.pos = new Float32Array(n * 3);
      this.nrm = new Float32Array(n * 3);
    }

    static colourAt(su, sv, W, H) {
      const f = x => x - Math.floor(x);
      /* hoist ornament band */
      if (su < 0.070 * W) {
        const a = Math.floor(sv / (0.088 * H));
        const b = Math.floor(su / (0.026 * W));
        const on = ((a + b) % 2) === 0 && (a % 3) !== 2;
        return on ? C.FLAG_GOLD : C.FLAG_SHADE;
      }
      const cx = 0.545 * W, cy = 0.590 * H;
      const dx = su - cx, dy = sv - cy;
      const r = Math.hypot(dx, dy);
      if (r < 0.235 * H) return C.FLAG_GOLD;
      const spoke = Math.abs(f(Math.atan2(dy, dx) * 32 / TAU + 0.5) - 0.5) * 2;
      if (r < 0.235 * H + 0.200 * H * Math.max(0, 1 - spoke * 1.9)) return C.FLAG_GOLD;
      /* eagle: a shallow arc of wing, thinning to the tips, with a body at the centre */
      const ex = (su - cx) / (0.40 * W);
      const ey = (sv - 0.235 * H) / (0.175 * H);
      if (Math.abs(ex) <= 1.0) {
        const spine = 0.66 * ex * ex - 0.20;
        const thick = 0.46 * (1 - Math.pow(Math.abs(ex), 1.7)) + 0.04;
        if (Math.abs(ey - spine) < thick) return C.FLAG_GOLD;
      }
      if (Math.abs(ex) < 0.15 && sv > 0.065 * H && sv < 0.330 * H) return C.FLAG_GOLD;
      return C.FLAG_FIELD;
    }

    pose(seconds) {
      const W = this.W, H = this.H, n = this.count;
      const y0 = this.top - H;
      const beat = 11.0 * seconds;
      for (let i = 0; i < n; i++) {
        const u = this.u[i], v = this.v[i];
        const amp = 0.16 * Math.pow(u, 1.30);
        const ripple = Math.sin(6.4 * u - beat + 2.2 * v);
        this.pos[i * 3] = u * W * (1 - 0.055 * u * u);
        this.pos[i * 3 + 1] = y0 + v * H + 0.05 * u * Math.sin(5.0 * u - beat + 1.1) - 0.07 * u * u;
        this.pos[i * 3 + 2] = amp * ripple;
      }
      const nrm = U.sheetNormals(this.pos, this.rows, this.cols);
      this.nrm.set(nrm);
      return { pos: this.pos, nrm: this.nrm };
    }
  }

  L.Flag = Flag;
  L.Birds = Birds;
  L.Capsule = Capsule;
  L.Intro = Intro;
})(window.LB);

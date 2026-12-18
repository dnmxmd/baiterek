/* The scene: the monument is static, so only the birds, the lift and the glow move. */
(function (L) {
  'use strict';
  const C = L.config, M = L.M, TAU = L.TAU;
  const U = L.util;
  const { smoothstep, clamp, matmul, transpose, vecMat, Points } = U;

  /*              empty steel gold  glass stone plaza lift  bird  spark */
  const SHINE   = [0,   0.22, 0.46, 0.52, 0.06, 0.04, 0.30, 0.16, 0.20, 0.10];
  const AMBIENT = [0,   0.46, 0.40, 0.44, 0.34, 0.30, 0.82, 0.52, 0.62, 0.58];
  /* how much each material lights itself once the egg warms up */
  const EMISSIVE = [0,  0.00, 0.34, 0.62, 0.00, 0.03, 0.90, 0.00, 0.00, 0.12];

  class Scene {
    constructor(width, height, cellW, cellH, onProgress) {
      const say = onProgress || (() => {});
      this.cellW = cellW; this.cellH = cellH;
      this.cols = Math.ceil(width / cellW);
      this.rows = Math.ceil(height / cellH);
      this.width = width; this.height = height;
      this.cx = width / 2; this.cy = height / 2;
      this.focal = width * C.CAMERA_DISTANCE / C.VIEW_WIDTH;
      const coarse = 0.80 * cellW / this.focal * C.CAMERA_DISTANCE;
      const spacing = coarse / C.CLOSEUP_ZOOM;

      const rng = new U.RNG(C.SEED);
      const points = new Points();
      say('plaza');
      L.build.buildPlaza(points, coarse * 1.6, rng);
      say('stylobate');
      L.build.buildBase(points, spacing * 1.25);
      say('lattice');
      L.build.buildShaft(points, spacing * 1.6);
      say('crown');
      L.build.buildCrown(points, spacing * 1.4);
      say('the egg');
      L.build.buildSphere(points, spacing);
      L.build.buildSpire(points, spacing);
      const fixed = points.build();
      this.pos = fixed.pos;
      this.nrm = fixed.nrm;
      this.fixed = fixed.n;

      say('samruk');
      this.birds = C.BIRDS ? new L.Birds(coarse / 2.0) : null;
      this.flights = this.birds ? L.Birds.flights(Math.max(1, C.BIRD_COUNT || 1)) : [];
      this.capsule = C.CAPSULE ? new L.Capsule(spacing * 1.2) : null;
      this.flag = C.FLAG ? new L.Flag(spacing * 1.15) : null;

      this.birdTotal = this.birds ? this.birds.count * this.flights.length : 0;
      this.capsuleStart = this.fixed + this.birdTotal;
      this.capsuleCount = this.capsule ? this.capsule.count : 0;
      this.flagStart = this.capsuleStart + this.capsuleCount;
      this.flagCount = this.flag ? this.flag.count : 0;
      const moving = this.birdTotal + this.capsuleCount + this.flagCount;
      const n = this.fixed + moving;
      this.n = n;
      this.moving = moving;

      const color = new Float32Array(n * 3);
      const material = new Int8Array(n);
      color.set(fixed.color, 0);
      material.set(fixed.material, 0);
      if (this.birds) {
        const base = this.birds.color, bn = this.birds.count;
        this.flights.forEach((f, fi) => {
          const at = this.fixed + fi * bn;
          for (let i = 0; i < bn; i++) {
            for (let k = 0; k < 3; k++) {
              color[(at + i) * 3 + k] = clamp(base[i * 3 + k] * f.tint[k], 0, 255);
            }
          }
          material.fill(M.BIRD, at, at + bn);
        });
      }
      if (this.capsule) {
        color.set(this.capsule.color, this.capsuleStart * 3);
        material.set(this.capsule.material, this.capsuleStart);
      }
      if (this.flag) {
        color.set(this.flag.color, this.flagStart * 3);
        material.set(this.flag.material, this.flagStart);
      }
      this.color = color;
      this.material = material;

      const chunks = fixed.chunks;
      const nc = this.nChunks = chunks.length;
      this.chunkStart = new Int32Array(nc);
      this.chunkCount = new Int32Array(nc);
      this.chunkCenter = new Float32Array(nc * 3);
      this.chunkAxis = new Float32Array(nc * 3);
      this.chunkRadius = new Float32Array(nc);
      this.chunkHidden = new Float32Array(nc);
      this.chunkGround = new Uint8Array(nc);
      chunks.forEach((c, i) => {
        this.chunkStart[i] = c.start; this.chunkCount[i] = c.count;
        this.chunkRadius[i] = c.radius; this.chunkHidden[i] = c.hidden;
        for (let k = 0; k < 3; k++) {
          this.chunkCenter[i * 3 + k] = c.center[k];
          this.chunkAxis[i * 3 + k] = c.axis[k];
        }
        this.chunkGround[i] = this.material[c.start] === M.PLAZA ? 1 : 0;
      });

      this.detail = 1.0;
      this.hero = [0, C.SPHERE_CENTRE, 0];

      say('dust');
      const plan = this._introPlan();
      this.intro = new L.Intro([width, height], plan.arrive, plan.weight, this._trail(), C.INTRO_DOTS);

      this.idBuf = new Int32Array(n);
      this.posBuf = new Float32Array(n * 3);
      this.cellBuf = new Int32Array(n);
      this.depthBuf = new Float32Array(n);
      const total = this.rows * this.cols;
      this.near = new Float32Array(total);
      this.sumR = new Float64Array(total);
      this.sumG = new Float64Array(total);
      this.sumB = new Float64Array(total);
      this.hits = new Int32Array(total);
      this.sparkle = new Float32Array(total);
      this.cellMat = new Int32Array(total);
      this.outColor = new Float32Array(total * 3);
      this.gridNear = new Float32Array(total);
      this.movePos = new Float32Array(Math.max(1, moving) * 3);
      this.moveNrm = new Float32Array(Math.max(1, moving) * 3);
      this.dotTarget = new Float32Array(this.intro.pick.length * 2);
      this.dotTint = new Float32Array(this.intro.pick.length * 3);
    }

    _trail() {
      const tilt = C.CAMERA_TILT * Math.PI / 180;
      const steps = 240;
      const out = new Float32Array(steps * 2);
      const flight = this.flights[0] || (L.Birds ? L.Birds.BASE : null);
      for (let i = 0; i < steps; i++) {
        const t = i / (steps - 1);
        const p = L.Birds.path((t - 1.0) * C.INTRO_SECONDS, flight);
        const zoom = this.focal / (C.CAMERA_DISTANCE - p[1] * Math.sin(tilt) - p[2] * Math.cos(tilt));
        const lifted = p[1] * Math.cos(tilt) - p[2] * Math.sin(tilt) - C.CENTER_HEIGHT;
        out[i * 2] = this.cx + zoom * p[0];
        out[i * 2 + 1] = this.cy - zoom * lifted;
      }
      return out;
    }

    /* the tower assembles from the plaza upwards, the egg last */
    _introPlan() {
      const n = this.fixed;
      const arrive = new Float32Array(n), weight = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const climb = clamp(this.pos[i * 3 + 1] / C.TOWER_TOP, 0, 1);
        const m = this.material[i];
        const isEgg = m === M.GOLD || m === M.GLASS;
        const isGround = m === M.PLAZA || m === M.STONE;
        arrive[i] = isGround ? 0.30 * climb : 0.08 + 0.86 * climb;
        weight[i] = isEgg ? 2.4 : (isGround ? 0.7 : 1.0);
      }
      return { arrive, weight };
    }

    /* 0 at night, 1 once the egg is fully lit; breathes a little afterwards */
    glow(phase, t) {
      const risen = smoothstep(0, 1, (t - C.GLOW_START) / (C.GLOW_END - C.GLOW_START));
      return risen * (1.0 - C.GLOW_PULSE * (0.5 + 0.5 * Math.sin(1.7 * phase)));
    }

    adapt(elapsed) {
      const change = elapsed > 0.85 / C.FPS ? 0.90 : 1.02;
      this.detail = Math.min(1.0, Math.max(C.PREVIEW_DETAIL, this.detail * change));
    }

    closeness(phase, t) {
      if (t < 1) return 0.0;
      const [begin, full, leave, end] = C.CLOSEUP_TIMES;
      const u = phase / TAU;
      return smoothstep(begin, full, u) * smoothstep(end, leave, u);
    }

    render(phase, t) {
      const seconds = t < 1 ? (t - 1.0) * C.INTRO_SECONDS : phase * C.LOOP_SECONDS / TAU;
      const yaw = phase + C.CLOSEUP_SLOWDOWN * Math.sin(phase) + C.START_ANGLE * Math.PI / 180;
      const tilt = C.CAMERA_TILT * Math.PI / 180;
      const cyw = Math.cos(yaw), syw = Math.sin(yaw), cxt = Math.cos(tilt), sxt = Math.sin(tilt);
      const view = [[1, 0, 0], [0, cxt, -sxt], [0, sxt, cxt]];
      const turn = transpose(matmul(view, [[cyw, 0, syw], [0, 1, 0], [-syw, 0, cyw]]));
      const viewT = transpose(view);
      const close = this.closeness(phase, t);
      const zoom = Math.pow(C.CLOSEUP_ZOOM, close);
      const shift = (1.0 - 1.0 / zoom) / (1.0 - 1.0 / C.CLOSEUP_ZOOM);
      const hero = vecMat(this.hero, turn);
      const panX = hero[0] * shift;
      const panY = C.CENTER_HEIGHT * (1.0 - shift) + hero[1] * shift;
      const glow = this.glow(phase, t);

      const forming = t < 1;

      /* movers */
      let at = 0;
      if (this.birds) {
        const bn = this.birds.count;
        for (let fi = 0; fi < this.flights.length; fi++) {
          const pose = this.birds.pose(seconds, this.flights[fi]);
          for (let i = 0; i < bn; i++) {
            const o = (at + i) * 3;
            for (let k = 0; k < 3; k++) {
              this.movePos[o + k] = pose.pos[i * 3] * viewT[0][k] + pose.pos[i * 3 + 1] * viewT[1][k] + pose.pos[i * 3 + 2] * viewT[2][k];
              this.moveNrm[o + k] = pose.nrm[i * 3] * viewT[0][k] + pose.nrm[i * 3 + 1] * viewT[1][k] + pose.nrm[i * 3 + 2] * viewT[2][k];
            }
          }
          at += bn;
        }
      }
      /* the lift and the flag only make sense once the tower they sit on has arrived */
      const liftHere = !forming || t > 0.86;
      const spin = (mover, offset) => {
        const pose = mover.pose(seconds);
        for (let i = 0; i < mover.count; i++) {
          const o = (offset + i) * 3;
          for (let k = 0; k < 3; k++) {
            this.movePos[o + k] = pose.pos[i * 3] * turn[0][k] + pose.pos[i * 3 + 1] * turn[1][k] + pose.pos[i * 3 + 2] * turn[2][k];
            this.moveNrm[o + k] = pose.nrm[i * 3] * turn[0][k] + pose.nrm[i * 3 + 1] * turn[1][k] + pose.nrm[i * 3 + 2] * turn[2][k];
          }
        }
      };
      if (liftHere) {
        if (this.capsule) spin(this.capsule, at);
        if (this.flag) spin(this.flag, at + this.capsuleCount);
      }

      const ranges = this._select(turn, zoom, panX, panY);

      const idBuf = this.idBuf, posBuf = this.posBuf, cellBuf = this.cellBuf, depthBuf = this.depthBuf;
      const total = this.rows * this.cols;
      const near = this.near;
      near.fill(Infinity);
      let m = 0;
      const cols = this.cols, rows = this.rows, cellW = this.cellW, cellH = this.cellH;
      const cxS = this.cx, cyS = this.cy, focal = this.focal, dist = C.CAMERA_DISTANCE;

      const pushPoint = (id, wx, wy, wz) => {
        const depth = dist - wz;
        if (depth < 0.4) return;
        const scale = focal * zoom / depth;
        const sx = cxS + scale * (wx - panX);
        const sy = cyS - scale * (wy - panY);
        const col = Math.floor(sx / cellW), row = Math.floor(sy / cellH);
        if (col < 0 || col >= cols || row < 0 || row >= rows) return;
        const cell = row * cols + col;
        idBuf[m] = id;
        posBuf[m * 3] = wx; posBuf[m * 3 + 1] = wy; posBuf[m * 3 + 2] = wz;
        cellBuf[m] = cell; depthBuf[m] = depth;
        if (depth < near[cell]) near[cell] = depth;
        m++;
      };

      for (let ri = 0; ri < ranges.length; ri += 2) {
        for (let id = ranges[ri]; id < ranges[ri + 1]; id++) {
          if (forming && this.intro.ageOf(t, id) < 0) continue;
          const px = this.pos[id * 3], py = this.pos[id * 3 + 1], pz = this.pos[id * 3 + 2];
          pushPoint(id,
            px * turn[0][0] + py * turn[1][0] + pz * turn[2][0],
            px * turn[0][1] + py * turn[1][1] + pz * turn[2][1],
            px * turn[0][2] + py * turn[1][2] + pz * turn[2][2]);
        }
      }
      const movers = liftHere ? this.moving : this.birdTotal;
      for (let i = 0; i < movers; i++) {
        pushPoint(this.fixed + i, this.movePos[i * 3], this.movePos[i * 3 + 1], this.movePos[i * 3 + 2]);
      }

      const bias = 0.040 / Math.sqrt(zoom);
      this.sumR.fill(0); this.sumG.fill(0); this.sumB.fill(0);
      this.hits.fill(0); this.sparkle.fill(0); this.cellMat.fill(0);
      const sumR = this.sumR, sumG = this.sumG, sumB = this.sumB, hits = this.hits;
      const sparkle = this.sparkle, cellMat = this.cellMat;
      const KEY = C.KEY_LIGHT, RIM = C.RIM_LIGHT;

      for (let i = 0; i < m; i++) {
        const cell = cellBuf[i], d = depthBuf[i];
        if (!(d <= near[cell] + bias)) continue;
        const id = idBuf[i];
        const px = posBuf[i * 3], py = posBuf[i * 3 + 1], pz = posBuf[i * 3 + 2];

        let nx, ny, nz;
        if (id < this.fixed) {
          const a = this.nrm[id * 3], b = this.nrm[id * 3 + 1], c = this.nrm[id * 3 + 2];
          nx = a * turn[0][0] + b * turn[1][0] + c * turn[2][0];
          ny = a * turn[0][1] + b * turn[1][1] + c * turn[2][1];
          nz = a * turn[0][2] + b * turn[1][2] + c * turn[2][2];
        } else {
          const j = id - this.fixed;
          nx = this.moveNrm[j * 3]; ny = this.moveNrm[j * 3 + 1]; nz = this.moveNrm[j * 3 + 2];
        }

        let vx = -px, vy = C.CENTER_HEIGHT - py, vz = dist - pz;
        const vn = Math.max(Math.hypot(vx, vy, vz), 1e-9);
        vx /= vn; vy /= vn; vz /= vn;
        const facing = nx * vx + ny * vy + nz * vz;
        if (facing < 0) { nx = -nx; ny = -ny; nz = -nz; }
        const keyDot = nx * KEY[0] + ny * KEY[1] + nz * KEY[2];
        const diffuse = Math.max((keyDot + 0.35) / 1.35, 0.0);
        const rim = Math.max(nx * RIM[0] + ny * RIM[1] + nz * RIM[2], 0.0) * Math.pow(1.0 - Math.abs(facing), 2);
        let hx = KEY[0] + vx, hy = KEY[1] + vy, hz = KEY[2] + vz;
        const hn = Math.max(Math.hypot(hx, hy, hz), 1e-9);
        const mirror = Math.max((nx * hx + ny * hy + nz * hz) / hn, 0.0);
        const mat = this.material[id];
        const ambient = AMBIENT[mat];
        const light = ambient + (1.10 - ambient) * diffuse + 0.30 * rim;
        let r = this.color[id * 3] * light;
        let g = this.color[id * 3 + 1] * light;
        let b = this.color[id * 3 + 2] * light;
        const emit = EMISSIVE[mat] * glow;
        if (emit > 0) {
          r += this.color[id * 3] * emit;
          g += this.color[id * 3 + 1] * emit * 0.92;
          b += this.color[id * 3 + 2] * emit * 0.72;
        }
        const spec = 255.0 * SHINE[mat] * Math.pow(mirror, 24) * (0.45 + 0.55 * glow);
        r += spec; g += spec; b += spec;

        if (forming) {
          const fresh = Math.exp(-this.intro.ageOf(t, id) / C.INTRO_GLOW) * 0.7;
          if (fresh > 0.002) {
            r += (248 - r) * fresh; g += (250 - g) * fresh; b += (255 - b) * fresh;
          }
        }

        sumR[cell] += r; sumG[cell] += g; sumB[cell] += b;
        hits[cell]++;
        if (mat === M.GLASS || mat === M.LIFT) {
          const glint = smoothstep(0.90, 0.985, mirror) * (0.35 + 0.65 * glow);
          if (glint > 0.2 && glint > sparkle[cell]) sparkle[cell] = glint;
        }
        if (d === near[cell]) cellMat[cell] = mat;
      }

      const out = this.outColor, gridNear = this.gridNear;
      for (let i = 0; i < total; i++) gridNear[i] = isFinite(near[i]) ? near[i] : 99.0;
      const contact = this._contact(gridNear);
      for (let i = 0; i < total; i++) {
        const k = (hits[i] > 0 ? 1 / hits[i] : 1) * contact[i] * C.BRIGHTNESS;
        let r = sumR[i] * k, g = sumG[i] * k, b = sumB[i] * k;
        const sp = Math.min(sparkle[i], 1.0);
        if (sp > 0) { r += (255 - r) * sp; g += (255 - g) * sp; b += (255 - b) * sp; }
        out[i * 3] = r; out[i * 3 + 1] = g; out[i * 3 + 2] = b;
        if (sparkle[i] > 0.45) cellMat[i] = M.SPARK;
      }
      this._closeGaps(gridNear, out, cellMat);
      for (let row = 0; row < rows; row++) {
        const fade = 1.0 - 0.92 * close * smoothstep(0.80, 0.96, (row + 0.5) / rows);
        if (fade === 1) continue;
        for (let col = 0; col < cols; col++) {
          const o = (row * cols + col) * 3;
          out[o] *= fade; out[o + 1] *= fade; out[o + 2] *= fade;
        }
      }
      for (let i = 0; i < total * 3; i++) out[i] = clamp(out[i], 0, 255);

      let dots = null;
      if (forming) {
        const flying = this.intro.flying(t);
        const targets = this.dotTarget, tints = this.dotTint;
        for (let i = 0; i < flying.length; i++) {
          const id = this.intro.pick[flying[i][0]];
          const px = this.pos[id * 3], py = this.pos[id * 3 + 1], pz = this.pos[id * 3 + 2];
          const wx = px * turn[0][0] + py * turn[1][0] + pz * turn[2][0];
          const wy = px * turn[0][1] + py * turn[1][1] + pz * turn[2][1];
          const wz = px * turn[0][2] + py * turn[1][2] + pz * turn[2][2];
          const scale = focal * zoom / Math.max(dist - wz, 0.4);
          targets[i * 2] = cxS + scale * (wx - panX);
          targets[i * 2 + 1] = cyS - scale * (wy - panY);
          const cr = this.color[id * 3], cg = this.color[id * 3 + 1], cb = this.color[id * 3 + 2];
          const boost = Math.max(1.0, 185.0 / Math.max(cr, cg, cb, 1.0));
          tints[i * 3] = cr * boost; tints[i * 3 + 1] = cg * boost; tints[i * 3 + 2] = cb * boost;
        }
        dots = { flying, targets, tints };
      }

      return { color: out, material: cellMat, angle: yaw * 180 / Math.PI, bloom: glow, dots, drawn: m };
    }

    _select(turn, zoom, panX, panY) {
      const ranges = [];
      for (let i = 0; i < this.nChunks; i++) {
        const cx0 = this.chunkCenter[i * 3], cy0 = this.chunkCenter[i * 3 + 1], cz0 = this.chunkCenter[i * 3 + 2];
        const wx = cx0 * turn[0][0] + cy0 * turn[1][0] + cz0 * turn[2][0];
        const wy = cx0 * turn[0][1] + cy0 * turn[1][1] + cz0 * turn[2][1];
        const wz = cx0 * turn[0][2] + cy0 * turn[1][2] + cz0 * turn[2][2];
        const scale = this.focal * zoom / Math.max(C.CAMERA_DISTANCE - wz, 0.4);
        const reach = this.chunkRadius[i] * scale * 1.15;
        if (!(Math.abs(scale * (wx - panX)) < this.cx + reach)) continue;
        if (!(Math.abs(scale * (wy - panY)) < this.cy + reach)) continue;
        const ax = this.chunkAxis[i * 3], ay = this.chunkAxis[i * 3 + 1], az = this.chunkAxis[i * 3 + 2];
        const az2 = ax * turn[0][2] + ay * turn[1][2] + az * turn[2][2];
        if (!(az2 > this.chunkHidden[i])) continue;
        const grain = this.chunkGround[i] ? 2.6 : 1.0;
        const share = Math.min(1.0, 0.85 * this.detail * grain * Math.pow(zoom / C.CLOSEUP_ZOOM, 2));
        ranges.push(this.chunkStart[i], this.chunkStart[i] + Math.ceil(this.chunkCount[i] * share));
      }
      return ranges;
    }

    _contact(near) {
      const rows = this.rows, cols = this.cols;
      const out = new Float32Array(rows * cols);
      for (let i = 0; i < rows; i++) {
        for (let j = 0; j < cols; j++) {
          const here = near[i * cols + j];
          let closest = 99.0;
          if (i > 0) closest = Math.min(closest, near[(i - 1) * cols + j]);
          if (i < rows - 1) closest = Math.min(closest, near[(i + 1) * cols + j]);
          if (j > 0) closest = Math.min(closest, near[i * cols + j - 1]);
          if (j < cols - 1) closest = Math.min(closest, near[i * cols + j + 1]);
          out[i * cols + j] = 1.0 - C.OUTLINE * smoothstep(0.10, 0.50, here - closest);
        }
      }
      return out;
    }

    _closeGaps(near, color, material) {
      const rows = this.rows, cols = this.cols;
      for (let pass = 0; pass < 2; pass++) {
        for (const axis of [1, 0]) {
          const dr = axis ? 0 : 1, dc = axis ? 1 : 0;
          const gaps = [];
          for (let i = 0; i < rows; i++) {
            for (let j = 0; j < cols; j++) {
              const bi = (i - dr + rows) % rows, bj = (j - dc + cols) % cols;
              const ai = (i + dr) % rows, aj = (j + dc) % cols;
              const before = near[bi * cols + bj], after = near[ai * cols + aj];
              const hi = Math.max(before, after);
              if (!(near[i * cols + j] > hi + 0.09)) continue;
              if (!(Math.abs(before - after) < 0.16)) continue;
              if (!(hi < 99.0)) continue;
              gaps.push(i * cols + j, bi * cols + bj, ai * cols + aj, hi);
            }
          }
          for (let g = 0; g < gaps.length; g += 4) {
            const here = gaps[g], b = gaps[g + 1], a = gaps[g + 2];
            color[here * 3] = 0.5 * (color[b * 3] + color[a * 3]);
            color[here * 3 + 1] = 0.5 * (color[b * 3 + 1] + color[a * 3 + 1]);
            color[here * 3 + 2] = 0.5 * (color[b * 3 + 2] + color[a * 3 + 2]);
            material[here] = material[b];
          }
          for (let g = 0; g < gaps.length; g += 4) near[gaps[g]] = gaps[g + 3];
        }
      }
    }
  }

  L.Scene = Scene;
})(window.LB);

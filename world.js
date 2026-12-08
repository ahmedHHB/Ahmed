/* =============================================================================
   العالم: مبنى ضخم من 12 غرفة (كل غرفة بنفس روح غرفة غرانيت: أنابيب، براميل، صناديق،
   إضاءة ملوّنة) تربطها ممرات طويلة. الإضاءة مخبوزة في ألوان الرؤوس (سريعة على الجوال).
   الخامات هي نفسها خامات اللعبة الأصلية (textures.js).
   ============================================================================= */
(function () {
  "use strict";
  const T = THREE, TEX = window.TEXDATA;
  const RW = 2000, RD = 1000, RH = 700, CW = 320, CH = 460, CLX = 2600, CLZ = 2000, COLS = 4, ROWS = 3, WT = 90;
  const UP = [0, 1, 0];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  function loadImg(src) { return new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = src; }); }

  async function buildWorld(scene) {
    /* ---------- الخامات ---------- */
    const texInfo = {};
    for (const k of ["wall", "floor", "ceil", "crate", "drum2", "pipe2"]) {
      const img = await loadImg(TEX[k]);
      const t = new T.Texture(img); t.wrapS = t.wrapT = T.RepeatWrapping; t.encoding = T.sRGBEncoding; t.anisotropy = 4; t.needsUpdate = true;
      texInfo[k] = { tex: t, w: img.width, h: img.height };
    }
    { const c = document.createElement("canvas"); c.width = c.height = 8; const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, 8, 8);
      const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; texInfo.white = { tex: t, w: 8, h: 8 }; }

    const colliders = [], rooms = [], corridors = [], coreSpots = [];
    const batches = {};
    let Z = null;                                    // المنطقة الحالية (للإضاءة المخبوزة)

    /* ---------- الإضاءة المخبوزة ---------- */
    function light(x, y, z, n) {
      let r = Z.amb[0], g = Z.amb[1], b = Z.amb[2];
      for (const L of Z.lights) {
        const dx = L.x - x, dy = L.y - y, dz = L.z - z, d = Math.hypot(dx, dy, dz);
        if (d >= L.r) continue;
        let a = 1 - d / L.r; a = a * a * L.i;
        const ndl = (dx * n[0] + dy * n[1] + dz * n[2]) / (d || 1);
        a *= 0.3 + 0.7 * Math.max(0, ndl);
        r += L.c[0] * a; g += L.c[1] * a; b += L.c[2] * a;
      }
      return [r, g, b];
    }
    function batch(key, alpha) {
      const k = key + (alpha ? "_a" : "");
      return batches[k] || (batches[k] = { key, alpha, pos: [], nor: [], uv: [], col: [], idx: [] });
    }
    /* مستوى مُقسَّم: p0 زاوية، ux/vx اتجاهان وحدويان (ux×vx = الاتجاه الأمامي) */
    function plane(key, p0, ux, vx, w, h, o) {
      o = o || {};
      const info = texInfo[key], B = batch(key, o.alpha), cell = o.cell || 125;
      const nu = Math.max(1, Math.ceil(w / cell)), nv = Math.max(1, Math.ceil(h / cell)), n = norm(cross(ux, vx)), base = B.pos.length / 3;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const a = (w * i) / nu, b = (h * j) / nv;
        const x = p0[0] + ux[0] * a + vx[0] * b, y = p0[1] + ux[1] * a + vx[1] * b, z = p0[2] + ux[2] * a + vx[2] * b;
        let u, v;
        if (o.local) { u = (a + (o.uo || 0)) / info.w; v = (b + (o.vo || 0)) / info.h; }
        else if (Math.abs(n[1]) > 0.5) { u = x / info.w; v = z / info.h; }
        else if (Math.abs(n[0]) > 0.5) { u = z / info.w; v = y / info.h; }
        else { u = x / info.w; v = y / info.h; }
        let c = o.emit || light(x, y, z, n); if (o.tint) c = [c[0] * o.tint[0], c[1] * o.tint[1], c[2] * o.tint[2]];
        B.pos.push(x, y, z); B.nor.push(n[0], n[1], n[2]); B.uv.push(u, v); B.col.push(c[0], c[1], c[2]);
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; B.idx.push(a, b, d, a, d, c);
      }
    }
    /* جدار رأسي عند محور ثابت؛ ns=+1/-1 اتجاه الوجه المرئي (للداخل) */
    function wallRect(axis, fixed, a0, a1, y0, y1, ns, key) {
      if (a1 - a0 < 1 || y1 - y0 < 1) return;
      key = key || "wall";
      if (axis === "x") {
        if (ns > 0) plane(key, [fixed, y0, a1], [0, 0, -1], UP, a1 - a0, y1 - y0);
        else plane(key, [fixed, y0, a0], [0, 0, 1], UP, a1 - a0, y1 - y0);
      } else {
        if (ns > 0) plane(key, [a0, y0, fixed], [1, 0, 0], UP, a1 - a0, y1 - y0);
        else plane(key, [a1, y0, fixed], [-1, 0, 0], UP, a1 - a0, y1 - y0);
      }
    }
    const floorQ = (x0, x1, z0, z1, y, key) => plane(key || "floor", [x0, y, z1], [1, 0, 0], [0, 0, -1], x1 - x0, z1 - z0, { cell: 130 });
    const ceilQ = (x0, x1, z0, z1, y) => plane("ceil", [x0, y, z0], [1, 0, 0], [0, 0, 1], x1 - x0, z1 - z0, { cell: 130 });
    function addCol(x0, x1, z0, z1, top) { colliders.push({ x0, x1, z0, z1, top: top == null ? Infinity : top }); }

    /* جدار بفتحات أبواب + مصادمات خارجية (سماكة WT) */
    function wallWithDoors(axis, fixed, a0, a1, ns, doors, h, extS, extE) {
      doors = (doors || []).slice().sort((p, q) => p - q);
      let cur = a0, first = true;
      const solid = (s, e, ext0, ext1) => {
        if (e - s < 1) return;
        wallRect(axis, fixed, s, e, 0, h, ns);
        const lo = s - (ext0 ? WT : 0), hi = e + (ext1 ? WT : 0);
        const o0 = ns > 0 ? fixed - WT : fixed, o1 = ns > 0 ? fixed : fixed + WT;
        if (axis === "x") addCol(o0, o1, lo, hi); else addCol(lo, hi, o0, o1);
      };
      for (const dc of doors) {
        const s = dc - CW / 2, e = dc + CW / 2;
        solid(cur, s, first && extS, false); first = false;
        wallRect(axis, fixed, s, e, CH, h, ns);              // عتبة الباب
        cur = e;
      }
      solid(cur, a1, first && extS, extE);
    }

    /* ---------- أجسام ---------- */
    function boxRot(cx, y0, cz, w, h, d, rot, keySide, keyTop, o) {
      o = o || {};
      const cs = Math.cos(rot), sn = Math.sin(rot), ax = [cs, 0, -sn], az = [sn, 0, cs];
      const faces = [[ax, d, w / 2], [mul(ax, -1), d, w / 2], [az, w, d / 2], [mul(az, -1), w, d / 2]];
      for (const [n, width, hd] of faces) {
        const ux = cross(UP, n), p0 = add(add([cx, y0, cz], mul(n, hd)), mul(ux, -width / 2));
        plane(keySide, p0, ux, UP, width, h, { local: o.local, cell: o.cell || 200, tint: o.tint });
      }
      const p0 = add(add([cx, y0 + h, cz], mul(ax, -w / 2)), mul(az, d / 2));
      plane(keyTop || keySide, p0, ax, mul(az, -1), w, d, { local: o.local, cell: o.cell || 200, tint: o.tint });
    }
    function prismAxis(a, c, dia, len, n, key, o) {                // أسطوانة من n وجه؛ a محور وحدوي
      o = o || {};
      const e1 = Math.abs(a[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], t1 = norm(cross(a, e1)), t2 = cross(a, t1);
      const l = dia * Math.tan(Math.PI / n), info = texInfo[key];
      for (let g = 0; g < n; g++) {
        const ang = (g / n) * Math.PI * 2, nn = add(mul(t1, Math.cos(ang)), mul(t2, Math.sin(ang)));
        const ux = cross(a, nn), p0 = add(add(add(c, mul(nn, dia / 2)), mul(ux, -l / 2)), mul(a, -len / 2));
        plane(key, p0, ux, a, l + 1.2, len, { local: true, uo: -l * (n - g), vo: o.vo || 0, cell: 400 });
      }
    }
    function drum(x, z, y0) {
      y0 = y0 || 0;
      prismAxis([0, 1, 0], [x, y0 + 98, z], 100, 196, 12, "drum2", { vo: 102 });
      // غطاء البرميل: نفس خامة البرميل الأصلية (الجزء السفلي من الصورة بقناع شفافية)
      plane("drum2", [x - 51, y0 + 196.4, z + 51], [1, 0, 0], [0, 0, -1], 102, 102, { local: true, alpha: true, cell: 200 });
      addCol(x - 49, x + 49, z - 49, z + 49, y0 + 196);
    }
    function crate(x, z, y0, rot) {
      y0 = y0 || 0; rot = rot || 0;
      boxRot(x, y0, z, 150, 150, 150, rot, "crate", "crate", { local: true });
      const cs = Math.abs(Math.cos(rot)), sn = Math.abs(Math.sin(rot)), hx = cs * 75 + sn * 75;
      addCol(x - hx, x + hx, z - hx, z + hx, y0 + 150);
    }
    function lamp(x, y, z, sx, sz, col, down) {
      plane("white", [x - sx / 2, y, z - sz / 2], [1, 0, 0], [0, 0, 1], sx, sz, { emit: col, cell: 999 });
    }

    /* ---------- التخطيط ---------- */
    const PAL = [[1, .45, .2], [1, .62, .12], [.5, 1, .1], [.45, .68, 1], [1, .2, .22], [.72, .35, 1], [.2, .9, .9], [1, .3, .7]];
    const grid = [];
    for (let r = 0; r < ROWS; r++) { grid[r] = []; for (let c = 0; c < COLS; c++) {
      const x0 = c * (RW + CLX), z0 = r * (RD + CLZ), id = r * COLS + c;
      const R = { type: "room", id, c, r, x0, x1: x0 + RW, z0, z1: z0 + RD, xc: x0 + RW / 2, zc: z0 + RD / 2, h: RH, doors: { e: false, w: false, n: [], s: [] }, amb: [0.2, 0.2, 0.23], lights: [] };
      const A = PAL[id % 8], Bc = PAL[(id * 3 + 2) % 8];
      R.col = A;
      [[-0.3, A], [0, Bc], [0.3, A]].forEach(([f, col]) => R.lights.push({ x: R.xc + f * RW * 1.05, y: 600, z: R.zc, c: col, i: 1.7, r: 1500 }));
      grid[r][c] = R; rooms.push(R);
    } }
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS - 1; c++) {
      const A = grid[r][c], B = grid[r][c + 1];
      corridors.push({ type: "corr", dir: "h", a: A, b: B, x0: A.x1, x1: B.x0, z0: A.zc - CW / 2, z1: A.zc + CW / 2, h: CH });
      A.doors.e = true; B.doors.w = true;
    }
    [[0, 0], [2, 0], [1, 0], [3, 1], [1, 1], [2, 1]].forEach(([c, r]) => {
      const A = grid[r][c], B = grid[r + 1][c], xc = A.x0 + 600 + ((c + r) % 3) * 200;
      corridors.push({ type: "corr", dir: "v", a: A, b: B, x0: xc - CW / 2, x1: xc + CW / 2, z0: A.z1, z1: B.z0, h: CH });
      A.doors.s.push(xc); B.doors.n.push(xc);
    });
    corridors.forEach((C, i) => {
      C.id = i; C.amb = [0.17, 0.16, 0.16]; C.lights = [];
      const len = C.dir === "h" ? C.x1 - C.x0 : C.z1 - C.z0, nL = Math.max(2, Math.round(len / 520));
      for (let k = 0; k < nL; k++) {
        const t = (k + 0.5) / nL, near = t < 0.5 ? C.a : C.b;
        const col = k % 2 === 0 ? [1, 0.82, 0.55] : near.col;
        const px = C.dir === "h" ? C.x0 + len * t : (C.x0 + C.x1) / 2, pz = C.dir === "h" ? (C.z0 + C.z1) / 2 : C.z0 + len * t;
        C.lights.push({ x: px, y: CH - 15, z: pz, c: col, i: 1.5, r: 620 });
      }
    });

    /* ---------- بناء الغرف ---------- */

    /* ---------- المدرّج + البيت ---------- */
    function buildTerrace(R, side, keep) {
      const wx = side > 0 ? R.x1 : R.x0, sg = -side, zA = R.z0, zB = R.z0 + 330, DH = 75;
      const X = (d) => wx + sg * d, rngx = (d0, d1) => [Math.min(X(d0), X(d1)), Math.max(X(d0), X(d1))];
      const solid = (d0, d1, za, zb, y0, h, kS, kT, tint, top) => {
        const [xa, xb] = rngx(d0, d1);
        boxRot((xa + xb) / 2, y0, (za + zb) / 2, xb - xa, h, zb - za, 0, kS, kT, { cell: 130, tint });
        addCol(xa, xb, za, zb, top == null ? y0 + h : top);
      };
      const warm = [[1.9, 1.3, 0.9], [0.9, 1.3, 1.9], [1.5, 1.6, 0.9]][(R.id + 1) % 3];
      const roofT = [[2.0, 0.7, 0.5], [0.6, 0.9, 1.8], [0.8, 1.7, 0.7]][(R.id + 1) % 3];
      // السطح (المدرّج) والدرجات
      solid(0, 605, zA, zB, 0, DH, "wall", "floor", [0.85, 0.85, 0.9]);
      for (let k = 3; k >= 1; k--) solid(605 + 45 * (3 - k), 650 + 45 * (3 - k), zA, zB, 0, 25 * k, "wall", "floor", [1.0, 1.0, 1.05]);
      // البيت
      const H = 380, DW = 160, T2 = 14, d0 = 110, d1 = 470, z0 = zA + 25, z1 = zB - 25, zc = (z0 + z1) / 2, y0 = DH;
      solid(d0, d0 + T2, z0, z1, y0, H, "wall", "wall", warm);                     // الجدار الخلفي
      solid(d0, d1, z0, z0 + T2, y0, H, "wall", "wall", warm);                      // الجانب الأول
      solid(d0, d1, z1 - T2, z1, y0, H, "wall", "wall", warm);                      // الجانب الثاني
      solid(d1 - T2, d1, z0, zc - DW / 2, y0, H, "wall", "wall", warm);             // الواجهة يمين الباب
      solid(d1 - T2, d1, zc + DW / 2, z1, y0, H, "wall", "wall", warm);             // الواجهة يسار الباب
      { const [xa, xb] = rngx(d1 - T2, d1); boxRot((xa + xb) / 2, y0 + 330, zc, xb - xa, H - 330, DW, 0, "crate", "crate", { local: true, tint: [0.9, 0.8, 0.7] }); }
      // إطار الباب
      for (const sz of [-1, 1]) { const [xa, xb] = rngx(d1 - 20, d1 + 4); boxRot((xa + xb) / 2, y0, zc + sz * (DW / 2 + 6), xb - xa, 330, 12, 0, "crate", "crate", { local: true }); }
      // السقف: طبقتان بتدرّج مع بروز
      { const [xa, xb] = rngx(d0 - 28, d1 + 28); boxRot((xa + xb) / 2, y0 + H, (z0 + z1) / 2, xb - xa, 18, z1 - z0 + 56, 0, "ceil", "ceil", { cell: 130, tint: roofT });
        const [xc, xd] = rngx(d0 + 20, d1 - 20); boxRot((xc + xd) / 2, y0 + H + 18, (z0 + z1) / 2, xd - xc, 24, z1 - z0 - 40, 0, "ceil", "ceil", { cell: 130, tint: [roofT[0] * 0.85, roofT[1] * 0.85, roofT[2] * 0.85] }); }
      // أرضية داخلية دافئة + نوافذ مضيئة
      { const [xa, xb] = rngx(d0 + T2, d1 - T2); plane("floor", [xa, y0 + 0.4, z1 - T2], [1, 0, 0], [0, 0, -1], xb - xa, z1 - z0 - 2 * T2, { cell: 130, tint: [1.2, 0.9, 0.7] }); }
      const win = (dm, zf, fz) => { const x = X(dm); plane("white", [x - 38 * fz, y0 + 170, zf + fz * 0.6], [fz > 0 ? 1 : -1, 0, 0], UP, 76, 90, { emit: [1.2, 1.05, 0.6], cell: 400 }); };
      win(d0 + 90, z1, 1); win(d0 + 270, z1, 1); win(d0 + 90, z0, -1); win(d0 + 270, z0, -1);
      lamp(X((d0 + d1) / 2), y0 + H - 6, zc, 70, 70, [1.3, 1.1, 0.8]);
      keep.push([Math.min(X(0), X(740)) - 30, Math.max(X(0), X(740)) + 30, R.z0, zB + 40]);
      coreSpots.push({ x: X((d0 + d1) / 2), y: y0 + 70, z: zc, zone: R });
      coreSpots.push({ x: X(540), y: y0 + 70, z: zc, zone: R });
    }
    function buildRoom(R) {
      Z = R;
      const rnd = rng(1234 + R.id * 977);
      floorQ(R.x0, R.x1, R.z0, R.z1, 0); ceilQ(R.x0, R.x1, R.z0, R.z1, RH);
      wallWithDoors("x", R.x0, R.z0, R.z1, +1, R.doors.w ? [R.zc] : [], RH, true, true);   // الغربي
      wallWithDoors("x", R.x1, R.z0, R.z1, -1, R.doors.e ? [R.zc] : [], RH, true, true);   // الشرقي
      wallWithDoors("z", R.z0, R.x0, R.x1, +1, R.doors.n, RH, true, true);                 // الشمالي
      wallWithDoors("z", R.z1, R.x0, R.x1, -1, R.doors.s, RH, true, true);                 // الجنوبي
      // ألواح الإضاءة + عوارض السقف
      R.lights.forEach((L) => lamp(L.x, RH - 1.5, L.z, 150, 150, [Math.min(1.6, L.c[0] * 1.5 + 0.3), Math.min(1.6, L.c[1] * 1.5 + 0.3), Math.min(1.6, L.c[2] * 1.5 + 0.3)]));
      for (const f of [0.1, 0.31, 0.69, 0.9]) boxRot(R.x0 + RW * f, RH - 55, R.zc, 70, 55, RD, 0, "ceil", "ceil", { cell: 250 });
      prismAxis([1, 0, 0], [R.xc, RH - 70, R.z0 + 150], 52, RW, 14, "pipe2");
      // أنابيب رأسية عند زوايا الجدار الشمالي
      const terrSide = ((R.c + R.r) % 2 === 0) ? (R.c % 2 === 0 ? 1 : -1) : 0;
      for (const px of [R.x0 + 130, R.x1 - 130]) { if ((terrSide > 0 && px > R.xc) || (terrSide < 0 && px < R.xc)) continue; prismAxis([0, 1, 0], [px, RH / 2, R.z0 + 34], 44, RH, 12, "pipe2"); addCol(px - 22, px + 22, R.z0 + 12, R.z0 + 56); }
      // مناطق ممنوعة (أبواب + بداية اللاعب)
      const keep = [];
      if (R.doors.w) keep.push([R.x0, R.x0 + 450, R.zc - 280, R.zc + 280]);
      if (R.doors.e) keep.push([R.x1 - 450, R.x1, R.zc - 280, R.zc + 280]);
      R.doors.n.forEach((x) => keep.push([x - 280, x + 280, R.z0, R.z0 + 450]));
      R.doors.s.forEach((x) => keep.push([x - 280, x + 280, R.z1 - 450, R.z1]));
      if (R.id === 0) keep.push([R.x0 + 150, R.x0 + 650, R.zc - 220, R.zc + 220]);
      // مدرّج بيوت: درج من 3 درجات يصعد إلى سطح مرتفع عليه بيت حقيقي (جدران، باب، نوافذ، سقف)
      if (terrSide) buildTerrace(R, terrSide, keep);
      const placed = [];
      const free = (x, z, rr) => {
        for (const k of keep) if (x + rr > k[0] && x - rr < k[1] && z + rr > k[2] && z - rr < k[3]) return false;
        for (const p of placed) if (Math.hypot(p[0] - x, p[1] - z) < rr + p[2]) return false;
        return x > R.x0 + rr + 40 && x < R.x1 - rr - 40 && z > R.z0 + rr + 60 && z < R.z1 - rr - 40;
      };
      const tryPlace = (rr, fn, tries) => { for (let t = 0; t < (tries || 40); t++) { const x = R.x0 + rnd() * RW, z = R.z0 + rnd() * RD; if (free(x, z, rr)) { placed.push([x, z, rr]); return fn(x, z); } } return null; };
      const nCr = 3 + (rnd() * 3 | 0);
      for (let k = 0; k < nCr; k++) tryPlace(105, (x, z) => {
        const rot = (rnd() - 0.5) * 0.5; crate(x, z, 0, rot);
        if (rnd() < 0.4) crate(x + (rnd() - 0.5) * 20, z + (rnd() - 0.5) * 20, 150, (rnd() - 0.5) * 0.6);
        else if (rnd() < 0.3) coreSpots.push({ x, y: 150 + 70, z, zone: R });
      });
      const nDr = 3 + (rnd() * 3 | 0);
      for (let k = 0; k < nDr; k++) tryPlace(70, (x, z) => drum(x, z, 0));
      tryPlace(60, (x, z) => { coreSpots.push({ x, y: 70, z, zone: R }); });
      if (R.id !== 0) tryPlace(60, (x, z) => { coreSpots.push({ x, y: 70, z, zone: R }); });
    }

    /* ---------- بناء الممرات ---------- */
    function buildCorr(C) {
      Z = C;
      const rnd = rng(777 + C.id * 31);
      if (C.dir === "h") {
        floorQ(C.x0, C.x1, C.z0, C.z1, 0); ceilQ(C.x0, C.x1, C.z0, C.z1, CH);
        wallRect("z", C.z0, C.x0, C.x1, 0, CH, +1); wallRect("z", C.z1, C.x0, C.x1, 0, CH, -1);
        addCol(C.x0, C.x1, C.z0 - WT, C.z0); addCol(C.x0, C.x1, C.z1, C.z1 + WT);
        prismAxis([1, 0, 0], [(C.x0 + C.x1) / 2, CH - 42, C.z0 + 34], 34, C.x1 - C.x0, 10, "pipe2");
        C.lights.forEach((L) => lamp(L.x, CH - 1.5, L.z, 130, 56, [1.3 * L.c[0] + .2, 1.3 * L.c[1] + .2, 1.3 * L.c[2] + .2]));
        const len = C.x1 - C.x0, n = 1 + (rnd() * 2 | 0);
        for (let k = 0; k < n; k++) {
          const x = C.x0 + len * (0.18 + 0.64 * (k + rnd() * 0.5) / n), side = rnd() < 0.5;
          if (rnd() < 0.5) crate(x, side ? C.z0 + 78 : C.z1 - 78, 0, 0); else drum(x, side ? C.z0 + 54 : C.z1 - 54, 0);
        }
        coreSpots.push({ x: (C.x0 + C.x1) / 2 + (rnd() - 0.5) * 600, y: 85, z: (C.z0 + C.z1) / 2, zone: C });
      } else {
        floorQ(C.x0, C.x1, C.z0, C.z1, 0); ceilQ(C.x0, C.x1, C.z0, C.z1, CH);
        wallRect("x", C.x0, C.z0, C.z1, 0, CH, +1); wallRect("x", C.x1, C.z0, C.z1, 0, CH, -1);
        addCol(C.x0 - WT, C.x0, C.z0, C.z1); addCol(C.x1, C.x1 + WT, C.z0, C.z1);
        prismAxis([0, 0, 1], [C.x0 + 34, CH - 42, (C.z0 + C.z1) / 2], 34, C.z1 - C.z0, 10, "pipe2");
        C.lights.forEach((L) => lamp(L.x, CH - 1.5, L.z, 56, 130, [1.3 * L.c[0] + .2, 1.3 * L.c[1] + .2, 1.3 * L.c[2] + .2]));
        const len = C.z1 - C.z0, n = 1 + (rnd() * 2 | 0);
        for (let k = 0; k < n; k++) {
          const z = C.z0 + len * (0.18 + 0.64 * (k + rnd() * 0.5) / n), side = rnd() < 0.5;
          if (rnd() < 0.5) crate(side ? C.x0 + 78 : C.x1 - 78, z, 0, 0); else drum(side ? C.x0 + 54 : C.x1 - 54, z, 0);
        }
        coreSpots.push({ x: (C.x0 + C.x1) / 2, y: 85, z: (C.z0 + C.z1) / 2 + (rnd() - 0.5) * 500, zone: C });
      }
    }
    rooms.forEach(buildRoom);
    corridors.forEach(buildCorr);

    /* ---------- تحويل الدفعات إلى شبكات ---------- */
    for (const k in batches) {
      const B = batches[k], g = new T.BufferGeometry();
      g.setAttribute("position", new T.Float32BufferAttribute(B.pos, 3));
      g.setAttribute("normal", new T.Float32BufferAttribute(B.nor, 3));
      g.setAttribute("uv", new T.Float32BufferAttribute(B.uv, 2));
      g.setAttribute("color", new T.Float32BufferAttribute(B.col, 3));
      g.setIndex(B.idx); g.computeBoundingSphere();
      const m = new T.Mesh(g, new T.MeshBasicMaterial({ map: texInfo[B.key].tex, vertexColors: true, alphaTest: B.alpha ? 0.5 : 0 }));
      m.frustumCulled = false; scene.add(m);
    }

    /* ---------- استعلامات ---------- */
    const zones = rooms.concat(corridors);
    function zoneAt(x, z) {
      for (const Zn of zones) if (x >= Zn.x0 && x <= Zn.x1 && z >= Zn.z0 && z <= Zn.z1) return Zn;
      return null;
    }
    function lightAt(zone, x, y, z) {
      if (!zone) return [0.3, 0.3, 0.3];
      let r = 0, g = 0, b = 0;
      for (const L of zone.lights) {
        const d = Math.hypot(L.x - x, L.y - y, L.z - z); if (d >= L.r) continue;
        const a = (1 - d / L.r) * (1 - d / L.r) * L.i; r += L.c[0] * a; g += L.c[1] * a; b += L.c[2] * a;
      }
      return [r, g, b];
    }
    const R0 = rooms[0];
    return {
      rooms, corridors, colliders, zoneAt, lightAt, coreSpots,
      spawn: { x: R0.x0 + 330, z: R0.zc, yaw: Math.PI / 2 },
      bounds: { x0: 0, x1: COLS * RW + (COLS - 1) * CLX, z0: 0, z1: ROWS * RD + (ROWS - 1) * CLZ },
    };
  }
  window.buildWorld = buildWorld;
})();

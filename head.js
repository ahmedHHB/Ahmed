/* =============================================================================
   head.js — رأس الشخصية: كرة مُزاحة (displacement) على الـCPU، يُخبز لونها من صور المسح
   (أمام/يمين/يسار/خلف/أعلى) مع ملامح الوجه وشعر مجعّد. يصدّر window.CharHead
   ============================================================================= */
(function () {
  "use strict";
  const T = THREE;
  const lin = (c) => Math.pow(Math.max(0, c), 2.2);
  const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  const gauss = (x, y, cx, cy, sx, sy) => Math.exp(-(((x - cx) / sx) ** 2 + ((y - cy) / sy) ** 2) / 2);
  const hash = (i, j, k) => { const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
  function vnoise(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf), l = (a, b, t) => a + (b - a) * t;
    return l(l(l(hash(xi, yi, zi), hash(xi + 1, yi, zi), u), l(hash(xi, yi + 1, zi), hash(xi + 1, yi + 1, zi), u), v),
             l(l(hash(xi, yi, zi + 1), hash(xi + 1, yi, zi + 1), u), l(hash(xi, yi + 1, zi + 1), hash(xi + 1, yi + 1, zi + 1), u), v), w);
  }

  /* ---------- قراءة صور الوجه ---------- */
  function loadImg(src) { return new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = src; }); }
  async function loadFaces() {
    const S = {};
    for (const k in window.FACE) {
      const f = window.FACE[k], img = await loadImg(f.src);
      const c = document.createElement("canvas"); c.width = f.w; c.height = f.h;
      const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0);
      S[k] = { ox: f.ox, oy: f.oy, w: f.w, h: f.h, d: x.getImageData(0, 0, f.w, f.h).data };
    }
    return S;
  }
  function sample(S, key, px, py) {        // إحداثيات الصورة الأصلية → [r,g,b] (sRGB 0..1) أو null خارج الصورة/الخلفية السوداء
    const s = S[key], x = px - s.ox - 0.5, y = py - s.oy - 0.5;
    if (x < 0 || y < 0 || x >= s.w - 1 || y >= s.h - 1) return null;
    const x0 = x | 0, y0 = y | 0, tx = x - x0, ty = y - y0, o = [0, 0, 0];
    const g = (xx, yy) => { const i = (yy * s.w + xx) * 4; return [s.d[i], s.d[i + 1], s.d[i + 2]]; };
    const a = g(x0, y0), b = g(x0 + 1, y0), c = g(x0, y0 + 1), d = g(x0 + 1, y0 + 1);
    for (let k = 0; k < 3; k++) o[k] = ((a[k] * (1 - tx) + b[k] * tx) * (1 - ty) + (c[k] * (1 - tx) + d[k] * tx) * ty) / 255;
    if ((o[0] + o[1] + o[2]) / 3 < 0.03) return null;
    return o;
  }
  function headColor(S, p, n) {
    let r = 0, g = 0, b = 0, tot = 0;
    const add = (key, px, py, w) => { if (w < 0.0005) return; const c = sample(S, key, px, py); if (!c) return; r += c[0] * w; g += c[1] * w; b += c[2] * w; tot += w; };
    add("front", 730 + p.x * 2040, 476 - p.y * 2040, Math.pow(Math.max(0, n.z), 3));
    add("back", 280 - p.x * 1900, 713 + (0.128 - p.y) * 1900, Math.pow(Math.max(0, -n.z), 3));
    add("left", 14 + (0.135 - p.z) * 1960, 411 - p.y * 1960, Math.pow(Math.max(0, n.x), 3));
    add("right", 1434 - (0.135 - p.z) * 1960, 411 - p.y * 1960, Math.pow(Math.max(0, -n.x), 3));
    add("top", 725 + p.x * 2480, 108 + p.z * 820, Math.pow(Math.max(0, n.y), 3));
    return tot < 0.02 ? null : [r / tot, g / tot, b / tot];
  }
  function skinAverage(S) {
    const pts = [[640, 545], [830, 545], [730, 345], [700, 600]], a = [0, 0, 0]; let n = 0;
    for (const [x, y] of pts) { const c = sample(S, "front", x, y); if (c) { a[0] += c[0]; a[1] += c[1]; a[2] += c[2]; n++; } }
    return n ? a.map((v) => v / n) : [0.55, 0.38, 0.28];
  }

  /* ---------- الرأس ---------- */
  function buildHead(S, skin) {
    const NX = 144, NY = 100, RX = 0.1, RY = 0.128, RZ = 0.105;
    const P = [], C = [], I = [];
    for (let j = 0; j <= NY; j++) {
      const th = (j / NY) * Math.PI, st = Math.sin(th), ct = Math.cos(th);
      for (let i = 0; i <= NX; i++) {
        const ph = (i / NX) * Math.PI * 2, ux = st * Math.sin(ph), uy = ct, uz = st * Math.cos(ph);
        const sq = Math.pow(1 - Math.pow(Math.abs(uy), 2.5), 1 / 2.5) / Math.sqrt(Math.max(1e-6, 1 - uy * uy));
        const x = ux * RX * sq, y = uy * RY, z = uz * RZ * sq;
        let nx = x / (RX * RX), ny = y / (RY * RY), nz = z / (RZ * RZ); const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
        const p = { x, y, z }, n = { x: nx, y: ny, z: nz };
        let c = headColor(S, p, n);
        if (!c) c = y < -0.03 ? skin.slice() : [0.12, 0.09, 0.08];
        const lum = (c[0] + c[1] + c[2]) / 3;
        const regionOK = z < 0.055 ? 1 : smooth(0.06, 0.085, y);
        const hm = smooth(0.36, 0.22, lum) * regionOK;           // قناع الشعر
        // نسيج الشعر المجعّد: إزاحة للخارج + تباين لوني
        const nz1 = vnoise(x * 150, y * 150, z * 150) * 0.65 + vnoise(x * 330, y * 330, z * 330) * 0.35;
        let off = hm * (0.010 + 0.020 * nz1 + 0.016 * smooth(0.0, 0.09, y));
        // ملامح الوجه البارزة
        let fz = 0;
        const fw = smooth(0.15, 0.7, n.z);
        if (fw > 0) {
          fz += 0.024 * gauss(x, y, 0, -0.030, 0.016, 0.026);                       // الأنف
          fz += 0.008 * gauss(x, y, 0, 0.0, 0.011, 0.030);                          // جسر الأنف
          fz += 0.007 * (gauss(x, y, -0.024, -0.040, 0.010, 0.010) + gauss(x, y, 0.024, -0.040, 0.010, 0.010));
          fz += 0.008 * gauss(x, y, 0, -0.074, 0.030, 0.010);                       // الشفتان
          fz += 0.010 * gauss(x, y, 0, -0.112, 0.036, 0.016);                       // الذقن
          fz += 0.007 * (gauss(x, y, -0.034, 0.022, 0.028, 0.009) + gauss(x, y, 0.034, 0.022, 0.028, 0.009)); // الحاجبان
          fz -= 0.004 * (gauss(x, y, -0.033, 0.0, 0.018, 0.011) + gauss(x, y, 0.033, 0.0, 0.018, 0.011));      // محجرا العينين
          fz *= fw;
        }
        P.push(x + nx * off, y + ny * off, z + nz * off + fz);
        const k = (hm * (0.78 + 0.5 * nz1) + (1 - hm)) * 0.8;
        if (hm > 0.02) { const m = Math.min(1, 0.62 * hm); c = [c[0] * (1 - m) + 0.085 * m, c[1] * (1 - m) + 0.062 * m, c[2] * (1 - m) + 0.052 * m]; }
        C.push(lin(c[0] * k), lin(c[1] * k), lin(c[2] * k));
      }
    }
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1; I.push(a, c, b, b, c, d);
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(P, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(C, 3));
    g.setIndex(I); g.computeVertexNormals();
    return new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true }));
  }

  window.CharHead = { lin, smooth, vnoise, loadImg, loadFaces, skinAverage, buildHead };
})();

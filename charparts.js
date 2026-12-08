/* =============================================================================
   charparts.js — قطع الجسم + الهيكل العظمي الهرمي
   • D3Object: عقدة هرمية (مفصل) ترث THREE.Group؛ الجذر يحتفظ بخريطة كل المفاصل بالاسم.
   • loft: لكل قطعة (جذع، حوض، فخذ، ساق، عضد، ساعد، كف) مجسّم مغلق من مقاطع عرضية:
     العرض من سيلويت الأمام، والعمق (خريطة العمق) من سيلويت الجانب، واللون مُسقَط من الأمام والخلف.
     الأطراف مقفلة بأغطية وتتداخل مع القطع المجاورة فلا تظهر تشققات.
   • وصلات المفاصل: كرات/أسطوانة عند الكتف والمرفق والرسغ والورك والركبة والكاحل والعنق.
   ============================================================================= */
(function () {
  "use strict";
  const T = THREE, lin = (c) => Math.pow(Math.max(0, c), 2.2);
  const SC = 676, FX = 318, BX = 1615, FLOOR = 1257, SIDE = [890, 1086], SIDE_REF = 990;   // ورقة المرجع بدقتها الكاملة (1920px): بكسل/متر، مركز الأمام والخلف، الأرض، نطاق الجانب ومحوره

  /* ---------- D3Object: عقدة الهيكل الهرمي ---------- */
  class D3Object extends T.Group {
    constructor(name) { super(); this.name = name; this.map = { [name]: this }; }
    bone(name, x, y, z) {                                  // يضيف مفصلاً ابناً ويسجّله في خريطة الجذر
      const b = new D3Object(name); b.position.set(x || 0, y || 0, z || 0);
      b.map = this.map; this.map[name] = b; this.add(b); return b;
    }
    rot(x, y, z) { this.rotation.set(x || 0, y || 0, z || 0); return this; }
  }

  /* ---------- الورقة المرجعية (نسيج كامل الدقة + قناع شفافية) ---------- */
  function loadSheet() {
    return new Promise((res) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
        const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0);
        const w = c.width, h = c.height, d = x.getImageData(0, 0, w, h).data;
        const mnX = new Float32Array(h).fill(NaN), mxX = new Float32Array(h).fill(NaN);     // سيلويت الجانب لكل صف (من الشفافية)
        for (let y = 0; y < h; y++) for (let xx = SIDE[0]; xx <= SIDE[1]; xx++) if (d[(y * w + xx) * 4 + 3] > 128) { if (!(mnX[y] <= xx)) mnX[y] = xx; mxX[y] = xx; }
        const bl = (a) => { const o = new Float32Array(h).fill(NaN); for (let y = 0; y < h; y++) { let s = 0, c2 = 0; for (let k = -6; k <= 6; k++) { const v = a[y + k]; if (v === v) { s += v; c2++; } } if (c2 > 8) o[y] = s / c2; } return o; };
        const sMn = bl(mnX), sMx = bl(mxX);
        const tex = new T.CanvasTexture(c); tex.encoding = T.sRGBEncoding; tex.anisotropy = 4; tex.generateMipmaps = false; tex.minFilter = T.LinearFilter; tex.needsUpdate = true;
        res({
          w, h, tex,
          mat: new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true }),
          side(wy) {                                       // امتداد الجسم الأمامي/الخلفي (م) عند ارتفاع عالمي
            const y = Math.round(FLOOR - wy * SC), a = sMn[y], b = sMx[y]; if (!(a === a && b === b)) return null;
            return { zf: (SIDE_REF - a) / SC, zb: (SIDE_REF - b - 1) / SC };
          },
          solid(px, py) { return px > 0 && py > 0 && px < w - 1 && py < h - 1 && d[(Math.round(py) * w + Math.round(px)) * 4 + 3] > 128; },
          at(px, py) {                                     // [r,g,b] 0..1 (bilinear) أو null إن كان البكسل شفافاً
            if (px < 1 || py < 1 || px > w - 2 || py > h - 2) return null;
            const x0 = px | 0, y0 = py | 0, tx = px - x0, ty = py - y0, o = [0, 0, 0];
            if (d[(Math.round(py) * w + Math.round(px)) * 4 + 3] < 128) return null;
            const g = (xx, yy) => { const i = (yy * w + xx) * 4; return [d[i], d[i + 1], d[i + 2]]; };
            const a = g(x0, y0), b = g(x0 + 1, y0), c2 = g(x0, y0 + 1), e = g(x0 + 1, y0 + 1);
            for (let k = 0; k < 3; k++) o[k] = ((a[k] * (1 - tx) + b[k] * tx) * (1 - ty) + (c2[k] * (1 - tx) + e[k] * tx) * ty) / 255;
            return o;
          },
        });
      };
      img.src = window.BODYSHEET.src;
    });
  }

  /* ---------- قطعة مغلقة بلا تشققات: مقاطع عرضية من سيلويت الصور ----------
     لكل صف أفقي: المركز والعرض من سيلويت صورة الأمام، والعمق (خريطة العمق) من سيلويت الجانب،
     ويُبنى منها مقطع إهليلجي فائق (superellipse). اللون يُسقَط من صورتَي الأمام والخلف بمزج ناعم عند الجوانب،
     والأطراف تُقفل بأغطية ناعمة (taper) وتتداخل مع القطع المجاورة فلا تظهر فجوات عند ثني المفاصل. */
  const smooth01 = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const isSkin = (c) => c[0] > 0.36 && c[0] > c[1] * 1.15 && c[1] >= c[2] * 0.98 && c[1] / c[0] > 0.45 && c[1] / c[0] < 0.92;   // لون البشرة (يميّزها عن القميص الأحمر والجينز)
  function scanX(S, y, c0, c1, noSkin) {
    const py = Math.round(FLOOR - y * SC); let a = 1e9, b = -1;
    for (let x = Math.floor(FX + c0 * SC); x <= Math.ceil(FX + c1 * SC); x++) if (S.solid(x, py)) {
      if (noSkin) { const c = S.at(x, py); if (!c || isSkin(c)) continue; }
      if (x < a) a = x; if (x > b) b = x;
    }
    return b < 0 ? null : [a, b];
  }
  /* o = { y0,y1 (عالمي), pivY, cl(y) خط المنتصف العالمي, win نصف نافذة المسح, side: العمق من صورة الجانب, hz عمق ثابت, zFollow,
           maxHW, p (أس المقطع), tapTop/tapBot: [طول, أصغر مقياس], fallback: لون احتياطي } */
  function loft(S, o) {
    const M = o.M || 44, ny = Math.max(4, Math.round((o.y1 - o.y0) / (o.cell || 0.006))), p = o.p || 2;
    const xc = new Float32Array(ny + 1).fill(NaN), hw = new Float32Array(ny + 1), zc = new Float32Array(ny + 1), hz = new Float32Array(ny + 1), ys = new Float32Array(ny + 1);
    for (let j = 0; j <= ny; j++) {
      const y = ys[j] = o.y1 - (o.y1 - o.y0) * j / ny, yc = Math.max(o.yMin || 0, Math.min(y, o.yClamp || 9)), c = o.cl(yc), r = scanX(S, yc, c - o.win, c + o.win, o.noSkin && y < o.noSkin), sd = S.side(yc);
      if (r) { xc[j] = ((r[0] + r[1]) / 2 - FX) / SC; hw[j] = Math.min(o.maxHW || 9, (r[1] - r[0] + 1) / 2 / SC); }
      if (o.side && sd) { zc[j] = (sd.zf + sd.zb) / 2; hz[j] = Math.max(0.035, (sd.zf - sd.zb) / 2 * 0.97); }
      else { zc[j] = sd ? (sd.zf + sd.zb) / 2 * (o.zFollow || 0) : 0; hz[j] = o.hzf ? o.hzf(yc) : (o.hz || 0.05); }
    }
    let first = xc.findIndex((v) => v === v); if (first < 0) { first = 0; xc[0] = o.cl(ys[0]); hw[0] = o.hw0 || 0.05; }
    for (let j = 0; j < first; j++) { xc[j] = xc[first]; hw[j] = hw[first]; }
    for (let j = first + 1; j <= ny; j++) if (!(xc[j] === xc[j])) { xc[j] = xc[j - 1]; hw[j] = hw[j - 1] * 0.985; }
    for (let pass = 0; pass < 3; pass++) for (const arr of [xc, hw, zc, hz]) { const c = arr.slice(); for (let j = 0; j <= ny; j++) { let t = 0, n = 0; for (let k = -3; k <= 3; k++) { const q = j + k; if (q < 0 || q > ny) continue; t += c[q]; n++; } arr[j] = t / n; } }
    if (o.hwCap) for (let j = 0; j <= ny; j++) hw[j] = Math.min(hw[j], o.hwCap(ys[j]));
    if (o.hwMin) for (let j = 0; j <= ny; j++) hw[j] = Math.max(hw[j], o.hwMin(ys[j]));
    if (o.scale) for (let j = 0; j <= ny; j++) { hw[j] *= o.scale; hz[j] *= o.scale; }
    const lin2 = (c) => lin(c * 0.92), fb = o.fallback || [0.3, 0.3, 0.3];
    const P = [], C = [], I = [];
    const tap = (y) => { let s = 1; if (o.tapTop) { const d = (o.y1 - y) / o.tapTop[0]; if (d < 1) s = Math.min(s, o.tapTop[1] + (1 - o.tapTop[1]) * (1 - Math.pow(1 - d, 2))); }
      if (o.tapBot) { const d = (y - o.y0) / o.tapBot[0]; if (d < 1) s = Math.min(s, o.tapBot[1] + (1 - o.tapBot[1]) * (1 - Math.pow(1 - d, 2))); } return s; };
    const grab = (px, py, dir, ns) => { for (let i = 2; i <= (ns ? 30 : 12); i += 2) { const c = S.at(px + dir * i, py); if (c && !(ns === 1 && isSkin(c)) && !(ns === 2 && !isSkin(c))) return c; } return c0(px, py); };
    const c0 = (px, py) => null;
    for (let j = 0; j <= ny; j++) {
      const y = ys[j], s = tap(y), py = FLOOR - Math.max(o.yMin || 0, Math.min(y, o.yClamp || 9)) * SC, cl = o.cl(y);
      for (let k = 0; k < M; k++) {
        const th = 2 * Math.PI * k / M, sn = Math.sin(th), cs = Math.cos(th);
        const ex = Math.sign(sn) * Math.pow(Math.abs(sn), 2 / p), ez = Math.sign(cs) * Math.pow(Math.abs(cs), 2 / p);
        const xw = xc[j] + hw[j] * s * ex;                         // x العالمي
        P.push(xw - cl, y - o.pivY, zc[j] + hz[j] * s * ez);
        const dr = -Math.sign(ex) || 1, ns = o.skinOnly ? 2 : o.redOnly ? 1 : (o.noSkin && y < o.noSkin ? 1 : 0), cf = grab(FX + xw * SC, py, dr, ns), cb = grab(BX - xw * SC, py, -dr, ns), t = smooth01(-0.45, 0.45, cs);
        const a = cf || cb || fb, b = cb || cf || fb;
        C.push(lin2(b[0] + (a[0] - b[0]) * t), lin2(b[1] + (a[1] - b[1]) * t), lin2(b[2] + (a[2] - b[2]) * t));
      }
    }
    if (o.noSkin) for (let k = 0; k < M; k++) {
      const sn = Math.abs(Math.sin(2 * Math.PI * k / M)); if (sn < 0.7) continue;
      const src = new Float32Array(ny + 1), ch = [0, 1, 2];
      for (const q of ch) { for (let j = 0; j <= ny; j++) src[j] = C[(j * M + k) * 3 + q]; for (let j = 0; j <= ny; j++) { let t = 0, n = 0; for (let d = -6; d <= 6; d++) { const r = j + d; if (r >= 0 && r <= ny) { t += src[r]; n++; } } C[(j * M + k) * 3 + q] = t / n; } }
    }
    for (let j = 0; j < ny; j++) for (let k = 0; k < M; k++) {
      const a = j * M + k, b = j * M + (k + 1) % M, c = a + M, d = b + M; I.push(a, b, c, b, d, c);
    }
    for (const [row, up] of (o.openBottom ? [[0, 1]] : [[0, 1], [ny, 0]])) {                  // غطاءان مغلقان (الكمّ مفتوح من الأسفل)
      const base = row * M, ci = P.length / 3; let sx = 0, sy = 0, sz = 0, cr = 0, cg = 0, cb2 = 0;
      for (let k = 0; k < M; k++) { sx += P[(base + k) * 3]; sy += P[(base + k) * 3 + 1]; sz += P[(base + k) * 3 + 2]; cr += C[(base + k) * 3]; cg += C[(base + k) * 3 + 1]; cb2 += C[(base + k) * 3 + 2]; }
      P.push(sx / M, sy / M, sz / M); C.push(cr / M, cg / M, cb2 / M);
      for (let k = 0; k < M; k++) { const a = base + k, b = base + (k + 1) % M; if (up) I.push(ci, b, a); else I.push(ci, a, b); }
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(P, 3)); g.setAttribute("color", new T.Float32BufferAttribute(C, 3));
    g.setIndex(I); g.computeVertexNormals();
    return new T.Mesh(g, S.mat);
  }

  /* قطعة واقفة (جذع/حوض): x0..x1 نافذة المسح، y0..y1 مدى عالمي، pv مفصلها */
  function standing(S, pv, x0, x1, y0, y1, th, cell, opt) {
    return loft(S, Object.assign({ y0, y1, pivY: pv[1], cl: () => 0, win: (x1 - x0) / 2, side: true, maxHW: (x1 - x0) / 2, cell, p: 2.5 }, opt || {}));
  }
  /* طرف (ذراع/فخذ/ساق/كف): خط المنتصف المائل off0 عند ys بميل slope؛ sx=-1 اليمنى.
     half نصف نافذة المسح، th نصف العمق الثابت للذراع (الساق تستعمل صورة الجانب). */
  function limb(S, sx, pv, y0, y1, half, th, cell, off0, slope, ys, leg, opt) {
    return loft(S, Object.assign({ y0, y1, pivY: pv[1], cl: (y) => sx * (off0 + slope * (ys - y)), win: half * 1.08, side: !!leg, hz: th, zFollow: 1, maxHW: half * 1.08, cell, p: 2 }, opt || {}));
  }

  /* ---------- الرأس من الصور نفسها ----------
     كل صف أفقي: مركز وعرض من سيلويت الأمام، ومركز وعمق من سيلويت الجانب (مقطع إهليلجي) ← حجم الرأس والشعر مطابق في الاتجاهات الثلاثة.
     اللون: إسقاط صور الأمام والخلف والجانب بأوزان حسب الاتجاه. pivotY = مفصل الرأس العالمي. */
  function headMesh(S, pivotY) {
    const yTop = 1.795, yBot = 1.485, R = 140, M = 80, raw = [];
    let last = { xc: 0, w: 0.004, zc: 0, h: 0.004 };
    for (let j = 0; j <= R; j++) {
      const y = yTop - (yTop - yBot) * j / R, py = FLOOR - y * SC; let a = 1e9, b = -1;
      for (let x = FX - 120; x <= FX + 120; x++) if (S.solid(x, py)) { if (x < a) a = x; if (x > b) b = x; }
      const sd = S.side(y);
      if (b > 0 && sd) last = { xc: ((a + b) / 2 - FX) / SC, w: Math.max(0.004, (b - a + 1) / 2 / SC), zc: (sd.zf + sd.zb) / 2, h: Math.max(0.004, (sd.zf - sd.zb) / 2) };
      raw.push({ y, py, ...last });
    }
    const sm = (key, r) => raw.map((_, j) => { let t = 0, n = 0; for (let k = -r; k <= r; k++) { const q = raw[j + k]; if (q) { t += q[key]; n++; } } return t / n; });
    const wS = sm("w", 3), xc = sm("xc", 6), zc = sm("zc", 6), h6 = sm("h", 4), h14 = sm("h", 14);
    const morph = (arr, r, mx) => arr.map((_, j) => { let v = mx ? -1e9 : 1e9; for (let k = -r; k <= r; k++) { const q = arr[j + k]; if (q !== undefined) v = mx ? Math.max(v, q) : Math.min(v, q); } return v; });
    const w = morph(morph(wS, 12, false), 12, true).map((v, j) => Math.min(v, wS[j]));      // فتح مورفولوجي: يحذف نتوء الأذنين من عرض الرأس
    const P = [], C = [], I = [], lin2 = (c) => lin(c * 0.92);
    P.push(xc[0], yTop - 0.001 - pivotY, zc[0]); C.push(lin2(0.06), lin2(0.05), lin2(0.05));
    for (let j = 0; j <= R; j++) {
      const hh = 0.35 * h6[j] + 0.65 * h14[j];                 // تخفيف بروز الأنف (يبقى ظاهراً بالنسيج)
      for (let k = 0; k < M; k++) {
        const th = 2 * Math.PI * k / M, sx = Math.sin(th), cz = Math.cos(th), x = xc[j] + w[j] * sx, z = zc[j] + hh * cz, py = raw[j].py;
        P.push(x, raw[j].y - pivotY, z);
        const wf = Math.pow(Math.max(0, cz), 3), wb = Math.pow(Math.max(0, -cz), 3), ws = Math.pow(Math.abs(sx), 3);
        let r = 0, g = 0, bl = 0, tw = 0; const add = (c, k2) => { if (c && k2 > 1e-5) { r += c[0] * k2; g += c[1] * k2; bl += c[2] * k2; tw += k2; } };
        add(S.at(FX + x * SC, py), wf); add(S.at(BX - x * SC, py), wb); add(S.at(SIDE_REF - z * SC, py), ws);
        if (tw < 1e-4) { r = 0.1; g = 0.08; bl = 0.07; tw = 1; }
        C.push(lin2(r / tw), lin2(g / tw), lin2(bl / tw));
      }
    }
    for (let k = 0; k < M; k++) I.push(0, 1 + (k + 1) % M, 1 + k);
    for (let j = 0; j < R; j++) for (let k = 0; k < M; k++) {
      const a = 1 + j * M + k, b = 1 + j * M + (k + 1) % M, c = a + M, d2 = b + M; I.push(a, b, c, b, d2, c);
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(P, 3)); g.setAttribute("color", new T.Float32BufferAttribute(C, 3));
    g.setIndex(I); g.computeVertexNormals();
    return new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }));
  }

  const mixAvg = (S, pts) => { const a = [0, 0, 0]; let n = 0; for (const [x, y] of pts) { const c = S.at(x, y); if (c) { a[0] += c[0]; a[1] += c[1]; a[2] += c[2]; n++; } } return n ? a.map((v) => v / n) : null; };

  window.D3Object = D3Object;
  window.CharParts = { SC, FX, BX, FLOOR, lin, loadSheet, loft, standing, limb, headMesh, mixAvg };
})();

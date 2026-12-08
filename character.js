/* =============================================================================
   character.js — تجميع الشخصية: هيكل D3Object هرمي + قطع الجسم + 7 حركات مبرمجة:
   وقوف، مشي، ركض (jog)، جري (sprint)، قفز، انبطاح، إلقاء التحية (salute).
   الاتجاه الأمامي = +z، الوحدة = متر. يعتمد على head.js و charparts.js.
   ============================================================================= */
(function () {
  "use strict";
  const T = THREE, CP = window.CharParts, lin = CP.lin;
  const mat = (c) => new T.MeshLambertMaterial({ color: new T.Color(lin(c[0]), lin(c[1]), lin(c[2])) });
  const ball = (r, c, sx, sy, sz) => { const m = new T.Mesh(new T.SphereGeometry(r, 16, 12), mat(c)); m.scale.set(sx || 1, sy || 1, sz || 1); return m; };

  async function createCharacter() {
    const S = await CP.loadSheet();
    const px = (x, y) => [CP.FX + x * CP.SC, CP.FLOOR - y * CP.SC];
    const skin = CP.mixAvg(S, [px(0.01, 1.63), px(-0.03, 1.6), px(0.04, 1.6), px(0, 1.66)]) || [0.6, 0.4, 0.3];
    const SHIRT = CP.mixAvg(S, [px(0, 1.15), px(0.05, 1.3), px(-0.06, 1.05)]) || [0.55, 0.08, 0.1];
    const JEANS = CP.mixAvg(S, [px(-0.12, 0.4), px(0.12, 0.4), px(-0.11, 0.6), px(0.11, 0.6)]) || [0.1, 0.14, 0.25];
    const ARM = CP.mixAvg(S, [px(-0.265, 0.98), px(-0.27, 0.93), px(-0.255, 1.02)]) || skin, SHOE = [0.09, 0.09, 0.09], SOLE = [0.72, 0.72, 0.7];

    // حذاء رياضي: إهليلج بنعل مسطّح وأنف أضيق، لون العلوي من صورة الحذاء ونعل فاتح ناعم الانتقال (بلا إسقاط مشوِّش)
    const upperCol = (() => { const a = CP.mixAvg(S, [px(-0.14, 0.06), px(-0.13, 0.05), px(-0.15, 0.07), px(0.14, 0.06), px(0.13, 0.05)]) || SHOE; return a.map((v) => Math.min(0.34, Math.max(0.16, v * 0.9))); })();
    const shoe = (sx) => {
      const g = new T.SphereGeometry(1, 40, 28), P = g.attributes.position, C = [], RX = 0.062, RY = 0.095, RYL = 0.04, RZ = 0.14, O = [0, -0.04, 0.045];
      const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
      for (let i = 0; i < P.count; i++) {
        const ux = P.getX(i), uy = P.getY(i), uz = P.getZ(i), toe = Math.max(0, uz);
        const x = ux * RX * (1 - 0.22 * toe * toe), z = uz * RZ, y = uy >= 0 ? uy * RY * (1 - 0.3 * toe) : uy * RYL;
        P.setXYZ(i, x + O[0], y + O[1], z + O[2]);
        const sole = ss(0.05, -0.3, uy), k = 0.9 + 0.1 * uy;                  // نعل في الربع السفلي
        const col = [0, 1, 2].map((q) => upperCol[q] * (1 - sole) + [0.5, 0.5, 0.48][q] * sole);
        C.push(lin(col[0] * k), lin(col[1] * k), lin(col[2] * k));
      }
      g.setAttribute("color", new T.Float32BufferAttribute(C, 3)); g.computeVertexNormals();
      return new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true }));
    };

    // يد حقيقية: كف + أربعة أصابع بثلاث سلاميات منحنية قليلاً + إبهام، كلها متصلة بالرسغ (تدور معه)
    const skinMat = new T.MeshLambertMaterial({ color: new T.Color(lin(ARM[0] * 0.78), lin(ARM[1] * 0.78), lin(ARM[2] * 0.78)) });
    const makeHand = (sx) => {
      const g = new T.Group(), inn = -sx;                          // اتجاه الداخل (نحو الجسم)
      const sph = (r, x, y, z, ax, ay, az) => { const m = new T.Mesh(new T.SphereGeometry(r, 14, 10), skinMat); m.position.set(x, y, z); m.scale.set(ax, ay, az); g.add(m); return m; };
      sph(1, 0, -0.03, 0, 0.026, 0.032, 0.034);                    // الرسغ (يغطي وصلة الساعد)
      sph(1, 0, -0.058, 0.0, 0.021, 0.056, 0.04);                  // الكف
      const L = [0.036, 0.04, 0.037, 0.03], Z = [0.027, 0.009, -0.009, -0.027];   // أطوال الأصابع ومواضعها (من الأمام للخلف)
      for (let f = 0; f < 4; f++) {
        let y = -0.105, z = Z[f], x = 0, a = 0.12 + f * 0.03, r = 0.0085 - f * 0.0003;
        for (let k = 0; k < 3; k++) {                                // ثلاث سلاميات تنحني نحو الكف
          const len = L[f] * (k === 0 ? 0.42 : k === 1 ? 0.33 : 0.25) * 2.1;
          const m = new T.Mesh(new T.CylinderGeometry(r * 0.92, r, len, 10), skinMat);
          a += 0.16 * k; const dx = Math.sin(a) * len / 2 * inn, dy = -Math.cos(a) * len / 2;
          m.position.set(x + dx, y + dy, z); m.rotation.z = a * inn;
          g.add(m);
          sph(r * 0.95, x + dx * 2, y + dy * 2, z, 1, 1, 1); x += dx * 2; y += dy * 2; r *= 0.93;
        }
      }
      // الإبهام: من جانب الكف الأمامي مائل للأسفل والأمام
      let tx = inn * 0.008, ty = -0.04, tz = 0.034;
      for (let k = 0; k < 2; k++) {
        const len = 0.036, ang = 0.45 + k * 0.2, m = new T.Mesh(new T.CylinderGeometry(0.0088, 0.0098, len, 10), skinMat);
        const dz = Math.sin(ang) * len / 2, dy = -Math.cos(ang) * len / 2;
        m.position.set(tx, ty + dy, tz + dz); m.rotation.x = -ang; g.add(m);
        tz += dz * 2; ty += dy * 2; sph(0.0092, tx, ty, tz, 1, 1, 1);
      }
      return g;
    };
    /* ---- الهيكل العظمي (D3Object) ---- */
    const root = new T.Group(); root.scale.setScalar(0.96);
    const rig = new D3Object("rig"); root.add(rig);
    const hips = rig.bone("hips", 0, 0.955, 0), chest = hips.bone("chest", 0, 0.045, 0), neck = chest.bone("neck", 0, 0.46, 0), head = neck.bone("head", 0, 0.06, 0);
    const SHX = 0.205, SHY = 1.37, HX = 0.085, SLA = 0.143, SLL = 0.071;   // كتف/ورك (من الصورة) وميل الذراع والساق للخارج
    const SLEEVE_Y = 1.22;                                                   // حافة الكم (من الصورتين: أمام 1.22 / خلف 1.21)
    const ARM_T = Math.atan(SLA), LEG_T = Math.atan(SLL);                   // زاوية الميل الفعلية المخبوزة في القطع (وضع الراحة)
    const J = rig.map, feet = [];
    for (const [side, sx] of [["R", -1], ["L", 1]]) {
      const arm = chest.bone("arm" + side, sx * SHX, SHY - 1.0, 0), elb = arm.bone("elb" + side, 0, -0.29, 0), wr = elb.bone("wrist" + side, 0, -0.21, 0);
      const leg = hips.bone("leg" + side, sx * HX, -0.05, 0), knee = leg.bone("knee" + side, 0, -0.455, 0), foot = knee.bone("foot" + side, 0, -0.365, 0);
      feet.push([foot, sx]);
      // قطع الذراع: مجسّمات مغلقة؛ كل قطعة تتجاوز مفصلها قليلاً وتنتهي بغطاء ناعم فيتداخل الطرفان عند الثني دون فجوة
      // الذراع (جلد) + كمّ قميص مستقل بحافة ثابتة عند الارتفاع نفسه أمام وخلف وعلى الجانبين
      arm.add(CP.limb(S, sx, [sx * SHX, SHY], 1.045, 1.41, 0.075, 0.05, 0.005, SHX, SLA, SHY, false, { tapTop: [0.05, 0.55], tapBot: [0.04, 0.8], fallback: ARM, skinOnly: true }));
      arm.add(CP.limb(S, sx, [sx * SHX, SHY], SLEEVE_Y, 1.425, 0.075, 0.05, 0.005, SHX, SLA, SHY, false, { tapTop: [0.06, 0.5], tapBot: [0.01, 0.94], fallback: SHIRT, redOnly: true, scale: 1.1, M: 48, openBottom: true }));
      // الساعد + الكف قطعة واحدة (بلا وصلة عند الرسغ تسبب خطاً): كف مدوّرة بسماكة أقل من الساعد
      elb.add(CP.limb(S, sx, [sx * SHX, 1.08], 0.835, 1.115, 0.065, 0.042, 0.004, SHX, SLA, SHY, false, { tapTop: [0.04, 0.8], tapBot: [0.03, 0.45], fallback: ARM, skinOnly: true, M: 40 }));
      wr.add(makeHand(sx));
      // قطع الساق: الفخذ يبدأ داخل الحوض (فلا يخترق البطن أو الظهر عند التأرجح) والسماكة من صورة الجانب
      leg.add(CP.limb(S, sx, [sx * HX, 0.905], 0.415, 0.96, 0.085, 0.1, 0.006, HX, SLL, 0.905, true, { tapTop: [0.06, 0.78], tapBot: [0.05, 0.8], fallback: JEANS, yClamp: 0.84 }));
      knee.add(CP.limb(S, sx, [sx * HX, 0.45], 0.07, 0.49, 0.07, 0.07, 0.006, HX, SLL, 0.905, true, { tapTop: [0.05, 0.8], tapBot: [0.03, 0.75], fallback: JEANS, yMin: 0.105 }));
      foot.add(shoe(sx));                                              // الحذاء: إهليلج يُلوَّن بالإسقاط من صور الأمام والخلف والجانب
    }
    // الحوض يقف عند مفصل الورك (لا يمتد على الفخذين) وينتهي بقاع مستدير؛ والجذع يدخل طرفه السفلي داخل الحوض
    hips.add(CP.standing(S, [0, 0.955], -0.21, 0.21, 0.865, 1.03, 0.12, 0.006, { tapBot: [0.06, 0.72], tapTop: [0.05, 0.88], fallback: JEANS, p: 2.4, noSkin: 9 }));
    chest.add(CP.standing(S, [0, 1.0], -0.21, 0.21, 0.925, 1.505, 0.135, 0.006, { tapBot: [0.07, 0.9], tapTop: [0.04, 0.8], fallback: SHIRT, p: 2.6, noSkin: 1.40, hwCap: (y) => (y < 1.25 ? 0.178 + 0.15 * (y - 1.0) : 0.205) }));
    head.add(CP.headMesh(S, 1.52));                                                  // الرأس والعنق والشعر من صور الأمام/الخلف/الجانب

    /* ---- الحركات ---- */
    const names = ["legR", "legL", "kneeR", "kneeL", "footR", "footL", "armR", "armL", "elbR", "elbL", "wristR", "wristL", "chest", "neck", "head", "hips"];
    const cur = {}, tgt = {}; names.forEach((n) => { cur[n] = { x: 0, y: 0, z: 0 }; tgt[n] = { x: 0, y: 0, z: 0 }; });
    let hipDrop = 0, rigPitch = 0, rigY = 0, rigZ = 0, bob = 0;
    let groundK = 0;
    const state = { phase: 0 }, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
    const set = (n, x, y, z) => { tgt[n].x = x; tgt[n].y = y || 0; tgt[n].z = z || 0; };
    // جري/ركض: معاملات مشتركة (سعة الساق، الركبة، الذراع، المرفق، ميل الصدر)
    function gait(s, c, L, K, A, E, lean, tw) {
      set("legR", -L * s - 0.05, 0, -LEG_T); set("legL", L * s - 0.05, 0, LEG_T);
      set("kneeR", 0.3 + K * Math.max(0, c)); set("kneeL", 0.3 + K * Math.max(0, -c));
      set("footR", 0.25 * Math.max(0, -c) - 0.2 * Math.max(0, c)); set("footL", 0.25 * Math.max(0, c) - 0.2 * Math.max(0, -c));
      set("armR", A * s, 0, -ARM_T * 0.8); set("armL", -A * s, 0, ARM_T * 0.8);
      set("elbR", -E - 0.2 * s); set("elbL", -E + 0.2 * s);
      set("chest", lean, tw * s, 0.03 * s); set("head", -lean * 0.6, -tw * 0.7 * s);
    }
    function pose(mode, p, vy, t) {
      const s = Math.sin(p), c = Math.cos(p);
      names.forEach((n) => set(n, 0, 0, 0));
      let pitchT = 0, yT = 0, zT = 0, drop = 0, bobT = 0;
      const idle = () => { const b = Math.sin(t * 2); set("chest", 0.02 * b); set("head", -0.02 * b); set("armR", 0.03, 0, -ARM_T); set("armL", 0.03, 0, ARM_T); set("elbR", -0.12); set("elbL", -0.12); set("kneeR", 0.03); set("kneeL", 0.03); set("legR", 0, 0, -LEG_T); set("legL", 0, 0, LEG_T); };
      if (mode === "idle") idle();
      else if (mode === "walk") {                                // خطوة معتدلة: الساق الأمامية شبه مستقيمة والخلفية تُثنى عند الرفع
        set("legR", -0.42 * s, 0, -LEG_T * 0.9); set("legL", 0.42 * s, 0, LEG_T * 0.9);
        set("kneeR", 0.08 + 0.85 * Math.max(0, c) + 0.1 * Math.max(0, s)); set("kneeL", 0.08 + 0.85 * Math.max(0, -c) + 0.1 * Math.max(0, -s));
        set("footR", 0.12 * Math.max(0, -c) - 0.1 * Math.max(0, s)); set("footL", 0.12 * Math.max(0, c) - 0.1 * Math.max(0, -s));
        set("armR", 0.4 * s, 0, -ARM_T * 0.9); set("armL", -0.4 * s, 0, ARM_T * 0.9);
        set("elbR", -0.25 - 0.12 * Math.max(0, -s)); set("elbL", -0.25 - 0.12 * Math.max(0, s));
        set("chest", 0.04, 0.07 * s, 0.015 * s); set("head", 0, -0.05 * s); drop = 0; bobT = 0;
      } else if (mode === "jog") { gait(s, c, 0.7, 1.1, 0.8, 1.15, 0.12, 0.1); drop = 0; bobT = 0; }
      else if (mode === "sprint") { gait(s, c, 0.9, 1.35, 1.0, 1.45, 0.24, 0.14); drop = 0; bobT = 0; }
      else if (mode === "jump") {
        const k = clamp((vy / 600 + 1) / 2, 0, 1);              // 1 = صعود، 0 = هبوط
        set("armR", lerp(-0.5, -2.7, k), 0, lerp(-1.25, -0.25, k)); set("armL", lerp(-0.5, -2.7, k), 0, lerp(1.25, 0.25, k));
        set("elbR", lerp(-0.3, -0.5, k)); set("elbL", lerp(-0.3, -0.5, k));
        set("legR", lerp(-0.4, -0.95, k), 0, -LEG_T); set("legL", lerp(-0.1, 0.15, k), 0, LEG_T);
        set("kneeR", lerp(0.7, 1.35, k)); set("kneeL", lerp(0.25, 0.7, k));
        set("footR", lerp(0.5, -0.3, k)); set("footL", lerp(0.3, -0.2, k)); set("chest", lerp(0.18, 0.04, k)); set("head", lerp(0.05, -0.2, k));
      } else if (mode === "prone") {
        pitchT = 1.46; zT = -0.55; yT = 0.17;
        set("armR", -2.75 + 0.55 * s, 0, -0.28); set("armL", -2.75 - 0.55 * s, 0, 0.28);
        set("elbR", -0.9 + 0.5 * Math.max(0, -s)); set("elbL", -0.9 + 0.5 * Math.max(0, s));
        set("legR", 0.25 * s, 0, -0.12); set("legL", -0.25 * s, 0, 0.12);
        set("kneeR", 0.25 + 0.5 * Math.max(0, s)); set("kneeL", 0.25 + 0.5 * Math.max(0, -s));
        set("footR", 0.6); set("footL", 0.6); set("head", -1.15 + 0.05 * Math.sin(t * 2)); set("chest", -0.1);
      } else if (mode === "salute") {                            // إلقاء التحية: الذراع اليمنى مرفوعة تلوّح
        idle();
        set("armR", 0, 0.3, -2.45 + 0.05 * Math.sin(t * 3)); set("elbR", -0.35, 0, -0.45 + 0.55 * Math.sin(t * 9)); set("wristR", 0, 0, 0.25 * Math.sin(t * 9 + 1));
        set("chest", 0.02, -0.18, -0.04); set("head", -0.04, 0.22, 0.08); set("armL", 0.03, 0, 0.1);
      }
      return { pitchT, yT, zT, drop, bobT };
    }
    const _m = new T.Matrix4(), _inv = new T.Matrix4(), _ex = new T.Vector3(), _ey = new T.Vector3(), _ez = new T.Vector3(), _o = new T.Vector3();
    function footLowest() {                                       // أدنى نقطة للحذاءين في فضاء الجذر (إهليلج الحذاء: 0.052/0.042/0.14 ومركزه (0,-0.04,0.02))
      root.updateMatrixWorld(true); _inv.copy(root.matrixWorld).invert(); let low = 1e9;
      for (const [f] of feet) {
        _m.multiplyMatrices(_inv, f.matrixWorld); _ex.setFromMatrixColumn(_m, 0); _ey.setFromMatrixColumn(_m, 1); _ez.setFromMatrixColumn(_m, 2); _o.setFromMatrixColumn(_m, 3);
        const cy = _o.y - 0.052 * _ey.y + 0.045 * _ez.y, h = Math.hypot(0.05 * _ex.y, 0.03 * _ey.y, 0.135 * _ez.y);
        low = Math.min(low, cy - h);
      }
      return low;
    }
    function animate(dt, mode, phaseRate, vy, time) {
      state.phase += phaseRate * dt;
      const o = pose(mode, state.phase, vy, time), k = Math.min(1, dt * 16);
      for (const n of names) { const a = cur[n], b = tgt[n]; a.x += (b.x - a.x) * k; a.y += (b.y - a.y) * k; a.z += (b.z - a.z) * k; J[n].rot(a.x, a.y, a.z); }
      const kk = Math.min(1, dt * 10);
      rigPitch += (o.pitchT - rigPitch) * kk; rigY += (o.yT - rigY) * kk; rigZ += (o.zT - rigZ) * kk; hipDrop += (o.drop - hipDrop) * kk; bob += (o.bobT - bob) * Math.min(1, dt * 20);
      rig.rot(rigPitch, 0, 0); rig.position.set(0, rigY, rigZ); J.hips.position.y = 0.955 - hipDrop + bob;
      // تلامس الأرض: يُخفض الحوض/يُرفع بحيث تلامس أدنى قدم الأرض تماماً (لا غوص ولا طفو ولا اختراق للجسم)
      const upright = mode === "idle" || mode === "walk" || mode === "jog" || mode === "sprint" || mode === "salute";
      groundK += ((upright ? 1 : 0) - groundK) * Math.min(1, dt * 12);
      if (groundK > 0.01) { const adj = footLowest(); J.hips.position.y += clamp(-adj, -0.3, 0.12) * groundK; }
    }
    return { root, animate, skin, parts: J, skeleton: rig, state };
  }
  window.createCharacter = createCharacter;
})();

/* =============================================================================
   اللعبة: عالم مفتوح داخل مبنى ضخم — شخصيتك تمشي وتركض وتقفز وتنبطح.
   مهمتك: اجمع كل «نوى الطاقة» المتوهجة المنتشرة في الغرف والممرات.
   ============================================================================= */
(function () {
  "use strict";
  const T = THREE, S = 171, D = Math.PI / 180;
  const isTouch = "ontouchstart" in window || navigator.maxTouchPoints > 0;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const CFG = { WALK: 230, RUN: 400, SPRINT: 640, CRAWL: 95, JUMP: 950, GRAV: 2500, CAM: 430 };

  /* ---------- المحرّك ---------- */
  const renderer = new T.WebGLRenderer({ antialias: !isTouch, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isTouch ? 1.5 : 2));
  renderer.outputEncoding = T.sRGBEncoding;
  renderer.domElement.style.cssText = "position:fixed;inset:0;width:100%;height:100%;display:block;touch-action:none";
  document.body.appendChild(renderer.domElement);
  const scene = new T.Scene(); scene.background = new T.Color(0x030305);
  const camera = new T.PerspectiveCamera(70, 1, 6, 9000);
  function resize() {
    const w = innerWidth, h = innerHeight, asp = w / h;
    renderer.setSize(w, h, false); camera.aspect = asp;
    camera.fov = asp >= 1 ? 68 : 2 * Math.atan(Math.tan(34 * D) / asp) / D;       // على الجوال العمودي: نحافظ على العرض
    camera.updateProjectionMatrix();
  }
  addEventListener("resize", resize); resize();

  /* ---------- الواجهة ---------- */
  const css = document.createElement("style");
  css.textContent =
    "html,body{margin:0;height:100%;overflow:hidden;background:#000;font-family:Tahoma,Arial,sans-serif;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}" +
    ".hud{position:fixed;z-index:5;color:#fff;direction:rtl;pointer-events:none;text-shadow:0 1px 3px #000}" +
    "#cnt{top:8px;right:10px;background:rgba(15,15,20,.72);border:1px solid rgba(255,204,0,.55);border-radius:10px;padding:6px 12px;font-size:15px;line-height:1.5;min-width:110px}" +
    "#cnt b{color:#ffd23c}#st{color:#7fe3ff;font-weight:bold}" +
    "#mini{top:8px;left:8px;border:1px solid rgba(255,255,255,.35);border-radius:8px;background:rgba(0,0,0,.55)}" +
    "#msg{left:50%;top:22%;transform:translateX(-50%);font-size:20px;font-weight:bold;color:#ffe27a;opacity:0;transition:opacity .4s;text-align:center;white-space:nowrap}" +
    ".btn{position:fixed;z-index:9;display:flex;align-items:center;justify-content:center;border-radius:50%;background:rgba(255,255,255,.14);border:2px solid rgba(255,255,255,.4);color:#fff;font:bold 15px Tahoma,Arial;touch-action:none;direction:rtl;text-align:center;line-height:1.1}" +
    ".btn.on{background:rgba(255,200,0,.5);border-color:#ffd23c}" +
    "#ov{position:fixed;inset:0;z-index:30;background:rgba(5,6,10,.93);display:flex;flex-direction:column;align-items:center;justify-content:center;color:#ddd;direction:rtl;text-align:center;padding:16px;box-sizing:border-box}" +
    "#ov h1{margin:0 0 6px;color:#ffd23c;font-size:28px}#ov p{margin:6px 0;font-size:15px;line-height:1.7;max-width:480px}" +
    "#go{margin-top:14px;font:bold 22px Tahoma,Arial;padding:12px 40px;border-radius:12px;border:2px solid #ffd23c;background:#2b2200;color:#ffd23c}" +
    "#go[disabled]{opacity:.5}kbd{background:#eee;color:#444;border-radius:4px;padding:1px 6px;font:bold 13px Arial}";
  document.head.appendChild(css);
  const mkDiv = (id, cls, html) => { const d = document.createElement("div"); if (id) d.id = id; d.className = cls || ""; if (html) d.innerHTML = html; document.body.appendChild(d); return d; };
  const cntEl = mkDiv("cnt", "hud", "⚡ النوى: <b id='cn'>0</b> / <span id='ct'>0</span><br>⏱ <span id='tm'>0:00</span><br>الحالة: <span id='st'>وقوف</span>");
  const mini = document.createElement("canvas"); mini.id = "mini"; mini.className = "hud"; mini.width = 150; mini.height = 100; document.body.appendChild(mini);
  const msgEl = mkDiv("msg", "hud", "");
  const ov = mkDiv("ov", "",
    "<h1>المبنى اللانهائي</h1><p>مبنى ضخم من غرف متشابهة (أنابيب، براميل، صناديق، أضواء ملوّنة) تربطها ممرات طويلة.<br>اجمع كل <b style='color:#7fe3ff'>نوى الطاقة</b> المتوهجة — بعضها فوق الصناديق وعلى المنصات!</p>" +
    (isTouch ? "<p>🕹 العصا اليسرى: حركة &nbsp;|&nbsp; اسحب باليمين: الكاميرا<br>أزرار: <b>قفز</b> · <b>ركض/جري</b> · <b>انبطاح</b> · <b>تحية</b></p>"
             : "<p><kbd>W A S D</kbd> حركة &nbsp; <kbd>Shift</kbd> ركض &nbsp; <kbd>Space</kbd> قفز &nbsp; <kbd>C</kbd> انبطاح &nbsp; <kbd>F</kbd> جري &nbsp; <kbd>H</kbd> تحية<br>الفأرة: الكاميرا (انقر على الشاشة لتفعيلها)</p>") +
    "<button id='go' disabled>جارٍ التحميل…</button>");
  const $ = (id) => document.getElementById(id);

  /* ---------- مدخلات ---------- */
  const keys = {}, inp = { jx: 0, jy: 0, jump: false, run: false, sprint: false, prone: false };
  const keyMap = { KeyW: "w", ArrowUp: "w", KeyS: "s", ArrowDown: "s", KeyA: "a", ArrowLeft: "a", KeyD: "d", ArrowRight: "d" };
  let jumpQueued = false, proneQueued = false, saluteQueued = false, started = false;
  addEventListener("keydown", (e) => {
    if (!started) return;
    const k = keyMap[e.code]; if (k) { keys[k] = 1; e.preventDefault(); }
    if (e.code === "Space") { if (!keys.space) jumpQueued = true; keys.space = 1; e.preventDefault(); }
    if (e.code === "ShiftLeft" || e.code === "ShiftRight") keys.shift = 1;
    if (e.code === "KeyF" && !e.repeat) inp.sprint = !inp.sprint;
    if ((e.code === "KeyH" || e.code === "KeyG") && !e.repeat) saluteQueued = true;
    if ((e.code === "KeyC" || e.code === "KeyZ") && !e.repeat) proneQueued = true;
  });
  addEventListener("keyup", (e) => {
    const k = keyMap[e.code]; if (k) keys[k] = 0;
    if (e.code === "Space") keys.space = 0;
    if (e.code === "ShiftLeft" || e.code === "ShiftRight") keys.shift = 0;
  });
  let cyaw = Math.PI / 2, cpitch = 0.28;
  function look(dx, dy) { cyaw -= dx * 0.0062; cpitch = clamp(cpitch + dy * 0.0052, -0.4, 1.2); }
  renderer.domElement.addEventListener("click", () => { if (started && !isTouch && renderer.domElement.requestPointerLock) renderer.domElement.requestPointerLock(); });
  addEventListener("mousemove", (e) => { if (document.pointerLockElement === renderer.domElement) look(e.movementX, e.movementY); });
  let drag = null;
  renderer.domElement.addEventListener("mousedown", (e) => { drag = [e.clientX, e.clientY]; });
  addEventListener("mouseup", () => (drag = null));
  addEventListener("mousemove", (e) => { if (drag && document.pointerLockElement !== renderer.domElement) { look(e.clientX - drag[0], e.clientY - drag[1]); drag = [e.clientX, e.clientY]; } });

  if (isTouch) {
    const joy = mkDiv("", "", ""); joy.style.cssText = "position:fixed;left:22px;bottom:26px;width:140px;height:140px;border-radius:50%;background:rgba(255,255,255,.1);border:2px solid rgba(255,255,255,.28);z-index:9;touch-action:none";
    const th = document.createElement("div"); th.style.cssText = "position:absolute;left:50%;top:50%;width:58px;height:58px;margin:-29px 0 0 -29px;border-radius:50%;background:rgba(255,204,0,.5)"; joy.appendChild(th);
    let jid = null;
    const jset = (e) => {
      const r = joy.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; let x = e.clientX - cx, y = e.clientY - cy; const R = 60, d = Math.hypot(x, y);
      if (d > R) { x = x / d * R; y = y / d * R; }
      th.style.transform = `translate(${x}px,${y}px)`; inp.jx = x / R; inp.jy = -y / R;
    };
    joy.addEventListener("pointerdown", (e) => { jid = e.pointerId; joy.setPointerCapture(jid); jset(e); e.preventDefault(); });
    joy.addEventListener("pointermove", (e) => { if (e.pointerId === jid) jset(e); });
    const jend = (e) => { if (e.pointerId === jid) { jid = null; th.style.transform = ""; inp.jx = inp.jy = 0; } };
    joy.addEventListener("pointerup", jend); joy.addEventListener("pointercancel", jend);
    const lz = mkDiv("", "", ""); lz.style.cssText = "position:fixed;top:0;right:0;width:58%;height:100%;z-index:8;touch-action:none";
    let lid = null, lp = null;
    lz.addEventListener("pointerdown", (e) => { lid = e.pointerId; lz.setPointerCapture(lid); lp = [e.clientX, e.clientY]; e.preventDefault(); });
    lz.addEventListener("pointermove", (e) => { if (e.pointerId === lid && lp) { look(e.clientX - lp[0], e.clientY - lp[1]); lp = [e.clientX, e.clientY]; } });
    const lend = (e) => { if (e.pointerId === lid) { lid = null; lp = null; } };
    lz.addEventListener("pointerup", lend); lz.addEventListener("pointercancel", lend);
    const mkBtn = (txt, css) => { const b = mkDiv("", "btn", txt); b.style.cssText += css; return b; };
    const bj = mkBtn("قفز", "right:22px;bottom:34px;width:86px;height:86px");
    const br = mkBtn("ركض", "right:122px;bottom:24px;width:66px;height:66px");
    const bp = mkBtn("انبطاح", "right:26px;bottom:140px;width:70px;height:70px");
    bj.addEventListener("pointerdown", (e) => { jumpQueued = true; bj.classList.add("on"); e.preventDefault(); });
    const bjUp = () => bj.classList.remove("on"); bj.addEventListener("pointerup", bjUp); bj.addEventListener("pointercancel", bjUp);
    let gt = 0; br.addEventListener("pointerdown", (e) => { gt = (gt + 1) % 3; inp.run = gt === 1; inp.sprint = gt === 2; br.textContent = gt === 2 ? "جري" : "ركض"; br.classList.toggle("on", gt > 0); if (gt) { proneOff = true; } e.preventDefault(); });
    bp.addEventListener("pointerdown", (e) => { proneQueued = true; e.preventDefault(); });
    const bs = mkBtn("تحية", "right:200px;bottom:34px;width:60px;height:60px"); bs.addEventListener("pointerdown", (e) => { saluteQueued = true; e.preventDefault(); });
    window.__ui = { br, bp };
  }

  /* ---------- صوت ---------- */
  let actx = null;
  function audio() { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === "suspended") actx.resume(); } catch (e) {} }
  function step(vol, f) {
    if (!actx) return;
    try {
      const n = (actx.sampleRate * 0.05) | 0, buf = actx.createBuffer(1, n, actx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
      const s = actx.createBufferSource(), g = actx.createGain(), fl = actx.createBiquadFilter();
      fl.type = "lowpass"; fl.frequency.value = f; g.gain.value = vol; s.buffer = buf; s.connect(fl); fl.connect(g); g.connect(actx.destination); s.start();
    } catch (e) {}
  }
  function beep(freq, dur, vol) {
    if (!actx) return;
    try {
      const o = actx.createOscillator(), g = actx.createGain(); o.type = "triangle"; o.frequency.value = freq;
      o.frequency.exponentialRampToValueAtTime(freq * 2, actx.currentTime + dur);
      g.gain.setValueAtTime(vol, actx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + dur);
      o.connect(g); g.connect(actx.destination); o.start(); o.stop(actx.currentTime + dur);
    } catch (e) {}
  }

  /* ---------- التشغيل ---------- */
  (async function main() {
    const world = await buildWorld(scene);
    const hero = await createCharacter();
    const actor = new T.Group(); actor.scale.setScalar(S); actor.add(hero.root); scene.add(actor);

    // إضاءة الشخصية: ضوء محيط يتلوّن بإضاءة الغرفة + ضوء علوي
    const amb = new T.AmbientLight(0xffffff, 1); scene.add(amb);
    const sun = new T.DirectionalLight(0xffffff, 0.55); sun.position.set(0.4, 1, 0.6); scene.add(sun);
    // ظل دائري تحت الشخصية
    const sc = document.createElement("canvas"); sc.width = sc.height = 64;
    { const x = sc.getContext("2d"), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, "rgba(0,0,0,.65)"); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }
    const blob = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: new T.CanvasTexture(sc), transparent: true, depthWrite: false }));
    blob.rotation.x = -Math.PI / 2; scene.add(blob);

    // نوى الطاقة
    const coreGeo = new T.OctahedronGeometry(26, 0);
    const glowC = document.createElement("canvas"); glowC.width = glowC.height = 64;
    { const x = glowC.getContext("2d"), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, "rgba(160,240,255,1)"); g.addColorStop(0.4, "rgba(60,180,255,.45)"); g.addColorStop(1, "rgba(0,100,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }
    const glowTex = new T.CanvasTexture(glowC);
    const cores = world.coreSpots.map((c) => {
      const g = new T.Group();
      const m = new T.Mesh(coreGeo, new T.MeshBasicMaterial({ color: 0x7fe9ff })); g.add(m);
      const s = new T.Sprite(new T.SpriteMaterial({ map: glowTex, blending: T.AdditiveBlending, depthWrite: false, transparent: true })); s.scale.set(130, 130, 1); g.add(s);
      g.position.set(c.x, c.y, c.z); scene.add(g); return { g, m, x: c.x, y: c.y, z: c.z, got: false, ph: Math.random() * 6 };
    });
    const rings = [];
    let collected = 0; $("ct").textContent = cores.length;

    /* ---------- حالة اللاعب ---------- */
    const P = { x: world.spawn.x, y: 0, z: world.spawn.z, vy: 0, vx: 0, vz: 0, yaw: world.spawn.yaw, grounded: true, prone: false, gh: 0 };
    cyaw = world.spawn.yaw;
    let proneOff = false, saluteT = 0, focusY = 220, time = 0, last = performance.now(), mode = "idle", t0 = 0, won = false, stepSide = 0;
    const col = world.colliders;

    function groundAt(x, z, y, r) {
      let gh = 0;
      for (let i = 0; i < col.length; i++) {
        const c = col[i];
        if (c.top > y + 40 || c.top <= gh) continue;
        if (x > c.x0 - r * 0.3 && x < c.x1 + r * 0.3 && z > c.z0 - r * 0.3 && z < c.z1 + r * 0.3) gh = c.top;
      }
      return gh;
    }
    function resolve(r) {
      for (let i = 0; i < col.length; i++) {
        const c = col[i];
        if (P.y + 40 >= c.top) continue;
        const cx = clamp(P.x, c.x0, c.x1), cz = clamp(P.z, c.z0, c.z1), dx = P.x - cx, dz = P.z - cz, d2 = dx * dx + dz * dz;
        if (d2 < r * r) {
          if (d2 > 1e-6) { const d = Math.sqrt(d2), k = (r - d) / d; P.x += dx * k; P.z += dz * k; }
          else {
            const l = P.x - c.x0, rr = c.x1 - P.x, t = P.z - c.z0, b = c.z1 - P.z, m = Math.min(l, rr, t, b);
            if (m === l) P.x = c.x0 - r; else if (m === rr) P.x = c.x1 + r; else if (m === t) P.z = c.z0 - r; else P.z = c.z1 + r;
          }
        }
      }
    }
    function ceilAt(x, z) { const zn = world.zoneAt(x, z); return zn ? zn.h : 460; }

    function showMsg(t, ms) { msgEl.textContent = t; msgEl.style.opacity = 1; clearTimeout(showMsg.t); showMsg.t = setTimeout(() => (msgEl.style.opacity = 0), ms || 1600); }
    const fmt = (s) => ((s / 60) | 0) + ":" + String((s | 0) % 60).padStart(2, "0");

    function drawMini() {
      const x = mini.getContext("2d"), W = mini.width, H = mini.height, b = world.bounds, sx = (W - 8) / (b.x1 - b.x0), sz = (H - 8) / (b.z1 - b.z0);
      x.clearRect(0, 0, W, H);
      const X = (v) => 4 + (v - b.x0) * sx, Zz = (v) => 4 + (v - b.z0) * sz;
      x.fillStyle = "#3b4a63"; world.corridors.forEach((c) => x.fillRect(X(c.x0) - 1, Zz(c.z0) - 1, Math.max(2, (c.x1 - c.x0) * sx + 2), Math.max(2, (c.z1 - c.z0) * sz + 2)));
      world.rooms.forEach((r) => { x.fillStyle = "rgb(" + r.col.map((v) => (v * 200) | 0).join(",") + ")"; x.fillRect(X(r.x0), Zz(r.z0), (r.x1 - r.x0) * sx, (r.z1 - r.z0) * sz); });
      x.fillStyle = "#7fe9ff"; cores.forEach((c) => { if (!c.got) x.fillRect(X(c.x) - 1, Zz(c.z) - 1, 3, 3); });
      const px = X(P.x), pz = Zz(P.z); x.fillStyle = "#fff"; x.strokeStyle = "#f33"; x.lineWidth = 2;
      x.beginPath(); x.arc(px, pz, 3.5, 0, 7); x.fill();
      x.beginPath(); x.moveTo(px, pz); x.lineTo(px + Math.sin(P.yaw) * 10, pz + Math.cos(P.yaw) * 10); x.stroke();
    }

    /* ---------- تحديث كل إطار ---------- */
    function update(dt) {
      time += dt;
      // قرارات الإدخال
      if (proneQueued) { proneQueued = false; P.prone = !P.prone; if (P.prone) { inp.run = false; inp.sprint = false; if (window.__ui) window.__ui.br.classList.remove("on"); } }
      if (window.__ui) window.__ui.bp.classList.toggle("on", P.prone);
      let wantJump = jumpQueued; jumpQueued = false;
      if (wantJump && P.prone) { P.prone = false; wantJump = false; }
      if (proneOff) { proneOff = false; if (P.prone) P.prone = false; }
      if (saluteQueued) { saluteQueued = false; if (P.grounded && !P.prone) saluteT = 2.6; }
      const sprint = inp.sprint && !P.prone, run = (keys.shift || inp.run || sprint) && !P.prone;

      // اتجاه الحركة نسبةً إلى الكاميرا
      let ix = (keys.d ? 1 : 0) - (keys.a ? 1 : 0) + inp.jx, iy = (keys.w ? 1 : 0) - (keys.s ? 1 : 0) + inp.jy;
      const mag = Math.min(1, Math.hypot(ix, iy)); { const hh = Math.max(1, Math.hypot(ix, iy)); ix /= hh; iy /= hh; }
      const fx = Math.sin(cyaw), fz = Math.cos(cyaw), rx = -fz, rz = fx;
      let dx = fx * iy + rx * ix, dz = fz * iy + rz * ix; const dl = Math.hypot(dx, dz);
      const top = P.prone ? CFG.CRAWL : sprint ? CFG.SPRINT : run ? CFG.RUN : CFG.WALK;
      const tv = mag > 0.08 ? top * Math.min(1, mag * 1.15) : 0;
      const tx = dl > 0.001 ? (dx / dl) * tv : 0, tz = dl > 0.001 ? (dz / dl) * tv : 0;
      const acc = Math.min(1, dt * (P.grounded ? 12 : 3.2));
      P.vx += (tx - P.vx) * acc; P.vz += (tz - P.vz) * acc;
      if (dl > 0.001 && mag > 0.08) {
        const ta = Math.atan2(dx, dz); let da = ta - P.yaw; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
        P.yaw += da * Math.min(1, dt * 14);
      }
      // قفز
      if (wantJump && P.grounded) { P.vy = CFG.JUMP; P.grounded = false; step(0.25, 900); }
      // حركة أفقية بخطوات صغيرة + تصادم
      const r = P.prone ? 17 : 24, hs = Math.hypot(P.vx, P.vz), n = Math.max(1, Math.ceil((hs * dt) / 10));
      for (let i = 0; i < n; i++) { P.x += (P.vx * dt) / n; P.z += (P.vz * dt) / n; resolve(r); }
      // رأسياً
      const gh = groundAt(P.x, P.z, P.y, r); P.gh = gh;
      if (P.grounded) { if (P.y - gh > 40) P.grounded = false; else P.y = gh; }
      if (!P.grounded) {
        P.vy -= CFG.GRAV * dt; P.y += P.vy * dt;
        if (P.y <= gh && P.vy <= 0) { if (P.vy < -500) step(0.3, 700); P.y = gh; P.vy = 0; P.grounded = true; }
        const cl = ceilAt(P.x, P.z) - 310; if (P.y > cl && P.vy > 0) { P.y = cl; P.vy = 0; }
      }
      // وضع الحركة + الطور
      const h2 = Math.hypot(P.vx, P.vz);
      if (h2 > 35 || !P.grounded || P.prone) saluteT = 0; else saluteT = Math.max(0, saluteT - dt);
      mode = !P.grounded ? "jump" : P.prone ? "prone" : h2 > 520 ? "sprint" : h2 > 300 ? "jog" : h2 > 35 ? "walk" : saluteT > 0 ? "salute" : "idle";
      const rate = mode === "prone" ? (h2 / CFG.CRAWL) * 4.2 : mode === "sprint" ? 11.5 : mode === "jog" ? 8.5 : mode === "walk" ? h2 * 0.026 : 0;
      const oldPh = hero.state.phase;
      hero.animate(dt, mode, rate, P.vy, time);
      if (P.grounded && (mode === "walk" || mode === "jog" || mode === "sprint") && Math.floor(hero.state.phase / Math.PI) !== Math.floor(oldPh / Math.PI)) { stepSide ^= 1; step(mode === "walk" ? 0.12 : 0.22, mode === "walk" ? 1000 + stepSide * 300 : 1500); }
      $("st").textContent = { idle: "وقوف", walk: "مشي", jog: "ركض", sprint: "جري", jump: "قفز", prone: "انبطاح", salute: "تحية" }[mode];
      // العرض
      actor.position.set(P.x, P.y, P.z); actor.rotation.y = P.yaw;
      const zone = world.zoneAt(P.x, P.z), lc = world.lightAt(zone, P.x, P.y + 200, P.z);
      amb.color.setRGB(clamp(0.38 + lc[0] * 0.75, 0, 1.4), clamp(0.38 + lc[1] * 0.75, 0, 1.4), clamp(0.38 + lc[2] * 0.75, 0, 1.4));
      const hAbove = P.y - gh;
      blob.position.set(P.x, gh + 1.5, P.z); const bs = (P.prone ? 190 : 100) * (1 - Math.min(0.6, hAbove / 500)); blob.scale.set(bs, bs * (P.prone ? 2.2 : 1), 1); blob.rotation.z = -P.yaw + Math.PI;
      blob.material.opacity = 1 - Math.min(0.7, hAbove / 400);
      // الكاميرا
      const fy = P.prone ? 80 : 225; focusY += (fy - focusY) * Math.min(1, dt * 6);
      const fyW = P.y + focusY, dist = P.prone ? 300 : CFG.CAM;
      const cp = Math.cos(cpitch), sp = Math.sin(cpitch);
      let wantX = P.x - Math.sin(cyaw) * cp * dist, wantZ = P.z - Math.cos(cyaw) * cp * dist, wantY = fyW + sp * dist;
      // تصادم الكاميرا مع الجدران (شعاع ثنائي الأبعاد ضد المستطيلات)
      let tmin = 1; const ddx = wantX - P.x, ddz = wantZ - P.z, pad = 28;
      for (let i = 0; i < col.length; i++) {
        const c = col[i]; if (c.top < wantY - 30 && c.top < fyW) continue;
        const x0 = c.x0 - pad, x1 = c.x1 + pad, z0 = c.z0 - pad, z1 = c.z1 + pad;
        if ((P.x < x0 && wantX < x0) || (P.x > x1 && wantX > x1) || (P.z < z0 && wantZ < z0) || (P.z > z1 && wantZ > z1)) continue;
        let a = 0, b = 1, ok = true;
        for (const [o, d, lo, hi] of [[P.x, ddx, x0, x1], [P.z, ddz, z0, z1]]) {
          if (Math.abs(d) < 1e-6) { if (o < lo || o > hi) { ok = false; break; } }
          else { let t1 = (lo - o) / d, t2 = (hi - o) / d; if (t1 > t2) { const q = t1; t1 = t2; t2 = q; } a = Math.max(a, t1); b = Math.min(b, t2); if (a > b) { ok = false; break; } }
        }
        if (ok && a > 0 && a < tmin) tmin = a;
      }
      tmin = Math.max(0.12, tmin - 0.02);
      const cx = P.x + ddx * tmin, cz = P.z + ddz * tmin; let cy = fyW + (wantY - fyW) * tmin;
      cy = clamp(cy, 22, ceilAt(cx, cz) - 22);
      camera.position.set(cx, cy, cz); camera.lookAt(P.x, fyW + 10, P.z);
      // النوى
      for (const c of cores) {
        if (c.got) continue;
        c.m.rotation.y = time * 2 + c.ph; c.m.rotation.x = 0.4; c.g.position.y = c.y + Math.sin(time * 2.4 + c.ph) * 9;
        if (Math.abs(P.x - c.x) < 70 && Math.abs(P.z - c.z) < 70 && P.y + 20 < c.y + 50 && P.y + 260 > c.y - 20) {
          c.got = true; scene.remove(c.g); collected++; $("cn").textContent = collected; audio(); beep(660, 0.25, 0.2);
          rings.push({ x: c.x, y: c.y, z: c.z, t: 0 });
          if (collected === cores.length) { won = true; showMsg("🎉 جمعت كل النوى في " + fmt(time) + " — أحسنت!", 9000); beep(880, 0.6, 0.25); }
          else showMsg("⚡ " + collected + " / " + cores.length, 900);
        }
      }
      for (let i = rings.length - 1; i >= 0; i--) {
        const R = rings[i]; R.t += dt;
        if (!R.s) { R.s = new T.Sprite(new T.SpriteMaterial({ map: glowTex, blending: T.AdditiveBlending, depthWrite: false, transparent: true })); R.s.position.set(R.x, R.y, R.z); scene.add(R.s); }
        R.s.scale.setScalar(130 + R.t * 700); R.s.material.opacity = Math.max(0, 1 - R.t / 0.5);
        if (R.t > 0.5) { scene.remove(R.s); R.s.material.dispose(); rings.splice(i, 1); }
      }
      if (!won) $("tm").textContent = fmt(time);
    }
    function frame(now) {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (started) update(dt);
      else { camera.position.set(P.x - 300, 300, P.z + 500); camera.lookAt(P.x + 400, 150, P.z); }
      renderer.render(scene, camera);
      if (started && ((now / 100) | 0) % 2 === 0) drawMini();
    }
    window.__game = { P, world, scene, camera, hero, cores, CFG, renderer, get mode() { return mode; }, set cyaw(v) { cyaw = v; }, set cpitch(v) { cpitch = v; }, tick(dt) { started = true; update(dt); renderer.render(scene, camera); drawMini(); }, stop() { renderer.setAnimationLoop(null); }, keys, inp, queueJump() { jumpQueued = true; }, queueProne() { proneQueued = true; }, start() { go.onclick(); } };
    const go = $("go"); go.disabled = false; go.textContent = "ابدأ اللعب";
    go.onclick = () => { started = true; ov.remove(); audio(); last = performance.now(); if (!isTouch && renderer.domElement.requestPointerLock) { try { renderer.domElement.requestPointerLock(); } catch (e) {} } showMsg(isTouch ? "اجمع النوى المتوهجة ⚡" : "اجمع النوى المتوهجة ⚡ — C للانبطاح", 2600); };
    renderer.setAnimationLoop(frame);
  })().catch((e) => { document.body.insertAdjacentHTML("beforeend", "<pre style='position:fixed;z-index:99;top:0;left:0;color:#f66;background:#000;padding:10px;font-size:12px;white-space:pre-wrap'>خطأ: " + e.message + "\n" + e.stack + "</pre>"); console.error(e); });
})();

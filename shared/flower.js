// The language of love — interactive flower made of "I love you" phrases.
// Canvas 2D text particles only (no per-sentence DOM elements).
(function () {
  "use strict";
  var TOTAL_SENTENCES = 22186;
  var PARTICLE_COUNT = 3200; // rendered text particles; the counter maps progress to 22,186
  var PALETTES = {
    pink:   ["#ff5fa8", "#ff7ab8", "#ff9ec7", "#ffc2dd", "#e84393"],
    red:    ["#e2231a", "#ff4d42", "#ff7a6b", "#ffb3ab", "#c1121f"],
    purple: ["#a855f7", "#c084fc", "#d8b4fe", "#e9d5ff", "#7e22ce"],
    gold:   ["#f5b942", "#ffcf6b", "#ffe29a", "#fff3c4", "#d97706"]
  };
  var GREENS = ["#22c55e", "#4ade80", "#86efac", "#16a34a"];
  var STAGES = { bud: 0.18, stem: 0.42, bloom: 0.85, quote: 1.0 };

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function ease(t) { return t * t * (3 - 2 * t); }
  function fmt(n) { return n.toLocaleString("en-US"); }

  window.initFlower = function (root, options) {
    options = options || {};
    var data = options.data || window.LANGUAGE_DATA || [{ lang: "English", text: "I love you" }];
    var kicker = options.kicker || ("I love you × " + fmt(TOTAL_SENTENCES));
    var titleHtml = options.titleHtml || 'the language<br>of <span class="love">love</span>';
    var ariaLabel = options.ariaLabel || "A flower formed from I love you phrases in many languages";
    var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    root.innerHTML =
      '<div class="stage-wrap">' +
        '<canvas id="flowerCanvas" aria-label="' + ariaLabel + '"></canvas>' +
        '<div class="counters">sentences <b data-c="sent">0</b> / ' + fmt(TOTAL_SENTENCES) +
          '<br>languages <b data-c="lang">0</b> / ' + data.length + '</div>' +
        '<div class="quote-line" data-c="quote"></div>' +
        '<div class="phrase-pop" data-c="pop"><div class="phrase"></div><div class="lang"></div></div>' +
        '<div class="title-block"><div class="kicker">' + kicker + '</div>' +
          '<h1>' + titleHtml + '</h1>' +
          '<span class="sub">&gt;_ ' + data.length + ' languages &middot; one flower &middot; pure code</span></div>' +
        '<div class="controls">' +
          '<div class="row">' +
            '<button type="button" data-act="play">▶ Play</button>' +
            '<button type="button" data-act="replay">↺ Replay</button>' +
            '<input type="range" min="0" max="1000" value="0" data-act="progress" aria-label="Progress">' +
          '</div>' +
          '<div class="row">' +
            Object.keys(STAGES).map(function (s) {
              return '<button type="button" data-stage="' + s + '">' + s + '</button>';
            }).join("") +
            Object.keys(PALETTES).map(function (c) {
              return '<button type="button" class="swatch' + (c === "pink" ? " active" : "") +
                '" data-color="' + c + '" aria-label="' + c + ' flower" title="' + c + '"></button>';
            }).join("") +
            '<label class="toggle"><input type="checkbox" data-act="rotate"' + (reduced ? "" : " checked") + '> auto-rotate</label>' +
          '</div>' +
          '<div class="row">' +
            '<input type="search" list="langList" placeholder="Search a language…" data-act="search" aria-label="Search a language">' +
            '<datalist id="langList">' + data.map(function (d) {
              return '<option value="' + d.lang.replace(/"/g, "&quot;") + '"></option>';
            }).join("") + '</datalist>' +
            '<button type="button" data-act="random">💬 Random phrase</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    var canvas = root.querySelector("#flowerCanvas");
    var ctx = canvas.getContext("2d");
    var sentEl = root.querySelector('[data-c="sent"]');
    var langEl = root.querySelector('[data-c="lang"]');
    var popEl = root.querySelector('[data-c="pop"]');
    var quoteEl = root.querySelector('[data-c="quote"]');
    var playBtn = root.querySelector('[data-act="play"]');
    var progressEl = root.querySelector('[data-act="progress"]');
    var rotateEl = root.querySelector('[data-act="rotate"]');
    var searchEl = root.querySelector('[data-act="search"]');

    // ---- particles -------------------------------------------------------
    var particles = [];
    var seed = 42;
    function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
    for (var i = 0; i < PARTICLE_COUNT; i++) {
      var kindRoll = rnd();
      var kind = kindRoll < 0.76 ? "petal" : (kindRoll < 0.90 ? "stem" : "leaf");
      var tx, ty, tz, threshold;
      if (kind === "petal") {
        var t = Math.sqrt(rnd());
        var theta = i * 2.399963 + rnd() * 0.35;
        var lobe = 0.84 + 0.26 * Math.cos(5 * theta + t * 2.4);
        var r = t * lobe;
        tx = Math.cos(theta) * r * 1.28;
        ty = -0.52 + Math.sin(theta) * r * 0.60;
        tz = (1 - t) * 0.62 - 0.18 + 0.10 * Math.sin(5 * theta);
        threshold = 0.08 + t * 0.72;
      } else if (kind === "stem") {
        var s = rnd();
        tx = 0.13 * Math.sin(s * 2.3) + (rnd() - 0.5) * 0.07;
        ty = 0.02 + s * 1.18;
        tz = (rnd() - 0.5) * 0.10;
        threshold = s * 0.34;
      } else {
        var side = rnd() < 0.5 ? -1 : 1;
        var a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd());
        var lx = Math.cos(a) * rr * 0.36, ly = Math.sin(a) * rr * 0.13;
        var rot = side * -0.5;
        tx = side * 0.40 + lx * Math.cos(rot) - ly * Math.sin(rot);
        ty = 0.62 + lx * Math.sin(rot) + ly * Math.cos(rot);
        tz = (rnd() - 0.5) * 0.12;
        threshold = 0.30 + rnd() * 0.25;
      }
      var entry = data[i % data.length];
      particles.push({
        kind: kind, tx: tx, ty: ty, tz: tz, threshold: threshold,
        sx: (rnd() - 0.5) * 3.2, sy: 0.9 + rnd() * 0.9, sz: (rnd() - 0.5) * 1.4,
        text: entry.text, lang: entry.lang,
        shade: Math.floor(rnd() * 5), greenShade: Math.floor(rnd() * GREENS.length),
        size: 0.75 + rnd() * 0.6, phase: rnd() * Math.PI * 2
      });
    }
    var stars = [];
    for (var si = 0; si < 140; si++) stars.push({ x: rnd(), y: rnd(), r: rnd() * 1.3 + 0.3, a: 0.25 + rnd() * 0.6 });

    // ---- state -----------------------------------------------------------
    var state = {
      progress: reduced ? STAGES.bloom : 0,
      target: null, playing: false, started: false,
      yaw: 0, tilt: 0.32, zoom: 1, color: "pink",
      highlightLang: null, quoteShown: false
    };
    var W = 0, H = 0, DPR = 1;
    function resize() {
      DPR = Math.min(window.devicePixelRatio || 1, 2);
      W = root.clientWidth; H = root.clientHeight;
      canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    }
    window.addEventListener("resize", resize); resize();

    function showPhrase(entry) {
      popEl.querySelector(".phrase").textContent = entry.text;
      popEl.querySelector(".lang").textContent = entry.lang;
      popEl.classList.add("show");
      clearTimeout(showPhrase._t);
      showPhrase._t = setTimeout(function () { popEl.classList.remove("show"); }, 3600);
    }
    function randomPhrase() { showPhrase(data[Math.floor(Math.random() * data.length)]); }

    function setPlaying(on) {
      state.playing = on;
      playBtn.textContent = on ? "⏸ Pause" : "▶ Play";
    }

    // ---- controls --------------------------------------------------------
    playBtn.addEventListener("click", function () {
      if (!state.started) { controller.start(); return; }
      if (state.progress >= 1 && !state.playing) state.progress = 0;
      state.target = null;
      setPlaying(!state.playing);
    });
    root.querySelector('[data-act="replay"]').addEventListener("click", function () {
      state.started = true; state.progress = 0; state.target = null; state.quoteShown = false;
      setPlaying(true);
    });
    progressEl.addEventListener("input", function () {
      state.started = true;
      state.progress = progressEl.value / 1000;
      state.target = null;
    });
    root.querySelectorAll("[data-stage]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.started = true;
        state.target = STAGES[btn.getAttribute("data-stage")];
        setPlaying(false);
        if (btn.getAttribute("data-stage") === "quote") randomPhrase();
      });
    });
    root.querySelectorAll("[data-color]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.color = btn.getAttribute("data-color");
        root.querySelectorAll("[data-color]").forEach(function (b) { b.classList.toggle("active", b === btn); });
      });
    });
    root.querySelector('[data-act="random"]').addEventListener("click", randomPhrase);
    searchEl.addEventListener("input", function () {
      var q = searchEl.value.trim().toLowerCase();
      if (!q) { state.highlightLang = null; return; }
      var hit = data.find(function (d) { return d.lang.toLowerCase() === q; }) ||
                data.find(function (d) { return d.lang.toLowerCase().indexOf(q) === 0; });
      state.highlightLang = hit ? hit.lang : null;
      if (hit && hit.lang.toLowerCase() === q) showPhrase(hit);
    });

    // drag rotate / pinch & wheel zoom / tap for phrase
    var pointers = new Map(), dragDist = 0, lastPinch = 0;
    canvas.addEventListener("pointerdown", function (e) {
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      dragDist = 0;
    });
    canvas.addEventListener("pointermove", function (e) {
      if (!pointers.has(e.pointerId)) return;
      var prev = pointers.get(e.pointerId);
      var dx = e.clientX - prev.x, dy = e.clientY - prev.y;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) {
        dragDist += Math.abs(dx) + Math.abs(dy);
        state.yaw += dx * 0.008;
        state.tilt = clamp(state.tilt + dy * 0.005, -0.15, 1.05);
      } else if (pointers.size === 2) {
        var pts = Array.from(pointers.values());
        var d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (lastPinch) state.zoom = clamp(state.zoom * (d / lastPinch), 0.55, 2.4);
        lastPinch = d; dragDist += 10;
      }
    });
    function endPointer(e) {
      var wasTap = pointers.size === 1 && dragDist < 6;
      pointers.delete(e.pointerId);
      if (pointers.size < 2) lastPinch = 0;
      if (wasTap && e.type === "pointerup") randomPhrase();
    }
    canvas.addEventListener("pointerup", endPointer);
    canvas.addEventListener("pointercancel", endPointer);
    canvas.addEventListener("wheel", function (e) {
      e.preventDefault();
      state.zoom = clamp(state.zoom * (e.deltaY < 0 ? 1.08 : 0.93), 0.55, 2.4);
    }, { passive: false });

    // ---- render ----------------------------------------------------------
    var last = performance.now();
    function frame(now) {
      var dt = Math.min((now - last) / 1000, 0.05); last = now;
      if (state.playing) {
        state.progress = clamp(state.progress + dt / 16, 0, 1);
        if (state.progress >= 1) {
          setPlaying(false);
          if (!state.quoteShown) { state.quoteShown = true; randomPhrase(); }
        }
      } else if (state.target !== null) {
        var diff = state.target - state.progress;
        state.progress += clamp(diff, -dt / 3.2, dt / 3.2);
        if (Math.abs(state.target - state.progress) < 0.002) {
          state.progress = state.target; state.target = null;
        }
      }
      if (rotateEl.checked && !reduced) state.yaw += dt * 0.14;

      sentEl.textContent = fmt(Math.round(state.progress * TOTAL_SENTENCES));
      langEl.textContent = Math.min(data.length, Math.ceil(state.progress * data.length));
      if (document.activeElement !== progressEl) progressEl.value = Math.round(state.progress * 1000);
      root.querySelectorAll("[data-stage]").forEach(function (btn) {
        btn.classList.toggle("active", Math.abs(STAGES[btn.getAttribute("data-stage")] - state.progress) < 0.03);
      });

      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = "#fff";
      stars.forEach(function (st) {
        ctx.globalAlpha = st.a * (0.7 + 0.3 * Math.sin(now / 900 + st.x * 20));
        ctx.beginPath(); ctx.arc(st.x * W, st.y * H, st.r, 0, Math.PI * 2); ctx.fill();
      });
      ctx.globalAlpha = 1;

      var cx = W / 2, cy = H * 0.44;
      var scale = Math.min(W, H) * 0.34 * state.zoom;
      var cosY = Math.cos(state.yaw), sinY = Math.sin(state.yaw);
      var cosX = Math.cos(state.tilt), sinX = Math.sin(state.tilt);
      var bloomOpen = 0.35 + 0.65 * ease(clamp((state.progress - 0.15) / 0.7, 0, 1));
      var palette = PALETTES[state.color];

      var draw = [];
      for (var i = 0; i < particles.length; i++) {
        var p = particles[i];
        var local = ease(clamp((state.progress - p.threshold) / 0.16, 0, 1));
        if (local <= 0) continue;
        var tx = p.tx, ty = p.ty, tz = p.tz;
        if (p.kind === "petal") { tx *= bloomOpen; tz *= bloomOpen; ty = -0.52 + (ty + 0.52) * (0.55 + 0.45 * bloomOpen); }
        var sway = reduced ? 0 : Math.sin(now / 1400 + p.phase) * 0.008;
        var x = p.sx + (tx + sway - p.sx) * local;
        var y = p.sy + (ty - p.sy) * local;
        var z = p.sz + (tz - p.sz) * local;
        var rx = x * cosY - z * sinY;
        var rz = x * sinY + z * cosY;
        var ry = y * cosX - rz * sinX;
        rz = y * sinX + rz * cosX;
        var persp = 1 / (1 + rz * 0.16);
        draw.push({
          p: p, sx: cx + rx * scale * persp, sy: cy + ry * scale * persp,
          z: rz, alpha: local, persp: persp
        });
      }
      draw.sort(function (a, b) { return b.z - a.z; });
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      var baseFont = clamp(Math.min(W, H) / 62, 7, 13);
      for (var j = 0; j < draw.length; j++) {
        var d = draw[j], pt = d.p;
        var highlighted = state.highlightLang && pt.lang === state.highlightLang;
        var dimmed = state.highlightLang && !highlighted;
        ctx.globalAlpha = d.alpha * (dimmed ? 0.13 : 0.92);
        ctx.fillStyle = pt.kind === "petal" ? palette[pt.shade] : GREENS[pt.greenShade];
        var fs = baseFont * pt.size * d.persp * (highlighted ? 1.7 : 1);
        ctx.font = (highlighted ? "700 " : "") + fs.toFixed(1) + "px system-ui, sans-serif";
        ctx.fillText(pt.text, d.sx, d.sy);
      }
      ctx.globalAlpha = 1;
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);

    var controller = {
      start: function () {
        state.started = true;
        if (reduced) { state.progress = Math.max(state.progress, STAGES.bloom); setPlaying(false); }
        else setPlaying(true);
      },
      showQuote: function (text) {
        quoteEl.textContent = text;
        quoteEl.classList.add("show");
      },
      randomPhrase: randomPhrase
    };
    return controller;
  };
})();

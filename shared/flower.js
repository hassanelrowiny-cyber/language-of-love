// The language of love — real 3D bouquet (Three.js WebGL).
//
// A bouquet of roses formed from thousands of tiny repeated phrases:
//  - Petals are layered parametric surfaces arranged by phyllotaxis
//    (golden angle 137.508°), morphing from a closed bud to an open bloom.
//  - Every phrase is an instanced quad sampling one canvas text atlas
//    (one draw call for all phrases). Petal, leaf and sepal phrases lie
//    tangent to their surface (aligned to the local petal frame, so the
//    words wrap the rose instead of striping horizontally); stem phrases
//    stay camera-facing billboards so they stay legible in close-up.
//  - Timeline: scattered phrases -> converge -> stems grow -> buds form ->
//    buds bloom (centre first, then outer heads) -> camera orbits -> quote.
// No ES modules, no fetch, no CDN: Three.js is bundled in shared/vendor/ so
// the ZIP works offline from file://.
(function () {
  "use strict";
  var TOTAL_SENTENCES = 22186;
  var GOLDEN = 2.399963229728653; // golden angle, radians (137.508°)
  // Colour palettes the visitor can choose before the bouquet starts.
  // Each palette recolours the whole bouquet coherently: main heads,
  // accent heads (red/purple/cream families in the shader) and ribbon.
  var PALETTES = {
    mixed: { name: "Mixed Bouquet", desc: "Pink, red, purple & cream together",
      main: ["#c2185b", "#e84393", "#ff5fa8", "#ff8fbf", "#ffc2dd"],
      accents: {
        red:    ["#8f0f1d", "#c1121f", "#e5383b", "#ff6b5e", "#ffa69e"],
        purple: ["#5b21b6", "#7e22ce", "#a855f7", "#c084fc", "#e9d5ff"],
        cream:  ["#c98a5e", "#e8b07d", "#f6cf9f", "#ffe3ba", "#fff3dd"] } },
    pink: { name: "Pink Blush", desc: "Soft romantic pinks",
      main: ["#c2185b", "#e84393", "#ff5fa8", "#ff8fbf", "#ffc2dd"],
      accents: {
        red:    ["#ad1457", "#d81b60", "#ec407a", "#f48fb1", "#f8bbd0"],
        purple: ["#c2185b", "#e91e63", "#f06292", "#f8bbd0", "#fce4ec"],
        cream:  ["#e8a7bd", "#f3c1d3", "#f8d7e3", "#fdeef4", "#fff7fa"] } },
    red: { name: "Deep Red", desc: "Classic red roses",
      main: ["#7f1d1d", "#b91c1c", "#dc2626", "#ef4444", "#fca5a5"],
      accents: {
        red:    ["#450a0a", "#7f1d1d", "#991b1b", "#dc2626", "#f87171"],
        purple: ["#831843", "#9d174d", "#be185d", "#ec4899", "#f9a8d4"],
        cream:  ["#e8b07d", "#f0c297", "#f6d7b8", "#ffe9d2", "#fff6ea"] } },
    purple: { name: "Purple Dream", desc: "Violet and lavender",
      main: ["#6d28d9", "#8b5cf6", "#a78bfa", "#c4b5fd", "#ede9fe"],
      accents: {
        red:    ["#701a75", "#a21caf", "#c026d3", "#e879f9", "#f5d0fe"],
        purple: ["#4c1d95", "#6d28d9", "#8b5cf6", "#c4b5fd", "#ede9fe"],
        cream:  ["#c4b5fd", "#d8ccfe", "#e6dfff", "#f2efff", "#faf8ff"] } },
    gold: { name: "Golden Cream", desc: "Warm gold and cream",
      main: ["#b45309", "#d97706", "#f59e0b", "#fbbf24", "#fde68a"],
      accents: {
        red:    ["#9a3412", "#c2410c", "#ea580c", "#fb923c", "#fed7aa"],
        purple: ["#92400e", "#b45309", "#d97706", "#fbbf24", "#fef3c7"],
        cream:  ["#e8b07d", "#f3cf9f", "#f9e2ba", "#fff0d6", "#fffaf0"] } },
    peach: { name: "Peach Sorbet", desc: "Peach, coral and apricot",
      main: ["#e11d48", "#fb7185", "#fda4af", "#fecdd3", "#ffe4e6"],
      accents: {
        red:    ["#c2410c", "#ea580c", "#fb923c", "#fdba74", "#ffedd5"],
        purple: ["#db2777", "#ec4899", "#f472b6", "#f9a8d4", "#fbcfe8"],
        cream:  ["#f0ab8a", "#f7c3a5", "#fbd9c3", "#fdeadd", "#fff6ef"] } },
    blue: { name: "Midnight Blue", desc: "Deep blue and sky",
      main: ["#1e3a8a", "#2563eb", "#3b82f6", "#93c5fd", "#dbeafe"],
      accents: {
        red:    ["#312e81", "#4338ca", "#6366f1", "#a5b4fc", "#e0e7ff"],
        purple: ["#581c87", "#7e22ce", "#a855f7", "#d8b4fe", "#f3e8ff"],
        cream:  ["#93c5fd", "#bfdbfe", "#dbeafe", "#eff6ff", "#f8fbff"] } }
  };
  var GREENS = ["#16a34a", "#22c55e", "#4ade80", "#86efac"];
  // Stage targets on the 0..1 timeline. Stem grows first, then the bud
  // finishes forming, then it blooms, then the quote/orbit finale.
  var STAGES = { bud: 0.55, stem: 0.40, bloom: 0.88, quote: 1.0 };
  var DURATION = 18; // seconds, scatter -> quote

  // Petal layers, inner -> outer. tilt = angle from vertical (radians).
  // Proportions are a tall rose cup, not a flat disc: outer petals are
  // shorter and open only to ~0.92 rad, inner layers sit high, so the
  // bloomed head is roughly 2.7 wide x 1.9 tall (width:height ~1.4:1)
  // with a domed spiral centre, like the reel's round rose head.
  var LAYERS = [
    { count: 5,  len: 1.18, wid: 0.48, budTilt: 0.04, bloomTilt: 0.27, baseR: 0.03, baseY: 1.62, budScale: 0.88, bloomScale: 1.00 },
    { count: 7,  len: 1.28, wid: 0.60, budTilt: 0.10, bloomTilt: 0.44, baseR: 0.07, baseY: 1.48, budScale: 0.86, bloomScale: 1.00 },
    { count: 9,  len: 1.36, wid: 0.72, budTilt: 0.17, bloomTilt: 0.62, baseR: 0.11, baseY: 1.32, budScale: 0.84, bloomScale: 1.00 },
    { count: 11, len: 1.40, wid: 0.84, budTilt: 0.25, bloomTilt: 0.78, baseR: 0.15, baseY: 1.14, budScale: 0.80, bloomScale: 1.00 },
    { count: 13, len: 1.42, wid: 0.94, budTilt: 0.34, bloomTilt: 0.85, baseR: 0.19, baseY: 0.94, budScale: 0.74, bloomScale: 1.00 }
  ];

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function fmt(n) { return n.toLocaleString("en-US"); }

  // Point on a petal surface in petal-local space:
  //   u across the petal (0..1), v from base (0) to tip (1).
  //   Length runs along +Y, width along X, inner face toward -Z.
  function petalLocal(layer, u, v, phase) {
    var widthProfile = Math.pow(Math.sin(Math.PI * (0.05 + 0.90 * v)), 0.55);
    var edge = Math.abs(u - 0.5) * 2; // 0 centre vein -> 1 petal edge
    var x = (u - 0.5) * layer.wid * widthProfile;
    // Rounded, scalloped rim: edges fall short of the centre tip and the
    // rim height ripples, so each petal reads as its own lobed shape.
    var y = v * layer.len
      - Math.pow(edge, 2.2) * 0.20 * layer.len * Math.pow(v, 3)
      + 0.020 * layer.len * Math.sin(u * Math.PI * 4 + phase) * Math.pow(v, 4);
    var cup = Math.pow(edge, 2) * 0.38 * layer.wid * (0.20 + 0.80 * v);
    var tipCurl = 0.11 * layer.len * Math.pow(v, 3.5);
    var ruffle = 0.045 * Math.sin(u * Math.PI * 6 + phase) * Math.pow(v, 3);
    var z = -cup + tipCurl + ruffle;
    return { x: x, y: y, z: z };
  }
  // Tilt a petal-local point outward, rotate it to its azimuth, place its base.
  function petalWorld(layer, theta, tilt, u, v, phase, lenScale, twist) {
    theta += (twist || 0) * v; // inner petals wind into a spiral centre
    var p = petalLocal(layer, u, v, phase);
    p.y *= lenScale;
    var cosT = Math.cos(tilt), sinT = Math.sin(tilt);
    var y1 = p.y * cosT - p.z * sinT;
    var z1 = p.y * sinT + p.z * cosT;
    var cosA = Math.cos(theta), sinA = Math.sin(theta);
    return {
      x: p.x * cosA + z1 * sinA + Math.sin(theta) * layer.baseR,
      y: y1 + layer.baseY,
      z: -p.x * sinA + z1 * cosA + Math.cos(theta) * layer.baseR
    };
  }
  // Orthonormal tangent frame (right = across, up = along) of a surface
  // point, from finite differences of its parametric function. Phrase
  // quads are laid in this frame so the words wrap the surface.
  function tangentFrame(pointAt) {
    var e = 0.02;
    var p0 = pointAt(0, 0), pU = pointAt(e, 0), pV = pointAt(0, e);
    function sub(a, b) { return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }; }
    function norm(a) {
      var l = Math.hypot(a.x, a.y, a.z) || 1;
      return { x: a.x / l, y: a.y / l, z: a.z / l };
    }
    function cross(a, b) {
      return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
    }
    var right = norm(sub(pU, p0));
    var upRaw = norm(sub(pV, p0));
    var normal = norm(cross(right, upRaw));
    var up = norm(cross(normal, right));
    return { right: right, up: up };
  }
  function petalFrame(layer, theta, tilt, u, v, phase, lenScale, twist) {
    return tangentFrame(function (du, dv) {
      return petalWorld(layer, theta, tilt,
        clamp(u + du, 0, 1), clamp(v + dv, 0, 1), phase, lenScale, twist);
    });
  }
  // Spherical rose head: petal layers are bands wrapping a ball, inner
  // layers forming the domed spiral centre, outer layers wrapping the
  // sides and curling under (phi past the equator), so the bloomed head
  // silhouettes round like the reel, not as a fan/disc. phi = polar angle
  // from the top of the head, r = radius from the head centre.
  var HEAD_CY = 1.90;
  var ROSE = [
    { phi0: 0.02, phi1: 0.78, r0: 0.52, r1: 0.80 },
    { phi0: 0.42, phi1: 1.08, r0: 0.70, r1: 0.92 },
    { phi0: 0.72, phi1: 1.42, r0: 0.80, r1: 1.00 },
    { phi0: 1.02, phi1: 2.30, r0: 0.88, r1: 1.06 },
    { phi0: 1.32, phi1: 3.05, r0: 0.94, r1: 1.10 }
  ];
  function rosePoint(li, def, u, v, open) {
    var cfg = ROSE[li], layer = LAYERS[li];
    var edge = Math.abs(u - 0.5) * 2;
    var phi = lerp(cfg.phi0, cfg.phi1, Math.pow(v, 0.9))
      - 0.12 * Math.pow(edge, 2) * Math.pow(v, 3); // scalloped rim
    var twist = (0.95 - li * 0.16) * (1 - v); // spiral wind toward centre
    var theta = def.theta + (u - 0.5) * (Math.PI * 2 / layer.count) * 0.94 + twist;
    var r = lerp(cfg.r0, cfg.r1, v)
      * (1 + 0.055 * Math.sin(Math.PI * v))       // petal belly
      * (1 - 0.07 * Math.pow(edge, 2))           // recessed petal edges
      * def.lenScale;
    // Outer petals curl under and inward, closing the underside of the
    // head toward the stem instead of leaving a hollow mushroom rim.
    if (li >= 3) r *= 1 - (li - 2) * 0.27 * smooth((v - 0.55) / 0.45);
    // Ellipsoid head: narrower than tall, like a real rose head.
    var x = r * Math.sin(phi) * Math.sin(theta) * 0.92;
    var y = HEAD_CY + r * Math.cos(phi) * 1.18;
    var z = r * Math.sin(phi) * Math.cos(theta) * 0.92;
    if (open >= 1) return { x: x, y: y, z: z };
    // Bud: same surface squeezed narrow (tapered at the base) and tall.
    var taper = 0.50 + 0.22 * smooth((y - 1.35) / 1.45);
    var bx = x * taper, by = 1.66 + (y - HEAD_CY) * 1.05, bz = z * taper;
    return { x: lerp(bx, x, open), y: lerp(by, y, open), z: lerp(bz, z, open) };
  }
  function roseFrame(li, def, u, v, open) {
    return tangentFrame(function (du, dv) {
      return rosePoint(li, def, clamp(u + du, 0, 1), clamp(v + dv, 0, 1), open);
    });
  }

  // ---- bouquet layout ----------------------------------------------------
  // Eight roses: one large centre head, a ring around it at varied heights
  // and depths, each tilted gently outward. shadeBase selects the colour
  // family in the shader (0 main palette, 10 red, 20 purple, 30 cream).
  // delay staggers the bloom: centre first, outer heads after.
  var HEADS = [
    { x:  0.00, y: 1.72, z:  0.28, s: 0.74, tiltX:  0.10, tiltZ:  0.00, delay: 0.000, shadeBase: 0 },
    { x: -1.28, y: 1.28, z:  0.02, s: 0.58, tiltX:  0.06, tiltZ:  0.30, delay: 0.045, shadeBase: 10 },
    { x:  1.30, y: 1.34, z:  0.06, s: 0.60, tiltX:  0.06, tiltZ: -0.30, delay: 0.055, shadeBase: 0 },
    { x: -0.88, y: 2.02, z: -0.55, s: 0.55, tiltX: -0.10, tiltZ:  0.20, delay: 0.070, shadeBase: 20 },
    { x:  0.92, y: 2.08, z: -0.50, s: 0.56, tiltX: -0.10, tiltZ: -0.20, delay: 0.080, shadeBase: 30 },
    { x: -0.82, y: 0.72, z:  0.58, s: 0.52, tiltX:  0.22, tiltZ:  0.24, delay: 0.090, shadeBase: 0 },
    { x:  0.86, y: 0.78, z:  0.52, s: 0.53, tiltX:  0.22, tiltZ: -0.24, delay: 0.100, shadeBase: 10 },
    { x:  0.02, y: 2.42, z: -0.38, s: 0.50, tiltX: -0.16, tiltZ:  0.04, delay: 0.035, shadeBase: 0 }
  ];
  function rotateHeadVec(head, v) {
    // rotate around Z (outward lean), then X (forward/back lean)
    var cz = Math.cos(head.tiltZ), sz = Math.sin(head.tiltZ);
    var x1 = v.x * cz - v.y * sz, y1 = v.x * sz + v.y * cz, z1 = v.z;
    var cx = Math.cos(head.tiltX), sx = Math.sin(head.tiltX);
    return { x: x1, y: y1 * cx - z1 * sx, z: y1 * sx + z1 * cx };
  }
  function headPoint(head, p) {
    var local = { x: p.x * head.s, y: (p.y - HEAD_CY) * head.s, z: p.z * head.s };
    var r = rotateHeadVec(head, local);
    return { x: r.x + head.x, y: r.y + head.y, z: r.z + head.z };
  }
  function headFrame(head, frame) {
    return { right: rotateHeadVec(head, frame.right), up: rotateHeadVec(head, frame.up) };
  }
  // Stem curve for one head: from under the head, sweeping in to the
  // bundle point where all stems meet inside the wrap.
  function headStemCurve(head) {
    var base = headPoint(head, { x: 0, y: HEAD_CY - 1.30, z: 0 });
    return [
      base,
      { x: head.x * 0.72, y: Math.min(base.y - 0.55, 0.15), z: head.z * 0.72 },
      { x: head.x * 0.34, y: -0.72, z: head.z * 0.34 },
      { x: head.x * 0.10, y: -1.48, z: head.z * 0.10 },
      { x: 0, y: -2.30, z: 0 }
    ];
  }
  function bezier(points, t) {
    // Catmull-Rom through the control points (same curve family as tubes)
    var n = points.length - 1;
    var ft = clamp(t, 0, 0.9999) * n, seg = Math.floor(ft), u = ft - seg;
    var p0 = points[Math.max(0, seg - 1)], p1 = points[seg];
    var p2 = points[Math.min(n, seg + 1)], p3 = points[Math.min(n, seg + 2)];
    function cr(a, b, c, d) {
      return 0.5 * ((2 * b) + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u * u +
        (-a + 3 * b - 3 * c + d) * u * u * u);
    }
    return { x: cr(p0.x, p1.x, p2.x, p3.x), y: cr(p0.y, p1.y, p2.y, p3.y), z: cr(p0.z, p1.z, p2.z, p3.z) };
  }
  // Filler leaf tucked between heads: origin, outward direction, length.
  function fillerLeafPoint(leaf, u, v) {
    var widthProfile = Math.sin(Math.PI * (0.06 + 0.88 * v));
    var along = v * leaf.len;
    var dirx = Math.sin(leaf.theta), dirz = Math.cos(leaf.theta);
    var sidex = dirz, sidez = -dirx;
    return {
      x: leaf.x + dirx * along * 0.88 + sidex * u * 0.30 * widthProfile,
      y: leaf.y + Math.sin(v * Math.PI * 0.60) * 0.34 - v * v * 0.42 - Math.abs(u) * 0.08,
      z: leaf.z + dirz * along * 0.88 + sidez * u * 0.30 * widthProfile
    };
  }
  var FILLER_LEAVES = [
    { x: -0.55, y: 0.55, z: 0.30, theta: -1.15, len: 1.15 },
    { x:  0.58, y: 0.60, z: 0.26, theta:  1.18, len: 1.18 },
    { x: -1.05, y: 1.05, z: -0.25, theta: -1.75, len: 1.05 },
    { x:  1.08, y: 1.12, z: -0.22, theta:  1.78, len: 1.05 },
    { x: -0.35, y: 1.30, z: -0.55, theta: -2.55, len: 0.95 },
    { x:  0.38, y: 1.38, z: -0.52, theta:  2.58, len: 0.95 },
    { x:  0.00, y: 0.30, z: 0.55, theta:  0.15, len: 1.00 },
    { x: -0.70, y: -0.15, z: 0.35, theta: -1.35, len: 1.10 },
    { x:  0.72, y: -0.08, z: 0.32, theta:  1.38, len: 1.10 }
  ];
  // Bouquet wrap: a soft paper cone gathering the stems, ribbon at its neck.
  function wrapPoint(theta, v) {
    // v: 0 top rim -> 1 bottom tip
    var y = lerp(-0.55, -2.48, v);
    var r = lerp(1.08, 0.27, Math.pow(v, 0.82)) * (1 + 0.035 * Math.sin(theta * 9 + v * 2));
    return { x: r * Math.sin(theta), y: y, z: r * Math.cos(theta) };
  }

  window.initFlower = function (root, options) {
    options = options || {};
    var data = options.data || window.LANGUAGE_DATA || [{ lang: "English", text: "I love you" }];
    var ariaLabel = options.ariaLabel || "A 3D bouquet of roses formed from love phrases in many languages";
    var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var isMobile = Math.min(window.innerWidth, window.innerHeight) < 700 ||
      (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
    var PARTICLE_COUNT = isMobile ? 14000 : 22000;

    root.innerHTML =
      '<div class="stage-wrap">' +
        '<div id="flowerCanvas" role="img" aria-label="' + ariaLabel + '"></div>' +
        '<div class="counters">sentences <b data-c="sent">0</b> / ' + fmt(TOTAL_SENTENCES) +
          '<br>languages <b data-c="lang">0</b> / ' + data.length + '</div>' +
        '<h1 class="bouquet-title">Since I couldn\'t give you a real bouquet, I made one for you.</h1>' +
        '<div class="phrase-pop" data-c="pop"><div class="phrase"></div><div class="lang"></div></div>' +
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
              var pal = PALETTES[c];
              return '<button type="button" class="swatch' + (c === "mixed" ? " active" : "") +
                '" data-color="' + c + '" aria-label="' + pal.name + ' bouquet" title="' + pal.name +
                '" style="background:linear-gradient(135deg,' + pal.main[1] + ' 0 45%,' +
                pal.accents.red[2] + ' 45% 70%,' + pal.accents.purple[2] + ' 70% 88%,' +
                pal.accents.cream[2] + ' 88%)"></button>';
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
        '<div class="color-picker hidden" data-c="picker" role="dialog" aria-modal="true" aria-labelledby="pickerTitle">' +
          '<div class="picker-card">' +
            '<div class="picker-emoji" aria-hidden="true">💐</div>' +
            '<h2 id="pickerTitle">Choose your bouquet colour</h2>' +
            '<p>Pick a colour, and your bouquet will bloom in it.</p>' +
            '<div class="picker-grid">' +
            Object.keys(PALETTES).map(function (c) {
              var pal = PALETTES[c];
              return '<button type="button" class="palette-card" data-pick="' + c + '" aria-label="Choose ' + pal.name + '">' +
                '<span class="palette-swatch" style="background:linear-gradient(135deg,' +
                  pal.main[0] + ',' + pal.main[2] + ' 38%,' + pal.accents.red[2] + ' 62%,' +
                  pal.accents.purple[2] + ' 82%,' + pal.accents.cream[3] + ')"></span>' +
                '<span class="palette-name">' + pal.name + '</span>' +
                '<span class="palette-desc">' + pal.desc + '</span></button>';
            }).join("") +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    var wrap = root.querySelector(".stage-wrap");
    var mount = root.querySelector("#flowerCanvas");
    var sentEl = root.querySelector('[data-c="sent"]');
    var langEl = root.querySelector('[data-c="lang"]');
    var popEl = root.querySelector('[data-c="pop"]');
    var playBtn = root.querySelector('[data-act="play"]');
    var progressEl = root.querySelector('[data-act="progress"]');
    var rotateEl = root.querySelector('[data-act="rotate"]');
    var searchEl = root.querySelector('[data-act="search"]');

    if (!window.THREE) {
      mount.innerHTML = '<p style="padding:120px 24px;text-align:center">🌸 The 3D flower could not start on this device.</p>';
      return { start: function () {}, randomPhrase: function () {} };
    }

    // ---- deterministic random -------------------------------------------
    var seed = 1234567;
    function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }

    // ---- renderer / scene / camera --------------------------------------
    var renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch (e) {
      mount.innerHTML = '<p style="padding:120px 24px;text-align:center">🌸 WebGL is not available on this device.</p>';
      return { start: function () {}, randomPhrase: function () {} };
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    mount.appendChild(renderer.domElement);
    renderer.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:grab";

    var scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x000000, 0.012);
    var camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    var CAM_TARGET = new THREE.Vector3(0, 0.12, 0);
    camera.position.set(3.4, 1.8, 12.5);

    scene.add(new THREE.AmbientLight(0xffffff, 0.75));
    var key = new THREE.DirectionalLight(0xffffff, 1.15); key.position.set(4, 6, 6); scene.add(key);
    var rim = new THREE.DirectionalLight(0xff7ab8, 0.9); rim.position.set(-6, 2, -5); scene.add(rim);
    var fill = new THREE.PointLight(0x86efac, 0.55, 30); fill.position.set(0, -2, 5); scene.add(fill);

    var flowerGroup = new THREE.Group();
    scene.add(flowerGroup);

    // ---- text atlas ------------------------------------------------------
    // One canvas atlas: every language phrase rendered once, white on
    // transparent; the shader tints per instance. Padding stops mip bleed.
    var CELL_W = 512, CELL_H = 96, COLS = 8;
    var ROWS = Math.ceil(data.length / COLS);
    var atlasCanvas = document.createElement("canvas");
    atlasCanvas.width = COLS * CELL_W;
    atlasCanvas.height = ROWS * CELL_H;
    var actx = atlasCanvas.getContext("2d");
    actx.clearRect(0, 0, atlasCanvas.width, atlasCanvas.height);
    actx.fillStyle = "#ffffff";
    actx.textAlign = "center";
    actx.textBaseline = "middle";
    data.forEach(function (entry, idx) {
      var cx = (idx % COLS) * CELL_W + CELL_W / 2;
      var cy = Math.floor(idx / COLS) * CELL_H + CELL_H / 2;
      var size = 56;
      actx.font = "700 " + size + "px system-ui, 'Segoe UI', Arial, sans-serif";
      var w = actx.measureText(entry.text).width;
      if (w > CELL_W - 24) {
        size = Math.max(22, Math.floor(size * (CELL_W - 24) / w));
        actx.font = "700 " + size + "px system-ui, 'Segoe UI', Arial, sans-serif";
      }
      actx.fillText(entry.text, cx, cy + 2);
    });
    var atlas = new THREE.CanvasTexture(atlasCanvas);
    atlas.anisotropy = renderer.capabilities.getMaxAnisotropy();
    atlas.minFilter = THREE.LinearMipmapLinearFilter;
    atlas.magFilter = THREE.LinearFilter;

    // ---- bouquet solid geometry: stems, wrap, ribbon ---------------------
    // The rose heads and leaves are formed by phrases alone; solid geometry
    // is only the thin stems converging into a soft paper wrap with a
    // ribbon, so the bouquet reads as a wrapped bouquet, not loose flowers.
    var petalDefs = LAYERS.map(function (layer, li) {
      var defs = [];
      for (var k = 0; k < layer.count; k++) {
        defs.push({
          theta: (k / layer.count) * Math.PI * 2 + li * GOLDEN * 0.5 + (rnd() - 0.5) * 0.10,
          phase: rnd() * Math.PI * 2,
          lenScale: 0.92 + rnd() * 0.16,
          tiltJitter: (rnd() - 0.5) * 0.14
        });
      }
      return defs;
    });
    var sepalLayer = { len: 0.50, wid: 0.24, budTilt: 0.32, bloomTilt: 2.00, baseR: 0.22, baseY: 1.22 };

    var stemMaterial = new THREE.MeshStandardMaterial({
      color: 0x084d24, roughness: 0.7, emissive: 0x052e16, emissiveIntensity: 0.14
    });
    var stemMeshes = HEADS.map(function (head) {
      var pts = headStemCurve(head).slice().reverse().map(function (pt) {
        return new THREE.Vector3(pt.x, pt.y, pt.z);
      });
      var curve = new THREE.CatmullRomCurve3(pts);
      var geo = new THREE.TubeGeometry(curve, 40, 0.020, 8, false);
      var mesh = new THREE.Mesh(geo, stemMaterial);
      mesh.userData.indexCount = geo.index.count;
      flowerGroup.add(mesh);
      return mesh;
    });

    // Wrap: lathe of the same cone the wrap phrases sit on, blush paper.
    var wrapProfile = [];
    for (var wi = 0; wi <= 12; wi++) {
      var wv = wi / 12;
      wrapProfile.push(new THREE.Vector2(
        Math.max(0.02, lerp(1.08, 0.27, Math.pow(wv, 0.82))), lerp(-0.55, -2.48, wv)));
    }
    var wrapMaterial = new THREE.MeshStandardMaterial({
      color: 0xe8a7bd, transparent: true, opacity: 0.55, roughness: 0.85,
      side: THREE.FrontSide, depthWrite: true,
      emissive: 0x7a3049, emissiveIntensity: 0.55
    });
    var wrapMesh = new THREE.Mesh(new THREE.LatheGeometry(wrapProfile, 56), wrapMaterial);
    wrapMesh.renderOrder = 1;
    flowerGroup.add(wrapMesh);
    // Scalloped paper rim at the top of the wrap.
    var rimPoints = [];
    for (var ri = 0; ri <= 72; ri++) {
      var rTheta = (ri / 72) * Math.PI * 2;
      var rp = wrapPoint(rTheta, 0);
      rimPoints.push(new THREE.Vector3(rp.x, rp.y + 0.05 * Math.sin(rTheta * 9), rp.z));
    }
    var rimMesh = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rimPoints, true), 96, 0.009, 6, true),
      new THREE.MeshStandardMaterial({ color: 0xe88bb0, roughness: 0.6, emissive: 0x6b2a44, emissiveIntensity: 0.35 }));
    flowerGroup.add(rimMesh);

    // Ribbon: satin band around the neck of the wrap plus a small bow.
    var ribbonMaterial = new THREE.MeshStandardMaterial({
      color: 0xe84393, roughness: 0.35, emissive: 0x7a103f, emissiveIntensity: 0.55
    });
    var ribbon = new THREE.Group();
    var band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.475, 0.425, 0.24, 48, 1, true), ribbonMaterial);
    ribbon.add(band);
    [-1, 1].forEach(function (side) {
      var loop = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 14), ribbonMaterial);
      loop.scale.set(1.45, 0.72, 0.42);
      loop.position.set(side * 0.24, 0.03, 0.44);
      loop.rotation.z = side * 0.55;
      ribbon.add(loop);
      var tail = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.42, 12), ribbonMaterial);
      tail.scale.set(1, 1, 0.35);
      tail.position.set(side * 0.15, -0.30, 0.44);
      tail.rotation.z = side * 0.38 + Math.PI;
      ribbon.add(tail);
    });
    var knot = new THREE.Mesh(new THREE.SphereGeometry(0.095, 18, 12), ribbonMaterial);
    knot.scale.set(1, 0.85, 0.7);
    knot.position.set(0, 0, 0.48);
    ribbon.add(knot);
    ribbon.position.y = -1.78;
    flowerGroup.add(ribbon);

    // Soft glow behind the bloom + stars.
    var glowCanvas = document.createElement("canvas");
    glowCanvas.width = glowCanvas.height = 256;
    var gctx = glowCanvas.getContext("2d");
    var grad = gctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    grad.addColorStop(0, "rgba(255,122,184,0.85)");
    grad.addColorStop(0.45, "rgba(255,95,168,0.28)");
    grad.addColorStop(1, "rgba(255,95,168,0)");
    gctx.fillStyle = grad; gctx.fillRect(0, 0, 256, 256);
    var glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(glowCanvas), transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false
    }));
    glow.position.set(0, 1.45, -0.9);
    glow.scale.set(7.2, 6.2, 1);
    glow.renderOrder = 0;
    flowerGroup.add(glow);

    var starGeo = new THREE.BufferGeometry();
    var starPos = [];
    for (var st = 0; st < 420; st++) {
      var sr = 14 + rnd() * 22, sTheta2 = rnd() * Math.PI * 2, sPhi = Math.acos(2 * rnd() - 1);
      starPos.push(
        sr * Math.sin(sPhi) * Math.cos(sTheta2),
        sr * Math.cos(sPhi) * 0.7,
        sr * Math.sin(sPhi) * Math.sin(sTheta2) - 8
      );
    }
    starGeo.setAttribute("position", new THREE.Float32BufferAttribute(starPos, 3));
    scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({
      color: 0xffffff, size: 0.055, transparent: true, opacity: 0.75, depthWrite: false
    })));

    // ---- phrase particles (instanced quads, one draw call) ---------------
    var aScatter = new Float32Array(PARTICLE_COUNT * 3);
    var aBud = new Float32Array(PARTICLE_COUNT * 3);
    var aBloom = new Float32Array(PARTICLE_COUNT * 3);
    var aData = new Float32Array(PARTICLE_COUNT * 4); // threshold, glyphHeight, langIndex, shadeCode
    var aExtra = new Float32Array(PARTICLE_COUNT * 4); // bloomDelay, angle, phase, brightness
    // Tangent frames at bud and bloom; all-zero frame = camera billboard.
    var aRightBud = new Float32Array(PARTICLE_COUNT * 3);
    var aUpBud = new Float32Array(PARTICLE_COUNT * 3);
    var aRightBloom = new Float32Array(PARTICLE_COUNT * 3);
    var aUpBloom = new Float32Array(PARTICLE_COUNT * 3);

    // Head weights by area so the centre rose is densest, outer heads a
    // little lighter; total phrase count is unchanged.
    var headWeights = HEADS.map(function (h) { return h.s * h.s; });
    var headWeightSum = headWeights.reduce(function (a, b) { return a + b; }, 0);
    function pickHead() {
      var r = rnd() * headWeightSum;
      for (var hi = 0; hi < HEADS.length; hi++) {
        r -= headWeights[hi];
        if (r <= 0) return HEADS[hi];
      }
      return HEADS[0];
    }

    for (var i = 0; i < PARTICLE_COUNT; i++) {
      var roll = rnd();
      var kind = roll < 0.82 ? "petal" : (roll < 0.865 ? "stem" :
        (roll < 0.925 ? "leaf" : (roll < 0.98 ? "wrap" : "sepal")));
      var bud, bloom, threshold, glyphH, shadeCode, bloomDelay, brightness = 1;
      var frameBud = null, frameBloom = null, angleJitter = 0.35;
      if (kind === "petal") {
        var head = pickHead();
        var weights = [5, 8, 11, 15, 24], wSum = 63, wr = rnd() * wSum, li = 0;
        while (li < 4 && wr > weights[li]) { wr -= weights[li]; li++; }
        var def = petalDefs[li][Math.floor(rnd() * petalDefs[li].length)];
        var pu = 0.5 + (rnd() * 2 - 1) * 0.44;
        var pv = Math.pow(rnd(), 0.85);
        bud = headPoint(head, rosePoint(li, def, pu, pv, 0));
        bloom = headPoint(head, rosePoint(li, def, pu, pv, 1));
        frameBud = headFrame(head, roseFrame(li, def, pu, pv, 0));
        frameBloom = headFrame(head, roseFrame(li, def, pu, pv, 1));
        angleJitter = 0.12;
        var thick = (rnd() - 0.5) * 0.04 * head.s;
        bloom.y += thick; bud.y += thick * 0.5;
        threshold = 0.15 + head.delay * 0.55 + li * 0.030 + rnd() * 0.09;
        glyphH = lerp(0.035, 0.051, li / 4) * (0.55 + head.s * 0.62) * (0.72 + rnd() * 0.60);
        shadeCode = head.shadeBase + clamp(li * 0.62 + pv * 0.48 + (rnd() - 0.5) * 0.22, 0, 4);
        brightness = (0.62 + 0.55 * Math.pow(pv, 0.55)) * (1 - Math.abs(pu - 0.5) * 1.05) * (0.85 + rnd() * 0.50);
        // centre head blooms first, outer heads follow; rim before centre
        bloomDelay = head.delay + (4 - li) * 0.018 + rnd() * 0.022;
      } else if (kind === "stem") {
        var sHead = pickHead();
        var st2 = Math.pow(rnd(), 0.92); // 0 under head -> 1 bundle tip
        var centre = bezier(headStemCurve(sHead), st2);
        var ang = rnd() * Math.PI * 2;
        var rad = 0.035 + rnd() * 0.035;
        bud = bloom = {
          x: centre.x + Math.cos(ang) * rad,
          y: centre.y + (rnd() - 0.5) * 0.04,
          z: centre.z + Math.sin(ang) * rad
        };
        threshold = 0.05 + (1 - st2) * 0.05 + st2 * 0.30 + rnd() * 0.04;
        glyphH = 0.024 + rnd() * 0.012;
        shadeCode = 5 + Math.floor(rnd() * GREENS.length);
        brightness = 0.55 + rnd() * 0.35;
        bloomDelay = 0;
      } else if (kind === "leaf") {
        var leaf = FILLER_LEAVES[Math.floor(rnd() * FILLER_LEAVES.length)];
        var lu = (rnd() * 2 - 1) * 0.85, lv = Math.pow(rnd(), 0.85);
        var lp = fillerLeafPoint(leaf, lu, lv);
        bud = bloom = { x: lp.x, y: lp.y + 0.03, z: lp.z };
        frameBud = frameBloom = tangentFrame(function (du, dv) {
          return fillerLeafPoint(leaf,
            clamp(lu + du * 2, -1, 1), clamp(lv + dv, 0, 1));
        });
        angleJitter = 0.20;
        threshold = 0.26 + lv * 0.14 + rnd() * 0.08;
        glyphH = 0.032 + rnd() * 0.015;
        shadeCode = 5 + Math.floor(rnd() * GREENS.length);
        brightness = 0.50 + rnd() * 0.32;
        bloomDelay = 0;
      } else if (kind === "wrap") {
        var wTheta = rnd() * Math.PI * 2;
        var wv2 = Math.pow(rnd(), 0.9);
        var wp = wrapPoint(wTheta, wv2);
        bud = bloom = { x: wp.x * 1.02, y: wp.y, z: wp.z * 1.02 };
        frameBud = frameBloom = tangentFrame(function (du, dv) {
          return wrapPoint(wTheta + du * 2.2, clamp(wv2 + dv, 0, 1));
        });
        angleJitter = 0.10;
        threshold = 0.34 + wv2 * 0.14 + rnd() * 0.06;
        glyphH = 0.026 + rnd() * 0.012;
        // soft cream/blush paper phrases (cream accent family, light end)
        shadeCode = 30 + 2.4 + rnd() * 1.6;
        brightness = 0.82 + rnd() * 0.38;
        bloomDelay = 0;
      } else { // sepal under a head
        var pHead = pickHead();
        var sTheta3 = rnd() * Math.PI * 2;
        var su = 0.5 + (rnd() - 0.5) * 0.7, sv = rnd();
        bud = headPoint(pHead, petalWorld(sepalLayer, sTheta3, sepalLayer.budTilt, su, sv, 0, 0.9));
        bloom = headPoint(pHead, petalWorld(sepalLayer, sTheta3, sepalLayer.bloomTilt, su, sv, 0, 1.0));
        frameBud = headFrame(pHead, petalFrame(sepalLayer, sTheta3, sepalLayer.budTilt, su, sv, 0, 0.9, 0));
        frameBloom = headFrame(pHead, petalFrame(sepalLayer, sTheta3, sepalLayer.bloomTilt, su, sv, 0, 1.0, 0));
        angleJitter = 0.20;
        threshold = 0.20 + pHead.delay * 0.5 + rnd() * 0.12;
        glyphH = (0.024 + rnd() * 0.014) * (0.6 + pHead.s * 0.55);
        shadeCode = 5 + Math.floor(rnd() * GREENS.length);
        brightness = 0.75 + rnd() * 0.5;
        bloomDelay = pHead.delay + rnd() * 0.04;
      }
      var greenScatter = kind === "stem" || kind === "leaf" || kind === "sepal";
      aScatter[i * 3]     = (rnd() - 0.5) * 10.5;
      aScatter[i * 3 + 1] = greenScatter ? -2.9 + rnd() * 2.6 : (rnd() - 0.5) * 7.2 + 0.9;
      aScatter[i * 3 + 2] = (rnd() - 0.5) * 6.0;
      aBud[i * 3] = bud.x; aBud[i * 3 + 1] = bud.y; aBud[i * 3 + 2] = bud.z;
      aBloom[i * 3] = bloom.x; aBloom[i * 3 + 1] = bloom.y; aBloom[i * 3 + 2] = bloom.z;
      aData[i * 4] = threshold;
      aData[i * 4 + 1] = glyphH;
      aData[i * 4 + 2] = i % data.length;
      aData[i * 4 + 3] = shadeCode;
      aExtra[i * 4] = bloomDelay;
      aExtra[i * 4 + 1] = (rnd() - 0.5) * 2 * angleJitter;
      aExtra[i * 4 + 2] = rnd() * Math.PI * 2;
      aExtra[i * 4 + 3] = brightness;
      if (frameBud && frameBloom) {
        aRightBud.set([frameBud.right.x, frameBud.right.y, frameBud.right.z], i * 3);
        aUpBud.set([frameBud.up.x, frameBud.up.y, frameBud.up.z], i * 3);
        aRightBloom.set([frameBloom.right.x, frameBloom.right.y, frameBloom.right.z], i * 3);
        aUpBloom.set([frameBloom.up.x, frameBloom.up.y, frameBloom.up.z], i * 3);
      }
    }

    var quad = new THREE.InstancedBufferGeometry();
    quad.setAttribute("position", new THREE.Float32BufferAttribute(
      [-0.5, -0.5, 0,  0.5, -0.5, 0,  0.5, 0.5, 0,  -0.5, 0.5, 0], 3));
    quad.setAttribute("uv", new THREE.Float32BufferAttribute(
      [0, 0,  1, 0,  1, 1,  0, 1], 2));
    quad.setIndex([0, 1, 2, 0, 2, 3]);
    quad.setAttribute("aScatter", new THREE.InstancedBufferAttribute(aScatter, 3));
    quad.setAttribute("aBud", new THREE.InstancedBufferAttribute(aBud, 3));
    quad.setAttribute("aBloom", new THREE.InstancedBufferAttribute(aBloom, 3));
    quad.setAttribute("aData", new THREE.InstancedBufferAttribute(aData, 4));
    quad.setAttribute("aExtra", new THREE.InstancedBufferAttribute(aExtra, 4));
    quad.setAttribute("aRightBud", new THREE.InstancedBufferAttribute(aRightBud, 3));
    quad.setAttribute("aUpBud", new THREE.InstancedBufferAttribute(aUpBud, 3));
    quad.setAttribute("aRightBloom", new THREE.InstancedBufferAttribute(aRightBloom, 3));
    quad.setAttribute("aUpBloom", new THREE.InstancedBufferAttribute(aUpBloom, 3));
    quad.instanceCount = PARTICLE_COUNT;

    function paletteUniform(name) {
      return PALETTES[name].main.map(function (hex) { return new THREE.Color(hex); });
    }
    function accentUniform(name, family) {
      return PALETTES[name].accents[family].map(function (hex) { return new THREE.Color(hex); });
    }
    var phraseUniforms = {
      uAtlas: { value: atlas },
      uProgress: { value: 0 },
      uTime: { value: 0 },
      uCols: { value: COLS },
      uRows: { value: ROWS },
      uHighlight: { value: -1 },
      uPalette: { value: paletteUniform("mixed") },
      uAccentRed: { value: accentUniform("mixed", "red") },
      uAccentPurple: { value: accentUniform("mixed", "purple") },
      uAccentCream: { value: accentUniform("mixed", "cream") },
      uGreens: { value: GREENS.map(function (hex) { return new THREE.Color(hex); }) },
      uPixelRatio: { value: renderer.getPixelRatio() }
    };
    var phraseMaterial = new THREE.ShaderMaterial({
      uniforms: phraseUniforms,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      vertexShader: [
        "attribute vec3 aScatter;",
        "attribute vec3 aBud;",
        "attribute vec3 aBloom;",
        "attribute vec4 aData;",   // threshold, glyphHeight, langIndex, shadeCode
        "attribute vec4 aExtra;",  // bloomDelay, angle, phase, brightness
        "attribute vec3 aRightBud;",
        "attribute vec3 aUpBud;",
        "attribute vec3 aRightBloom;",
        "attribute vec3 aUpBloom;",
        "uniform float uProgress;",
        "uniform float uTime;",
        "uniform float uCols;",
        "uniform float uRows;",
        "uniform float uHighlight;",
        "uniform vec3 uPalette[5];",
        "uniform vec3 uAccentRed[5];",
        "uniform vec3 uAccentPurple[5];",
        "uniform vec3 uAccentCream[5];",
        "uniform vec3 uGreens[4];",
        "varying vec2 vUv;",
        "varying vec3 vColor;",
        "varying float vAlpha;",
        "float smooth01(float t){ t = clamp(t, 0.0, 1.0); return t*t*(3.0-2.0*t); }",
        "void main(){",
        "  float threshold = aData.x;",
        "  float glyphH = aData.y;",
        "  float lang = aData.z;",
        "  float shade = aData.w;",
        // converge: scattered -> bud/stem/leaf target
        "  float converge = smooth01((uProgress - threshold) / 0.17);",
        // bloom: bud -> open flower, outer petals first (aExtra.x delay)
        "  float bloom = smooth01((uProgress - 0.55 - aExtra.x) / 0.22);",
        "  vec3 target = mix(aBud, aBloom, pow(bloom, 0.68));",
        // gentle swirl while travelling in, settling as it lands
        "  float swirl = (1.0 - converge) * 1.15;",
        "  float cs = cos(swirl), sn = sin(swirl);",
        "  vec3 scatter = aScatter;",
        "  scatter.xz = mat2(cs, -sn, sn, cs) * scatter.xz;",
        "  vec3 pos = mix(scatter, target, converge);",
        "  pos.y += sin(bloom * 3.14159) * 0.16 * converge;",
        // breathing sway once formed
        "  pos.x += sin(uTime * 0.9 + aExtra.z) * 0.012 * converge;",
        "  pos.y += cos(uTime * 0.7 + aExtra.z * 1.7) * 0.010 * converge;",
        "  float highlighted = (uHighlight > -0.5 && abs(lang - uHighlight) < 0.5) ? 1.0 : 0.0;",
        "  float dimmed = (uHighlight > -0.5 && highlighted < 0.5) ? 1.0 : 0.0;",
        "  float scale = glyphH * (0.55 + 0.45 * converge) * (1.0 + highlighted * 0.9);",
        // atlas cell for this language; quad sized so glyph height = scale
        "  float col = mod(lang, uCols);",
        "  float row = floor(lang / uCols);",
        "  vUv = vec2((col + uv.x) / uCols, 1.0 - (row + 1.0 - uv.y) / uRows);",
        // shade families: 0-4 main palette, 5-8 greens, 10-14 red accent,",
        // 20-24 purple accent, 30-34 cream accent / wrap paper",
        "  if (shade < 4.5 || shade > 9.5) {",
        "    float base = shade > 29.5 ? 30.0 : (shade > 19.5 ? 20.0 : (shade > 9.5 ? 10.0 : 0.0));",
        "    float sf = clamp(shade - base, 0.0, 3.999);",
        "    vec3 cA = uPalette[0]; vec3 cB = uPalette[1];",
        "    if (base > 29.5) { cA = uAccentCream[0]; cB = uAccentCream[1]; }",
        "    else if (base > 19.5) { cA = uAccentPurple[0]; cB = uAccentPurple[1]; }",
        "    else if (base > 9.5) { cA = uAccentRed[0]; cB = uAccentRed[1]; }",
        "    if (sf >= 1.0) {",
        "      if (base > 29.5) { cA = uAccentCream[1]; cB = uAccentCream[2]; }",
        "      else if (base > 19.5) { cA = uAccentPurple[1]; cB = uAccentPurple[2]; }",
        "      else if (base > 9.5) { cA = uAccentRed[1]; cB = uAccentRed[2]; }",
        "      else { cA = uPalette[1]; cB = uPalette[2]; }",
        "    }",
        "    if (sf >= 2.0) {",
        "      if (base > 29.5) { cA = uAccentCream[2]; cB = uAccentCream[3]; }",
        "      else if (base > 19.5) { cA = uAccentPurple[2]; cB = uAccentPurple[3]; }",
        "      else if (base > 9.5) { cA = uAccentRed[2]; cB = uAccentRed[3]; }",
        "      else { cA = uPalette[2]; cB = uPalette[3]; }",
        "    }",
        "    if (sf >= 3.0) {",
        "      if (base > 29.5) { cA = uAccentCream[3]; cB = uAccentCream[4]; }",
        "      else if (base > 19.5) { cA = uAccentPurple[3]; cB = uAccentPurple[4]; }",
        "      else if (base > 9.5) { cA = uAccentRed[3]; cB = uAccentRed[4]; }",
        "      else { cA = uPalette[3]; cB = uPalette[4]; }",
        "    }",
        "    vColor = mix(cA, cB, fract(sf));",
        "  } else {",
        "    int gi = int(shade - 5.0 + 0.5);",
        "    vColor = uGreens[0];",
        "    if (gi == 1) vColor = uGreens[1];",
        "    if (gi == 2) vColor = uGreens[2];",
        "    if (gi == 3) vColor = uGreens[3];",
        "  }",
        "  vColor *= aExtra.w;",
        "  vAlpha = (0.30 + 0.70 * converge) * mix(1.0, 0.10, dimmed);",
        // Surface-tangent quad: right/up are the petal (or leaf/sepal)
        // local frame, interpolated bud -> bloom, so phrases wrap the
        // rose. A zero frame (stem) stays a camera billboard. While a
        // phrase is still travelling in it billboards, then settles
        // onto the surface as converge -> 1.
        "  float aspect = " + (CELL_W / CELL_H).toFixed(4) + ";",
        "  vec2 corner = position.xy * vec2(scale * aspect * 0.95, scale * 1.10);",
        "  float ca = cos(aExtra.y), sa = sin(aExtra.y);",
        "  corner = mat2(ca, -sa, sa, ca) * corner;",
        "  float hasFrame = step(0.5, length(aRightBud));",
        "  vec3 right = normalize(mix(aRightBud, aRightBloom, bloom) + vec3(1e-5));",
        "  vec3 up = normalize(mix(aUpBud, aUpBloom, bloom) + vec3(1e-5));",
        // Volume shading: petals facing the camera read solid, edge-on
        // and back petals fade, so the head reads round, not striped.
        "  vec3 normal = normalize(cross(right, up) + vec3(1e-5));",
        "  vec3 worldPos = (modelMatrix * vec4(pos, 1.0)).xyz;",
        "  float facing = abs(dot(normal, normalize(cameraPosition - worldPos)));",
        // Where the surface turns edge-on to the camera, tangent quads
        // would compress to invisible lines and leave a dark hole, so
        // those phrases blend back to billboards and keep the head solid.
        "  float tangentAmt = hasFrame * converge * smoothstep(0.10, 0.55, facing);",
        "  float shadeAmt = mix(1.0, 0.58 + 0.42 * pow(facing, 0.65), tangentAmt);",
        "  vColor *= shadeAmt;",
        "  vAlpha *= mix(1.0, 0.62 + 0.38 * pow(facing, 0.6), tangentAmt);",
        "  vec4 centre = modelViewMatrix * vec4(pos, 1.0);",
        "  vec4 billboardPos = centre + vec4(corner, 0.0, 0.0);",
        "  vec3 tangentWorld = pos + right * corner.x + up * corner.y;",
        "  vec4 tangentPos = modelViewMatrix * vec4(tangentWorld, 1.0);",
        "  gl_Position = projectionMatrix * mix(billboardPos, tangentPos, tangentAmt);",
        "}"
      ].join("\n"),
      fragmentShader: [
        "uniform sampler2D uAtlas;",
        "varying vec2 vUv;",
        "varying vec3 vColor;",
        "varying float vAlpha;",
        "void main(){",
        "  float a = texture2D(uAtlas, vUv).a;",
        "  if (a * vAlpha < 0.015) discard;",
        "  vec3 col = vColor * (0.78 + a * 0.38);",
        "  gl_FragColor = vec4(col, a * vAlpha);",
        "}"
      ].join("\n")
    });
    var phrases = new THREE.Mesh(quad, phraseMaterial);
    phrases.frustumCulled = false;
    phrases.renderOrder = 2;
    flowerGroup.add(phrases);

    // ---- controls ---------------------------------------------------------
    var controls = null;
    if (THREE.OrbitControls) {
      controls = new THREE.OrbitControls(camera, renderer.domElement);
      controls.target.copy(CAM_TARGET);
      controls.enableDamping = true;
      controls.dampingFactor = 0.06;
      controls.enablePan = false;
      controls.minDistance = 3.5;
      controls.maxDistance = 22;
      controls.maxPolarAngle = 1.72;
      controls.autoRotateSpeed = 1.1;
    }

    var state = {
      progress: reduced ? STAGES.bloom : 0,
      target: null, playing: false, started: false,
      color: "mixed", highlightLang: -1, quoteShown: false,
      userCam: false
    };
    // ?p=0.85 still-frame hook (used for screenshots / sharing a moment)
    var params = new URLSearchParams(window.location.search);
    if (params.has("p")) {
      state.progress = clamp(parseFloat(params.get("p")) || 0, 0, 1);
      state.started = true;
    }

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

    playBtn.addEventListener("click", function () {
      if (!state.started) { controller.start(); return; }
      if (state.progress >= 1 && !state.playing) { state.progress = 0; state.userCam = false; }
      state.target = null;
      setPlaying(!state.playing);
    });
    root.querySelector('[data-act="replay"]').addEventListener("click", function () {
      state.started = true; state.progress = 0; state.target = null;
      state.quoteShown = false; state.userCam = false;
      setPlaying(true);
    });
    progressEl.addEventListener("input", function () {
      state.started = true;
      state.progress = progressEl.value / 1000;
      state.target = null;
      setPlaying(false);
    });
    root.querySelectorAll("[data-stage]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.started = true;
        state.target = STAGES[btn.getAttribute("data-stage")];
        setPlaying(false);
        if (btn.getAttribute("data-stage") === "quote") randomPhrase();
      });
    });
    function applyColor(name) {
      if (!PALETTES[name]) name = "mixed";
      state.color = name;
      phraseUniforms.uPalette.value = paletteUniform(name);
      phraseUniforms.uAccentRed.value = accentUniform(name, "red");
      phraseUniforms.uAccentPurple.value = accentUniform(name, "purple");
      phraseUniforms.uAccentCream.value = accentUniform(name, "cream");
      ribbonMaterial.color.set(PALETTES[name].main[1]);
      ribbonMaterial.emissive.set(PALETTES[name].main[0]);
      glow.material.color.set(PALETTES[name].main[1]);
      root.querySelectorAll("[data-color]").forEach(function (b) {
        b.classList.toggle("active", b.getAttribute("data-color") === name);
      });
    }
    root.querySelectorAll("[data-color]").forEach(function (btn) {
      btn.addEventListener("click", function () { applyColor(btn.getAttribute("data-color")); });
    });
    // Full-screen colour picker shown before the animation starts.
    var pickerEl = root.querySelector('[data-c="picker"]');
    var pickerDone = null;
    root.querySelectorAll("[data-pick]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        applyColor(btn.getAttribute("data-pick"));
        pickerEl.classList.add("hidden");
        var done = pickerDone; pickerDone = null;
        if (done) done(state.color);
      });
    });
    function pickColor(onDone) {
      pickerDone = onDone || null;
      pickerEl.classList.remove("hidden");
      var first = pickerEl.querySelector("[data-pick]");
      if (first) first.focus();
    }
    if (params.has("color")) applyColor(params.get("color"));
    if (params.has("picker")) pickColor(null);
    root.querySelector('[data-act="random"]').addEventListener("click", randomPhrase);
    searchEl.addEventListener("input", function () {
      var q = searchEl.value.trim().toLowerCase();
      if (!q) { state.highlightLang = -1; return; }
      var idx = data.findIndex(function (d) { return d.lang.toLowerCase() === q; });
      if (idx < 0) idx = data.findIndex(function (d) { return d.lang.toLowerCase().indexOf(q) === 0; });
      state.highlightLang = idx;
      if (idx >= 0 && data[idx].lang.toLowerCase() === q) showPhrase(data[idx]);
    });

    if (controls) {
      controls.addEventListener("start", function () { state.userCam = true; });
    }
    // tap (not drag) on the flower -> a large phrase
    var downPos = null, downTime = 0;
    renderer.domElement.addEventListener("pointerdown", function (e) {
      downPos = { x: e.clientX, y: e.clientY }; downTime = performance.now();
    });
    renderer.domElement.addEventListener("pointerup", function (e) {
      if (!downPos) return;
      var moved = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
      if (moved < 7 && performance.now() - downTime < 350) randomPhrase();
      downPos = null;
    });

    // ---- resize -----------------------------------------------------------
    var W = 1, H = 1;
    function resize() {
      W = Math.max(1, wrap.clientWidth); H = Math.max(1, wrap.clientHeight);
      renderer.setSize(W, H);
      camera.aspect = W / H;
      camera.updateProjectionMatrix();
      phraseUniforms.uPixelRatio.value = renderer.getPixelRatio();
    }
    window.addEventListener("resize", resize);
    resize();

    // Scripted camera pose for a timeline point, like the reel:
    // wide while phrases gather, closer as it blooms, then a zooming orbit
    // (close green phrases, wide side view, top-down) for the finale.
    function scriptedCamera(p, outPos, outTarget) {
      // Fit the whole bouquet (about 4.0 wide x 5.7 tall) inside the clear
      // area between the title header and the controls, on any aspect.
      var fitDist = Math.max(10.4, (camera.aspect < 0.7 ? 5.35 : 4.55) / (camera.aspect * 0.768));
      var azimuth, polar, dist, targetY;
      if (p < 0.55) {
        var t1 = smooth(p / 0.55);
        azimuth = lerp(-0.50, -0.16, t1);
        polar = lerp(1.34, 1.20, t1);
        dist = fitDist * lerp(1.22, 1.06, t1);
        targetY = lerp(-0.05, 0.12, t1);
      } else if (p < 0.88) {
        var t2 = smooth((p - 0.55) / 0.33);
        azimuth = lerp(-0.16, 0.20, t2);
        polar = lerp(1.20, 1.12, t2);
        dist = fitDist * lerp(1.06, 1.0, t2);
        targetY = 0.12;
      } else {
        // Finale: a gentle orbiting arc, dipping a little from above,
        // bouquet still fully framed and uncovered.
        var t3 = (p - 0.88) / 0.12;
        azimuth = 0.20 + Math.sin(t3 * Math.PI * 0.9) * 0.85;
        polar = 1.12 - Math.sin(t3 * Math.PI) * 0.24;
        dist = fitDist * (1.0 - Math.sin(t3 * Math.PI) * 0.05);
        targetY = 0.12 + Math.sin(t3 * Math.PI) * 0.22;
      }
      outPos.set(
        CAM_TARGET.x + dist * Math.sin(polar) * Math.sin(azimuth),
        targetY + dist * Math.cos(polar),
        CAM_TARGET.z + dist * Math.sin(polar) * Math.cos(azimuth)
      );
      outTarget.set(CAM_TARGET.x, targetY, CAM_TARGET.z);
    }

    // ---- main loop ----------------------------------------------------------
    var last = performance.now();
    var desiredPos = new THREE.Vector3(), desiredTarget = new THREE.Vector3();
    function frame(now) {
      requestAnimationFrame(frame);
      var dt = Math.min((now - last) / 1000, 0.05); last = now;
      var time = now / 1000;

      if (state.playing) {
        state.progress = clamp(state.progress + dt / DURATION, 0, 1);
        if (state.progress >= 1) {
          setPlaying(false);
          if (!state.quoteShown) { state.quoteShown = true; randomPhrase(); }
        }
      } else if (state.target !== null) {
        var diff = state.target - state.progress;
        state.progress += clamp(diff, -dt / 3.4, dt / 3.4);
        if (Math.abs(state.target - state.progress) < 0.002) {
          state.progress = state.target; state.target = null;
        }
      }
      var p = state.progress;
      phraseUniforms.uProgress.value = p;
      phraseUniforms.uTime.value = reduced ? 0 : time;
      phraseUniforms.uHighlight.value = state.highlightLang;

      // Stems draw in from the bundle upward as they grow.
      var stemGrow = smooth((p - 0.04) / 0.36);
      stemMeshes.forEach(function (mesh, mi) {
        var g = smooth((p - 0.04 - HEADS[mi].delay * 0.5) / 0.36);
        var count = Math.floor(mesh.userData.indexCount * g / 3) * 3;
        mesh.geometry.setDrawRange(0, count);
        mesh.visible = count > 0;
      });
      // Wrap + ribbon gather in once the stems have mostly grown.
      var wrapGrow = smooth((p - 0.30) / 0.24);
      wrapMesh.visible = rimMesh.visible = wrapGrow > 0.02;
      wrapMaterial.opacity = 0.55 * wrapGrow;
      var ribbonGrow = smooth((p - 0.46) / 0.16);
      ribbon.visible = ribbonGrow > 0.02;
      ribbon.scale.setScalar(Math.max(ribbonGrow, 0.001));
      glow.material.opacity = 0.13 * smooth((p - 0.55) / 0.33);
      if (!reduced) flowerGroup.rotation.y = Math.sin(time * 0.11) * 0.04;

      // camera: scripted reel move until the visitor grabs it
      if (!state.userCam) {
        scriptedCamera(p, desiredPos, desiredTarget);
        var k = params.has("p") ? 1 : 1 - Math.pow(0.0015, dt);
        camera.position.lerp(desiredPos, clamp(k, 0, 1));
        if (controls) controls.target.lerp(desiredTarget, clamp(k, 0, 1));
        else camera.lookAt(desiredTarget);
      }
      if (controls) {
        controls.autoRotate = rotateEl.checked && !reduced &&
          (state.userCam || (!state.playing && state.target === null && p >= 0.88));
        controls.update();
      }

      sentEl.textContent = fmt(Math.round(p * TOTAL_SENTENCES));
      langEl.textContent = Math.min(data.length, Math.ceil(p * data.length));
      if (document.activeElement !== progressEl) progressEl.value = Math.round(p * 1000);
      root.querySelectorAll("[data-stage]").forEach(function (btn) {
        btn.classList.toggle("active", Math.abs(STAGES[btn.getAttribute("data-stage")] - p) < 0.03);
      });

      renderer.render(scene, camera);
    }
    requestAnimationFrame(frame);

    var controller = {
      start: function () {
        state.started = true;
        if (reduced) { state.progress = Math.max(state.progress, STAGES.bloom); setPlaying(false); }
        else setPlaying(true);
      },
      randomPhrase: randomPhrase,
      pickColor: pickColor,
      applyColor: applyColor,
      setProgress: function (v) {
        state.started = true; state.progress = clamp(v, 0, 1);
        state.target = null; setPlaying(false);
      },
      getState: function () {
        return { progress: state.progress, particles: PARTICLE_COUNT, languages: data.length, color: state.color, drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
      }
    };
    window.__flower = controller;
    return controller;
  };
})();

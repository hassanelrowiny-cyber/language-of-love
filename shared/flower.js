// The language of love — real 3D flower (Three.js WebGL).
//
// A rose formed from thousands of tiny repeated phrases:
//  - Petals are layered parametric surfaces arranged by phyllotaxis
//    (golden angle 137.508°), morphing from a closed bud to an open bloom.
//  - Every phrase is an instanced quad sampling one canvas text atlas
//    (one draw call for all phrases). Petal, leaf and sepal phrases lie
//    tangent to their surface (aligned to the local petal frame, so the
//    words wrap the rose instead of striping horizontally); stem phrases
//    stay camera-facing billboards so they stay legible in close-up.
//  - Timeline: scattered phrases -> converge -> stem grows -> bud forms ->
//    bud opens / blooms -> camera zooms in and orbits -> quote.
// No ES modules, no fetch, no CDN: Three.js is bundled in shared/vendor/ so
// the ZIP works offline from file:// (only the YouTube music needs internet).
(function () {
  "use strict";
  var TOTAL_SENTENCES = 22186;
  var GOLDEN = 2.399963229728653; // golden angle, radians (137.508°)
  var PALETTES = {
    pink:   ["#c2185b", "#e84393", "#ff5fa8", "#ff8fbf", "#ffc2dd"],
    red:    ["#c1121f", "#e2231a", "#ff4d42", "#ff7a6b", "#ffb3ab"],
    purple: ["#7e22ce", "#a855f7", "#c084fc", "#d8b4fe", "#e9d5ff"],
    gold:   ["#d97706", "#f5b942", "#ffcf6b", "#ffe29a", "#fff3c4"]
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
    var taper = 0.42 + 0.26 * smooth((y - 1.35) / 1.45);
    var bx = x * taper, by = 1.62 + (y - HEAD_CY) * 1.18, bz = z * taper;
    return { x: lerp(bx, x, open), y: lerp(by, y, open), z: lerp(bz, z, open) };
  }
  function roseFrame(li, def, u, v, open) {
    return tangentFrame(function (du, dv) {
      return rosePoint(li, def, clamp(u + du, 0, 1), clamp(v + dv, 0, 1), open);
    });
  }

  window.initFlower = function (root, options) {
    options = options || {};
    var data = options.data || window.LANGUAGE_DATA || [{ lang: "English", text: "I love you" }];
    var kicker = options.kicker || ("I love you × " + fmt(TOTAL_SENTENCES));
    var titleHtml = options.titleHtml || 'the language<br>of <span class="love">love</span>';
    var ariaLabel = options.ariaLabel || "A 3D flower formed from I love you phrases in many languages";
    var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var isMobile = Math.min(window.innerWidth, window.innerHeight) < 700 ||
      (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
    var PARTICLE_COUNT = isMobile ? 14000 : 22000;

    root.innerHTML =
      '<div class="stage-wrap">' +
        '<div id="flowerCanvas" role="img" aria-label="' + ariaLabel + '"></div>' +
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

    var wrap = root.querySelector(".stage-wrap");
    var mount = root.querySelector("#flowerCanvas");
    var sentEl = root.querySelector('[data-c="sent"]');
    var langEl = root.querySelector('[data-c="lang"]');
    var popEl = root.querySelector('[data-c="pop"]');
    var quoteEl = root.querySelector('[data-c="quote"]');
    var playBtn = root.querySelector('[data-act="play"]');
    var progressEl = root.querySelector('[data-act="progress"]');
    var rotateEl = root.querySelector('[data-act="rotate"]');
    var searchEl = root.querySelector('[data-act="search"]');

    if (!window.THREE) {
      mount.innerHTML = '<p style="padding:120px 24px;text-align:center">🌸 The 3D flower could not start on this device.</p>';
      return { start: function () {}, showQuote: function () {}, randomPhrase: function () {} };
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
      return { start: function () {}, showQuote: function () {}, randomPhrase: function () {} };
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    mount.appendChild(renderer.domElement);
    renderer.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:grab";

    var scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x000000, 0.012);
    var camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    var CAM_TARGET = new THREE.Vector3(0, 0.05, 0);
    camera.position.set(3.2, 1.6, 10.5);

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

    // ---- petal / sepal / leaf / stem solid geometry ----------------------
    // Translucent solid surfaces under the text give the rose real layered
    // 3D volume and shading; the phrases sit on these same surfaces.
    function petalGeometry(layer) {
      var segU = 14, segV = 18;
      var positions = [], colors = [], indices = [];
      var cInner = new THREE.Color(0x8a8a8a), cOuter = new THREE.Color(0xffffff), tmpC = new THREE.Color();
      for (var j = 0; j <= segV; j++) {
        for (var i = 0; i <= segU; i++) {
          var u = i / segU, v = j / segV;
          var p = petalLocal(layer, u, v, 0);
          positions.push(p.x, p.y, p.z);
          tmpC.copy(cInner).lerp(cOuter, Math.pow(v, 1.4));
          var edge = 1 - Math.abs(u - 0.5) * 0.95;
          colors.push(tmpC.r * edge, tmpC.g * edge, tmpC.b * edge);
        }
      }
      for (var jj = 0; jj < segV; jj++) {
        for (var ii = 0; ii < segU; ii++) {
          var a = jj * (segU + 1) + ii, b = a + 1, c = a + segU + 1, d = c + 1;
          indices.push(a, c, b, b, c, d);
        }
      }
      var geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return geo;
    }

    // Solid layered petals under the phrases: distinct scalloped surfaces
    // with dark gaps between them, so the bloom reads as a rose, not a dome.
    // petalDefs is shared with the phrase particles so words sit exactly on
    // these petals (same azimuth, phase, length and tilt jitter).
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
    var petalMaterials = LAYERS.map(function (layer, li) {
      var col = new THREE.Color(PALETTES.pink[Math.min(4, li)]);
      return new THREE.MeshStandardMaterial({
        color: col, vertexColors: true, transparent: true,
        opacity: 0.10 + li * 0.018, roughness: 0.55,
        side: THREE.DoubleSide, depthWrite: false,
        emissive: col, emissiveIntensity: 0.38
      });
    });
    var petals = [];
    LAYERS.forEach(function (layer, li) {
      var geo = petalGeometry(layer);
      petalDefs[li].forEach(function (def) {
        var group = new THREE.Group();
        group.position.set(Math.sin(def.theta) * layer.baseR, layer.baseY, Math.cos(def.theta) * layer.baseR);
        group.rotation.order = "YXZ";
        group.rotation.y = def.theta;
        var mesh = new THREE.Mesh(geo, petalMaterials[li]);
        mesh.renderOrder = 1;
        group.add(mesh);
        flowerGroup.add(group);
        petals.push({ mesh: mesh, layer: layer, li: li, def: def });
      });
    });

    // Sepals: green pointed petals hugging the bud, folding back at bloom.
    var sepalLayer = { len: 0.50, wid: 0.24, budTilt: 0.32, bloomTilt: 2.00, baseR: 0.22, baseY: 1.22 };
    var greenMaterial = new THREE.MeshStandardMaterial({
      color: 0x1d9e4b, vertexColors: true, transparent: true, opacity: 0.05,
      roughness: 0.6, side: THREE.DoubleSide, depthWrite: false,
      emissive: 0x0a3d1e, emissiveIntensity: 0.4
    });
    var sepals = [];
    for (var sIdx = 0; sIdx < 6; sIdx++) {
      var sTheta = (sIdx / 6) * Math.PI * 2 + 0.4;
      var sGroup = new THREE.Group();
      sGroup.position.set(Math.sin(sTheta) * sepalLayer.baseR, sepalLayer.baseY, Math.cos(sTheta) * sepalLayer.baseR);
      sGroup.rotation.order = "YXZ";
      sGroup.rotation.y = sTheta;
      var sMesh = new THREE.Mesh(petalGeometry(sepalLayer), greenMaterial);
      sMesh.renderOrder = 1;
      sGroup.add(sMesh);
      flowerGroup.add(sGroup);
      sepals.push({ group: sGroup, mesh: sMesh });
    }

    // Stem: gently curved tube.
    var stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.10, -2.55, 0),
      new THREE.Vector3(-0.14, -1.75, 0.05),
      new THREE.Vector3(0.12, -0.95, -0.04),
      new THREE.Vector3(-0.05, -0.15, 0.02),
      new THREE.Vector3(0, 1.08, 0)
    ]);
    var stemMesh = new THREE.Mesh(
      new THREE.TubeGeometry(stemCurve, 48, 0.032, 10, false),
      new THREE.MeshStandardMaterial({ color: 0x0a5c2a, roughness: 0.7, emissive: 0x073d1c, emissiveIntensity: 0.12 })
    );
    flowerGroup.add(stemMesh);

    // Leaves: parametric surfaces reaching out from the stem, drooping.
    function leafPoint(side, baseY, u, v) {
      // v along leaf (0 base -> 1 tip), u across (-1..1)
      var len = 1.05;
      var widthProfile = Math.sin(Math.PI * (0.06 + 0.88 * v));
      var along = v * len;
      var x = side * (0.08 + along * 0.92);
      var y = baseY + Math.sin(v * Math.PI * 0.62) * 0.42 - v * v * 0.55 + Math.abs(u) * -0.10;
      var z = u * 0.34 * widthProfile + Math.sin(v * 3.1) * 0.05;
      return { x: x, y: y, z: z };
    }
    var leaves = [];
    [{side:-1,baseY:-0.95},{side:1,baseY:-1.55}].forEach(function (cfg) {
      var segU = 10, segV = 16, positions = [], colors = [], indices = [];
      for (var j = 0; j <= segV; j++) {
        for (var i = 0; i <= segU; i++) {
          var u = (i / segU) * 2 - 1, v = j / segV;
          var p = leafPoint(cfg.side, cfg.baseY, u, v);
          positions.push(p.x, p.y, p.z);
          var shade = 0.55 + 0.45 * v;
          colors.push(shade, shade, shade);
        }
      }
      for (var jj = 0; jj < segV; jj++) for (var ii = 0; ii < segU; ii++) {
        var a = jj * (segU + 1) + ii, b = a + 1, c = a + segU + 1, d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
      var geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      var mesh = new THREE.Mesh(geo, greenMaterial);
      mesh.renderOrder = 1;
      flowerGroup.add(mesh);
      leaves.push({ mesh: mesh, side: cfg.side, baseY: cfg.baseY });
    });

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
    glow.position.set(0, 1.90, -0.6);
    glow.scale.set(4.8, 4.8, 1);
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

    for (var i = 0; i < PARTICLE_COUNT; i++) {
      var roll = rnd();
      var kind = roll < 0.875 ? "petal" : (roll < 0.925 ? "stem" : (roll < 0.985 ? "leaf" : "sepal"));
      var bud, bloom, threshold, glyphH, shadeCode, bloomDelay, brightness = 1;
      var frameBud = null, frameBloom = null, angleJitter = 0.35;
      if (kind === "petal") {
        // Distinct layered petals: pick a layer weighted by petal area,
        // then a point on one petal surface, keeping a margin at the petal
        // edges so dark gaps separate neighbouring petals.
        var weights = [5, 8, 11, 15, 24], wSum = 63, wr = rnd() * wSum, li = 0;
        while (li < 4 && wr > weights[li]) { wr -= weights[li]; li++; }
        var layer = LAYERS[li];
        var def = petalDefs[li][Math.floor(rnd() * petalDefs[li].length)];
        var pu = 0.5 + (rnd() * 2 - 1) * 0.44;
        var pv = Math.pow(rnd(), 0.85);
        bud = rosePoint(li, def, pu, pv, 0);
        bloom = rosePoint(li, def, pu, pv, 1);
        frameBud = roseFrame(li, def, pu, pv, 0);
        frameBloom = roseFrame(li, def, pu, pv, 1);
        angleJitter = 0.12;
        // volume fill: jitter through the petal thickness so the bloom
        // is dense text, not a hollow shell you can see the stem through
        var thick = (rnd() - 0.5) * 0.05, spread = 1 + (rnd() - 0.5) * 0.04;
        bloom.x *= spread; bloom.z *= spread; bloom.y += thick;
        bud.y += thick * 0.5;
        threshold = 0.14 + li * 0.035 + rnd() * 0.10;
        glyphH = lerp(0.032, 0.046, li / 4) * (0.70 + rnd() * 0.65);
        // continuous shade: deep centre -> light rim, darker at petal base
        shadeCode = clamp(li * 0.62 + pv * 0.48 + (rnd() - 0.5) * 0.22, 0, 4);
        brightness = (0.62 + 0.55 * Math.pow(pv, 0.55)) * (1 - Math.abs(pu - 0.5) * 1.05) * (0.85 + rnd() * 0.50);
        bloomDelay = (4 - li) * 0.025 + rnd() * 0.03; // rim opens first, centre last
      } else if (kind === "stem") {
        var s = Math.pow(rnd(), 0.9); // 0 bottom -> 1 top of stem
        var centre = stemCurve.getPoint(s);
        var ang = rnd() * Math.PI * 2;
        var rad = 0.05 + rnd() * 0.04;
        bud = bloom = {
          x: centre.x + Math.cos(ang) * rad,
          y: centre.y + (rnd() - 0.5) * 0.05,
          z: centre.z + Math.sin(ang) * rad
        };
        threshold = 0.04 + s * 0.32 + rnd() * 0.04;
        glyphH = 0.028 + rnd() * 0.014; // larger green phrases, legible close-up
        shadeCode = 5 + Math.floor(rnd() * GREENS.length);
        brightness = 0.75 + rnd() * 0.5;
        bloomDelay = 0;
      } else if (kind === "leaf") {
        var leaf = leaves[Math.floor(rnd() * leaves.length)];
        var lu = (rnd() * 2 - 1) * 0.85, lv = Math.pow(rnd(), 0.85);
        var lp = leafPoint(leaf.side, leaf.baseY, lu, lv);
        bud = bloom = { x: lp.x, y: lp.y + 0.04, z: lp.z };
        frameBud = frameBloom = tangentFrame(function (du, dv) {
          return leafPoint(leaf.side, leaf.baseY,
            clamp(lu + du * 2, -1, 1), clamp(lv + dv, 0, 1));
        });
        angleJitter = 0.20;
        threshold = 0.28 + lv * 0.14 + rnd() * 0.08;
        glyphH = 0.042 + rnd() * 0.020;
        shadeCode = 5 + Math.floor(rnd() * GREENS.length);
        brightness = 0.75 + rnd() * 0.5;
        bloomDelay = 0;
      } else { // sepal
        var sTheta3 = rnd() * Math.PI * 2;
        var su = 0.5 + (rnd() - 0.5) * 0.7, sv = rnd();
        bud = petalWorld(sepalLayer, sTheta3, sepalLayer.budTilt, su, sv, 0, 0.9);
        bloom = petalWorld(sepalLayer, sTheta3, sepalLayer.bloomTilt, su, sv, 0, 1.0);
        frameBud = petalFrame(sepalLayer, sTheta3, sepalLayer.budTilt, su, sv, 0, 0.9, 0);
        frameBloom = petalFrame(sepalLayer, sTheta3, sepalLayer.bloomTilt, su, sv, 0, 1.0, 0);
        angleJitter = 0.20;
        threshold = 0.20 + rnd() * 0.14;
        glyphH = 0.028 + rnd() * 0.016;
        shadeCode = 5 + Math.floor(rnd() * GREENS.length);
        brightness = 0.75 + rnd() * 0.5;
        bloomDelay = rnd() * 0.05;
      }
      var greenScatter = kind !== "petal";
      aScatter[i * 3]     = (rnd() - 0.5) * 8.6;
      aScatter[i * 3 + 1] = greenScatter ? -2.7 + rnd() * 2.1 : (rnd() - 0.5) * 6.4 + 0.7;
      aScatter[i * 3 + 2] = (rnd() - 0.5) * 5.5;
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
      return PALETTES[name].map(function (hex) { return new THREE.Color(hex); });
    }
    var phraseUniforms = {
      uAtlas: { value: atlas },
      uProgress: { value: 0 },
      uTime: { value: 0 },
      uCols: { value: COLS },
      uRows: { value: ROWS },
      uHighlight: { value: -1 },
      uPalette: { value: paletteUniform("pink") },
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
        "  float bloom = smooth01((uProgress - 0.55 - aExtra.x) / 0.26);",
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
        "  if (shade < 4.5) {",
        "    float sf = clamp(shade, 0.0, 3.999);",
        "    vec3 cA = uPalette[0]; vec3 cB = uPalette[1];",
        "    if (sf >= 1.0) { cA = uPalette[1]; cB = uPalette[2]; }",
        "    if (sf >= 2.0) { cA = uPalette[2]; cB = uPalette[3]; }",
        "    if (sf >= 3.0) { cA = uPalette[3]; cB = uPalette[4]; }",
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
      controls.minDistance = 3.0;
      controls.maxDistance = 17;
      controls.maxPolarAngle = 1.72;
      controls.autoRotateSpeed = 1.1;
    }

    var state = {
      progress: reduced ? STAGES.bloom : 0,
      target: null, playing: false, started: false,
      color: "pink", highlightLang: -1, quoteShown: false,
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
    root.querySelectorAll("[data-color]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.color = btn.getAttribute("data-color");
        phraseUniforms.uPalette.value = paletteUniform(state.color);
        petalMaterials.forEach(function (mat, li) {
          mat.color.set(PALETTES[state.color][Math.min(4, li)]);
          mat.emissive.set(PALETTES[state.color][Math.min(4, li)]);
        });
        
        
        glow.material.color.set(PALETTES[state.color][1]);
        root.querySelectorAll("[data-color]").forEach(function (b) { b.classList.toggle("active", b === btn); });
      });
    });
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
      var aspectFit = clamp(0.98 / camera.aspect, 1, 1.55);
      var azimuth, polar, dist, targetY;
      if (p < 0.55) {
        var t1 = smooth(p / 0.55);
        azimuth = lerp(-0.55, -0.18, t1);
        polar = lerp(1.36, 1.18, t1);
        dist = lerp(11.4, 9.6, t1);
        targetY = lerp(-0.10, 0.55, t1);
      } else if (p < 0.88) {
        // Bloom: front, slightly above, head centred filling the frame
        // width with the stem still visible below it.
        var t2 = smooth((p - 0.55) / 0.33);
        azimuth = lerp(-0.18, 0.22, t2);
        polar = lerp(1.18, 1.10, t2);
        dist = lerp(9.6, 5.4, t2);
        targetY = lerp(0.55, 0.95, t2);
      } else {
        var t3 = (p - 0.88) / 0.12;
        azimuth = 0.22 + t3 * 2.5;
        polar = 1.10 - Math.sin(t3 * Math.PI) * 0.42;      // dip toward top-down
        dist = 5.4 - Math.sin(t3 * Math.PI * 0.85) * 1.3;  // push in close, ease back
        targetY = 0.95 + Math.sin(t3 * Math.PI) * 0.55;    // rise over the spiral centre
      }
      dist *= aspectFit;
      if (camera.aspect < 0.7) targetY -= 0.55;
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
    var titleBlock = root.querySelector(".title-block");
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

      petals.forEach(function (petal) {
        var bloom = smooth((p - 0.55 - (4 - petal.li) * 0.025) / 0.26);
        petal.mesh.rotation.x = lerp(
          petal.layer.budTilt + petal.def.tiltJitter * 0.4,
          petal.layer.bloomTilt + petal.def.tiltJitter, bloom);
        var grow = smooth((p - 0.13 - petal.li * 0.02) / 0.30);
        petal.mesh.scale.set(
          Math.max(grow, 0.001),
          Math.max(grow, 0.001) * petal.def.lenScale *
            lerp(petal.layer.budScale, petal.layer.bloomScale, bloom),
          Math.max(grow, 0.001));
        petal.mesh.visible = false; // phrases alone form the head; solids read as grey shards
      });
      sepals.forEach(function (sepal) {
        var bloom = smooth((p - 0.68) / 0.25);
        sepal.mesh.rotation.x = lerp(sepalLayer.budTilt, sepalLayer.bloomTilt, bloom);
        var grow = 0.3 + 0.7 * smooth((p - 0.14) / 0.3);
        sepal.mesh.scale.set(grow, grow, grow);
        sepal.mesh.visible = p > 0.10;
      });
      var stemGrow = smooth((p - 0.03) / 0.36);
      stemMesh.scale.set(1, Math.max(stemGrow, 0.001), 1);
      stemMesh.position.y = -2.55 * (1 - stemGrow);
      stemMesh.visible = stemGrow > 0.14;
      leaves.forEach(function (leaf, li) {
        var lg = smooth((p - 0.26 - li * 0.05) / 0.22);
        leaf.mesh.scale.set(Math.max(lg, 0.001), Math.max(lg, 0.001), Math.max(lg, 0.001));
        leaf.mesh.visible = false; // leaf phrases alone; solid leaf read as a dark blob
      });
      glow.material.opacity = 0.12 * smooth((p - 0.55) / 0.33);
      if (!reduced) flowerGroup.rotation.y = Math.sin(time * 0.11) * 0.05;
      titleBlock.style.opacity = String(1 - 0.90 * smooth((p - 0.52) / 0.26));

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
      showQuote: function (text) {
        quoteEl.textContent = text;
        quoteEl.classList.add("show");
      },
      randomPhrase: randomPhrase,
      setProgress: function (v) {
        state.started = true; state.progress = clamp(v, 0, 1);
        state.target = null; setPlaying(false);
      },
      getState: function () {
        return { progress: state.progress, particles: PARTICLE_COUNT, languages: data.length, drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
      }
    };
    window.__flower = controller;
    return controller;
  };
})();

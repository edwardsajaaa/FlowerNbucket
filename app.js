/*
 * Mekar 3D: Volumetric Hologram, Enchanted Crystal Dome & Romantic Living Flower Engine
 * Pure WebGL2 · Zero Dependencies · 100% Offline
 *
 * Upgrades:
 *  - Full 3D Perspective Camera with Drag-to-Orbit (yaw/pitch), Scroll/Pinch Zoom & Spatial Auto-Orbit
 *  - True 3D Helical Branch Depth, 3D Cylindrical Pedicels, 3D Teardrop-Dome-to-Bowl Petals & 3D Golden Stamens
 *  - 3 Switchable 3D Modes (smoothly crossfaded):
 *      1) Hologram 3D: Volumetric Emitter Pedestal, Rotating Celestial Rings, Light Rays & Opal-Prism Fresnel Shimmer
 *      2) Kubah 3D: Refractive 3D Crystal Bell-Jar Dome & Rose-Gold Reliquary Base
 *      3) Alami 3D: Pure Moonlit & Rose-Blush Botanical 3D Night Sky
 *  - Romantic Interactivity:
 *      - 6 Poetic Indonesian Love Whispers (click any flower to focus & read its whisper)
 *      - Custom Gift Dedication Modal (persisted in localStorage & shareable URL hash)
 *      - Press-and-Hold "Detak Hangat" (72-BPM rose-gold heartbeat resonance wave & firefly vortex)
 *      - 3D Falling Luminous Petals causing holographic base ripples + Cursor Stardust Ribbon
 *      - Synthesized Romantic Music-Box / Celesta & Warm Pad with Custom Stereo Reverb
 */
(function () {
  "use strict";

  const DATA = window.FLOWER_DATA;
  const canvas = document.getElementById("flowerCanvas");
  const heroTitle = document.getElementById("heroTitle");
  const modeBadgeText = document.getElementById("modeBadgeText");
  const controlDock = document.getElementById("controlDock");
  const btnReplay = document.getElementById("btnReplay");
  const btnToggle = document.getElementById("btnToggle");
  const labelToggle = document.getElementById("labelToggle");
  const bloomSlider = document.getElementById("bloomSlider");
  const bloomPct = document.getElementById("bloomPct");
  const btnAudio = document.getElementById("btnAudio");
  const iconAudioOff = document.getElementById("iconAudioOff");
  const iconAudioOn = document.getElementById("iconAudioOn");
  const btnAutoOrbit = document.getElementById("btnAutoOrbit");
  const btnDedicate = document.getElementById("btnDedicate");
  const modeBtns = document.querySelectorAll(".mode-btn");
  const fallbackEl = document.getElementById("fallback");

  // Whisper & Dedication UI
  const whisperCard = document.getElementById("whisperCard");
  const whisperTitle = document.getElementById("whisperTitle");
  const whisperQuote = document.getElementById("whisperQuote");
  const whisperRecipient = document.getElementById("whisperRecipient");
  const btnCloseWhisper = document.getElementById("btnCloseWhisper");
  const btnToggleSingle = document.getElementById("btnToggleSingle");
  const flowerTooltip = document.getElementById("flowerTooltip");
  const tooltipText = document.getElementById("tooltipText");

  const customCard = document.getElementById("customCard");
  const customToDisplay = document.getElementById("customToDisplay");
  const customMsgDisplay = document.getElementById("customMsgDisplay");
  const dedicateModal = document.getElementById("dedicateModal");
  const btnCloseModal = document.getElementById("btnCloseModal");
  const inputRecipient = document.getElementById("inputRecipient");
  const inputMessage = document.getElementById("inputMessage");
  const btnSaveDedicate = document.getElementById("btnSaveDedicate");
  const btnResetDedicate = document.getElementById("btnResetDedicate");
  const btnCopyLink = document.getElementById("btnCopyLink");

  if (!DATA) {
    fallbackEl.classList.remove("hidden");
    fallbackEl.textContent = "flower_data.js tidak ditemukan.";
    return;
  }

  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: true,
    depth: true,
    premultipliedAlpha: false,
    powerPreference: "high-performance",
  });

  if (!gl) {
    fallbackEl.classList.remove("hidden");
    return;
  }

  // ---------------------------------------------------------------------------
  // Romantic Whispers & 3D Depth Metadata for All 6 Blossoms
  // ---------------------------------------------------------------------------
  const FLOWER_LORE = {
    f5: {
      title: "Kelopak Pertama · Doa Sunyi",
      quote: "“Setiap kelopak yang terbuka perlahan adalah doa kecil yang diam-diam menyebut namamu.”",
      zBoost: 0.065,
    },
    f3: {
      title: "Kelopak Kedua · Teduh Malam",
      quote: "“Di tengah gelap paling sunyi, kehadiranmu tumbuh menjadi cahaya yang paling menenangkan.”",
      zBoost: 0.042,
    },
    f4: {
      title: "Kelopak Utama · Jantung Musim Dingin",
      quote: "“Seperti bunga es yang menyimpan rona merah muda hangat di jantungnya, begitu pula hatiku menyimpanmu.”",
      zBoost: 0.098,
    },
    f2: {
      title: "Kelopak Keempat · Musim yang Kembali",
      quote: "“Waktu boleh membeku di luar sana, namun rasa ini selalu menemukan musimnya untuk mekar kembali.”",
      zBoost: 0.074,
    },
    f1: {
      title: "Kelopak Kelima · Embun Bintang",
      quote: "“Tak perlu matahari yang terik; cukup satu tatapan hangatmu, dan seluruh duniaku ikut bermekaran.”",
      zBoost: -0.018,
    },
    f0: {
      title: "Kelopak Mahkota · Cahaya Abadi",
      quote: "“Tersimpan abadi dalam proyeksi cahaya, mekar perlahan, hanya untukmu, malam ini dan selamanya.”",
      zBoost: -0.036,
    },
  };

  // ---------------------------------------------------------------------------
  // Math, Matrix & 3D Projection Helpers
  // ---------------------------------------------------------------------------
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const degToRad = (d) => (d * Math.PI) / 180;
  const IMG_ASPECT = DATA.aspect; // ~0.5605 (736 / 1313)

  function smoothstepJS(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function easePetal(t) {
    t = clamp(t, 0, 1);
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    const s = t * t * (3 - 2 * t);
    const out = 1 - Math.pow(1 - t, 3.1);
    return clamp(lerp(s, out, 0.56), 0, 1);
  }

  // Minimal 4x4 column-major matrix utilities
  function mat4Perspective(fovRad, aspect, near, far) {
    const f = 1.0 / Math.tan(fovRad * 0.5);
    const nf = 1.0 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, 2 * far * near * nf, 0,
    ]);
  }

  function mat4LookAt(eye, target, up) {
    let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
    let zLen = Math.hypot(zx, zy, zz) || 1;
    zx /= zLen; zy /= zLen; zz /= zLen;

    let xx = up[1] * zz - up[2] * zy;
    let xy = up[2] * zx - up[0] * zz;
    let xz = up[0] * zy - up[1] * zx;
    let xLen = Math.hypot(xx, xy, xz) || 1;
    xx /= xLen; xy /= xLen; xz /= xLen;

    const yx = zy * xz - zz * xy;
    const yy = zz * xx - zx * xz;
    const yz = zx * xy - zy * xx;

    return new Float32Array([
      xx, yx, zx, 0,
      xy, yy, zy, 0,
      xz, yz, zz, 0,
      -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
      -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
      -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
      1,
    ]);
  }

  function mat4Multiply(a, b) {
    const out = new Float32Array(16);
    for (let col = 0; col < 4; col++) {
      const b0 = b[col * 4 + 0], b1 = b[col * 4 + 1], b2 = b[col * 4 + 2], b3 = b[col * 4 + 3];
      out[col * 4 + 0] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
      out[col * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
      out[col * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
      out[col * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
    }
    return out;
  }

  function projectWorldToScreen(vp, wx, wy, wz, viewW, viewH) {
    const cx = vp[0] * wx + vp[4] * wy + vp[8] * wz + vp[12];
    const cy = vp[1] * wx + vp[5] * wy + vp[9] * wz + vp[13];
    const cz = vp[2] * wx + vp[6] * wy + vp[10] * wz + vp[14];
    const cw = vp[3] * wx + vp[7] * wy + vp[11] * wz + vp[15];
    if (cw <= 0.01) return null;
    const ndcX = cx / cw;
    const ndcY = cy / cw;
    return {
      x: (ndcX * 0.5 + 0.5) * viewW,
      y: (0.5 - ndcY * 0.5) * viewH,
      ndcX,
      ndcY,
      depth: cz / cw,
      w: cw,
    };
  }

  // Exact shared 3D Coordinate Mapping (matches GLSL 1-to-1!)
  function stemDepthJS(xn, yn) {
    const h = clamp(1.0 - yn, 0.0, 1.0);
    return Math.sin(h * 4.4 - 0.35) * 0.085 + (xn - 0.48) * 0.20;
  }

  function stemWind3DJS(xn, yn, time, breezeX, breezeY) {
    const h = Math.pow(clamp(1.02 - yn, 0, 1.1), 1.55);
    const wx =
      (Math.sin(time * 0.76 + yn * 2.4) * 0.012 +
        Math.sin(time * 1.42 + yn * 4.1) * 0.004 +
        breezeX * 0.028) * h;
    const wy = (Math.cos(time * 0.62 + xn * 3.0) * 0.004 + breezeY * 0.010) * h;
    const wz = (Math.cos(time * 0.84 + yn * 2.9) * 0.014 + breezeX * 0.015) * h;
    return [wx, wy, wz];
  }

  function imgToWorld3DJS(xn, yn, zExtra, time, breezeX, breezeY) {
    const [wx, wy, wz] = stemWind3DJS(xn, yn, time, breezeX, breezeY);
    const px = xn + wx;
    const py = yn + wy;
    return [
      (px - 0.48) * 2.0 * IMG_ASPECT,
      (0.51 - py) * 2.0,
      stemDepthJS(xn, yn) + wz + zExtra,
    ];
  }

  // Pedestal base center in 3D world space (right beneath bottom of stem xn=0.432, yn=0.998)
  const PEDESTAL_CENTER = [-0.045, -0.985, -0.035];

  // ---------------------------------------------------------------------------
  // WebGL2 Shader Compilation & Texture Loader
  // ---------------------------------------------------------------------------
  function compileShader(type, source) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, source);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.error("Shader compile error:", gl.getShaderInfoLog(sh), "\n", source);
      throw new Error("Shader compile failed");
    }
    return sh;
  }

  function createProgram(vsSrc, fsSrc) {
    const prog = gl.createProgram();
    gl.attachShader(prog, compileShader(gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(prog, compileShader(gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error("Program link error:", gl.getProgramInfoLog(prog));
      throw new Error("Program link failed");
    }
    return prog;
  }

  function createTextureFromUri(dataUri) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    const img = new Image();
    img.decoding = "async";
    const promise = new Promise((resolve) => {
      img.onload = () => {
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        resolve(img);
      };
      img.onerror = () => resolve(null);
    });
    img.src = dataUri;
    return { tex, promise };
  }

  // ---------------------------------------------------------------------------
  // Shared GLSL 3D World & Hologram Snippet
  // ---------------------------------------------------------------------------
  const WORLD3D_SNIPPET = `
    uniform mat4 uViewProj;
    uniform vec3 uCamPos;
    uniform float uTime;
    uniform vec2 uBreeze;
    uniform float uHoloMix;     // 0..1 Hologram mode intensity
    uniform float uDomeMix;     // 0..1 Crystal Dome mode intensity
    uniform float uWarmPulse;   // 0..1 Press-and-hold romantic heartbeat wave
    uniform float uScanWave;    // vertical y scan wave [-1.2 .. +1.4]

    const float IMG_ASPECT = ${IMG_ASPECT.toFixed(6)};

    float stemDepth(vec2 imgP) {
      float h = clamp(1.0 - imgP.y, 0.0, 1.0);
      return sin(h * 4.4 - 0.35) * 0.085 + (imgP.x - 0.48) * 0.20;
    }

    vec3 windShift3D(float xn, float yn) {
      float h = pow(clamp(1.02 - yn, 0.0, 1.1), 1.55);
      float wx = (sin(uTime * 0.76 + yn * 2.4) * 0.012 +
                  sin(uTime * 1.42 + yn * 4.1) * 0.004 +
                  uBreeze.x * 0.028) * h;
      float wy = (cos(uTime * 0.62 + xn * 3.0) * 0.004 +
                  uBreeze.y * 0.010) * h;
      float wz = (cos(uTime * 0.84 + yn * 2.9) * 0.014 +
                  uBreeze.x * 0.015) * h;
      return vec3(wx, wy, wz);
    }

    vec3 imgToWorld(vec2 imgP, float zExtra) {
      vec3 w = windShift3D(imgP.x, imgP.y);
      vec2 p = imgP + w.xy;
      return vec3(
        (p.x - 0.48) * 2.0 * IMG_ASPECT,
        (0.51 - p.y) * 2.0,
        stemDepth(imgP) + w.z + zExtra
      );
    }

    vec3 computeBudAxis(vec2 cImg, vec2 aImg, float tilt) {
      vec2 away = normalize((cImg - aImg) * vec2(IMG_ASPECT, -1.0) + vec2(0.0, 0.35));
      return normalize(vec3(away.x * 0.52, max(0.62, away.y * 0.78), 0.48 - 0.15 * tilt));
    }

    // Exact shared 3D receptacle apex where pedicel, calyx sepals & flower funnel meet with ZERO gap!
    vec3 computeReceptacleApex(vec2 cImg, vec2 aImg, vec2 radii, float zBoost, float tilt, float bloom) {
      vec3 center3D = imgToWorld(cImg, zBoost);
      vec3 anchor3D = imgToWorld(aImg, 0.0);
      float R3 = max(radii.y * 2.0, 0.10);
      vec3 budAxis = computeBudAxis(cImg, aImg, tilt);
      vec3 openBase = center3D + vec3(0.0, 0.0, -0.22 * R3);
      vec3 closedBase = center3D + (anchor3D - center3D) * 0.26 - budAxis * (0.095 * R3);
      return mix(closedBase, openBase, clamp(bloom, 0.0, 1.0));
    }

    // Subtle iridescent prism palette for hologram Fresnel shimmer
    vec3 prismPalette(float t) {
      return 0.55 + 0.45 * cos(6.28318 * (t + vec3(0.00, 0.28, 0.58)));
    }
  `;

  // ---------------------------------------------------------------------------
  // 1) Deep Romantic Night Sky + Volumetric Hologram Beam + Bloom Halos
  // ---------------------------------------------------------------------------
  const BG_VS = `#version 300 es
    in vec2 aPos;
    out vec2 vUv;
    void main() {
      vUv = aPos * 0.5 + 0.5;
      gl_Position = vec4(aPos, 0.0, 1.0);
    }
  `;

  const BG_FS = `#version 300 es
    precision highp float;
    in vec2 vUv;
    out vec4 fragColor;

    uniform float uTime;
    uniform float uAspect;
    uniform float uBloomAvg;
    uniform float uHoloMix;
    uniform float uDomeMix;
    uniform float uWarmPulse;
    uniform vec2 uPedestalScreen; // [0..1] screen UV of 3D pedestal
    uniform vec4 uCenters[6];     // xy = screen UV [0..1], z = bloom, w = warmCore
    uniform vec3 uColors[6];

    void main() {
      // Pure obsidian night sky with ultra-subtle romantic midnight-indigo & rose undertone
      vec2 centered = (vUv - 0.5) * vec2(uAspect, 1.0);
      float vig = exp(-dot(centered, centered) * 2.1);
      vec3 sky = mix(vec3(0.002, 0.004, 0.010), vec3(0.010, 0.016, 0.034), vig);
      // Warm romantic heartbeat wash when holding touch
      float hb = 0.5 + 0.5 * sin(uTime * 7.5);
      sky += vec3(0.038, 0.012, 0.024) * vig * uWarmPulse * (0.7 + 0.3 * hb);

      // Soft round blossom halos projected at each flower's true 3D screen position
      for (int i = 0; i < 6; i++) {
        vec2 d = (vUv - uCenters[i].xy) * vec2(uAspect, 1.0);
        float b = uCenters[i].z;
        float warm = uCenters[i].w;
        float pulse = 0.90 + 0.10 * sin(uTime * 1.2 + float(i) * 1.37);
        float r2 = dot(d, d);
        float halo = exp(-r2 * mix(120.0, 38.0, b)) * (0.016 + 0.044 * b) * pulse;
        float coreH = exp(-r2 * mix(260.0, 95.0, b)) * (0.015 + 0.048 * b) * pulse;
        vec3 baseCol = mix(uColors[i], vec3(1.0, 0.68, 0.78), uWarmPulse * 0.55);
        vec3 innerTone = mix(baseCol, vec3(1.0, 0.74, 0.78), max(warm * 0.8, uWarmPulse * 0.7));
        sky += baseCol * halo + innerTone * coreH;
      }

      fragColor = vec4(sky, 1.0);
    }
  `;

  // ---------------------------------------------------------------------------
  // 2) 3D Holographic Projector Pedestal & Ripple Floor Shader
  // ---------------------------------------------------------------------------
  const HOLO_BASE_VS = `#version 300 es
    in vec2 aQuad; // [-1..1] XZ plane around pedestal center
    out vec2 vLocal;
    out vec3 vWorld;
    uniform mat4 uViewProj;
    uniform vec3 uBaseCenter;
    uniform float uRadius;
    void main() {
      vLocal = aQuad;
      vec3 wp = uBaseCenter + vec3(aQuad.x * uRadius, 0.0, aQuad.y * uRadius);
      vWorld = wp;
      gl_Position = uViewProj * vec4(wp, 1.0);
    }
  `;

  const HOLO_BASE_FS = `#version 300 es
    precision highp float;
    in vec2 vLocal;
    in vec3 vWorld;
    out vec4 fragColor;

    uniform float uTime;
    uniform float uHoloMix;
    uniform float uDomeMix;
    uniform float uWarmPulse;
    uniform float uBloomAvg;
    uniform vec3 uRipple; // xy = local hit pos, z = age [0..1]

    void main() {
      float vis = max(uHoloMix, max(uDomeMix * 0.9, 0.28)); // subtle starlight ring even in Natural mode!
      float r = length(vLocal);
      if (r > 1.0) discard;
      float ang = atan(vLocal.y, vLocal.x);

      vec3 cyan = vec3(0.38, 0.84, 1.0);
      vec3 rose = vec3(1.0, 0.62, 0.78);
      vec3 gold = vec3(1.0, 0.86, 0.66);
      vec3 theme = mix(mix(cyan, rose, 0.35 + 0.25 * sin(ang * 2.0 + uTime)), gold, uDomeMix * 0.55);
      theme = mix(theme, rose, uWarmPulse * 0.65);

      float inten = 0.0;

      // Center emitter lens glow where the stem emerges
      inten += exp(-r * r * 55.0) * 0.75;

      // Concentric crisp 3D holographic rings
      float ring1 = exp(-pow((r - 0.28) * 65.0, 2.0));
      float ring2 = exp(-pow((r - 0.54) * 75.0, 2.0));
      float ring3 = exp(-pow((r - 0.82) * 85.0, 2.0));

      // Rotating celestial dashes on ring2 & ring3
      float dash2 = smoothstep(-0.2, 0.3, sin(ang * 12.0 - uTime * 1.15));
      float dash3 = smoothstep(0.1, 0.5, sin(ang * 24.0 + uTime * 0.75));
      inten += ring1 * 0.65 + ring2 * (0.25 + 0.55 * dash2) + ring3 * (0.18 + 0.45 * dash3) * max(uHoloMix, uDomeMix);

      // Subtle radial compass ticks & hologram grid polar lines
      if (uHoloMix > 0.02) {
        float spokes = exp(-pow(sin(ang * 8.0 + uTime * 0.25) * 24.0, 2.0)) * smoothstep(0.28, 0.80, r) * (1.0 - smoothstep(0.80, 0.92, r));
        float scanPulse = fract(r * 2.2 - uTime * 0.45);
        float pulseWave = exp(-pow((r - fract(uTime * 0.28) * 0.92) * 28.0, 2.0)) * (1.0 - r);
        inten += (spokes * 0.22 + pulseWave * 0.35 + (1.0 - scanPulse) * 0.04) * uHoloMix;
      }

      // Solid brushed rose-gold rim accent in Crystal Dome mode
      if (uDomeMix > 0.02) {
        float domeRim = exp(-pow((r - 0.74) * 52.0, 2.0)) * 0.85;
        inten += domeRim * uDomeMix;
      }

      // Interactive ripple when a falling 3D petal lands on the pedestal!
      if (uRipple.z > 0.01 && uRipple.z < 0.99) {
        float dr = distance(vLocal, uRipple.xy);
        float ripR = uRipple.z * 0.48;
        float rip = exp(-pow((dr - ripR) * 48.0, 2.0)) * (1.0 - uRipple.z);
        inten += rip * 0.75;
      }

      float fadeEdge = 1.0 - smoothstep(0.86, 1.0, r);
      float alpha = clamp(inten * fadeEdge * vis * (0.65 + 0.35 * uBloomAvg), 0.0, 0.95);
      if (alpha < 0.004) discard;
      fragColor = vec4(theme * (0.85 + 0.45 * inten), alpha);
    }
  `;

  // ---------------------------------------------------------------------------
  // 3) 3D Stem & Foliage Mesh + 3D Cylindrical Pedicel Connections
  // ---------------------------------------------------------------------------
  const STEM_VS = `#version 300 es
    in vec2 aImg;
    out vec2 vUv;
    out vec3 vWorld;
    ${WORLD3D_SNIPPET}
    void main() {
      vUv = aImg;
      // Subtle breathing on the feathery frost bud at (0.358, 0.578)
      float dFrost = distance(aImg, vec2(0.358, 0.578));
      float frostBreath = exp(-dFrost * dFrost * 380.0) * sin(uTime * 1.8) * 0.0025;
      vec2 p = aImg + (aImg - vec2(0.358, 0.578)) * frostBreath * 12.0;
      vec3 wp = imgToWorld(p, 0.0);
      vWorld = wp;
      gl_Position = uViewProj * vec4(wp, 1.0);
    }
  `;

  const STEM_FS = `#version 300 es
    precision highp float;
    in vec2 vUv;
    in vec3 vWorld;
    out vec4 fragColor;

    uniform sampler2D uTex;
    uniform float uTime;
    uniform float uBloomAvg;
    uniform float uHoloMix;
    uniform float uWarmPulse;
    uniform float uScanWave;

    void main() {
      vec4 tex = texture(uTex, vUv);
      if (tex.a < 0.004) discard;
      vec3 col = tex.rgb;

      // Living crystal twinkle on the feathery frost bud
      float dFrost = distance(vUv, vec2(0.358, 0.578));
      if (dFrost < 0.075) {
        vec2 px = vec2(1.0 / 736.0, 1.0 / 1313.0);
        float lum = dot(col, vec3(0.299, 0.587, 0.114));
        float avg = (
          dot(texture(uTex, vUv + vec2(px.x, 0.0)).rgb, vec3(0.299, 0.587, 0.114)) +
          dot(texture(uTex, vUv - vec2(px.x, 0.0)).rgb, vec3(0.299, 0.587, 0.114)) +
          dot(texture(uTex, vUv + vec2(0.0, px.y)).rgb, vec3(0.299, 0.587, 0.114)) +
          dot(texture(uTex, vUv - vec2(0.0, px.y)).rgb, vec3(0.299, 0.587, 0.114))
        ) * 0.25;
        float spark = max(0.0, lum - avg - 0.03);
        float tw = 0.5 + 0.5 * sin(uTime * 4.5 + vUv.x * 380.0 + vUv.y * 520.0);
        col += vec3(0.82, 0.95, 1.0) * spark * tw * 2.8;
      }

      col *= mix(0.88, 1.04, uBloomAvg);

      // Holographic bioluminescent vein shimmer & rising light-scan wave!
      if (uHoloMix > 0.01) {
        float scanLines = 0.92 + 0.08 * sin(vWorld.y * 190.0 - uTime * 3.5);
        float wave = exp(-pow((vWorld.y - uScanWave) * 7.5, 2.0));
        vec3 holoStem = mix(col, vec3(0.28, 0.85, 0.88) * (0.35 + dot(col, vec3(0.33))), 0.34 * uHoloMix);
        col = holoStem * scanLines + vec3(0.42, 0.88, 1.0) * wave * 0.32 * uHoloMix;
      }

      // Romantic warm rose-gold pulse
      col += vec3(0.22, 0.08, 0.12) * uWarmPulse * 0.45;

      float lumMask = smoothstep(0.03, 0.15, max(tex.r, max(tex.g, tex.b)));
      // Smoothly dissolve the bottom end of the stem into the dark void
      float bottomFade = smoothstep(-0.98, -0.76, vWorld.y);
      fragColor = vec4(col, tex.a * lumMask * bottomFade);
    }
  `;

  // 3a) Solid 3D Cylindrical Main Stem & Sub-Branches Shader (round 3D volume from 90°/180°!)
  const STEM_TUBE_VS = `#version 300 es
    in vec3 aTubeImg;  // xy = image coords along stem spine, z = tube radius
    in vec3 aTubeNorm; // 3D outward normal around cylinder circumference
    in float aTubeV;
    out vec2 vGrid;
    out float vRim;
    out vec3 vWorld;
    ${WORLD3D_SNIPPET}
    void main() {
      vGrid = vec2(0.5, aTubeV);
      vec3 spine = imgToWorld(aTubeImg.xy, 0.0);
      vec3 wp = spine + aTubeNorm * aTubeImg.z;
      vWorld = wp;
      vec3 viewDir = normalize(uCamPos - wp);
      vRim = 1.0 - abs(dot(normalize(aTubeNorm), viewDir));
      gl_Position = uViewProj * vec4(wp, 1.0);
    }
  `;

  // 3b) Flush 3D Curved Pedicel + Swollen Green Hypanthium Receptacle Cup Shader
  const PEDICEL_VS = `#version 300 es
    in vec2 aGrid; // x = angle [0..1], y = t along tube [0..1]
    out vec2 vGrid;
    out float vRim;
    out vec3 vWorld;

    uniform vec2 uStemAnchor;
    uniform vec2 uFlowerCenter;
    uniform vec2 uRadii;
    uniform float uZBoost;
    uniform float uTilt;
    uniform float uFaceAngle;
    uniform float uBloom;
    ${WORLD3D_SNIPPET}

    void main() {
      vGrid = aGrid;
      float t = aGrid.y;
      float R3 = max(uRadii.y * 2.0, 0.10);
      vec3 p0 = imgToWorld(uStemAnchor, 0.0);
      vec3 apex = computeReceptacleApex(uFlowerCenter, uStemAnchor, uRadii, uZBoost, uTilt, uBloom);

      // Cup axis points from back of flower into the blossom heart so the receptacle seats 100% flush!
      vec2 faceW = vec2(cos(uFaceAngle), -sin(uFaceAngle));
      vec3 openAxis = normalize(vec3(faceW * (0.18 + 0.30 * uTilt), 1.0));
      vec3 budAxis = computeBudAxis(uFlowerCenter, uStemAnchor, uTilt);
      vec3 cupAxis = normalize(mix(budAxis, openAxis, clamp(uBloom, 0.0, 1.0)));

      // Seat p1 flush at the outer back of the blossom funnel (never poking through to the front center!)
      vec3 p1 = apex - cupAxis * (0.012 * R3);
      vec3 mid = mix(p0, p1, 0.52) - cupAxis * (0.055 * R3) + vec3(0.0, 0.008, 0.0);
      vec3 spine = mix(mix(p0, mid, t), mix(mid, p1, t), t);

      vec3 tang = normalize(mix(mid - p0, p1 - mid, t) + vec3(0.0001));
      vec3 upRef = abs(tang.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
      vec3 n1 = normalize(cross(tang, upRef));
      vec3 n2 = cross(tang, n1);

      float ang = aGrid.x * 6.2831853;
      // Slender stem twig (t < 0.68) swelling into a neat botanical green receptacle cup (t = 0.68..1.0)
      float bulbProfile = smoothstep(0.68, 0.98, t) * sin(smoothstep(0.64, 1.0, t) * 1.75);
      float rad = mix(0.0048, 0.0058, t) + bulbProfile * (0.115 * R3);

      vec3 norm = cos(ang) * n1 + sin(ang) * n2;
      vec3 wp = spine + norm * rad;
      vWorld = wp;
      vec3 viewDir = normalize(uCamPos - wp);
      vRim = 1.0 - abs(dot(norm, viewDir));
      gl_Position = uViewProj * vec4(wp, 1.0);
    }
  `;

  // 3c) 5 Pointed 3D Olive-Green Calyx Sepals Cradling the Back of Every Blossom!
  const CALYX_VS = `#version 300 es
    in vec3 aCalyx; // x = s [-1..1] width, y = v [0..1] base->tip, z = sepalIdx [0..4]
    out vec2 vGrid;
    out float vRim;
    out vec3 vWorld;

    uniform vec2 uStemAnchor;
    uniform vec2 uFlowerCenter;
    uniform vec2 uRadii;
    uniform float uZBoost;
    uniform float uTilt;
    uniform float uFaceAngle;
    uniform float uBloom;
    uniform float uSeed;
    ${WORLD3D_SNIPPET}

    void main() {
      float s = aCalyx.x;
      float v = aCalyx.y;
      float idx = aCalyx.z;
      vGrid = vec2(s * 0.5 + 0.5, 0.55 + 0.45 * v);

      float R3 = max(uRadii.y * 2.0, 0.10);
      vec3 apex = computeReceptacleApex(uFlowerCenter, uStemAnchor, uRadii, uZBoost, uTilt, uBloom);

      vec2 faceW = vec2(cos(uFaceAngle), -sin(uFaceAngle));
      vec3 openAxis = normalize(vec3(faceW * (0.18 + 0.30 * uTilt), 1.0));
      vec3 budAxis = computeBudAxis(uFlowerCenter, uStemAnchor, uTilt);
      vec3 cupAxis = normalize(mix(budAxis, openAxis, clamp(uBloom, 0.0, 1.0)));

      vec3 refUp = abs(cupAxis.y) > 0.92 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
      vec3 axU = normalize(cross(refUp, cupAxis));
      vec3 axV = cross(cupAxis, axU);

      float az = idx * 1.256637 + uSeed;
      vec3 radDir = cos(az) * axU + sin(az) * axV;
      vec3 tangDir = -sin(az) * axU + cos(az) * axV;

      // Sepals hug the closed rosebud tightly, and peel open along the back wall of the 3D flower cup!
      float len = R3 * mix(0.52, 0.44, uBloom);
      float halfW = R3 * 0.105 * sin(pow(v, 0.55) * 3.14159) * (1.0 - 0.35 * v);

      float openR = (0.07 + v * 0.36) * R3;
      float openFwd = (-0.025 + pow(v, 1.2) * 0.16 - pow(v, 2.5) * 0.08) * R3;
      float closedR = (0.08 + sin(v * 2.3) * 0.25) * R3;
      float closedFwd = (0.02 + v * 0.48) * R3;

      float rOut = mix(closedR, openR, uBloom);
      float zFwd = mix(closedFwd, openFwd, uBloom);

      vec3 wp = apex + radDir * rOut + tangDir * (s * halfW) + cupAxis * zFwd;
      vec3 norm = normalize(radDir * 0.75 - cupAxis * 0.55 + tangDir * (s * 0.25));
      vWorld = wp;
      vRim = 1.0 - abs(dot(norm, normalize(uCamPos - wp)));
      gl_Position = uViewProj * vec4(wp, 1.0);
    }
  `;

  const PEDICEL_FS = `#version 300 es
    precision highp float;
    in vec2 vGrid;
    in float vRim;
    in vec3 vWorld;
    out vec4 fragColor;
    uniform float uHoloMix;
    uniform float uScanWave;
    void main() {
      // Soft 3D studio shading matching the authentic olive-sage tones of the photograph stem
      vec3 darkSage = vec3(0.08, 0.14, 0.09);
      vec3 midOlive = vec3(0.20, 0.30, 0.19);
      float centerShade = 1.0 - vRim * 0.42;
      vec3 base = mix(darkSage, midOlive, vGrid.y * 0.85 + 0.15) * centerShade;
      base += vec3(0.14, 0.22, 0.17) * pow(vRim, 2.4);
      if (uHoloMix > 0.01) {
        float wave = exp(-pow((vWorld.y - uScanWave) * 7.5, 2.0));
        base = mix(base, vec3(0.18, 0.58, 0.62), 0.24 * uHoloMix) + vec3(0.38, 0.88, 1.0) * wave * 0.28 * uHoloMix;
      }
      float bottomFade = smoothstep(-0.98, -0.76, vWorld.y);
      if (bottomFade < 0.005) discard;
      fragColor = vec4(base, 0.98 * bottomFade);
    }
  `;

  // ---------------------------------------------------------------------------
  // 4) True 3D Teardrop-Rosebud-to-Bowl Petal Shader + Opal Hologram Fresnel
  // ---------------------------------------------------------------------------
  const PETAL_VS = `#version 300 es
    /*
     * aLocal:
     *   x = radial fraction r in [0..1.1]
     *   y = angle theta in screen-space radians (0=right, PI/2=down)
     *   z = partition-of-unity blend weight
     *   w = normalized petal span s in [-1..1]
     */
    in vec4 aLocal;

    out vec2 vTexUv;
    out float vWeight;
    out float vRadial;
    out float vEdge;
    out float vPetalBloom;
    out vec3 vNormal;
    out vec3 vWorld;
    out vec3 vFlowerFwd;

    uniform vec2 uCenter;
    uniform vec2 uRadii;
    uniform vec4 uCrop;
    uniform vec2 uStemAnchor;
    uniform float uFaceAngle;
    uniform float uTilt;
    uniform float uZBoost;
    uniform float uPetalBloom;
    uniform float uGlobalBloom;
    uniform float uPetalMid;
    uniform float uLayerOffset;
    uniform float uHoverPulse;
    uniform float uIsCore;
    uniform float uSeed;
    uniform float uWhorlScale;
    uniform float uWhorlZ;
    uniform float uWhorlRot;
    uniform float uWhorlIdx;

    ${WORLD3D_SNIPPET}

    void main() {
      float r = aLocal.x;
      float theta = aLocal.y;
      float weight = aLocal.z;
      float s = aLocal.w;

      // Exact photographic UV coordinates on the flower crop
      vec2 openImgOff = vec2(cos(theta) * uRadii.x * r, sin(theta) * uRadii.y * r);
      vec2 imgOpen = uCenter + openImgOff;
      vTexUv = (imgOpen - uCrop.xy) / (uCrop.zw - uCrop.xy);
      vWeight = weight;
      vRadial = r;
      vEdge = abs(s);
      vPetalBloom = uPetalBloom;

      // Flower base center in 3D world coordinates (locked to swaying 3D stem!)
      vec3 center3D = imgToWorld(uCenter, uZBoost);
      vec3 anchor3D = imgToWorld(uStemAnchor, 0.0);

      // Local 3D coordinates of the FULLY OPEN blossom (world scale, Y-up!)
      // NOTE: Open 3D position depends ONLY on (r, theta), continuous across all petals -> ZERO 3D SEAMS!
      float openX = openImgOff.x * 2.0 * IMG_ASPECT;
      float openY = -openImgOff.y * 2.0;

      // Subtle living breath & wind flutter
      float breath = sin(uTime * 1.18 + uSeed + r * 2.2) * (0.014 + 0.028 * uHoverPulse);
      float flutter = sin(uTime * 2.4 + uSeed * 3.1 + theta * 3.0) * 0.009 * uPetalBloom;
      float scaleOpen = 1.0 + (breath + flutter + uHoverPulse * 0.045) * r;

      // Deep sculptural 3D botanical chalice/cup curvature + ruffled 5-petal wave + organic 3D facing tilt!
      // NOTE: Depends ONLY on (r, theta) -> 100% continuous across all 5 feathered petals (ZERO 3D SEAMS!)
      vec2 faceWorld2 = vec2(cos(uFaceAngle), -sin(uFaceAngle));
      float R3 = max(uRadii.y * 2.0, 0.10);
      float rCl = clamp(r, 0.0, 1.10);
      float uR = clamp(rCl / 1.08, 0.0, 1.0);

      // Deep conical funnel at center (-0.22 * R3 seated inside green receptacle!) curving forward
      // into a full voluptuous 3D petal bowl with gently recurved/reflexed outer rim!
      float bowlZ = (-0.22 + 0.64 * sin(pow(uR, 0.62) * 1.92)) * R3;
      float lobeWave = (sin(theta * 5.0 + uSeed * 2.0) * 0.085 + cos(theta * 10.0 - uSeed) * 0.028) * R3 * uR * uR;
      // Natural 3D blossom tilt so at 90-deg side view the 6 flowers angle organically instead of flat parallel plates!
      float tiltMag = 0.20 + 0.34 * uTilt;
      vFlowerFwd = normalize(vec3(faceWorld2 * tiltMag, 1.0));
      float tiltPlane = dot(vec2(openX, openY), faceWorld2) * (-tiltMag);
      vec3 posOpen = vec3(openX * scaleOpen, openY * scaleOpen, bowlZ + lobeWave + tiltPlane);

      // Accurate 3D chalice surface normal (curves smoothly outward around the bowl!)
      vec3 radialOut = normalize(vec3(openX, openY, 0.0001));
      float slopeZ = cos(pow(uR, 0.62) * 1.92) * 0.82;
      vec3 normOpen = normalize(vec3(-radialOut.x * slopeZ + faceWorld2.x * tiltMag * 0.6,
                                     -radialOut.y * slopeZ + faceWorld2.y * tiltMag * 0.6,
                                     1.0));

      // Nested inner 3D petal whorls fill the flower chalice with plush, layered botanical volume!
      if (uWhorlIdx > 0.5) {
        float cr = cos(uWhorlRot);
        float sr = sin(uWhorlRot);
        vec2 rotOpen = vec2(openX * cr - openY * sr, openX * sr + openY * cr) * uWhorlScale;
        float innerBowlZ = (-0.16 + 0.05 * uWhorlIdx + (0.64 + uWhorlZ) * sin(pow(uR, 0.54) * 1.72)) * R3;
        float innerWave = (sin(theta * 5.0 + uWhorlRot * 3.0 + uSeed * 2.0) * 0.06 + cos(theta * 10.0 - uSeed) * 0.022) * R3 * uR * uR;
        float tiltPlaneInner = dot(rotOpen, faceWorld2) * (-tiltMag);
        posOpen = vec3(rotOpen.x * scaleOpen, rotOpen.y * scaleOpen, innerBowlZ + innerWave + tiltPlaneInner);

        vec3 radIn = normalize(vec3(rotOpen.x, rotOpen.y, 0.0001));
        float slopeIn = cos(pow(uR, 0.54) * 1.72) * (0.92 + 0.25 * uWhorlIdx);
        normOpen = normalize(vec3(-radIn.x * slopeIn + faceWorld2.x * tiltMag * 0.6,
                                  -radIn.y * slopeIn + faceWorld2.y * tiltMag * 0.6,
                                  1.0));
      }

      float closed = 1.0 - clamp(uPetalBloom, 0.0, 1.0);
      float c = pow(closed, 1.04);

      vec3 localPos = posOpen;
      vec3 localNorm = normOpen;

      if (uIsCore > 0.5) {
        float coreS = mix(0.32, 1.0, smoothstep(0.08, 0.88, uGlobalBloom));
        localPos = posOpen * vec3(coreS, coreS, 1.0) + (anchor3D - center3D) * (0.26 * c) + vec3(0.0, 0.0, -R3 * 0.04 * closed);
      } else {
        // === SCULPTURAL 3D TAPERED TULIP/ROSEBUD DOME (ELEGANT POINTED TIP, ZERO MARBLE BALL!) ===
        // Bud pointing axis leans gracefully upward & outward along the branch for ALL 6 flowers!
        vec2 awayFromStem = normalize((uCenter - uStemAnchor) * vec2(IMG_ASPECT, -1.0) + vec2(0.0, 0.35));
        vec3 budAxis = normalize(vec3(awayFromStem.x * 0.52, max(0.62, awayFromStem.y * 0.78), 0.48 - 0.15 * uTilt));
        vec3 refUp = abs(budAxis.y) > 0.92 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
        vec3 budU = normalize(cross(refUp, budAxis));
        vec3 budV = cross(budAxis, budU);

        float worldMid = -uPetalMid;
        float worldTheta = -theta;
        // Spiral-imbricated petal wrap (slight twist near apex like a real rosebud!)
        float rClamped = clamp(r, 0.0, 1.06);
        float twist = pow(rClamped, 1.6) * 0.28;
        float azim = worldMid + twist + (worldTheta - worldMid) * 0.78;

        // Graceful tulip/rosebud profile: rounded lower belly, delicately tapered pointed apex!
        float u = clamp(rClamped / 1.06, 0.0, 1.0);
        float belly = sin(pow(u, 0.72) * 3.14159);
        float taper = 1.0 - 0.35 * u * u;
        float nest = 1.0 + 0.09 * uLayerOffset * (1.0 - u * 0.45);
        float domeRad = belly * taper * R3 * 0.34 * nest * (1.0 - 0.14 * uWhorlIdx);
        float domeHeight = (pow(u, 0.86) * 1.18 - 0.10) * R3 * (1.0 - 0.06 * uWhorlIdx);

        vec3 ringDir = cos(azim) * budU + sin(azim) * budV;
        // Seat base of rosebud right onto the pedicel tip
        vec3 budSeat = (anchor3D - center3D) * 0.26;
        vec3 posBud = budSeat + ringDir * domeRad + budAxis * domeHeight;

        vec3 normBud = normalize(ringDir * 0.82 + budAxis * (0.55 * u + 0.1));

        // Outward botanical peel curve during mid-bloom
        float unfurlLift = sin(clamp(uPetalBloom, 0.0, 1.0) * 3.14159) * pow(u, 1.4) * R3 * 0.16;
        localPos = mix(posOpen, posBud, c) + budAxis * unfurlLift * 0.45;
        localNorm = normalize(mix(normOpen, normBud, c));
      }

      vec3 wp = center3D + localPos;
      vWorld = wp;
      vNormal = localNorm;
      gl_Position = uViewProj * vec4(wp, 1.0);
    }
  `;

  const PETAL_FS = `#version 300 es
    precision highp float;

    in vec2 vTexUv;
    in float vWeight;
    in float vRadial;
    in float vEdge;
    in float vPetalBloom;
    in vec3 vNormal;
    in vec3 vWorld;
    in vec3 vFlowerFwd;

    out vec4 fragColor;

    uniform sampler2D uTex;
    uniform vec2 uTexSize;
    uniform vec3 uCamPos;
    uniform float uTime;
    uniform float uGlobalBloom;
    uniform float uWarmCore;
    uniform float uLayerOffset;
    uniform float uIsCore;
    uniform float uSeed;
    uniform float uHoverPulse;
    uniform float uHoloMix;
    uniform float uWarmPulse;
    uniform float uScanWave;
    uniform float uDepthOnly;
    uniform float uWhorlIdx;
    uniform vec3 uGlowColor;

    vec3 prismPalette(float t) {
      return 0.58 + 0.42 * cos(6.28318 * (t + vec3(0.00, 0.28, 0.56)));
    }

    void main() {
      if (vTexUv.x < 0.0 || vTexUv.x > 1.0 || vTexUv.y < 0.0 || vTexUv.y > 1.0) discard;
      vec4 tex = texture(uTex, vTexUv);
      if (tex.a < 0.004) discard;

      float maxRgb = max(tex.r, max(tex.g, tex.b));
      float lumMask = smoothstep(0.06, 0.24, maxRgb);
      float alpha = tex.a * vWeight * lumMask;
      if (uDepthOnly > 0.5) {
        if (alpha < 0.62) discard;
        fragColor = vec4(0.0, 0.0, 0.0, 1.0);
        return;
      }
      if (alpha < 0.003) discard;

      vec3 col = tex.rgb;
      // Lift any dark muddy edge pixels toward clean translucent ice-blue (fixes dark spots at 90-deg grazing view!)
      float rawLum = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(uGlowColor * 0.72, col, smoothstep(0.12, 0.42, rawLum));

      float closed = 1.0 - clamp(vPetalBloom, 0.0, 1.0);

      vec3 N = normalize(vNormal);
      vec3 V = normalize(uCamPos - vWorld);
      float frontDot = dot(N, V);
      float backSide = smoothstep(0.08, -0.18, frontDot); // 1.0 when viewing the back/abaxial side of the flower!
      if (frontDot < 0.0) N = -N;
      float ndotv = clamp(dot(N, V), 0.0, 1.0);
      float fresnel = pow(1.0 - ndotv, 2.2);

      // Abaxial (back-of-flower) shading: replace 2D inner yellow stamen pixels on the back center
      // with cool pearlescent celadon-ice & subtle sage receptacle tint!
      if (backSide > 0.01) {
        vec3 outerBack = mix(vec3(0.56, 0.74, 0.80), uGlowColor * 0.88, smoothstep(0.12, 0.48, vRadial));
        col = mix(col, mix(outerBack, col * vec3(0.86, 0.93, 1.0), smoothstep(0.20, 0.45, vRadial)), backSide);
      }

      vec3 lightDir = normalize(vec3(-0.32, 0.55, 0.78));
      float lightDot = max(0.0, dot(N, lightDir));

      if (uIsCore > 0.5) {
        float coreBright = mix(0.70, 1.04, smoothstep(0.05, 0.85, uGlobalBloom));
        vec3 budCoreTint = mix(vec3(0.80, 0.90, 1.0), vec3(1.0), smoothstep(0.0, 0.75, uGlobalBloom));
        col *= coreBright * budCoreTint;
        float heart = exp(-vRadial * vRadial * 8.0) * (0.05 + 0.04 * sin(uTime * 2.0 + uSeed));
        col += vec3(1.0, 0.86, 0.74) * heart * uGlobalBloom;
      } else {
        // 1) Sculptural 3D rosebud lighting when closed -> exact translucent photo tones when open
        vec3 budTint = mix(vec3(0.70, 0.84, 1.0), vec3(0.95, 0.97, 1.0), smoothstep(0.10, 0.95, vRadial));
        // Romantic subtle rose-blush inner glow even inside closed buds!
        budTint = mix(budTint, vec3(1.0, 0.84, 0.90), uWarmCore * 0.28 * (1.0 - vRadial));
        float nestAO = mix(0.86, 1.06, clamp(0.5 + 0.5 * uLayerOffset, 0.0, 1.0));
        float shade3D = mix(0.78, 1.15, lightDot) * nestAO;
        vec3 closedCol = col * budTint * shade3D + vec3(0.68, 0.86, 1.0) * fresnel * 0.34;
        col = mix(col, closedCol, closed * 0.86);

        // 2) Romantic Subsurface Backlit Heart Glow (blush-rose & warm moonlight)
        float coreMask = exp(-vRadial * vRadial * 3.6);
        float wakeGlow = sin(clamp(vPetalBloom, 0.0, 1.0) * 3.14159) * 0.16;
        float breathGlow = (0.04 + 0.035 * sin(uTime * 1.4 + uSeed)) * uGlobalBloom;
        vec3 innerGlow = mix(uGlowColor, vec3(1.0, 0.76, 0.82), max(uWarmCore * 0.82, 0.28));
        col += innerGlow * coreMask * (wakeGlow + breathGlow + uHoverPulse * 0.20 + uWarmPulse * 0.28);

        // 3) 3D View-Dependent Silk Rim & Specular Glint (shifts dynamically as you orbit 3D!)
        vec3 H = normalize(lightDir + V);
        float spec = pow(max(0.0, dot(N, H)), 24.0) * 0.14;
        col += vec3(0.92, 0.96, 1.0) * spec + mix(vec3(0.65, 0.86, 1.0), vec3(1.0, 0.78, 0.88), 0.4) * fresnel * 0.16;

        // 4) Live Frost Crystal Micro-Twinkle
        vec2 px = 1.0 / uTexSize;
        float lum = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
        float avgN = (
          dot(texture(uTex, vTexUv + vec2(px.x, 0.0)).rgb, vec3(0.299, 0.587, 0.114)) +
          dot(texture(uTex, vTexUv - vec2(px.x, 0.0)).rgb, vec3(0.299, 0.587, 0.114)) +
          dot(texture(uTex, vTexUv + vec2(0.0, px.y)).rgb, vec3(0.299, 0.587, 0.114)) +
          dot(texture(uTex, vTexUv - vec2(0.0, px.y)).rgb, vec3(0.299, 0.587, 0.114))
        ) * 0.25;
        float crystal = smoothstep(0.02, 0.09, lum - avgN);
        float glint = pow(0.5 + 0.5 * sin(uTime * 4.2 + vTexUv.x * 240.0 + vTexUv.y * 310.0 + uSeed * 7.0 + V.x * 8.0), 4.0);
        col += vec3(0.88, 0.97, 1.0) * crystal * glint * (0.3 + 0.95 * vPetalBloom) * 1.15;

        // 5) Volumetric Opal-Prism Hologram Mode Enhancement (ultra-fine silk micro-interference, no thick stripes!)
        if (uHoloMix > 0.01) {
          vec3 irid = prismPalette(ndotv * 0.9 + vRadial * 0.35 - uTime * 0.12 + uSeed * 0.2);
          float microScan = 0.968 + 0.032 * sin(vWorld.y * 820.0 - uTime * 4.5);
          float wave = exp(-pow((vWorld.y - uScanWave) * 8.5, 2.0));
          float holoRim = fresnel * 0.36 + smoothstep(0.78, 1.03, vRadial) * 0.14;
          col = col * mix(1.0, microScan, uHoloMix) +
                irid * holoRim * uHoloMix +
                mix(vec3(0.48, 0.90, 1.0), vec3(1.0, 0.74, 0.88), 0.48) * wave * 0.34 * uHoloMix;
        }

        // 6) Press-and-hold "Detak Hangat" rose-quartz resonance!
        if (uWarmPulse > 0.01) {
          float hb = 0.5 + 0.5 * sin(uTime * 7.5 - vRadial * 3.0);
          col = mix(col, col * vec3(1.08, 0.92, 0.96) + vec3(0.28, 0.10, 0.16) * hb, uWarmPulse * 0.65);
        }

        col += vec3(0.92, 0.86, 0.96) * uHoverPulse * (0.08 + 0.10 * coreMask);

        // 7) Inner 3D Petal Whorl Volume Shading (plush depth from side angles, clean front fidelity!)
        if (uWhorlIdx > 0.5) {
          float bloomVis = smoothstep(0.18, 0.56, vPetalBloom);
          float sideFactor = 1.0 - abs(dot(normalize(vFlowerFwd), V));
          float maxWhorlA = uWhorlIdx > 1.5 ? 0.82 : 0.90;
          float whorlAlpha = mix(0.24, maxWhorlA, smoothstep(0.08, 0.58, sideFactor));
          float innerAO = mix(0.76, 1.05, smoothstep(0.05, 0.52, vRadial));
          vec3 petalBlush = mix(uGlowColor, vec3(1.0, 0.82, 0.88), 0.42 + uWarmCore * 0.25);
          col = col * innerAO * mix(vec3(1.0), vec3(1.02, 0.96, 1.0), 0.5) + petalBlush * (0.08 + fresnel * 0.22);
          alpha *= bloomVis * whorlAlpha;
        }
      }

      fragColor = vec4(clamp(col, 0.0, 1.45), alpha);
    }
  `;

  // ---------------------------------------------------------------------------
  // 5) True 3D Volumetric Golden Stamen Filaments & Glowing Anthers
  // ---------------------------------------------------------------------------
  const STAMEN_VS = `#version 300 es
    /*
     * aStamen:
     *   x = side [-1, +1] width of filament ribbon
     *   y = t along filament [0..1] (0 = flower heart, 1 = glowing pollen anther tip)
     *   z = azimuth angle around flower center
     *   w = ring radius factor [0.25 .. 1.0]
     */
    in vec4 aStamen;
    out vec2 vUv;
    out float vBloom;

    uniform vec2 uCenter;
    uniform vec2 uRadii;
    uniform float uFaceAngle;
    uniform float uTilt;
    uniform float uZBoost;
    uniform float uBloom;
    uniform float uSeed;
    ${WORLD3D_SNIPPET}

    void main() {
      vUv = vec2(aStamen.x, aStamen.y);
      vBloom = uBloom;
      float t = aStamen.y;
      float ang = aStamen.z;
      float ring = aStamen.w;

      vec3 center3D = imgToWorld(uCenter, uZBoost);
      float R3 = max(uRadii.y * 2.0, 0.09);

      vec2 faceWorld2 = vec2(cos(uFaceAngle), -sin(uFaceAngle));
      vec3 normalAxis = normalize(vec3(faceWorld2 * (0.22 + 0.48 * uTilt), 0.95 - 0.25 * uTilt));
      vec3 refUp = abs(normalAxis.y) > 0.92 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
      vec3 tangU = normalize(cross(refUp, normalAxis));
      vec3 tangV = cross(normalAxis, tangU);

      vec3 radDir = cos(ang) * tangU + sin(ang) * tangV;

      // Anchor 3D golden stamens deep inside the 3D flower funnel (-0.14 * R3) arching forward out of the chalice!
      float openSpread = mix(0.18, 1.0, smoothstep(0.16, 0.95, uBloom));
      float len = R3 * (0.28 + 0.18 * ring) * mix(0.38, 1.0, uBloom);
      float sway = sin(uTime * 2.1 + ang * 3.0 + uSeed) * 0.0025 * t * uBloom;

      vec3 funnelBase = center3D - normalAxis * (0.14 * R3);
      vec3 spine = funnelBase +
                   radDir * (R3 * 0.030 * ring + pow(t, 1.48) * len * 0.58 * openSpread + sway) +
                   normalAxis * (sin(t * 1.45) * len * 1.12);

      vec3 rightCam = normalize(cross(uCamPos - spine, normalAxis) + vec3(0.0001));
      float bulb = smoothstep(0.74, 0.92, t);
      float halfW = mix(0.0011, 0.0034, bulb);

      gl_Position = uViewProj * vec4(spine + rightCam * (aStamen.x * halfW), 1.0);
    }
  `;

  const STAMEN_FS = `#version 300 es
    precision highp float;
    in vec2 vUv;
    in float vBloom;
    out vec4 fragColor;
    uniform float uHoloMix;
    uniform float uWarmPulse;
    void main() {
      float vis = smoothstep(0.20, 0.62, vBloom);
      if (vis < 0.01) discard;
      float edge = 1.0 - smoothstep(0.28, 1.0, abs(vUv.x));
      float isTip = smoothstep(0.72, 0.88, vUv.y);
      vec3 stalk = vec3(0.90, 0.75, 0.44);
      vec3 anther = mix(vec3(1.0, 0.86, 0.50), vec3(1.0, 0.74, 0.82), uWarmPulse * 0.5 + uHoloMix * 0.20);
      vec3 col = mix(stalk * 0.78, anther * 1.08, isTip);
      fragColor = vec4(col, edge * vis * mix(0.26, 0.72, isTip));
    }
  `;

  // ---------------------------------------------------------------------------
  // 6) Enchanted 3D Crystal Glass Bell-Jar Dome Shader (Mode: Kubah 3D)
  // ---------------------------------------------------------------------------
  const DOME_VS = `#version 300 es
    in vec3 aPos;
    in vec3 aNorm;
    out vec3 vNorm;
    out vec3 vWorld;
    out float vLocalY;
    uniform mat4 uViewProj;
    uniform vec3 uDomeCenter;
    uniform vec3 uDomeScale;
    void main() {
      vLocalY = aPos.y;
      vec3 wp = uDomeCenter + aPos * uDomeScale;
      vWorld = wp;
      vNorm = normalize(aNorm / max(uDomeScale, vec3(0.001)));
      gl_Position = uViewProj * vec4(wp, 1.0);
    }
  `;

  const DOME_FS = `#version 300 es
    precision highp float;
    in vec3 vNorm;
    in vec3 vWorld;
    in float vLocalY;
    out vec4 fragColor;

    uniform vec3 uCamPos;
    uniform float uTime;
    uniform float uDomeMix;
    uniform float uWarmPulse;

    vec3 prism(float t) {
      return 0.6 + 0.4 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
    }

    void main() {
      if (uDomeMix < 0.005) discard;
      vec3 N = normalize(vNorm);
      vec3 V = normalize(uCamPos - vWorld);
      float ndotv = abs(dot(N, V));
      float fresnel = pow(1.0 - ndotv, 3.2);

      // Studio softbox curved reflections along the 3D crystal glass bell jar!
      vec3 L1 = normalize(vec3(-0.55, 0.62, 0.65));
      vec3 L2 = normalize(vec3(0.65, 0.25, 0.55));
      vec3 H1 = normalize(L1 + V);
      vec3 H2 = normalize(L2 + V);
      float spec1 = pow(max(0.0, dot(N, H1)), 56.0) * 0.65;
      float spec2 = pow(max(0.0, dot(N, H2)), 28.0) * 0.22;

      // Subtle vertical glass highlight ribbon
      float streak = pow(max(0.0, 1.0 - abs(dot(normalize(vec3(N.x, 0.0, N.z)), normalize(vec3(-0.6, 0.0, 0.8))) - 0.55) * 3.5), 4.0) * 0.12;

      // Iridescent crystal dispersion along glass silhouette
      vec3 irid = prism(ndotv * 1.4 + vLocalY * 0.3 - uTime * 0.06);
      vec3 glassTint = mix(vec3(0.65, 0.88, 1.0), vec3(1.0, 0.78, 0.88), 0.35 + uWarmPulse * 0.45);
      vec3 col = glassTint * fresnel * 0.48 + irid * fresnel * 0.24 + vec3(0.96, 0.98, 1.0) * (spec1 + spec2 + streak);

      // Warm champagne reflection near base rim
      float baseRim = exp(-pow((vLocalY + 1.0) * 18.0, 2.0));
      col += vec3(1.0, 0.82, 0.72) * baseRim * 0.42;

      float alpha = clamp((fresnel * 0.44 + spec1 * 0.75 + spec2 * 0.35 + streak * 0.4 + baseRim * 0.38) * uDomeMix, 0.0, 0.78);
      if (alpha < 0.004) discard;
      fragColor = vec4(col, alpha);
    }
  `;

  // ---------------------------------------------------------------------------
  // 7) 3D Particle System (Fireflies, Background Stars, Heart/Sparkle Bursts & Falling Petals!)
  // ---------------------------------------------------------------------------
  const PART_VS = `#version 300 es
    in vec3 aPos;
    in float aSize;
    in float aAlpha;
    in vec3 aColor;
    in float aKind; // 0 = soft bokeh orb, 1 = 4-point star glint, 2 = romantic glowing heart/petal!

    out float vAlpha;
    out vec3 vColor;
    out float vKind;

    uniform mat4 uViewProj;
    uniform float uDpr;

    void main() {
      vAlpha = aAlpha;
      vColor = aColor;
      vKind = aKind;
      vec4 clip = uViewProj * vec4(aPos, 1.0);
      gl_Position = clip;
      // True 3D perspective size attenuation!
      float perspSize = aSize * (3.2 / max(clip.w, 0.35));
      gl_PointSize = clamp(perspSize * uDpr, 1.0, 64.0);
    }
  `;

  const PART_FS = `#version 300 es
    precision highp float;
    in float vAlpha;
    in vec3 vColor;
    in float vKind;
    out vec4 fragColor;

    void main() {
      vec2 p = (gl_PointCoord - 0.5) * 2.0;
      float r = length(p);
      if (r > 1.05) discard;

      float shape = 0.0;
      if (vKind > 1.5) {
        // Delicate romantic glowing heart-petal silhouette!
        vec2 hp = vec2(p.x * 1.15, -p.y * 1.15 + 0.18);
        hp.y -= sqrt(max(abs(hp.x), 0.001)) * 0.58;
        float hr = length(hp);
        shape = smoothstep(0.78, 0.22, hr) + exp(-hr * hr * 8.0) * 0.45;
      } else if (vKind > 0.5) {
        // Twinkling 4-point diamond starlight
        float rays = exp(-abs(p.x) * 9.0) * exp(-abs(p.y) * 2.2) + exp(-abs(p.y) * 9.0) * exp(-abs(p.x) * 2.2);
        shape = pow(max(0.0, 1.0 - r), 2.4) * 0.65 + rays * 0.75;
      } else {
        // Velvety bokeh firefly orb
        shape = pow(max(0.0, 1.0 - r), 2.2) + exp(-r * r * 12.0) * 0.65;
      }

      if (shape < 0.01) discard;
      fragColor = vec4(vColor * shape, clamp(shape * 0.85 * vAlpha, 0.0, 1.0));
    }
  `;

  // Faint 3D Constellation Lines in deep space behind the hologram
  const LINE_VS = `#version 300 es
    in vec3 aPos;
    in float aAlpha;
    out float vAlpha;
    uniform mat4 uViewProj;
    void main() {
      vAlpha = aAlpha;
      gl_Position = uViewProj * vec4(aPos, 1.0);
    }
  `;

  const LINE_FS = `#version 300 es
    precision highp float;
    in float vAlpha;
    out vec4 fragColor;
    uniform float uHoloMix;
    uniform float uWarmPulse;
    void main() {
      vec3 col = mix(vec3(0.45, 0.75, 1.0), vec3(1.0, 0.68, 0.84), 0.35 + uWarmPulse * 0.45);
      fragColor = vec4(col, vAlpha * (0.28 + 0.35 * uHoloMix));
    }
  `;

  // Compile all shader programs
  const bgProg = createProgram(BG_VS, BG_FS);
  const holoBaseProg = createProgram(HOLO_BASE_VS, HOLO_BASE_FS);
  const stemProg = createProgram(STEM_VS, STEM_FS);
  const stemTubeProg = createProgram(STEM_TUBE_VS, PEDICEL_FS);
  const pedicelProg = createProgram(PEDICEL_VS, PEDICEL_FS);
  const calyxProg = createProgram(CALYX_VS, PEDICEL_FS);
  const petalProg = createProgram(PETAL_VS, PETAL_FS);
  const stamenProg = createProgram(STAMEN_VS, STAMEN_FS);
  const domeProg = createProgram(DOME_VS, DOME_FS);
  const partProg = createProgram(PART_VS, PART_FS);
  const lineProg = createProgram(LINE_VS, LINE_FS);

  // ---------------------------------------------------------------------------
  // Build All 3D Geometry Buffers
  // ---------------------------------------------------------------------------
  // 1) Fullscreen background quad
  const bgVao = gl.createVertexArray();
  gl.bindVertexArray(bgVao);
  const bgBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, bgBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const bgLoc = gl.getAttribLocation(bgProg, "aPos");
  gl.enableVertexAttribArray(bgLoc);
  gl.vertexAttribPointer(bgLoc, 2, gl.FLOAT, false, 0, 0);

  // 2) 3D XZ Holographic Pedestal Quad
  const baseVao = gl.createVertexArray();
  gl.bindVertexArray(baseVao);
  const baseBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, baseBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const baseLoc = gl.getAttribLocation(holoBaseProg, "aQuad");
  gl.enableVertexAttribArray(baseLoc);
  gl.vertexAttribPointer(baseLoc, 2, gl.FLOAT, false, 0, 0);

  // 3) Flexible 3D Stem Mesh (38 x 72)
  function buildGridMesh2D(prog, attribName, nx, ny) {
    const verts = [];
    const idx = [];
    for (let j = 0; j <= ny; j++) {
      for (let i = 0; i <= nx; i++) {
        verts.push(i / nx, j / ny);
      }
    }
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const a = j * (nx + 1) + i;
        const b = a + 1;
        const c = a + (nx + 1);
        const d = c + 1;
        idx.push(a, b, d, a, d, c);
      }
    }
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
    const ebo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, attribName);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    return { vao, count: idx.length };
  }
  const stemMesh = buildGridMesh2D(stemProg, "aImg", 38, 72);
  const pedicelMesh = buildGridMesh2D(pedicelProg, "aGrid", 14, 14);

  // 3b) Build Solid 3D Cylindrical Main Stem & Branch Tubes (gives round 3D stem volume at 90°/180°!)
  function build3DStemTubeMesh() {
    const branches = [
      // Main S-curve stem from pedestal to crown
      [
        [0.435, 0.996, 0.0085], [0.486, 0.920, 0.0078], [0.504, 0.884, 0.0074],
        [0.482, 0.814, 0.0068], [0.460, 0.775, 0.0065], [0.468, 0.708, 0.0062],
        [0.447, 0.638, 0.0058], [0.428, 0.600, 0.0056], [0.415, 0.562, 0.0054],
        [0.455, 0.495, 0.0050], [0.520, 0.427, 0.0048], [0.548, 0.391, 0.0045],
        [0.480, 0.321, 0.0042], [0.442, 0.250, 0.0038], [0.432, 0.215, 0.0035],
        [0.442, 0.182, 0.0032],
      ],
      // Lower-right branch to f5 anchor
      [[0.504, 0.884, 0.0062], [0.538, 0.846, 0.0054], [0.558, 0.814, 0.0048]],
      // Mid-left curved petiole to f3 anchor
      [[0.415, 0.562, 0.0050], [0.368, 0.530, 0.0045], [0.326, 0.504, 0.0042]],
      // Short twig to frost-bud
      [[0.418, 0.575, 0.0044], [0.388, 0.578, 0.0040], [0.362, 0.578, 0.0055]],
    ];

    const verts = []; // imgX, imgY, rad, nx, ny, nz, v
    const idx = [];
    const radSegs = 12;

    branches.forEach((pts) => {
      // Catmull-Rom interpolation
      const samples = [];
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
        const steps = 6;
        for (let s = 0; s < steps; s++) {
          const t = s / steps, t2 = t * t, t3 = t2 * t;
          const out = [0, 0, 0];
          for (let k = 0; k < 3; k++) {
            out[k] = 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3);
          }
          samples.push(out);
        }
      }
      samples.push(pts[pts.length - 1]);

      const baseV = verts.length / 7;
      for (let i = 0; i < samples.length; i++) {
        const cur = samples[i];
        const prev = samples[Math.max(0, i - 1)];
        const next = samples[Math.min(samples.length - 1, i + 1)];
        const wPrev = imgToWorld3DJS(prev[0], prev[1], 0, 0, 0, 0);
        const wNext = imgToWorld3DJS(next[0], next[1], 0, 0, 0, 0);
        let tx = wNext[0] - wPrev[0], ty = wNext[1] - wPrev[1], tz = wNext[2] - wPrev[2];
        const tl = Math.hypot(tx, ty, tz) || 1;
        tx /= tl; ty /= tl; tz /= tl;
        // Orthonormal ring basis around 3D stem tangent
        let ux = -tz, uy = 0, uz = tx;
        const ul = Math.hypot(ux, uy, uz) || 1;
        ux /= ul; uz /= ul;
        const vx = ty * uz - tz * uy, vy = tz * ux - tx * uz, vz = tx * uy - ty * ux;

        for (let j = 0; j <= radSegs; j++) {
          const a = (j / radSegs) * Math.PI * 2;
          const ca = Math.cos(a), sa = Math.sin(a);
          const nx = ux * ca + vx * sa;
          const ny = uy * ca + vy * sa;
          const nz = uz * ca + vz * sa;
          verts.push(cur[0], cur[1], cur[2], nx, ny, nz, i / Math.max(1, samples.length - 1));
        }
      }
      const stride = radSegs + 1;
      for (let i = 0; i < samples.length - 1; i++) {
        for (let j = 0; j < radSegs; j++) {
          const a = baseV + i * stride + j, b = a + 1, c = a + stride, d = c + 1;
          idx.push(a, b, d, a, d, c);
        }
      }
    });

    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
    const ebo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    const STR = 7 * 4;
    const locI = gl.getAttribLocation(stemTubeProg, "aTubeImg");
    const locN = gl.getAttribLocation(stemTubeProg, "aTubeNorm");
    const locV = gl.getAttribLocation(stemTubeProg, "aTubeV");
    gl.enableVertexAttribArray(locI); gl.vertexAttribPointer(locI, 3, gl.FLOAT, false, STR, 0);
    gl.enableVertexAttribArray(locN); gl.vertexAttribPointer(locN, 3, gl.FLOAT, false, STR, 12);
    gl.enableVertexAttribArray(locV); gl.vertexAttribPointer(locV, 1, gl.FLOAT, false, STR, 24);
    return { vao, count: idx.length };
  }
  const stemTubeMesh = build3DStemTubeMesh();

  // 3c) Build 5-Sepal 3D Calyx Cup Mesh (5 pointed sepals in one draw call per flower!)
  function buildCalyxCupMesh(segV = 8) {
    const verts = []; // s [-1..1], v [0..1], sepalIdx [0..4]
    const idx = [];
    let vBase = 0;
    for (let sIdx = 0; sIdx < 5; sIdx++) {
      for (let j = 0; j <= segV; j++) {
        const v = j / segV;
        verts.push(-1, v, sIdx, 0, v, sIdx, 1, v, sIdx);
      }
      for (let j = 0; j < segV; j++) {
        const a = vBase + j * 3;
        idx.push(a, a + 1, a + 4, a, a + 4, a + 3);
        idx.push(a + 1, a + 2, a + 5, a + 1, a + 5, a + 4);
      }
      vBase += (segV + 1) * 3;
    }
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
    const ebo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(calyxProg, "aCalyx");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0);
    return { vao, count: idx.length };
  }
  const calyxMesh = buildCalyxCupMesh(8);

  // 4) Partition-of-unity 3D Petal Sector Meshes
  function buildPetalSectorMesh(angStart, angEnd, featherRad, rInner, rOuter, segR, segA, isCore) {
    const verts = [];
    const idx = [];
    const spanStart = isCore ? 0 : angStart - featherRad;
    const spanEnd = isCore ? Math.PI * 2 : angEnd + featherRad;
    const mid = (angStart + angEnd) * 0.5;
    const halfCore = (angEnd - angStart) * 0.5;

    for (let ir = 0; ir <= segR; ir++) {
      const tr = ir / segR;
      const r = lerp(rInner, rOuter, tr);
      const radW = isCore
        ? 1.0 - smoothstepJS(0.20, 0.36, r)
        : smoothstepJS(0.03, 0.17, r);

      for (let ia = 0; ia <= segA; ia++) {
        const ta = ia / segA;
        const theta = lerp(spanStart, spanEnd, ta);
        let angW = 1.0;
        let s = 0.0;
        if (!isCore) {
          const dStart = theta - angStart;
          const dEnd = angEnd - theta;
          const wStart = clamp(0.5 + dStart / (2 * featherRad), 0, 1);
          const wEnd = clamp(0.5 + dEnd / (2 * featherRad), 0, 1);
          angW = Math.min(wStart, wEnd);
          s = clamp((theta - mid) / Math.max(halfCore + featherRad, 0.001), -1, 1);
        }
        verts.push(r, theta, radW * angW, s);
      }
    }

    for (let ir = 0; ir < segR; ir++) {
      for (let ia = 0; ia < segA; ia++) {
        const a = ir * (segA + 1) + ia;
        const b = a + 1;
        const c = a + (segA + 1);
        const d = c + 1;
        idx.push(a, b, d, a, d, c);
      }
    }

    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
    const ebo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(petalProg, "aLocal");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 0, 0);
    return { vao, count: idx.length, mid };
  }

  // 5) 3D Volumetric Golden Stamen Crown Mesh (48 curved filaments in 3 lush rings per flower)
  function buildStamenCrownMesh(numFilaments = 48, segY = 7) {
    const verts = [];
    const idx = [];
    let vBase = 0;
    for (let f = 0; f < numFilaments; f++) {
      const ang = (f / numFilaments) * Math.PI * 2 + (f % 3) * 0.13;
      const ring = 0.22 + ((f * 7) % 6) * 0.15;
      for (let j = 0; j <= segY; j++) {
        const t = j / segY;
        verts.push(-1, t, ang, ring);
        verts.push(+1, t, ang, ring);
      }
      for (let j = 0; j < segY; j++) {
        const a = vBase + j * 2;
        idx.push(a, a + 1, a + 3, a, a + 3, a + 2);
      }
      vBase += (segY + 1) * 2;
    }
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
    const ebo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(stamenProg, "aStamen");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 0, 0);
    return { vao, count: idx.length };
  }
  const sharedStamenMesh = buildStamenCrownMesh(48, 7);

  // 6) 3D Crystal Bell-Jar Glass Dome Mesh (cylinder + smooth hemisphere cap)
  function buildBellJarDomeMesh(segLon = 44, segCyl = 10, segCap = 16) {
    const verts = []; // x, y, z, nx, ny, nz (y spans [-1 .. +1])
    const idx = [];
    const totalRings = segCyl + segCap;
    const cylTopY = 0.28; // cylinder from -1.0 to +0.28, hemisphere from +0.28 to +1.0

    for (let r = 0; r <= totalRings; r++) {
      let y, rad, ny, nr;
      if (r <= segCyl) {
        const t = r / segCyl;
        y = lerp(-1.0, cylTopY, t);
        rad = 1.0;
        ny = 0.0;
        nr = 1.0;
      } else {
        const t = (r - segCyl) / segCap;
        const phi = t * Math.PI * 0.5; // 0 -> PI/2
        rad = Math.cos(phi);
        y = cylTopY + Math.sin(phi) * (1.0 - cylTopY);
        nr = Math.cos(phi);
        ny = Math.sin(phi) / Math.max(1.0 - cylTopY, 0.2);
      }
      for (let i = 0; i <= segLon; i++) {
        const a = (i / segLon) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        const nLen = Math.hypot(ca * nr, ny, sa * nr) || 1;
        verts.push(ca * rad, y, sa * rad, (ca * nr) / nLen, ny / nLen, (sa * nr) / nLen);
      }
    }

    for (let r = 0; r < totalRings; r++) {
      for (let i = 0; i < segLon; i++) {
        const a = r * (segLon + 1) + i;
        const b = a + 1;
        const c = a + (segLon + 1);
        const d = c + 1;
        idx.push(a, b, d, a, d, c);
      }
    }

    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
    const ebo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    const STR = 6 * 4;
    const pLoc = gl.getAttribLocation(domeProg, "aPos");
    const nLoc = gl.getAttribLocation(domeProg, "aNorm");
    gl.enableVertexAttribArray(pLoc);
    gl.vertexAttribPointer(pLoc, 3, gl.FLOAT, false, STR, 0);
    gl.enableVertexAttribArray(nLoc);
    gl.vertexAttribPointer(nLoc, 3, gl.FLOAT, false, STR, 12);
    return { vao, count: idx.length };
  }
  const domeMesh = buildBellJarDomeMesh();

  // 7) Deep-Space Romantic Star Constellations (3D background parallax lines + stars)
  const CONSTELLATIONS = [
    // Subtle Cassiopeia / Lyra / Heart-arc star clusters behind the hologram
    [[-1.15, 0.75, -1.5], [-0.88, 0.92, -1.6], [-0.62, 0.78, -1.45], [-0.38, 0.98, -1.7]],
    [[0.62, 0.85, -1.55], [0.88, 0.70, -1.45], [1.05, 0.92, -1.65], [0.82, 1.08, -1.6], [0.62, 0.85, -1.55]],
    [[-1.05, -0.25, -1.4], [-0.82, -0.05, -1.5], [-0.74, -0.32, -1.35]],
    [[0.72, -0.18, -1.45], [0.98, 0.04, -1.55], [1.14, -0.22, -1.4]],
  ];
  const lineVerts = [];
  const starNodes = [];
  CONSTELLATIONS.forEach((chain) => {
    for (let i = 0; i < chain.length; i++) {
      starNodes.push(chain[i]);
      if (i < chain.length - 1) {
        lineVerts.push(chain[i][0], chain[i][1], chain[i][2], 0.14);
        lineVerts.push(chain[i + 1][0], chain[i + 1][1], chain[i + 1][2], 0.14);
      }
    }
  });
  const lineVao = gl.createVertexArray();
  gl.bindVertexArray(lineVao);
  const lineBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(lineVerts), gl.STATIC_DRAW);
  const lPosLoc = gl.getAttribLocation(lineProg, "aPos");
  const lAlpLoc = gl.getAttribLocation(lineProg, "aAlpha");
  gl.enableVertexAttribArray(lPosLoc);
  gl.vertexAttribPointer(lPosLoc, 3, gl.FLOAT, false, 16, 0);
  gl.enableVertexAttribArray(lAlpLoc);
  gl.vertexAttribPointer(lAlpLoc, 1, gl.FLOAT, false, 16, 12);
  const lineVertCount = lineVerts.length / 4;

  // ---------------------------------------------------------------------------
  // Load Textures & Rig All 6 3D Flowers
  // ---------------------------------------------------------------------------
  const stemTexInfo = createTextureFromUri(DATA.stemDataUri);
  const flowerRigs = DATA.flowers.map((f, fi) => {
    const texInfo = createTextureFromUri(f.dataUri);
    const splits = [...f.splits].sort((a, b) => a - b);
    const featherRad = degToRad(16.0);
    const petals = [];
    for (let i = 0; i < splits.length; i++) {
      const a0 = degToRad(splits[i]);
      const a1 = i === splits.length - 1 ? degToRad(splits[0] + 360) : degToRad(splits[i + 1]);
      const mesh = buildPetalSectorMesh(a0, a1, featherRad, 0.0, 1.10, 18, 22, false);
      const layerOffset = i % 2 === 0 ? 0.85 : -0.65;
      const stagger = ((i * 37 + fi * 13) % 5) * 0.036;
      petals.push({ mesh, layerOffset, stagger, bloom: 0 });
    }
    const coreMesh = buildPetalSectorMesh(0, Math.PI * 2, 0, 0.0, 0.36, 10, 36, true);
    const lore = FLOWER_LORE[f.id] || {
      title: "Kelopak Cahaya",
      quote: "“Mekar perlahan dalam hangatnya malam.”",
      zBoost: 0.04,
    };

    return {
      data: f,
      index: fi,
      lore,
      zBoost: lore.zBoost,
      texInfo,
      petals,
      coreMesh,
      bloom: 0,
      targetBloom: 1,
      manualOverride: false,
      hoverPulse: 0,
      seed: fi * 1.91 + 0.7,
      screenPos: { x: 0, y: 0, uvX: 0.5, uvY: 0.5 },
      camDistSq: 0,
    };
  });

  // ---------------------------------------------------------------------------
  // 3D Particles: Background Stars, Orbiting Fireflies, Falling Petals & Bursts
  // ---------------------------------------------------------------------------
  const MAX_PARTICLES = 420;
  const particles = [];

  // A) Deep background 3D stars
  starNodes.forEach((sn) => {
    particles.push({
      type: "star",
      x: sn[0], y: sn[1], z: sn[2],
      vx: 0, vy: 0, vz: 0,
      size: 6.5,
      baseAlpha: 0.85,
      phase: Math.random() * 6.28,
      speed: 1.8 + Math.random() * 1.5,
      color: [0.85, 0.94, 1.0],
      kind: 1.0,
      life: 1,
    });
  });
  for (let i = 0; i < 65; i++) {
    const blush = Math.random() < 0.32;
    particles.push({
      type: "star",
      x: (Math.random() - 0.5) * 3.4,
      y: (Math.random() - 0.42) * 2.6,
      z: -0.9 - Math.random() * 1.5,
      vx: 0, vy: 0, vz: 0,
      size: 2.2 + Math.random() * 4.5,
      baseAlpha: 0.22 + Math.random() * 0.55,
      phase: Math.random() * 6.28,
      speed: 1.0 + Math.random() * 2.4,
      color: blush ? [1.0, 0.80, 0.88] : [0.76, 0.90, 1.0],
      kind: Math.random() < 0.45 ? 1.0 : 0.0,
      life: 1,
    });
  }

  // B) 3D Orbiting Romantic Fireflies / Hologram Motes surrounding the branch
  for (let i = 0; i < 110; i++) {
    const tier = Math.random();
    const color =
      tier < 0.36 ? [1.0, 0.74, 0.84] : // romantic rose-blush
      tier < 0.68 ? [0.68, 0.90, 1.0] : // crystal ice-cyan
                    [1.0, 0.88, 0.68];  // warm champagne-gold
    particles.push({
      type: "firefly",
      x: (Math.random() - 0.5) * 1.1,
      y: -0.95 + Math.random() * 1.85,
      z: (Math.random() - 0.5) * 0.85,
      orbitR: 0.16 + Math.random() * 0.46,
      orbitAng: Math.random() * Math.PI * 2,
      orbitSpd: (0.18 + Math.random() * 0.35) * (Math.random() < 0.5 ? 1 : -1),
      vy: 0.025 + Math.random() * 0.05,
      size: 3.2 + Math.random() * 7.2,
      baseAlpha: 0.25 + Math.random() * 0.55,
      phase: Math.random() * 6.28,
      speed: 1.4 + Math.random() * 2.2,
      color,
      kind: 0.0,
      life: 1,
    });
  }

  // C) 22 Romantic Falling Luminous Petals / Heart-Embers drifting down to the pedestal!
  const pedestalRipple = { x: 0, y: 0, age: 1.0 };

  function resetFallingPetal(p, initialRandomY) {
    // Spawn near one of the open upper/middle flowers
    const donor = flowerRigs[1 + Math.floor(Math.random() * 4)];
    const [wx, wy, wz] = imgToWorld3DJS(donor.data.cx, donor.data.cy, donor.zBoost, elapsedTime, breezeX, breezeY);
    p.x = wx + (Math.random() - 0.5) * 0.18;
    p.y = initialRandomY ? -0.8 + Math.random() * 1.4 : wy - 0.03;
    p.z = wz + (Math.random() - 0.5) * 0.16;
    p.vy = -(0.065 + Math.random() * 0.055);
    p.swayPhase = Math.random() * 6.28;
    p.color = Math.random() < 0.58 ? [1.0, 0.76, 0.86] : [0.80, 0.93, 1.0];
  }

  for (let i = 0; i < 22; i++) {
    const p = {
      type: "petalFall",
      x: 0, y: 0, z: 0, vy: -0.08, swayPhase: 0,
      size: 7.5 + Math.random() * 5.5,
      baseAlpha: 0.52 + Math.random() * 0.3,
      phase: Math.random() * 6.28,
      speed: 1.8,
      color: [1.0, 0.78, 0.86],
      kind: 2.0, // heart-petal!
      life: 1,
    };
    particles.push(p);
  }

  function spawn3DBurst(wx, wy, wz, baseColor, count = 28, romanticHearts = true) {
    for (let i = 0; i < count; i++) {
      if (particles.length >= MAX_PARTICLES) {
        const idx = particles.findIndex((pt) => pt.type === "burst");
        if (idx >= 0) particles.splice(idx, 1);
        else break;
      }
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const spd = 0.08 + Math.random() * 0.28;
      const isHeart = romanticHearts && Math.random() < 0.48;
      const col = isHeart
        ? [1.0, 0.72 + Math.random() * 0.15, 0.84]
        : baseColor || [0.86, 0.95, 1.0];
      particles.push({
        type: "burst",
        x: wx + (Math.random() - 0.5) * 0.04,
        y: wy + (Math.random() - 0.5) * 0.04,
        z: wz + (Math.random() - 0.5) * 0.04,
        vx: Math.sin(phi) * Math.cos(theta) * spd,
        vy: Math.cos(phi) * spd + 0.08,
        vz: Math.sin(phi) * Math.sin(theta) * spd,
        size: isHeart ? 7.5 + Math.random() * 6.5 : 3.5 + Math.random() * 6.5,
        baseAlpha: 0.78 + Math.random() * 0.22,
        phase: Math.random() * 6.28,
        speed: 3.2 + Math.random() * 2.5,
        color: col,
        kind: isHeart ? 2.0 : 1.0,
        life: 1.0,
      });
    }
  }

  const partVao = gl.createVertexArray();
  gl.bindVertexArray(partVao);
  const FLOATS_PER_PART = 9; // x, y, z, size, alpha, r, g, b, kind
  const partData = new Float32Array(MAX_PARTICLES * FLOATS_PER_PART);
  const partBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, partBuf);
  gl.bufferData(gl.ARRAY_BUFFER, partData.byteLength, gl.DYNAMIC_DRAW);
  const PSTRIDE = FLOATS_PER_PART * 4;
  const pPosLoc = gl.getAttribLocation(partProg, "aPos");
  const pSizeLoc = gl.getAttribLocation(partProg, "aSize");
  const pAlphaLoc = gl.getAttribLocation(partProg, "aAlpha");
  const pColLoc = gl.getAttribLocation(partProg, "aColor");
  const pKindLoc = gl.getAttribLocation(partProg, "aKind");
  gl.enableVertexAttribArray(pPosLoc);
  gl.vertexAttribPointer(pPosLoc, 3, gl.FLOAT, false, PSTRIDE, 0);
  gl.enableVertexAttribArray(pSizeLoc);
  gl.vertexAttribPointer(pSizeLoc, 1, gl.FLOAT, false, PSTRIDE, 12);
  gl.enableVertexAttribArray(pAlphaLoc);
  gl.vertexAttribPointer(pAlphaLoc, 1, gl.FLOAT, false, PSTRIDE, 16);
  gl.enableVertexAttribArray(pColLoc);
  gl.vertexAttribPointer(pColLoc, 3, gl.FLOAT, false, PSTRIDE, 20);
  gl.enableVertexAttribArray(pKindLoc);
  gl.vertexAttribPointer(pKindLoc, 1, gl.FLOAT, false, PSTRIDE, 32);

  // ---------------------------------------------------------------------------
  // Romantic Music-Box / Celesta & Lush Stereo Reverb Pad (Web Audio API)
  // ---------------------------------------------------------------------------
  let audioCtx = null;
  let audioEnabled = false;
  let masterGain = null;
  let reverbNode = null;
  let melodyTimer = null;
  let melodyStep = 0;

  // Dreamy romantic progression (Fmaj9 -> Em7 -> Dm9 -> Cmaj9) in tender music-box register
  const ROMANTIC_ARPEGGIO = [
    349.23, 440.00, 523.25, 659.25, 783.99, 659.25, // Fmaj9
    329.63, 392.00, 493.88, 587.33, 783.99, 587.33, // Em7
    293.66, 440.00, 523.25, 659.25, 523.25, 440.00, // Dm9
    261.63, 392.00, 493.88, 587.33, 659.25, 523.25, // Cmaj9
  ];
  const FLOWER_CHORDS = [
    [523.25, 659.25, 783.99, 987.77],   // Cmaj7
    [587.33, 698.46, 880.00, 1046.50],  // Dm7
    [440.00, 523.25, 659.25, 783.99],   // Am7
    [349.23, 440.00, 523.25, 659.25],   // Fmaj7
    [392.00, 493.88, 587.33, 783.99],   // G6
    [659.25, 783.99, 987.77, 1174.66],  // Em9 crown
  ];

  function createLushReverb(ctx) {
    const len = Math.floor(ctx.sampleRate * 2.6);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 2.8) * 0.55;
      }
    }
    const conv = ctx.createConvolver();
    conv.buffer = buf;
    return conv;
  }

  function initAudio() {
    if (audioCtx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audioCtx = new AC();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.0;

    reverbNode = createLushReverb(audioCtx);
    const wetGain = audioCtx.createGain();
    wetGain.gain.value = 0.55;
    const dryGain = audioCtx.createGain();
    dryGain.gain.value = 0.65;

    reverbNode.connect(wetGain);
    wetGain.connect(masterGain);
    dryGain.connect(masterGain);
    masterGain.connect(audioCtx.destination);
    masterGain._dry = dryGain;

    // Warm velvety romantic pad (Fmaj7/Cmaj7 warm low breath)
    [130.81, 174.61, 220.0, 261.63].forEach((freq, i) => {
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      const lp = audioCtx.createBiquadFilter();
      osc.type = i % 2 === 0 ? "sine" : "triangle";
      osc.frequency.value = freq;
      osc.detune.value = (i - 1.5) * 5;
      lp.type = "lowpass";
      lp.frequency.value = 360;
      g.gain.value = i === 0 ? 0.055 : 0.024;
      osc.connect(lp);
      lp.connect(g);
      g.connect(reverbNode);
      osc.start();
    });
  }

  function playCelestaNote(freq, volume = 0.11, delaySec = 0) {
    if (!audioEnabled || !audioCtx) return;
    const now = audioCtx.currentTime + delaySec;
    // Fundamental + soft crystalline bell overtone (2.0x & 3.0x quick decay)
    const osc1 = audioCtx.createOscillator();
    const osc2 = audioCtx.createOscillator();
    const g1 = audioCtx.createGain();
    const g2 = audioCtx.createGain();

    osc1.type = "sine";
    osc1.frequency.setValueAtTime(freq, now);
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(freq * 2.0, now);

    g1.gain.setValueAtTime(0.0001, now);
    g1.gain.linearRampToValueAtTime(volume, now + 0.018);
    g1.gain.exponentialRampToValueAtTime(0.0001, now + 2.6);

    g2.gain.setValueAtTime(0.0001, now);
    g2.gain.linearRampToValueAtTime(volume * 0.28, now + 0.008);
    g2.gain.exponentialRampToValueAtTime(0.0001, now + 0.75);

    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(reverbNode);
    g1.connect(masterGain._dry);
    g2.connect(reverbNode);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 2.7);
    osc2.stop(now + 0.8);
  }

  function playFlowerChord(idx, vol = 0.09) {
    if (!audioEnabled || !audioCtx) return;
    const notes = FLOWER_CHORDS[idx % FLOWER_CHORDS.length];
    notes.forEach((f, i) => playCelestaNote(f, vol, i * 0.085));
  }

  function startMelodyLoop() {
    clearInterval(melodyTimer);
    melodyTimer = setInterval(() => {
      if (!audioEnabled) return;
      const note = ROMANTIC_ARPEGGIO[melodyStep % ROMANTIC_ARPEGGIO.length];
      melodyStep++;
      playCelestaNote(note, 0.065, 0);
    }, 820);
  }

  function toggleAudio(forceState) {
    initAudio();
    if (!audioCtx) return;
    if (audioCtx.state === "suspended") audioCtx.resume();
    audioEnabled = typeof forceState === "boolean" ? forceState : !audioEnabled;
    const now = audioCtx.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setValueAtTime(masterGain.gain.value, now);
    masterGain.gain.linearRampToValueAtTime(audioEnabled ? 0.48 : 0.0, now + 0.6);

    btnAudio.classList.toggle("active", audioEnabled);
    btnAudio.setAttribute("aria-pressed", String(audioEnabled));
    iconAudioOff.classList.toggle("hidden", audioEnabled);
    iconAudioOn.classList.toggle("hidden", !audioEnabled);
    if (audioEnabled) {
      playFlowerChord(2, 0.085);
      startMelodyLoop();
    } else {
      clearInterval(melodyTimer);
    }
  }

  // ---------------------------------------------------------------------------
  // 3D Camera Orbit, Zoom & Mode State
  // ---------------------------------------------------------------------------
  let width = 1;
  let height = 1;
  let dpr = 1;

  // 3D Orbit camera angles (radians) & zoom distance
  let camYaw = 0.0;
  let camPitch = 0.05;
  let targetYaw = 0.0;
  let targetPitch = 0.05;
  let camDist = 3.52;
  let targetDist = 3.52;
  let autoOrbit = true;
  let deterministicCamera = false; // true when ?yaw= is passed for testing

  // Visual modes: 'hologram' | 'dome' | 'natural'
  let visualMode = "hologram";
  let holoMix = 1.0;
  let domeMix = 0.0;

  // Breeze & press-and-hold "Detak Hangat"
  let breezeTargetX = 0;
  let breezeTargetY = 0;
  let breezeX = 0;
  let breezeY = 0;
  let isHoldingWarmth = false;
  let warmPulse = 0.0;
  let pointerDownTime = 0;
  let pointerMovedDist = 0;
  let isDraggingOrbit = false;
  let dragLastX = 0;
  let dragLastY = 0;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(1, window.innerWidth);
    height = Math.max(1, window.innerHeight);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);

    // Automatically adjust base camera distance on narrow portrait mobile screens so branch fits!
    const aspect = width / height;
    const idealBase = aspect < 0.65 ? lerp(4.25, 3.58, (aspect - 0.42) / 0.23) : 3.52;
    if (!deterministicCamera) {
      targetDist = clamp(idealBase, 3.45, 4.45);
      camDist = targetDist;
    }
  }
  window.addEventListener("resize", resize);
  resize();

  function setVisualMode(mode) {
    visualMode = mode;
    modeBtns.forEach((b) => b.classList.toggle("active", b.dataset.mode === mode));
    if (modeBadgeText) {
      if (mode === "hologram") modeBadgeText.textContent = "Hologram 3D";
      else if (mode === "dome") modeBadgeText.textContent = "Kubah 3D";
      else modeBadgeText.textContent = "Alami 3D";
    }
    wakeUI();
  }

  modeBtns.forEach((btn) => {
    btn.addEventListener("click", () => setVisualMode(btn.dataset.mode));
  });

  btnAutoOrbit.addEventListener("click", () => {
    autoOrbit = !autoOrbit;
    btnAutoOrbit.classList.toggle("active", autoOrbit);
    if (!autoOrbit) {
      targetYaw = 0;
      targetPitch = 0.03;
    }
  });

  // ---------------------------------------------------------------------------
  // Romantic Whisper Card & Custom Gift Dedication Logic
  // ---------------------------------------------------------------------------
  let activeFlowerIdx = -1;
  let customRecipient = "";
  let customMessage = "";

  function loadDedication() {
    // Check URL hash first (#to=...&msg=...), then localStorage
    const hash = window.location.hash.startsWith("#") ? window.location.hash.slice(1) : "";
    if (hash) {
      const params = new URLSearchParams(hash);
      if (params.get("to") || params.get("msg")) {
        customRecipient = (params.get("to") || "").trim();
        customMessage = (params.get("msg") || "").trim();
      }
    }
    if (!customRecipient && !customMessage) {
      try {
        const saved = JSON.parse(localStorage.getItem("mekar_dedication") || "null");
        if (saved) {
          customRecipient = saved.to || "";
          customMessage = saved.msg || "";
        }
      } catch (_) {}
    }
    renderDedicationUI();
  }

  function renderDedicationUI() {
    if (customRecipient || customMessage) {
      customCard.classList.remove("hidden");
      customToDisplay.textContent = customRecipient || "Untuk Seseorang Spesial";
      customMsgDisplay.textContent = customMessage
        ? `“${customMessage}”`
        : "“Mekar perlahan dalam cahaya, khusus untukmu.”";
      whisperRecipient.textContent = customRecipient || "Untukmu";
    } else {
      customCard.classList.add("hidden");
      whisperRecipient.textContent = "Untukmu";
    }
  }

  loadDedication();

  btnDedicate.addEventListener("click", () => {
    inputRecipient.value = customRecipient;
    inputMessage.value = customMessage;
    dedicateModal.classList.remove("hidden");
    inputRecipient.focus();
  });

  btnCloseModal.addEventListener("click", () => dedicateModal.classList.add("hidden"));
  dedicateModal.addEventListener("click", (e) => {
    if (e.target === dedicateModal) dedicateModal.classList.add("hidden");
  });

  function saveDedicationFromModal(copyLinkOnly) {
    customRecipient = inputRecipient.value.trim();
    customMessage = inputMessage.value.trim();
    try {
      localStorage.setItem("mekar_dedication", JSON.stringify({ to: customRecipient, msg: customMessage }));
    } catch (_) {}
    const params = new URLSearchParams();
    if (customRecipient) params.set("to", customRecipient);
    if (customMessage) params.set("msg", customMessage);
    const newHash = params.toString();
    history.replaceState(null, "", newHash ? `#${newHash}` : window.location.pathname + window.location.search);
    renderDedicationUI();

    if (copyLinkOnly) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(window.location.href).then(() => {
          btnCopyLink.textContent = "Tersalin ✓";
          setTimeout(() => (btnCopyLink.textContent = "Salin Link Hadiah"), 1800);
        });
      }
    } else {
      dedicateModal.classList.add("hidden");
      replayBloom();
    }
  }

  btnSaveDedicate.addEventListener("click", () => saveDedicationFromModal(false));
  btnCopyLink.addEventListener("click", () => saveDedicationFromModal(true));
  btnResetDedicate.addEventListener("click", () => {
    inputRecipient.value = "";
    inputMessage.value = "";
    customRecipient = "";
    customMessage = "";
    try { localStorage.removeItem("mekar_dedication"); } catch (_) {}
    history.replaceState(null, "", window.location.pathname + window.location.search);
    renderDedicationUI();
    dedicateModal.classList.add("hidden");
  });

  const bouquet3D = typeof window.createBouquet3D === "function" ? window.createBouquet3D(gl) : null;
  let sceneKind = "branch"; // "branch" | "bouquet"

  const BRANCH_ROW_LABELS = [
    { idx: 5, rank: "01", name: "Doa Sunyi" },
    { idx: 3, rank: "02", name: "Teduh Malam" },
    { idx: 4, rank: "03", name: "Jantung Utama" },
    { idx: 2, rank: "04", name: "Musim Kembali" },
    { idx: 1, rank: "05", name: "Embun Bintang" },
    { idx: 0, rank: "06", name: "Mahkota Abadi" },
  ];

  function getActiveFlowerLore(idx) {
    if (sceneKind === "bouquet" && bouquet3D && bouquet3D.heroFlowers[idx]) {
      return bouquet3D.heroFlowers[idx].lore;
    }
    return flowerRigs[idx].lore;
  }

  function getActiveFlowerWorldPos(idx) {
    if (sceneKind === "bouquet" && bouquet3D && bouquet3D.heroFlowers[idx]) {
      return bouquet3D.heroFlowers[idx].pos;
    }
    const rig = flowerRigs[idx];
    return imgToWorld3DJS(rig.data.cx, rig.data.cy, rig.zBoost + 0.04, elapsedTime, breezeX, breezeY);
  }

  function getActiveFlowerGlowColor(idx) {
    if (sceneKind === "bouquet" && bouquet3D && bouquet3D.heroFlowers[idx]) {
      return bouquet3D.heroFlowers[idx].glowColor;
    }
    return flowerRigs[idx].data.glowColor;
  }

  function resetDefaultWhisper() {
    activeFlowerIdx = -1;
    if (sceneKind === "bouquet") {
      whisperTitle.textContent = "Buket Musim Semi";
      whisperQuote.textContent = "“Matahari, lili, gerbera, dan mawar yang mekar bersama dalam satu pelukan hangat.”";
    } else {
      whisperTitle.textContent = "Jantung Musim Dingin";
      whisperQuote.textContent = "“Kelopak cahaya yang mekar perlahan, menyimpan hangat di tengah malam.”";
    }
    btnToggleSingle.classList.add("hidden");
    btnCloseWhisper.classList.add("hidden");
    document.querySelectorAll(".blossom-row").forEach((r) => r.classList.remove("selected"));
  }

  function syncBlossomListLabels() {
    const rows = document.querySelectorAll(".blossom-row");
    if (sceneKind === "bouquet" && bouquet3D) {
      rows.forEach((row, i) => {
        const hf = bouquet3D.heroFlowers[i];
        if (!hf) return;
        row.dataset.idx = String(i);
        const nameEl = row.querySelector(".b-name");
        const pctEl = row.querySelector(".b-pct");
        if (nameEl) nameEl.textContent = hf.shortName;
        if (pctEl) {
          pctEl.dataset.pct = String(i);
          blossomPctEls[i] = pctEl;
        }
      });
    } else {
      rows.forEach((row, i) => {
        const item = BRANCH_ROW_LABELS[i];
        if (!item) return;
        row.dataset.idx = String(item.idx);
        const nameEl = row.querySelector(".b-name");
        const pctEl = row.querySelector(".b-pct");
        if (nameEl) nameEl.textContent = item.name;
        if (pctEl) {
          pctEl.dataset.pct = String(item.idx);
          blossomPctEls[item.idx] = pctEl;
        }
      });
    }
  }

  function setSceneKind(kind, triggerReplay = false) {
    if (kind !== "branch" && kind !== "bouquet") return;
    if (kind === "bouquet" && !bouquet3D) return;
    sceneKind = kind;
    document.querySelectorAll(".scene-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.scene === kind);
    });
    syncBlossomListLabels();
    resetDefaultWhisper();
    if (triggerReplay) replayBloom();
  }

  document.querySelectorAll(".scene-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      setSceneKind(btn.dataset.scene, true);
    });
  });

  function showFlowerWhisper(idx) {
    activeFlowerIdx = idx;
    const rig = flowerRigs[idx];
    const lore = getActiveFlowerLore(idx);
    whisperTitle.textContent = lore.title;
    whisperQuote.textContent = lore.quote;
    const willClose = (rig.manualOverride ? rig.targetBloom : rig.bloom) > 0.5;
    btnToggleSingle.textContent = willClose ? "Kuncupkan" : "Mekarkan";
    btnToggleSingle.classList.remove("hidden");
    btnCloseWhisper.classList.remove("hidden");
    document.querySelectorAll(".blossom-row").forEach((row) => {
      row.classList.toggle("selected", Number(row.dataset.idx) === idx);
    });

    // Gently angle the 3D camera toward the chosen blossom relative to current orbit
    const [wx] = getActiveFlowerWorldPos(idx);
    targetYaw = Math.round(camYaw / (Math.PI * 2)) * (Math.PI * 2) + clamp(-wx * 0.55, -0.45, 0.45);
  }

  btnCloseWhisper.addEventListener("click", resetDefaultWhisper);

  btnToggleSingle.addEventListener("click", () => {
    if (activeFlowerIdx < 0) return;
    const rig = flowerRigs[activeFlowerIdx];
    const nextOpen = rig.bloom <= 0.5;
    rig.manualOverride = true;
    rig.targetBloom = nextOpen ? 1 : 0;
    btnToggleSingle.textContent = nextOpen ? "Kuncupkan" : "Mekarkan";
    playFlowerChord(activeFlowerIdx, 0.09);
  });

  // ---------------------------------------------------------------------------
  // Observatory HUD Telemetry, Blossom Registry Clicks & Live Muted Waveforms
  // ---------------------------------------------------------------------------
  const hudBloomBig = document.getElementById("hudBloomBig");
  const hudStateTag = document.getElementById("hudStateTag");
  const hudOpenCount = document.getElementById("hudOpenCount");
  const hudYawVal = document.getElementById("hudYawVal");
  const hudPitchVal = document.getElementById("hudPitchVal");
  const hudWarmVal = document.getElementById("hudWarmVal");
  const hudWarmChip = document.getElementById("hudWarmChip");
  const btnToggleHud = document.getElementById("btnToggleHud");
  const chartBloomEl = document.getElementById("chartBloom");
  const chartWindEl = document.getElementById("chartWind");
  const blossomPctEls = {};
  document.querySelectorAll(".b-pct").forEach((el) => {
    blossomPctEls[Number(el.dataset.pct)] = el;
  });

  document.querySelectorAll(".blossom-row").forEach((row) => {
    row.addEventListener("click", () => {
      const idx = Number(row.dataset.idx);
      const rig = flowerRigs[idx];
      if (!rig) return;
      rig.hoverPulse = 1.0;
      const [wx, wy, wz] = getActiveFlowerWorldPos(idx);
      spawn3DBurst(wx, wy, wz, getActiveFlowerGlowColor(idx), 20, true);
      playFlowerChord(idx, 0.09);
      showFlowerWhisper(idx);
    });
  });

  if (btnToggleHud) {
    btnToggleHud.addEventListener("click", () => {
      document.body.classList.toggle("hud-collapsed");
      btnToggleHud.classList.toggle("active", !document.body.classList.contains("hud-collapsed"));
    });
    btnToggleHud.classList.add("active");
  }

  // Rolling telemetry history seeded with gentle initial botanical curves
  const HIST_LEN = 36;
  const histBloom = Array.from({ length: HIST_LEN }, (_, i) => 0.14 + 0.18 * Math.sin(i * 0.22) + 0.08 * (i / HIST_LEN));
  const histBreath = Array.from({ length: HIST_LEN }, (_, i) => 0.42 + 0.24 * Math.sin(i * 0.28) + 0.10 * Math.cos(i * 0.51));
  const histWind = Array.from({ length: HIST_LEN }, (_, i) => 0.34 + 0.22 * Math.sin(i * 0.25 + 1.1) + 0.12 * Math.cos(i * 0.43));
  const histWarm = Array.from({ length: HIST_LEN }, (_, i) => 0.20 + 0.14 * Math.sin(i * 0.19 + 0.4) + 0.08 * Math.cos(i * 0.37));
  let hudSampleAccum = 0.09;

  function drawMutedAreaChart(canvasEl, seriesA, seriesB, strokeA, fillA, strokeB, fillB) {
    if (!canvasEl) return;
    const ctx = canvasEl.getContext("2d");
    const w = canvasEl.width;
    const h = canvasEl.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle horizontal hairline grid (low contrast, matching reference!)
    ctx.strokeStyle = "rgba(180, 196, 216, 0.07)";
    ctx.lineWidth = 1;
    for (let g = 1; g <= 3; g++) {
      const gy = Math.round((h * g) / 4) + 0.5;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
      ctx.stroke();
    }

    function drawCurve(arr, strokeCol, fillCol) {
      const padT = 8, padB = 6;
      const spanH = h - padT - padB;
      ctx.beginPath();
      for (let i = 0; i < arr.length; i++) {
        const x = (i / (arr.length - 1)) * w;
        const y = h - padB - clamp(arr[i], 0, 1) * spanH;
        if (i === 0) ctx.moveTo(x, y);
        else {
          const px = ((i - 1) / (arr.length - 1)) * w;
          const py = h - padB - clamp(arr[i - 1], 0, 1) * spanH;
          const cx = (px + x) * 0.5;
          ctx.quadraticCurveTo(px, py, cx, (py + y) * 0.5);
        }
      }
      const lastY = h - padB - clamp(arr[arr.length - 1], 0, 1) * spanH;
      ctx.lineTo(w, lastY);
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = 1.25;
      ctx.stroke();

      ctx.lineTo(w, h - padB);
      ctx.lineTo(0, h - padB);
      ctx.closePath();
      const grad = ctx.createLinearGradient(0, padT, 0, h - padB);
      grad.addColorStop(0, fillCol);
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grad;
      ctx.fill();
    }

    drawCurve(seriesA, strokeA, fillA);
    drawCurve(seriesB, strokeB, fillB);
  }

  function updateObservatoryHUD(dt) {
    hudSampleAccum += dt;
    if (hudSampleAccum < 0.09) return;
    hudSampleAccum = 0;

    if (hudBloomBig) hudBloomBig.textContent = `${(globalBloom * 100).toFixed(1)}%`;
    if (hudStateTag) {
      hudStateTag.textContent =
        globalBloom > 0.94 ? "MEKAR PENUH" : animMode === "closing" ? "MENUTUP" : "MEMBUKA";
    }
    let openCnt = 0;
    flowerRigs.forEach((rig, idx) => {
      if (rig.bloom > 0.5) openCnt++;
      if (blossomPctEls[idx]) blossomPctEls[idx].textContent = `${Math.round(rig.bloom * 100)}%`;
    });
    if (hudOpenCount) hudOpenCount.textContent = `${openCnt} / 6`;

    const yawDeg = (((camYaw * 180) / Math.PI) % 360 + 360) % 360;
    const pitchDeg = Math.round((camPitch * 180) / Math.PI);
    if (hudYawVal) hudYawVal.textContent = `${Math.round(yawDeg)}°`;
    if (hudPitchVal) hudPitchVal.textContent = `${pitchDeg}°`;

    const kelvin = Math.round(lerp(3800, 2950, warmPulse));
    if (hudWarmVal) hudWarmVal.textContent = `${kelvin.toLocaleString("en-US")} K`;
    if (hudWarmChip) hudWarmChip.textContent = warmPulse > 0.25 ? "HANGAT" : "TENANG";

    // Push smooth telemetry samples
    const breathVal = 0.42 + 0.26 * Math.sin(elapsedTime * 1.25) + 0.12 * Math.cos(elapsedTime * 2.1);
    const windMag = clamp(0.24 + Math.hypot(breezeX, breezeY) * 0.45 + 0.16 * Math.sin(elapsedTime * 1.4), 0.05, 0.96);
    const warmVal = clamp(0.16 + warmPulse * 0.72 + 0.08 * Math.sin(elapsedTime * 1.9), 0.05, 0.96);

    histBloom.shift(); histBloom.push(clamp(0.08 + globalBloom * 0.82, 0.05, 0.95));
    histBreath.shift(); histBreath.push(clamp(breathVal, 0.08, 0.92));
    histWind.shift(); histWind.push(windMag);
    histWarm.shift(); histWarm.push(warmVal);

    drawMutedAreaChart(
      chartBloomEl,
      histBreath,
      histBloom,
      "rgba(148, 178, 206, 0.58)",
      "rgba(148, 178, 206, 0.14)",
      "rgba(196, 152, 166, 0.65)",
      "rgba(196, 152, 166, 0.16)"
    );
    drawMutedAreaChart(
      chartWindEl,
      histWind,
      histWarm,
      "rgba(148, 178, 206, 0.56)",
      "rgba(148, 178, 206, 0.15)",
      "rgba(196, 152, 166, 0.58)",
      "rgba(196, 152, 166, 0.13)"
    );
  }

  // ---------------------------------------------------------------------------
  // Timeline & Playback Controls
  // ---------------------------------------------------------------------------
  let animMode = "opening";
  let timelineT = 0;
  let globalBloom = 0;
  let isScrubbing = false;
  let scanWaveY = -1.25;
  let lastChimeBloom = flowerRigs.map(() => false);
  const TOTAL_BLOOM_END = 5.65;

  let idleTimer = null;
  function wakeUI() {
    controlDock.classList.remove("idle");
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      if (!isScrubbing && globalBloom > 0.85 && whisperCard.classList.contains("hidden")) {
        controlDock.classList.add("idle");
      }
    }, 4500);
  }

  function updateToggleUI(openingOrOpen) {
    labelToggle.textContent = openingOrOpen ? "Tutup" : "Mekar";
  }

  function syncSlider(val) {
    if (isScrubbing) return;
    const pct = Math.round(clamp(val, 0, 1) * 100);
    bloomSlider.value = String(Math.round(clamp(val, 0, 1) * 1000));
    bloomSlider.style.setProperty("--pct", pct + "%");
    bloomPct.textContent = pct + "%";
  }

  function replayBloom() {
    animMode = "opening";
    timelineT = 0;
    scanWaveY = -1.2;
    lastChimeBloom = flowerRigs.map(() => false);
    flowerRigs.forEach((rig) => {
      rig.manualOverride = false;
      rig.bloom = 0;
      rig.petals.forEach((p) => (p.bloom = 0));
    });
    if (heroTitle) heroTitle.classList.remove("quiet");
    updateToggleUI(true);
    wakeUI();
  }

  function closeAll() {
    animMode = "closing";
    flowerRigs.forEach((rig) => {
      rig.manualOverride = false;
      rig.targetBloom = 0;
    });
    updateToggleUI(false);
    wakeUI();
  }

  function toggleAll() {
    if (globalBloom > 0.55) closeAll();
    else replayBloom();
  }

  btnReplay.addEventListener("click", replayBloom);
  btnToggle.addEventListener("click", toggleAll);
  btnAudio.addEventListener("click", () => toggleAudio());

  bloomSlider.addEventListener("input", () => {
    isScrubbing = true;
    animMode = "manual";
    const v = Number(bloomSlider.value) / 1000;
    bloomSlider.style.setProperty("--pct", Math.round(v * 100) + "%");
    bloomPct.textContent = Math.round(v * 100) + "%";
    flowerRigs.forEach((rig) => {
      rig.manualOverride = false;
      const start = (rig.data.bloomStart / 5.5) * 0.42;
      const local = clamp((v - start) / (1 - start * 0.92), 0, 1);
      rig.bloom = easePetal(local);
    });
    updateToggleUI(v > 0.5);
    wakeUI();
  });
  bloomSlider.addEventListener("change", () => (isScrubbing = false));

  // ---------------------------------------------------------------------------
  // 3D Pointer Gestures: Orbit Drag, Zoom, Hover Stardust & Flower Click!
  // ---------------------------------------------------------------------------
  let hoveredFlowerIdx = -1;
  let lastClickMs = 0;
  let lastClickedFlower = -1;
  let stardustAccum = 0;

  function findFlowerAtScreen(clientX, clientY) {
    let best = -1;
    let bestScore = 1.0;
    // Scale hit radius with current zoom
    const zoomScale = 3.28 / Math.max(camDist, 1.5);
    flowerRigs.forEach((rig, idx) => {
      let rxPx, ryPx;
      if (sceneKind === "bouquet" && bouquet3D && bouquet3D.heroFlowers[idx]) {
        const hr = bouquet3D.heroFlowers[idx].hitRadius * height * 0.42 * zoomScale;
        rxPx = hr;
        ryPx = hr;
      } else {
        rxPx = rig.data.rx * height * IMG_ASPECT * 0.95 * zoomScale;
        ryPx = rig.data.ry * height * 0.95 * zoomScale;
      }
      const dx = (clientX - rig.screenPos.x) / Math.max(rxPx, 26);
      const dy = (clientY - rig.screenPos.y) / Math.max(ryPx, 26);
      const d = Math.hypot(dx, dy);
      if (d < 1.05 && d < bestScore) {
        bestScore = d;
        best = idx;
      }
    });
    return best;
  }

  canvas.addEventListener("pointerdown", (e) => {
    wakeUI();
    isDraggingOrbit = true;
    isHoldingWarmth = true;
    pointerDownTime = performance.now();
    pointerMovedDist = 0;
    dragLastX = e.clientX;
    dragLastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  });

  window.addEventListener("pointermove", (e) => {
    const nx = clamp((e.clientX / width) * 2 - 1, -1, 1);
    const ny = clamp((e.clientY / height) * 2 - 1, -1, 1);
    breezeTargetX = nx;
    breezeTargetY = ny;

    if (isDraggingOrbit) {
      const dx = e.clientX - dragLastX;
      const dy = e.clientY - dragLastY;
      dragLastX = e.clientX;
      dragLastY = e.clientY;
      pointerMovedDist += Math.hypot(dx, dy);

      // Unrestricted full 360° horizontal 3D orbit + wide vertical tilt!
      targetYaw -= dx * 0.0068;
      targetPitch = clamp(targetPitch + dy * 0.0052, -1.25, 1.25);
    }

    // Hover flower detection & tooltip
    const hit = isDraggingOrbit ? -1 : findFlowerAtScreen(e.clientX, e.clientY);
    hoveredFlowerIdx = hit;
    canvas.classList.toggle("pointer-flower", hit >= 0);
    if (hit >= 0) {
      const rig = flowerRigs[hit];
      rig.hoverPulse = Math.max(rig.hoverPulse, 0.38);
      const lore = getActiveFlowerLore(hit);
      tooltipText.textContent = lore.title.split("·")[1]?.trim() || "Sentuh kelopak";
      flowerTooltip.style.left = `${rig.screenPos.x}px`;
      flowerTooltip.style.top = `${rig.screenPos.y - 18}px`;
      flowerTooltip.classList.remove("hidden");
    } else {
      flowerTooltip.classList.add("hidden");
    }

    // Delicate 3D cursor stardust trail
    stardustAccum += 1;
    if (stardustAccum % 3 === 0) {
      const wx = nx * (width / height) * 0.95;
      const wy = -ny * 0.95;
      spawn3DBurst(wx, wy, 0.18, Math.random() < 0.5 ? [1.0, 0.76, 0.86] : [0.72, 0.92, 1.0], 1, true);
    }
    wakeUI();
  });

  function handlePointerUp(e) {
    if (!isDraggingOrbit) return;
    isDraggingOrbit = false;
    isHoldingWarmth = false;
    const heldMs = performance.now() - pointerDownTime;

    // Distinguish crisp tap/click from 3D orbit drag or long-press warmth hold!
    if (pointerMovedDist < 10 && heldMs < 420) {
      const idx = findFlowerAtScreen(e.clientX, e.clientY);
      if (idx >= 0) {
        const rig = flowerRigs[idx];
        const now = performance.now();
        const isDouble = idx === lastClickedFlower && now - lastClickMs < 360;
        lastClickedFlower = idx;
        lastClickMs = now;

        rig.hoverPulse = 1.0;
        const [wx, wy, wz] = getActiveFlowerWorldPos(idx);
        spawn3DBurst(wx, wy, wz, getActiveFlowerGlowColor(idx), isDouble ? 36 : 24, true);
        playFlowerChord(idx, 0.10);

        if (isDouble) {
          rig.manualOverride = true;
          rig.targetBloom = rig.bloom > 0.5 ? 0 : 1;
        } else {
          if (rig.bloom < 0.35) {
            rig.manualOverride = true;
            rig.targetBloom = 1;
          }
          showFlowerWhisper(idx);
        }
      }
    }
  }

  window.addEventListener("pointerup", handlePointerUp);
  window.addEventListener("pointercancel", () => {
    isDraggingOrbit = false;
    isHoldingWarmth = false;
  });

  // Smooth 3D Scroll Wheel Zoom
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      targetDist = clamp(targetDist + e.deltaY * 0.0018, 2.05, 4.55);
      wakeUI();
    },
    { passive: false }
  );

  window.addEventListener("keydown", (e) => {
    if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
    if (e.code === "Space") {
      e.preventDefault();
      toggleAll();
    } else if (e.key === "r" || e.key === "R") {
      replayBloom();
    } else if (e.key === "m" || e.key === "M") {
      toggleAudio();
    } else if (e.key === "1") {
      setVisualMode("hologram");
    } else if (e.key === "2") {
      setVisualMode("dome");
    } else if (e.key === "3") {
      setVisualMode("natural");
    } else if (e.key === "h" || e.key === "H") {
      document.body.classList.toggle("hud-collapsed");
      if (btnToggleHud) btnToggleHud.classList.toggle("active", !document.body.classList.contains("hud-collapsed"));
    }
  });

  // ---------------------------------------------------------------------------
  // Public API & URL Query Support (?bloom=1.0&mode=dome&yaw=0.38&pitch=0.15)
  // ---------------------------------------------------------------------------
  window.MEKAR = {
    setBloom(v) {
      v = clamp(v, 0, 1);
      animMode = "manual";
      flowerRigs.forEach((rig) => {
        rig.manualOverride = false;
        rig.bloom = v;
        rig.petals.forEach((p) => (p.bloom = v));
      });
      globalBloom = v;
      syncSlider(v);
      updateToggleUI(v > 0.5);
    },
    setMode(m) {
      setVisualMode(m);
      holoMix = m === "hologram" ? 1 : 0;
      domeMix = m === "dome" ? 1 : 0;
    },
    setOrbit(yaw, pitch, dist) {
      deterministicCamera = true;
      autoOrbit = false;
      camYaw = targetYaw = yaw;
      camPitch = targetPitch = pitch;
      if (dist) camDist = targetDist = dist;
    },
    setScene(s) {
      setSceneKind(s, false);
    },
    replay: replayBloom,
    close: closeAll,
  };

  const qs = new URLSearchParams(window.location.search);
  if (qs.get("scene")) {
    const s = qs.get("scene");
    if (["branch", "bouquet"].includes(s)) window.MEKAR.setScene(s);
  }
  if (qs.get("mode")) {
    const m = qs.get("mode");
    if (["hologram", "dome", "natural"].includes(m)) window.MEKAR.setMode(m);
  }
  if (qs.get("yaw") !== null || qs.get("pitch") !== null) {
    const y = parseFloat(qs.get("yaw") || "0");
    const p = parseFloat(qs.get("pitch") || "0.04");
    const d = qs.get("dist") ? parseFloat(qs.get("dist")) : undefined;
    window.MEKAR.setOrbit(y, p, d);
  }
  if (qs.get("bloom") !== null) {
    const val = parseFloat(qs.get("bloom"));
    if (!Number.isNaN(val)) window.MEKAR.setBloom(val);
  }

  // ---------------------------------------------------------------------------
  // Cache All Uniform Locations
  // ---------------------------------------------------------------------------
  function cacheCommon3D(prog) {
    return {
      viewProj: gl.getUniformLocation(prog, "uViewProj"),
      camPos: gl.getUniformLocation(prog, "uCamPos"),
      time: gl.getUniformLocation(prog, "uTime"),
      breeze: gl.getUniformLocation(prog, "uBreeze"),
      holoMix: gl.getUniformLocation(prog, "uHoloMix"),
      domeMix: gl.getUniformLocation(prog, "uDomeMix"),
      warmPulse: gl.getUniformLocation(prog, "uWarmPulse"),
      scanWave: gl.getUniformLocation(prog, "uScanWave"),
    };
  }

  const U = {
    bg: {
      time: gl.getUniformLocation(bgProg, "uTime"),
      aspect: gl.getUniformLocation(bgProg, "uAspect"),
      bloomAvg: gl.getUniformLocation(bgProg, "uBloomAvg"),
      holoMix: gl.getUniformLocation(bgProg, "uHoloMix"),
      domeMix: gl.getUniformLocation(bgProg, "uDomeMix"),
      warmPulse: gl.getUniformLocation(bgProg, "uWarmPulse"),
      pedestalScreen: gl.getUniformLocation(bgProg, "uPedestalScreen"),
      centers: gl.getUniformLocation(bgProg, "uCenters"),
      colors: gl.getUniformLocation(bgProg, "uColors"),
    },
    base: {
      viewProj: gl.getUniformLocation(holoBaseProg, "uViewProj"),
      baseCenter: gl.getUniformLocation(holoBaseProg, "uBaseCenter"),
      radius: gl.getUniformLocation(holoBaseProg, "uRadius"),
      time: gl.getUniformLocation(holoBaseProg, "uTime"),
      holoMix: gl.getUniformLocation(holoBaseProg, "uHoloMix"),
      domeMix: gl.getUniformLocation(holoBaseProg, "uDomeMix"),
      warmPulse: gl.getUniformLocation(holoBaseProg, "uWarmPulse"),
      bloomAvg: gl.getUniformLocation(holoBaseProg, "uBloomAvg"),
      ripple: gl.getUniformLocation(holoBaseProg, "uRipple"),
    },
    stem: {
      ...cacheCommon3D(stemProg),
      tex: gl.getUniformLocation(stemProg, "uTex"),
      bloomAvg: gl.getUniformLocation(stemProg, "uBloomAvg"),
    },
    stemTube: {
      ...cacheCommon3D(stemTubeProg),
    },
    pedicel: {
      ...cacheCommon3D(pedicelProg),
      stemAnchor: gl.getUniformLocation(pedicelProg, "uStemAnchor"),
      flowerCenter: gl.getUniformLocation(pedicelProg, "uFlowerCenter"),
      radii: gl.getUniformLocation(pedicelProg, "uRadii"),
      zBoost: gl.getUniformLocation(pedicelProg, "uZBoost"),
      tilt: gl.getUniformLocation(pedicelProg, "uTilt"),
      faceAngle: gl.getUniformLocation(pedicelProg, "uFaceAngle"),
      bloom: gl.getUniformLocation(pedicelProg, "uBloom"),
    },
    calyx: {
      ...cacheCommon3D(calyxProg),
      stemAnchor: gl.getUniformLocation(calyxProg, "uStemAnchor"),
      flowerCenter: gl.getUniformLocation(calyxProg, "uFlowerCenter"),
      radii: gl.getUniformLocation(calyxProg, "uRadii"),
      zBoost: gl.getUniformLocation(calyxProg, "uZBoost"),
      tilt: gl.getUniformLocation(calyxProg, "uTilt"),
      faceAngle: gl.getUniformLocation(calyxProg, "uFaceAngle"),
      bloom: gl.getUniformLocation(calyxProg, "uBloom"),
      seed: gl.getUniformLocation(calyxProg, "uSeed"),
    },
    petal: {
      ...cacheCommon3D(petalProg),
      center: gl.getUniformLocation(petalProg, "uCenter"),
      radii: gl.getUniformLocation(petalProg, "uRadii"),
      crop: gl.getUniformLocation(petalProg, "uCrop"),
      stemAnchor: gl.getUniformLocation(petalProg, "uStemAnchor"),
      faceAngle: gl.getUniformLocation(petalProg, "uFaceAngle"),
      tilt: gl.getUniformLocation(petalProg, "uTilt"),
      zBoost: gl.getUniformLocation(petalProg, "uZBoost"),
      petalBloom: gl.getUniformLocation(petalProg, "uPetalBloom"),
      globalBloom: gl.getUniformLocation(petalProg, "uGlobalBloom"),
      petalMid: gl.getUniformLocation(petalProg, "uPetalMid"),
      layerOffset: gl.getUniformLocation(petalProg, "uLayerOffset"),
      hoverPulse: gl.getUniformLocation(petalProg, "uHoverPulse"),
      isCore: gl.getUniformLocation(petalProg, "uIsCore"),
      seed: gl.getUniformLocation(petalProg, "uSeed"),
      tex: gl.getUniformLocation(petalProg, "uTex"),
      texSize: gl.getUniformLocation(petalProg, "uTexSize"),
      warmCore: gl.getUniformLocation(petalProg, "uWarmCore"),
      glowColor: gl.getUniformLocation(petalProg, "uGlowColor"),
      depthOnly: gl.getUniformLocation(petalProg, "uDepthOnly"),
      whorlScale: gl.getUniformLocation(petalProg, "uWhorlScale"),
      whorlZ: gl.getUniformLocation(petalProg, "uWhorlZ"),
      whorlRot: gl.getUniformLocation(petalProg, "uWhorlRot"),
      whorlIdx: gl.getUniformLocation(petalProg, "uWhorlIdx"),
    },
    stamen: {
      ...cacheCommon3D(stamenProg),
      center: gl.getUniformLocation(stamenProg, "uCenter"),
      radii: gl.getUniformLocation(stamenProg, "uRadii"),
      faceAngle: gl.getUniformLocation(stamenProg, "uFaceAngle"),
      tilt: gl.getUniformLocation(stamenProg, "uTilt"),
      zBoost: gl.getUniformLocation(stamenProg, "uZBoost"),
      bloom: gl.getUniformLocation(stamenProg, "uBloom"),
      seed: gl.getUniformLocation(stamenProg, "uSeed"),
    },
    dome: {
      viewProj: gl.getUniformLocation(domeProg, "uViewProj"),
      domeCenter: gl.getUniformLocation(domeProg, "uDomeCenter"),
      domeScale: gl.getUniformLocation(domeProg, "uDomeScale"),
      camPos: gl.getUniformLocation(domeProg, "uCamPos"),
      time: gl.getUniformLocation(domeProg, "uTime"),
      domeMix: gl.getUniformLocation(domeProg, "uDomeMix"),
      warmPulse: gl.getUniformLocation(domeProg, "uWarmPulse"),
    },
    part: {
      viewProj: gl.getUniformLocation(partProg, "uViewProj"),
      dpr: gl.getUniformLocation(partProg, "uDpr"),
    },
    line: {
      viewProj: gl.getUniformLocation(lineProg, "uViewProj"),
      holoMix: gl.getUniformLocation(lineProg, "uHoloMix"),
      warmPulse: gl.getUniformLocation(lineProg, "uWarmPulse"),
    },
  };

  function applyCommon3D(uSet, vp, camPos) {
    if (uSet.viewProj) gl.uniformMatrix4fv(uSet.viewProj, false, vp);
    if (uSet.camPos) gl.uniform3f(uSet.camPos, camPos[0], camPos[1], camPos[2]);
    if (uSet.time) gl.uniform1f(uSet.time, elapsedTime);
    if (uSet.breeze) gl.uniform2f(uSet.breeze, breezeX, breezeY);
    if (uSet.holoMix) gl.uniform1f(uSet.holoMix, holoMix);
    if (uSet.domeMix) gl.uniform1f(uSet.domeMix, domeMix);
    if (uSet.warmPulse) gl.uniform1f(uSet.warmPulse, warmPulse);
    if (uSet.scanWave) gl.uniform1f(uSet.scanWave, scanWaveY);
  }

  const glowCenters = new Float32Array(6 * 4);
  const glowColors = new Float32Array(6 * 3);

  // ---------------------------------------------------------------------------
  // Main Simulation & 3D Render Loop
  // ---------------------------------------------------------------------------
  let elapsedTime = 0;
  let lastFrameMs = performance.now();
  let texturesReady = false;
  let fallingPetalsInitialized = false;

  function updateSimulation(dt) {
    elapsedTime += dt;

    // Smooth breeze & mode transitions
    const mLerp = 1 - Math.exp(-dt * 4.2);
    breezeX = lerp(breezeX, breezeTargetX, mLerp);
    breezeY = lerp(breezeY, breezeTargetY, mLerp);

    const targetHolo = visualMode === "hologram" ? 1.0 : 0.0;
    const targetDome = visualMode === "dome" ? 1.0 : 0.0;
    holoMix = lerp(holoMix, targetHolo, 1 - Math.exp(-dt * 3.2));
    domeMix = lerp(domeMix, targetDome, 1 - Math.exp(-dt * 3.2));

    // Press-and-hold "Detak Hangat" (charges smoothly after holding > 220ms)
    const wantWarm = isHoldingWarmth && ! isDraggingMovedFar() && performance.now() - pointerDownTime > 220;
    warmPulse = lerp(warmPulse, wantWarm ? 1.0 : 0.0, 1 - Math.exp(-dt * (wantWarm ? 3.2 : 2.2)));

    // 3D Orbit Camera update (smooth continuous 360° rotation when autoOrbit is active)
    if (autoOrbit && !isDraggingOrbit && !deterministicCamera) {
      targetYaw += dt * 0.20;
      const idleSwayY = 0.06 + Math.sin(elapsedTime * 0.30) * 0.09;
      targetPitch = lerp(targetPitch, idleSwayY, dt * 0.5);
    }
    const camSmooth = 1 - Math.exp(-dt * 6.5);
    camYaw = lerp(camYaw, targetYaw, camSmooth);
    camPitch = lerp(camPitch, targetPitch, camSmooth);
    camDist = lerp(camDist, targetDist, camSmooth);

    // Rising holographic scan wave (sweeps bottom -> top during bloom & periodically every 6.5s)
    if (animMode === "opening" && timelineT < 4.5) {
      scanWaveY = lerp(-1.1, 1.15, clamp(timelineT / 3.8, 0, 1));
    } else {
      const cyc = (elapsedTime * 0.22) % 1.6;
      scanWaveY = cyc < 1.0 ? lerp(-1.15, 1.15, cyc) : 2.5;
    }

    if (animMode === "opening") {
      timelineT += dt;
      if (timelineT > TOTAL_BLOOM_END + 0.8) {
        if (heroTitle) heroTitle.classList.add("quiet");
      }
    }

    let sumBloom = 0;
    flowerRigs.forEach((rig, idx) => {
      const f = rig.data;
      if (rig.manualOverride) {
        const rate = rig.targetBloom > rig.bloom ? 1.6 : 1.8;
        rig.bloom = lerp(rig.bloom, rig.targetBloom, 1 - Math.exp(-dt * rate));
        if (Math.abs(rig.bloom - rig.targetBloom) < 0.004) rig.bloom = rig.targetBloom;
      } else if (animMode === "opening") {
        const localT = (timelineT - f.bloomStart) / f.bloomDur;
        rig.bloom = easePetal(clamp(localT, 0, 1));
        if (localT > 0.2 && !lastChimeBloom[idx]) {
          lastChimeBloom[idx] = true;
          playFlowerChord(idx, 0.075);
          const [wx, wy, wz] = imgToWorld3DJS(f.cx, f.cy, rig.zBoost, elapsedTime, breezeX, breezeY);
          spawn3DBurst(wx, wy, wz, f.glowColor, 11, true);
        }
      } else if (animMode === "closing") {
        rig.bloom = lerp(rig.bloom, 0, 1 - Math.exp(-dt * 1.65));
        if (rig.bloom < 0.004) rig.bloom = 0;
      }

      rig.petals.forEach((p) => {
        if (animMode === "manual") {
          p.bloom = rig.bloom;
        } else {
          const shifted = (rig.bloom - p.stagger) / (1 - p.stagger);
          p.bloom = clamp(easePetal(clamp(shifted, 0, 1)), 0, 1);
        }
      });

      rig.hoverPulse *= Math.exp(-dt * 2.4);
      sumBloom += rig.bloom;
    });

    globalBloom = sumBloom / flowerRigs.length;
    if (animMode === "opening" || animMode === "closing") {
      syncSlider(globalBloom);
    }

    if (!fallingPetalsInitialized) {
      particles.forEach((p) => {
        if (p.type === "petalFall") resetFallingPetal(p, true);
      });
      fallingPetalsInitialized = true;
    }

    // Pedestal landing ripple decay
    if (pedestalRipple.age < 1.0) {
      pedestalRipple.age = Math.min(1.0, pedestalRipple.age + dt * 0.85);
    }

    // Update 3D particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      if (p.type === "firefly") {
        p.orbitAng += p.orbitSpd * dt * (1.0 + warmPulse * 1.8);
        const targetR = p.orbitR * (1.0 - warmPulse * 0.35);
        p.x = Math.cos(p.orbitAng) * targetR + breezeX * 0.06;
        p.z = Math.sin(p.orbitAng) * targetR;
        p.y += p.vy * dt;
        if (p.y > 0.96) p.y = -0.96;
      } else if (p.type === "petalFall") {
        p.y += p.vy * dt * (0.35 + 0.65 * globalBloom);
        p.x += Math.sin(elapsedTime * 1.3 + p.swayPhase) * 0.045 * dt + breezeX * 0.03 * dt;
        p.z += Math.cos(elapsedTime * 1.1 + p.swayPhase) * 0.038 * dt;
        if (p.y <= PEDESTAL_CENTER[1] + 0.015) {
          // Trigger glowing ripple on the 3D hologram pedestal where the petal lands!
          const lx = (p.x - PEDESTAL_CENTER[0]) / 0.56;
          const lz = (p.z - PEDESTAL_CENTER[2]) / 0.56;
          if (Math.hypot(lx, lz) < 0.85 && globalBloom > 0.3) {
            pedestalRipple.x = lx;
            pedestalRipple.y = lz;
            pedestalRipple.age = 0.02;
          }
          resetFallingPetal(p, false);
        }
      } else if (p.type === "burst") {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.vx *= Math.exp(-dt * 1.6);
        p.vy = p.vy * Math.exp(-dt * 1.2) + 0.03 * dt;
        p.vz *= Math.exp(-dt * 1.6);
        p.life -= dt * 0.48;
        if (p.life <= 0) particles.splice(i, 1);
      }
    }

    updateObservatoryHUD(dt);
  }

  function isDraggingMovedFar() {
    return pointerMovedDist > 14;
  }

  function renderFrame() {
    gl.depthMask(true);
    gl.clearColor(0.002, 0.004, 0.01, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // Build 3D Perspective ViewProjection Matrix
    const aspect = width / Math.max(height, 1);
    const fov = degToRad(36.0);
    const proj = mat4Perspective(fov, aspect, 0.2, 16.0);

    const lookTarget = [0.0, -0.045, 0.0];
    const camPos = [
      lookTarget[0] + Math.sin(camYaw) * Math.cos(camPitch) * camDist,
      lookTarget[1] + Math.sin(camPitch) * camDist,
      lookTarget[2] + Math.cos(camYaw) * Math.cos(camPitch) * camDist,
    ];
    const view = mat4LookAt(camPos, lookTarget, [0, 1, 0]);
    const vp = mat4Multiply(proj, view);

    // Project 3D pedestal & flower centers to screen space for volumetric beams, halos & click hit-testing!
    const pedScr = projectWorldToScreen(vp, PEDESTAL_CENTER[0], PEDESTAL_CENTER[1], PEDESTAL_CENTER[2], width, height);
    const pedUvX = pedScr ? pedScr.x / width : 0.5;
    const pedUvY = pedScr ? 1.0 - pedScr.y / height : 0.12;

    flowerRigs.forEach((rig, i) => {
      const f = rig.data;
      let wx, wy, wz, gc;
      if (sceneKind === "bouquet" && bouquet3D && bouquet3D.heroFlowers[i]) {
        const hf = bouquet3D.heroFlowers[i];
        hf.bloom = rig.bloom;
        hf.hoverPulse = rig.hoverPulse;
        [wx, wy, wz] = hf.pos;
        gc = hf.glowColor;
      } else {
        [wx, wy, wz] = imgToWorld3DJS(f.cx, f.cy, rig.zBoost, elapsedTime, breezeX, breezeY);
        gc = f.glowColor;
      }
      const scr = projectWorldToScreen(vp, wx, wy, wz, width, height);
      if (scr) {
        rig.screenPos.x = scr.x;
        rig.screenPos.y = scr.y;
        rig.screenPos.uvX = scr.x / width;
        rig.screenPos.uvY = 1.0 - scr.y / height;
      }
      const dx = wx - camPos[0], dy = wy - camPos[1], dz = wz - camPos[2];
      rig.camDistSq = dx * dx + dy * dy + dz * dz;

      glowCenters[i * 4 + 0] = rig.screenPos.uvX;
      glowCenters[i * 4 + 1] = rig.screenPos.uvY;
      glowCenters[i * 4 + 2] = rig.bloom;
      glowCenters[i * 4 + 3] = f.warmCore;
      glowColors[i * 3 + 0] = gc[0];
      glowColors[i * 3 + 1] = gc[1];
      glowColors[i * 3 + 2] = gc[2];
    });

    // --- 1) Background Sky, Volumetric Hologram Cone & Blossom Halos ---
    gl.disable(gl.BLEND);
    gl.useProgram(bgProg);
    gl.uniform1f(U.bg.time, elapsedTime);
    gl.uniform1f(U.bg.aspect, aspect);
    gl.uniform1f(U.bg.bloomAvg, globalBloom);
    gl.uniform1f(U.bg.holoMix, holoMix);
    gl.uniform1f(U.bg.domeMix, domeMix);
    gl.uniform1f(U.bg.warmPulse, warmPulse);
    gl.uniform2f(U.bg.pedestalScreen, pedUvX, pedUvY);
    gl.uniform4fv(U.bg.centers, glowCenters);
    gl.uniform3fv(U.bg.colors, glowColors);
    gl.bindVertexArray(bgVao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // --- 2) Deep-Space 3D Constellation Lines ---
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.useProgram(lineProg);
    gl.uniformMatrix4fv(U.line.viewProj, false, vp);
    gl.uniform1f(U.line.holoMix, holoMix);
    gl.uniform1f(U.line.warmPulse, warmPulse);
    gl.bindVertexArray(lineVao);
    gl.drawArrays(gl.LINES, 0, lineVertCount);

    // --- 3) Pedestal Rings Removed (clean dark void with smooth stem bottom fade) ---

    // --- 4) Enchanted 3D Crystal Bell-Jar Back Face (if Dome mode active) ---
    if (domeMix > 0.005) {
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.FRONT); // draw inner back glass hemisphere behind the flower!
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.useProgram(domeProg);
      gl.uniformMatrix4fv(U.dome.viewProj, false, vp);
      gl.uniform3f(U.dome.domeCenter, -0.015, -0.02, 0.0);
      gl.uniform3f(U.dome.domeScale, 0.52, 0.965, 0.52);
      gl.uniform3f(U.dome.camPos, camPos[0], camPos[1], camPos[2]);
      gl.uniform1f(U.dome.time, elapsedTime);
      gl.uniform1f(U.dome.domeMix, domeMix * 0.65);
      gl.uniform1f(U.dome.warmPulse, warmPulse);
      gl.bindVertexArray(domeMesh.vao);
      gl.drawElements(gl.TRIANGLES, domeMesh.count, gl.UNSIGNED_SHORT, 0);
      gl.disable(gl.CULL_FACE);
    }

    if (sceneKind === "bouquet" && bouquet3D) {
      // --- 5-6 BOUQUET MODE: True 360° 3D Sculptural Mixed Floral Bouquet ---
      bouquet3D.render({
        vp,
        camPos,
        time: elapsedTime,
        breezeX,
        breezeY,
        holoMix,
        warmPulse,
        scanWave: scanWaveY,
        globalBloom,
      });
    } else {
    // --- 5) Hardware Depth-Tested 3D Botanical Skeleton (Stem Cylinder, Flush Pedicels, Receptacles & Calyx Sepals!) ---
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    // 5a) Solid 3D Cylindrical Main Stem & Sub-Branch Tubes (round 3D stem from any 90°/180° angle!)
    gl.useProgram(stemTubeProg);
    applyCommon3D(U.stemTube, vp, camPos);
    gl.bindVertexArray(stemTubeMesh.vao);
    gl.drawElements(gl.TRIANGLES, stemTubeMesh.count, gl.UNSIGNED_SHORT, 0);

    // 5b) Flush 3D Curved Pedicels + Swollen Green Hypanthium Receptacle Cups
    gl.useProgram(pedicelProg);
    applyCommon3D(U.pedicel, vp, camPos);
    gl.bindVertexArray(pedicelMesh.vao);
    flowerRigs.forEach((rig) => {
      const f = rig.data;
      gl.uniform2f(U.pedicel.stemAnchor, f.stemAnchor[0], f.stemAnchor[1]);
      gl.uniform2f(U.pedicel.flowerCenter, f.cx, f.cy);
      gl.uniform2f(U.pedicel.radii, f.rx, f.ry);
      gl.uniform1f(U.pedicel.zBoost, rig.zBoost);
      gl.uniform1f(U.pedicel.tilt, f.tilt);
      gl.uniform1f(U.pedicel.faceAngle, degToRad(f.faceAngle));
      gl.uniform1f(U.pedicel.bloom, rig.bloom);
      gl.drawElements(gl.TRIANGLES, pedicelMesh.count, gl.UNSIGNED_SHORT, 0);
    });

    // 5c) 5 Pointed 3D Olive-Green Calyx Sepals Cradling the Back of Every Blossom
    gl.useProgram(calyxProg);
    applyCommon3D(U.calyx, vp, camPos);
    gl.bindVertexArray(calyxMesh.vao);
    flowerRigs.forEach((rig) => {
      const f = rig.data;
      gl.uniform2f(U.calyx.stemAnchor, f.stemAnchor[0], f.stemAnchor[1]);
      gl.uniform2f(U.calyx.flowerCenter, f.cx, f.cy);
      gl.uniform2f(U.calyx.radii, f.rx, f.ry);
      gl.uniform1f(U.calyx.zBoost, rig.zBoost);
      gl.uniform1f(U.calyx.tilt, f.tilt);
      gl.uniform1f(U.calyx.faceAngle, degToRad(f.faceAngle));
      gl.uniform1f(U.calyx.bloom, rig.bloom);
      gl.uniform1f(U.calyx.seed, rig.seed);
      gl.drawElements(gl.TRIANGLES, calyxMesh.count, gl.UNSIGNED_SHORT, 0);
    });

    // 5d) Photo-Textured Leaves & Feathery Frost-Bud (depth-tested without blocking soft alpha edges)
    gl.depthMask(false);
    gl.useProgram(stemProg);
    applyCommon3D(U.stem, vp, camPos);
    gl.uniform1f(U.stem.bloomAvg, globalBloom);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, stemTexInfo.tex);
    gl.uniform1i(U.stem.tex, 0);
    gl.bindVertexArray(stemMesh.vao);
    gl.drawElements(gl.TRIANGLES, stemMesh.count, gl.UNSIGNED_SHORT, 0);

    // --- 6) Dynamic 3D Depth-Sorted Flowers (Deep 3D Chalice Petals + 3D Golden Stamens!) ---
    const sortedRigs = flowerRigs.slice().sort((a, b) => b.camDistSq - a.camDistSq);

    sortedRigs.forEach((rig) => {
      const f = rig.data;
      gl.depthMask(false);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(petalProg);
      applyCommon3D(U.petal, vp, camPos);
      gl.uniform1i(U.petal.tex, 0);
      gl.uniform1f(U.petal.depthOnly, 0.0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, rig.texInfo.tex);

      gl.uniform2f(U.petal.center, f.cx, f.cy);
      gl.uniform2f(U.petal.radii, f.rx, f.ry);
      gl.uniform4f(U.petal.crop, f.cropNorm[0], f.cropNorm[1], f.cropNorm[2], f.cropNorm[3]);
      gl.uniform2f(U.petal.stemAnchor, f.stemAnchor[0], f.stemAnchor[1]);
      gl.uniform1f(U.petal.faceAngle, degToRad(f.faceAngle));
      gl.uniform1f(U.petal.tilt, f.tilt);
      gl.uniform1f(U.petal.zBoost, rig.zBoost);
      gl.uniform1f(U.petal.globalBloom, rig.bloom);
      gl.uniform1f(U.petal.hoverPulse, rig.hoverPulse);
      gl.uniform1f(U.petal.seed, rig.seed);
      gl.uniform2f(U.petal.texSize, f.cropPx[2], f.cropPx[3]);
      gl.uniform1f(U.petal.warmCore, f.warmCore);
      gl.uniform3f(U.petal.glowColor, f.glowColor[0], f.glowColor[1], f.glowColor[2]);

      // 6a) Inner center heart disk (outer whorl baseline)
      gl.uniform1f(U.petal.whorlScale, 1.0);
      gl.uniform1f(U.petal.whorlZ, 0.0);
      gl.uniform1f(U.petal.whorlRot, 0.0);
      gl.uniform1f(U.petal.whorlIdx, 0.0);
      gl.uniform1f(U.petal.isCore, 1.0);
      gl.uniform1f(U.petal.petalBloom, rig.bloom);
      gl.uniform1f(U.petal.petalMid, 0.0);
      gl.uniform1f(U.petal.layerOffset, -1.0);
      gl.bindVertexArray(rig.coreMesh.vao);
      gl.drawElements(gl.TRIANGLES, rig.coreMesh.count, gl.UNSIGNED_SHORT, 0);

      // 6b) Outer 3D teardrop/chalice petals
      gl.uniform1f(U.petal.isCore, 0.0);
      const drawOrder = rig.petals.slice().sort((a, b) => a.layerOffset - b.layerOffset);
      for (const p of drawOrder) {
        gl.uniform1f(U.petal.petalBloom, p.bloom);
        gl.uniform1f(U.petal.petalMid, p.mesh.mid);
        gl.uniform1f(U.petal.layerOffset, p.layerOffset);
        gl.bindVertexArray(p.mesh.vao);
        gl.drawElements(gl.TRIANGLES, p.mesh.count, gl.UNSIGNED_SHORT, 0);
      }

      // 6b-inner) 2 Nested Inner 3D Petal Whorls (fills the inside of each chalice with rich multi-layered volume!)
      if (rig.bloom > 0.16) {
        // Middle inner whorl (staggered +36° between outer petals, curving forward into the cavity)
        gl.uniform1f(U.petal.whorlScale, 0.74);
        gl.uniform1f(U.petal.whorlZ, 0.24);
        gl.uniform1f(U.petal.whorlRot, 0.628);
        gl.uniform1f(U.petal.whorlIdx, 1.0);
        for (const p of drawOrder) {
          gl.uniform1f(U.petal.petalBloom, p.bloom);
          gl.uniform1f(U.petal.petalMid, p.mesh.mid);
          gl.uniform1f(U.petal.layerOffset, p.layerOffset);
          gl.bindVertexArray(p.mesh.vao);
          gl.drawElements(gl.TRIANGLES, p.mesh.count, gl.UNSIGNED_SHORT, 0);
        }

        // Inner heart whorl (tighter upright cupped petals cradling the golden stamens)
        gl.uniform1f(U.petal.whorlScale, 0.48);
        gl.uniform1f(U.petal.whorlZ, 0.36);
        gl.uniform1f(U.petal.whorlRot, -0.38);
        gl.uniform1f(U.petal.whorlIdx, 2.0);
        for (const p of drawOrder) {
          gl.uniform1f(U.petal.petalBloom, p.bloom);
          gl.uniform1f(U.petal.petalMid, p.mesh.mid);
          gl.uniform1f(U.petal.layerOffset, p.layerOffset);
          gl.bindVertexArray(p.mesh.vao);
          gl.drawElements(gl.TRIANGLES, p.mesh.count, gl.UNSIGNED_SHORT, 0);
        }

        // Reset whorl uniforms back to outer shell
        gl.uniform1f(U.petal.whorlScale, 1.0);
        gl.uniform1f(U.petal.whorlZ, 0.0);
        gl.uniform1f(U.petal.whorlRot, 0.0);
        gl.uniform1f(U.petal.whorlIdx, 0.0);
      }

      // 6c) 3D Volumetric Golden Stamen Crown emerging from deep inside the 3D flower chalice!
      if (rig.bloom > 0.14) {
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        gl.useProgram(stamenProg);
        applyCommon3D(U.stamen, vp, camPos);
        gl.uniform2f(U.stamen.center, f.cx, f.cy);
        gl.uniform2f(U.stamen.radii, f.rx, f.ry);
        gl.uniform1f(U.stamen.faceAngle, degToRad(f.faceAngle));
        gl.uniform1f(U.stamen.tilt, f.tilt);
        gl.uniform1f(U.stamen.zBoost, rig.zBoost);
        gl.uniform1f(U.stamen.bloom, rig.bloom);
        gl.uniform1f(U.stamen.seed, rig.seed);
        gl.bindVertexArray(sharedStamenMesh.vao);
        gl.drawElements(gl.TRIANGLES, sharedStamenMesh.count, gl.UNSIGNED_SHORT, 0);
      }

      // 6d) Solid-interior Z-buffer stamp so overlapping blossoms (e.g. crown f0 vs f1 at 90°) resolve cleanly in 3D!
      gl.useProgram(petalProg);
      gl.uniform1f(U.petal.depthOnly, 1.0);
      gl.colorMask(false, false, false, false);
      gl.depthMask(true);
      for (const p of drawOrder) {
        gl.uniform1f(U.petal.petalBloom, p.bloom);
        gl.uniform1f(U.petal.petalMid, p.mesh.mid);
        gl.uniform1f(U.petal.layerOffset, p.layerOffset);
        gl.bindVertexArray(p.mesh.vao);
        gl.drawElements(gl.TRIANGLES, p.mesh.count, gl.UNSIGNED_SHORT, 0);
      }
      gl.colorMask(true, true, true, true);
      gl.depthMask(false);
    });
    } // end branch vs bouquet

    // --- 7) 3D Particles (Stars, Orbiting Fireflies, Falling Petals & Romantic Heart Bursts) ---
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    let n = 0;
    for (let i = 0; i < particles.length && n < MAX_PARTICLES; i++) {
      const p = particles[i];
      if (p.type === "petalFall" && globalBloom < 0.25) continue;
      const tw = 0.54 + 0.46 * Math.sin(elapsedTime * p.speed + p.phase);
      let alpha = p.baseAlpha * tw;
      if (p.type === "burst") alpha *= Math.pow(clamp(p.life, 0, 1), 1.3);
      else if (p.type === "petalFall") alpha *= smoothstepJS(0.25, 0.7, globalBloom);
      else if (p.type === "firefly") alpha *= 0.45 + 0.55 * globalBloom;

      const o = n * FLOATS_PER_PART;
      partData[o + 0] = p.x;
      partData[o + 1] = p.y;
      partData[o + 2] = p.z;
      partData[o + 3] = p.size * (p.type === "burst" ? 0.65 + 0.55 * p.life : 1.0);
      partData[o + 4] = alpha;
      partData[o + 5] = lerp(p.color[0], 1.0, warmPulse * 0.4);
      partData[o + 6] = lerp(p.color[1], 0.70, warmPulse * 0.3);
      partData[o + 7] = lerp(p.color[2], 0.82, warmPulse * 0.3);
      partData[o + 8] = p.kind;
      n++;
    }
    gl.useProgram(partProg);
    gl.uniformMatrix4fv(U.part.viewProj, false, vp);
    gl.uniform1f(U.part.dpr, dpr);
    gl.bindVertexArray(partVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, partBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, partData.subarray(0, n * FLOATS_PER_PART));
    gl.drawArrays(gl.POINTS, 0, n);

    // --- 8) Enchanted 3D Crystal Bell-Jar Front Glass Surface (if Dome mode active) ---
    if (domeMix > 0.005) {
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK); // draw front curved crystal reflections over the flower!
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.useProgram(domeProg);
      gl.uniformMatrix4fv(U.dome.viewProj, false, vp);
      gl.uniform3f(U.dome.domeCenter, -0.015, -0.02, 0.0);
      gl.uniform3f(U.dome.domeScale, 0.52, 0.965, 0.52);
      gl.uniform3f(U.dome.camPos, camPos[0], camPos[1], camPos[2]);
      gl.uniform1f(U.dome.time, elapsedTime);
      gl.uniform1f(U.dome.domeMix, domeMix);
      gl.uniform1f(U.dome.warmPulse, warmPulse);
      gl.bindVertexArray(domeMesh.vao);
      gl.drawElements(gl.TRIANGLES, domeMesh.count, gl.UNSIGNED_SHORT, 0);
      gl.disable(gl.CULL_FACE);
    }
  }

  function frame(nowMs) {
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
    lastFrameMs = nowMs;
    if (texturesReady) {
      updateSimulation(dt);
    }
    renderFrame();
    requestAnimationFrame(frame);
  }

  Promise.all([stemTexInfo.promise, ...flowerRigs.map((r) => r.texInfo.promise)]).then(() => {
    texturesReady = true;
    lastFrameMs = performance.now();
    wakeUI();
    requestAnimationFrame(frame);
  });
})();

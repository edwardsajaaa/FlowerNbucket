/* =============================================================================
 * bouquet3d.js — True 360° 3D Interactive Blooming Bouquet Engine (WebGL2)
 * Inspired by the user's burlap-wrapped mixed floral bouquet:
 *   - Golden Sunflower, Dual Pink Stargazer Lilies, White Gerbera Daisy,
 *     Velvet Crimson Rose, Peach-Blush Rose, Crimson Gerbera, Orange Mini-Daisies,
 *     Pink Cosmos, Yellow Mums, Foliage Leaves & Berry Sprigs
 *   - Woven Jute/Burlap Cone Wrap, Back Peak, Gingham & Champagne Satin Bow,
 *     and Tucked Cream Greeting Card
 *   - Every flower blooms smoothly from a closed 3D bud to full 3D open blossom!
 * ============================================================================= */
(function () {
  "use strict";

  function degToRad(d) {
    return (d * Math.PI) / 180;
  }

  function clamp(x, a, b) {
    return Math.max(a, Math.min(b, x));
  }

  // Build 4x4 model matrix: Translate(pos) * RotateY(ry) * RotateX(rx) * RotateZ(rz) * Scale(s)
  function buildModelMatrix(pos, rotEuler, scale) {
    const [rx, ry, rz] = rotEuler;
    const cx = Math.cos(rx), sx = Math.sin(rx);
    const cy = Math.cos(ry), sy = Math.sin(ry);
    const cz = Math.cos(rz), sz = Math.sin(rz);

    // R = Ry * Rx * Rz
    const m00 = cy * cz + sy * sx * sz;
    const m01 = -cy * sz + sy * sx * cz;
    const m02 = sy * cx;

    const m10 = cx * sz;
    const m11 = cx * cz;
    const m12 = -sx;

    const m20 = -sy * cz + cy * sx * sz;
    const m21 = sy * sz + cy * sx * cz;
    const m22 = cy * cx;

    const sxv = Array.isArray(scale) ? scale[0] : scale;
    const syv = Array.isArray(scale) ? scale[1] : scale;
    const szv = Array.isArray(scale) ? scale[2] : scale;

    return new Float32Array([
      m00 * sxv, m10 * sxv, m20 * sxv, 0,
      m01 * syv, m11 * syv, m21 * syv, 0,
      m02 * szv, m12 * szv, m22 * szv, 0,
      pos[0],    pos[1],    pos[2],    1,
    ]);
  }

  function compileShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      throw new Error("Bouquet shader error: " + gl.getShaderInfoLog(sh));
    }
    return sh;
  }

  function createProgram(gl, vsSrc, fsSrc) {
    const prog = gl.createProgram();
    gl.attachShader(prog, compileShader(gl, gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(prog, compileShader(gl, gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error("Bouquet link error: " + gl.getProgramInfoLog(prog));
    }
    return prog;
  }

  // ---------------------------------------------------------------------------
  // 1) Shared Vertex & Fragment Shaders for 3D Bouquet Flowers, Leaves & Wrap
  // ---------------------------------------------------------------------------
  // Per-vertex attributes (interleaved, 14 floats = 56 bytes):
  //   aPos (vec3): local open 3D position
  //   aNorm (vec3): local open 3D normal
  //   aUv (vec2): (u across petal [-1..1] or surface u, v along petal [0..1] or surface v)
  //   aBudPos (vec3): local closed-bud 3D position
  //   aMeta (vec3): (partKind, petalAngle/phase, whorlStagger)
  //
  // partKind codes:
  //   0 = standard veined petal (sunflower, gerbera, cosmos, daisy, mum)
  //   1 = stargazer lily tepal (magenta stripe, white rim, dark crimson speckles!)
  //   2 = velvety rose petal (deep inner heart shading, silk rim)
  //   3 = sunflower / gerbera textured seed disk (Fibonacci phyllotaxis dots!)
  //   4 = stamen filament / anther
  //   5 = green foliage leaf / calyx / filler sprig
  //   6 = woven jute / burlap cone wrap
  //   7 = brown-and-cream gingham checkered ribbon
  //   8 = champagne satin ribbon
  //   9 = cream greeting card
  const BOUQUET_VS = `#version 300 es
    in vec3 aPos;
    in vec3 aNorm;
    in vec2 aUv;
    in vec3 aBudPos;
    in vec3 aMeta;

    out vec3 vWorld;
    out vec3 vNormal;
    out vec2 vUv;
    out vec3 vMeta;
    out float vBloom;

    uniform mat4 uViewProj;
    uniform mat4 uModel;
    uniform float uBloom;
    uniform float uTime;
    uniform vec2 uBreeze;
    uniform float uSeed;
    uniform float uHoverPulse;

    void main() {
      float kind = aMeta.x;
      float phase = aMeta.y;
      float stagger = aMeta.z;

      // Per-whorl smooth staggered bloom (outer petals open slightly ahead of inner heart!)
      float localB = clamp((uBloom - stagger * 0.28) / max(0.001, 1.0 - stagger * 0.28), 0.0, 1.0);
      localB = localB * localB * (3.0 - 2.0 * localB);
      vBloom = localB;

      // For static parts (wrap, ribbon, card, foliage), keep open pos directly
      vec3 localPos = (kind >= 5.5) ? aPos : mix(aBudPos, aPos, localB);

      // Gentle living breath & petal flutter when open
      if (kind < 4.5) {
        float breath = sin(uTime * 1.45 + uSeed + phase * 2.0) * 0.016 * aUv.y * (0.25 + 0.75 * localB);
        localPos += aNorm * (breath + uHoverPulse * 0.022 * aUv.y);
      }

      // Compute approximate bud normal by blending outward radial direction with open normal
      vec3 budNorm = normalize(vec3(aBudPos.x, aBudPos.y, aBudPos.z * 0.35 + 0.02) + vec3(0.0, 0.0, 0.001));
      vec3 localNorm = (kind >= 5.5) ? aNorm : normalize(mix(budNorm, aNorm, localB));

      vec4 wp4 = uModel * vec4(localPos, 1.0);
      vec3 wp = wp4.xyz;

      // Subtle cohesive bouquet breeze sway (stronger higher up, anchored at bottom ribbon waist!)
      float swayH = clamp((wp.y + 0.45) * 0.85, 0.0, 1.2);
      float swayX = (sin(uTime * 0.95 + wp.y * 1.8) * 0.009 + uBreeze.x * 0.018) * swayH;
      float swayZ = (cos(uTime * 0.82 + wp.x * 2.1) * 0.007 + uBreeze.y * 0.012) * swayH;
      wp.x += swayX;
      wp.z += swayZ;

      mat3 normMat = mat3(uModel);
      vNormal = normalize(normMat * localNorm);
      vWorld = wp;
      vUv = aUv;
      vMeta = aMeta;

      gl_Position = uViewProj * vec4(wp, 1.0);
    }
  `;

  const BOUQUET_FS = `#version 300 es
    precision highp float;

    in vec3 vWorld;
    in vec3 vNormal;
    in vec2 vUv;
    in vec3 vMeta;
    in float vBloom;

    out vec4 fragColor;

    uniform vec3 uCamPos;
    uniform float uTime;
    uniform float uHoloMix;
    uniform float uWarmPulse;
    uniform float uScanWave;
    uniform float uHoverPulse;
    uniform float uSeed;

    uniform vec3 uColorBase;
    uniform vec3 uColorMid;
    uniform vec3 uColorTip;

    vec3 prismPalette(float t) {
      return 0.58 + 0.42 * cos(6.28318 * (t + vec3(0.00, 0.28, 0.56)));
    }

    float hash21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    void main() {
      float kind = vMeta.x;
      float u = vUv.x;
      float v = vUv.y;

      vec3 N = normalize(vNormal);
      vec3 V = normalize(uCamPos - vWorld);
      bool isBack = dot(N, V) < 0.0;
      if (isBack) N = -N;
      float ndotv = clamp(dot(N, V), 0.0, 1.0);
      float fresnel = pow(1.0 - ndotv, 2.4);

      vec3 L1 = normalize(vec3(-0.35, 0.68, 0.72));
      vec3 L2 = normalize(vec3(0.58, 0.22, -0.55));
      float diff1 = max(0.0, dot(N, L1));
      float wrapDiff = clamp((dot(N, L1) + 0.42) / 1.42, 0.0, 1.0);
      float backRim = max(0.0, dot(N, L2)) * 0.35;
      vec3 H1 = normalize(L1 + V);
      float spec = pow(max(0.0, dot(N, H1)), 28.0);

      vec3 col = uColorMid;

      if (kind < 0.5) {
        // === 0: Veined Flower Petal (Sunflower, Gerbera, Orange Daisy, Pink Cosmos, Yellow Mum) ===
        vec3 baseToMid = mix(uColorBase, uColorMid, smoothstep(0.0, 0.42, v));
        col = mix(baseToMid, uColorTip, smoothstep(0.45, 0.98, v));
        // Longitudinal botanical veins
        float vein = sin(u * 18.0) * 0.5 + 0.5;
        float centerCrease = exp(-u * u * 16.0);
        col *= 0.93 + 0.09 * vein - 0.05 * centerCrease * (1.0 - v * 0.5);
        // Subtle subsurface warmth & wrap lighting
        float sss = pow(1.0 - ndotv, 1.8) * 0.22 + (isBack ? 0.14 : 0.0);
        col = col * (0.34 + 0.76 * wrapDiff + backRim * 0.45) + col * sss + vec3(1.0, 0.96, 0.92) * spec * 0.12;

      } else if (kind < 1.5) {
        // === 1: Stargazer Pink Lily Tepal (deep magenta center, crisp white edges, dark speckles!) ===
        float edgeDist = abs(u);
        // White ruffled margin along edges & very tip
        float whiteRim = smoothstep(0.62, 0.92, edgeDist) + smoothstep(0.86, 1.0, v) * 0.7;
        whiteRim = clamp(whiteRim, 0.0, 1.0);
        // Deep magenta central midrib stripe
        float midStripe = exp(-edgeDist * edgeDist * 14.0) * (1.0 - v * 0.35);
        // Lime-cream throat at the very base
        float throat = smoothstep(0.22, 0.0, v);

        vec3 bodyPink = mix(uColorMid, uColorBase, midStripe * 0.78);
        bodyPink = mix(bodyPink, vec3(0.86, 0.92, 0.62), throat * 0.65);
        col = mix(bodyPink, uColorTip, whiteRim);

        // Authentic Stargazer dark-crimson speckles along lower-mid throat
        if (v > 0.12 && v < 0.68 && edgeDist < 0.68) {
          vec2 cell = floor(vec2(u * 14.0, v * 22.0));
          vec2 f = fract(vec2(u * 14.0, v * 22.0)) - 0.5;
          float rnd = hash21(cell + vec2(vMeta.y * 7.0, 3.1));
          if (rnd > 0.64) {
            vec2 jitter = vec2(hash21(cell + 1.7) - 0.5, hash21(cell + 9.2) - 0.5) * 0.45;
            float d = length((f - jitter) * vec2(1.0, 0.75));
            float spot = smoothstep(0.24, 0.09, d) * smoothstep(0.68, 0.42, v) * smoothstep(0.12, 0.24, v);
            col = mix(col, vec3(0.36, 0.02, 0.14), spot * 0.82);
          }
        }
        float vein = sin(u * 24.0) * 0.03;
        col = col * (0.36 + 0.74 * wrapDiff + vein + backRim * 0.45) + vec3(1.0, 0.88, 0.94) * (spec * 0.18 + fresnel * 0.16);

      } else if (kind < 2.5) {
        // === 2: Velvety Multi-Whorl Rose Petal (Deep Burgundy or Soft Peach-Blush) ===
        float whorlAO = mix(0.64, 1.05, smoothstep(0.0, 0.65, v));
        vec3 baseCol = mix(uColorBase, uColorMid, smoothstep(0.05, 0.65, v));
        baseCol = mix(baseCol, uColorTip, smoothstep(0.72, 1.0, v));
        // Soft velvety sheen on curved petal rims
        float velvetRim = pow(1.0 - ndotv, 2.0) * 0.28;
        col = baseCol * whorlAO * (0.32 + 0.78 * wrapDiff + backRim * 0.4) + uColorTip * velvetRim + vec3(1.0, 0.92, 0.90) * spec * 0.10;

      } else if (kind < 3.5) {
        // === 3: Textured Seed Disk (Sunflower & Gerbera Center) ===
        float r = clamp(v, 0.0, 1.0);
        float ang = u;
        // Procedural phyllotaxis seed bumps
        float spiral1 = sin(ang * 21.0 + r * 38.0);
        float spiral2 = sin(ang * 13.0 - r * 32.0);
        float seeds = smoothstep(-0.3, 0.7, spiral1 * spiral2);
        // Dark espresso center with golden pollen ring near outer edge
        float goldRing = smoothstep(0.55, 0.88, r) * (1.0 - smoothstep(0.92, 1.0, r));
        vec3 diskCol = mix(uColorBase, uColorMid, seeds * 0.75 + r * 0.22);
        diskCol = mix(diskCol, uColorTip, goldRing * (0.55 + 0.45 * seeds));
        col = diskCol * (0.35 + 0.78 * diff1 + backRim * 0.3) + uColorTip * spec * 0.12 * goldRing;

      } else if (kind < 4.5) {
        // === 4: 3D Lily Stamen Filament & Rust-Brown Anther ===
        float isAnther = smoothstep(0.80, 0.90, v);
        vec3 stCol = mix(uColorBase, uColorTip, isAnther);
        col = stCol * (0.45 + 0.65 * wrapDiff) + vec3(1.0, 0.92, 0.74) * spec * 0.16;

      } else if (kind < 5.5) {
        // === 5: Botanical Foliage Leaf & Filler Sprigs ===
        float midrib = exp(-u * u * 26.0);
        float latVein = sin((v * 14.0 - abs(u) * 8.0) * 3.14159) * 0.5 + 0.5;
        vec3 leafCol = mix(uColorBase, uColorMid, smoothstep(0.0, 0.75, v));
        leafCol = mix(leafCol, uColorTip, midrib * 0.35 + latVein * 0.08);
        col = leafCol * (0.32 + 0.74 * wrapDiff + backRim * 0.35) + vec3(0.76, 0.88, 0.64) * spec * 0.10;

      } else if (kind < 6.5) {
        // === 6: Woven Jute / Burlap Hessian Wrapping ===
        float wU = u * 96.0;
        float wV = v * 96.0;
        float warp = sin(wU * 6.28318) * 0.5 + 0.5;
        float weft = sin(wV * 6.28318) * 0.5 + 0.5;
        // Over-under plain weave alternation
        float checker = mod(floor(wU) + floor(wV), 2.0);
        float thread = mix(warp, weft, checker);
        float gap = smoothstep(0.08, 0.35, max(warp, weft));
        float fiberNoise = hash21(floor(vec2(wU * 0.5, wV * 0.5))) * 0.12 - 0.06;

        vec3 juteLight = uColorTip + vec3(fiberNoise);
        vec3 juteDark = uColorBase * 0.72;
        vec3 burlap = mix(juteDark, juteLight, thread * 0.65 + 0.25) * mix(0.62, 1.0, gap);
        // Darker shadow near the inner top opening and waist pinch
        float foldShade = 0.82 + 0.18 * sin(u * 25.13);
        col = burlap * foldShade * (0.32 + 0.76 * wrapDiff + backRim * 0.32) + vec3(0.95, 0.88, 0.76) * fresnel * 0.10;

      } else if (kind < 7.5) {
        // === 7: Brown & Cream Gingham Checkered Ribbon ===
        float gx = step(0.5, fract(u * 4.5));
        float gy = step(0.5, fract(v * 26.0));
        float sumG = gx + gy; // 0 = cream, 1 = mid tan, 2 = dark cocoa
        vec3 gCol = (sumG < 0.5) ? uColorTip : ((sumG < 1.5) ? uColorMid : uColorBase);
        // Subtle woven cotton texture
        float weave = 0.95 + 0.05 * sin(u * 90.0) * sin(v * 220.0);
        col = gCol * weave * (0.36 + 0.72 * wrapDiff + backRim * 0.3) + vec3(1.0, 0.94, 0.86) * spec * 0.14;

      } else if (kind < 8.5) {
        // === 8: Champagne Satin Ribbon ===
        float satinSpec = pow(max(0.0, dot(N, H1)), 42.0) * 0.34;
        col = mix(uColorBase, uColorTip, 0.5 + 0.5 * ndotv) * (0.36 + 0.72 * wrapDiff + backRim * 0.3) + vec3(1.0, 0.95, 0.86) * (satinSpec + fresnel * 0.18);

      } else {
        // === 9: Tucked Cream Greeting Card ===
        vec3 paper = mix(uColorBase, uColorTip, 0.65 + 0.35 * v);
        // Subtle delicate printed header lines near top of card
        float line1 = exp(-pow((v - 0.76) * 65.0, 2.0)) * smoothstep(0.58, 0.42, abs(u));
        float line2 = exp(-pow((v - 0.67) * 85.0, 2.0)) * smoothstep(0.42, 0.28, abs(u));
        paper = mix(paper, vec3(0.42, 0.35, 0.30), (line1 * 0.55 + line2 * 0.38));
        col = paper * (0.45 + 0.62 * wrapDiff);
      }

      // Subtle Opal-Prism Hologram Mode enhancement (keeps natural bouquet colors rich & legible!)
      if (uHoloMix > 0.01) {
        vec3 irid = prismPalette(ndotv * 0.85 + vWorld.y * 0.45 - uTime * 0.10 + uSeed * 0.2);
        float microScan = 0.972 + 0.028 * sin(vWorld.y * 760.0 - uTime * 4.2);
        float wave = exp(-pow((vWorld.y - uScanWave) * 7.5, 2.0));
        float holoRim = fresnel * (kind < 5.5 ? 0.32 : 0.18);
        col = col * mix(1.0, microScan, uHoloMix) +
              irid * holoRim * uHoloMix +
              mix(vec3(0.55, 0.88, 1.0), vec3(1.0, 0.76, 0.86), 0.5) * wave * 0.22 * uHoloMix;
      }

      // Press-and-hold "Detak Hangat" warm rose-gold resonance
      if (uWarmPulse > 0.01) {
        float hb = 0.5 + 0.5 * sin(uTime * 7.2 - length(vWorld.xy) * 3.0);
        col = mix(col, col * vec3(1.08, 0.94, 0.92) + vec3(0.20, 0.09, 0.11) * hb, uWarmPulse * 0.55);
      }

      // Hover highlight on hero flowers
      if (uHoverPulse > 0.01 && kind < 4.5) {
        col += vec3(0.24, 0.22, 0.26) * uHoverPulse * (0.4 + 0.6 * fresnel);
      }

      fragColor = vec4(clamp(col, 0.0, 1.38), 1.0);
    }
  `;

  // ---------------------------------------------------------------------------
  // 2) Geometry Builder Helper
  // ---------------------------------------------------------------------------
  function createMeshBuilder() {
    const verts = [];
    const idx = [];
    let count = 0;

    function pushVert(px, py, pz, nx, ny, nz, u, v, bx, by, bz, kind, phase, stagger) {
      verts.push(px, py, pz, nx, ny, nz, u, v, bx, by, bz, kind, phase, stagger);
      return count++;
    }

    function pushQuad(a, b, c, d) {
      idx.push(a, b, d, a, d, c);
    }

    function upload(gl, prog) {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const vbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
      const ebo = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
      const use32 = count > 65535;
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, use32 ? new Uint32Array(idx) : new Uint16Array(idx), gl.STATIC_DRAW);

      const STRIDE = 14 * 4;
      const locPos = gl.getAttribLocation(prog, "aPos");
      const locNorm = gl.getAttribLocation(prog, "aNorm");
      const locUv = gl.getAttribLocation(prog, "aUv");
      const locBud = gl.getAttribLocation(prog, "aBudPos");
      const locMeta = gl.getAttribLocation(prog, "aMeta");

      gl.enableVertexAttribArray(locPos);  gl.vertexAttribPointer(locPos,  3, gl.FLOAT, false, STRIDE, 0);
      gl.enableVertexAttribArray(locNorm); gl.vertexAttribPointer(locNorm, 3, gl.FLOAT, false, STRIDE, 12);
      gl.enableVertexAttribArray(locUv);   gl.vertexAttribPointer(locUv,   2, gl.FLOAT, false, STRIDE, 24);
      gl.enableVertexAttribArray(locBud);  gl.vertexAttribPointer(locBud,  3, gl.FLOAT, false, STRIDE, 32);
      gl.enableVertexAttribArray(locMeta); gl.vertexAttribPointer(locMeta, 3, gl.FLOAT, false, STRIDE, 44);

      return { vao, count: idx.length, indexType: use32 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT };
    }

    return { pushVert, pushQuad, upload };
  }

  // Add a single sculpted 3D petal rotated around local +Z axis by `angle`
  function addPetal(mb, opts) {
    const {
      angle,
      length,
      width,
      baseR = 0.02,
      baseZ = 0.0,
      tiltOpen = 0.25,     // upward z lift when open
      recurvature = 0.14,  // how much the tip bends backward when open
      cupDepth = 0.04,     // transverse cupping
      budRadius = 0.06,    // radius of closed bud dome
      budHeight = 0.16,    // forward z height of closed bud tip
      segU = 4,
      segV = 7,
      kind = 0,
      stagger = 0,
      tipPointy = 0.55,    // 0 = rounded, 1 = sharp pointed
      ruffle = 0.0,
    } = opts;

    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    const baseIdx = [];

    for (let j = 0; j <= segV; j++) {
      const v = j / segV;
      // Width profile along petal length: swells then tapers to tip
      const swell = Math.pow(Math.sin(Math.pow(v, 0.72) * Math.PI), 0.78 + tipPointy * 0.45);
      const wHalf = width * 0.5 * Math.max(0.06, swell);

      // Open petal spine (in radial r, forward z)
      const rOpen = baseR + length * v;
      const zOpen = baseZ + Math.sin(v * Math.PI * 0.72) * tiltOpen - Math.pow(v, 2.2) * recurvature;

      // Closed bud spine: curls tightly forward into a plump dome!
      const budBelly = Math.sin(Math.pow(v, 0.75) * Math.PI);
      const rBud = baseR * 0.65 + budRadius * budBelly * (1.0 - 0.32 * v * v);
      const zBud = baseZ + Math.pow(v, 0.85) * budHeight;

      const row = [];
      for (let i = 0; i <= segU; i++) {
        const u = (i / segU) * 2 - 1; // [-1 .. +1]
        const lat = u * wHalf;
        const cup = (1.0 - u * u) * cupDepth * Math.sin(v * Math.PI);
        const ruf = ruffle * Math.sin(v * 9.0 + u * 3.0) * Math.abs(u) * v;

        // Open 3D coords (petal extends along (ca, sa), lateral along (-sa, ca))
        const px = ca * rOpen - sa * lat;
        const py = sa * rOpen + ca * lat;
        const pz = zOpen - cup + ruf;

        // Approximate smooth normal facing +Z / outward
        const dzdr = (tiltOpen * 0.72 * Math.PI * Math.cos(v * Math.PI * 0.72) - 2.2 * recurvature * Math.pow(Math.max(v, 0.01), 1.2)) / Math.max(length, 0.01);
        const nr = -dzdr;
        const nLat = u * (cupDepth * 2.4 / Math.max(width, 0.02));
        let nx = ca * nr - sa * nLat;
        let ny = sa * nr + ca * nLat;
        let nz = 1.0;
        const nl = Math.hypot(nx, ny, nz) || 1;
        nx /= nl; ny /= nl; nz /= nl;

        // Closed bud 3D coords (wraps tightly around bud azimuth with overlapping petals!)
        const budLat = u * wHalf * 0.92 * (1.0 - 0.42 * v);
        const bx = ca * rBud * 0.82 - sa * budLat;
        const by = sa * rBud * 0.82 + ca * budLat;
        const bz = zBud;

        row.push(mb.pushVert(px, py, pz, nx, ny, nz, u, v, bx, by, bz, kind, angle, stagger));
      }
      baseIdx.push(row);
    }

    for (let j = 0; j < segV; j++) {
      for (let i = 0; i < segU; i++) {
        mb.pushQuad(baseIdx[j][i], baseIdx[j][i + 1], baseIdx[j + 1][i], baseIdx[j + 1][i + 1]);
      }
    }
  }

  // Add a domed circular seed disk (for Sunflower & Gerbera)
  function addSeedDisk(mb, radius, domeH, segR = 7, segA = 24) {
    const rows = [];
    for (let j = 0; j <= segR; j++) {
      const rFrac = j / segR;
      const r = radius * rFrac;
      const z = Math.cos(rFrac * Math.PI * 0.5) * domeH;
      const nz = Math.cos(rFrac * Math.PI * 0.45);
      const nr = Math.sin(rFrac * Math.PI * 0.45);
      const row = [];
      for (let i = 0; i <= segA; i++) {
        const a = (i / segA) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        const px = ca * r, py = sa * r;
        row.push(mb.pushVert(px, py, z, ca * nr, sa * nr, nz, a, rFrac, px * 0.72, py * 0.72, z * 0.72, 3, a, 0.0));
      }
      rows.push(row);
    }
    for (let j = 0; j < segR; j++) {
      for (let i = 0; i < segA; i++) {
        mb.pushQuad(rows[j][i], rows[j][i + 1], rows[j + 1][i], rows[j + 1][i + 1]);
      }
    }
  }

  // Add 6 curved 3D stamens for Stargazer Lily
  function addLilyStamens(mb, num = 6, len = 0.22) {
    const segV = 6;
    for (let s = 0; s < num; s++) {
      const ang = (s / num) * Math.PI * 2 + 0.26;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const rows = [];
      for (let j = 0; j <= segV; j++) {
        const v = j / segV;
        const r = 0.015 + Math.pow(v, 1.35) * len * 0.46;
        const z = 0.01 + Math.sin(v * Math.PI * 0.62) * len * 1.05;
        const halfW = v > 0.80 ? 0.013 : 0.0045;
        const bx = ca * 0.012, by = sa * 0.012, bz = 0.02 + v * len * 0.55;
        const row = [];
        for (let k = -1; k <= 1; k += 2) {
          const px = ca * r - sa * (k * halfW);
          const py = sa * r + ca * (k * halfW);
          row.push(mb.pushVert(px, py, z, ca * 0.4, sa * 0.4, 0.9, k, v, bx, by, bz, 4, ang, 0.2));
        }
        rows.push(row);
      }
      for (let j = 0; j < segV; j++) {
        mb.pushQuad(rows[j][0], rows[j][1], rows[j + 1][0], rows[j + 1][1]);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 3) Build Each Distinct 3D Flower Species Mesh
  // ---------------------------------------------------------------------------
  function buildSunflowerMesh(gl, prog) {
    const mb = createMeshBuilder();
    addSeedDisk(mb, 0.115, 0.042, 7, 26);
    // Inner golden petal ring (20 petals)
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      addPetal(mb, {
        angle: a, length: 0.145, width: 0.058, baseR: 0.095, baseZ: 0.008,
        tiltOpen: 0.035, recurvature: 0.025, cupDepth: 0.012,
        budRadius: 0.105, budHeight: 0.17, segU: 3, segV: 5, kind: 0, stagger: 0.35, tipPointy: 0.85,
      });
    }
    // Outer golden petal ring (22 petals staggered)
    for (let i = 0; i < 22; i++) {
      const a = ((i + 0.5) / 22) * Math.PI * 2;
      addPetal(mb, {
        angle: a, length: 0.165, width: 0.064, baseR: 0.098, baseZ: -0.006,
        tiltOpen: 0.020, recurvature: 0.042, cupDepth: 0.010,
        budRadius: 0.118, budHeight: 0.185, segU: 3, segV: 5, kind: 0, stagger: 0.0, tipPointy: 0.9,
      });
    }
    return mb.upload(gl, prog);
  }

  function buildStargazerLilyMesh(gl, prog) {
    const mb = createMeshBuilder();
    // 3 inner broad tepals
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.52;
      addPetal(mb, {
        angle: a, length: 0.30, width: 0.145, baseR: 0.012, baseZ: 0.005,
        tiltOpen: 0.14, recurvature: 0.14, cupDepth: 0.028,
        budRadius: 0.068, budHeight: 0.27, segU: 5, segV: 8, kind: 1, stagger: 0.28, tipPointy: 0.78, ruffle: 0.012,
      });
    }
    // 3 outer tepals staggered by 60°
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.52 + Math.PI / 3;
      addPetal(mb, {
        angle: a, length: 0.315, width: 0.132, baseR: 0.010, baseZ: -0.010,
        tiltOpen: 0.11, recurvature: 0.16, cupDepth: 0.024,
        budRadius: 0.078, budHeight: 0.285, segU: 5, segV: 8, kind: 1, stagger: 0.0, tipPointy: 0.85, ruffle: 0.010,
      });
    }
    addLilyStamens(mb, 6, 0.21);
    return mb.upload(gl, prog);
  }

  function buildGerberaMesh(gl, prog) {
    const mb = createMeshBuilder();
    addSeedDisk(mb, 0.056, 0.026, 5, 20);
    // 3 dense concentric tiers of slender ray petals (18 + 22 + 24 = 64 petals!)
    const tiers = [
      { n: 18, len: 0.115, w: 0.028, r0: 0.044, z0: 0.012, tilt: 0.042, rec: 0.015, stag: 0.55 },
      { n: 22, len: 0.150, w: 0.032, r0: 0.048, z0: 0.002, tilt: 0.028, rec: 0.026, stag: 0.28 },
      { n: 24, len: 0.168, w: 0.034, r0: 0.050, z0: -0.008, tilt: 0.014, rec: 0.040, stag: 0.0 },
    ];
    tiers.forEach((tr, ti) => {
      for (let i = 0; i < tr.n; i++) {
        const a = ((i + ti * 0.37) / tr.n) * Math.PI * 2;
        addPetal(mb, {
          angle: a, length: tr.len, width: tr.w, baseR: tr.r0, baseZ: tr.z0,
          tiltOpen: tr.tilt, recurvature: tr.rec, cupDepth: 0.007,
          budRadius: 0.068 + ti * 0.012, budHeight: 0.16 + ti * 0.01,
          segU: 2, segV: 5, kind: 0, stagger: tr.stag, tipPointy: 0.45,
        });
      }
    });
    return mb.upload(gl, prog);
  }

  function buildRoseMesh(gl, prog) {
    const mb = createMeshBuilder();
    // 5 nested spiral whorls of lush cupped velvet rose petals (26 petals total!)
    const whorls = [
      { n: 4, len: 0.072, w: 0.068, r0: 0.010, z0: 0.028, tilt: 0.095, rec: 0.012, cup: 0.022, budR: 0.036, budH: 0.115, stag: 0.72 },
      { n: 4, len: 0.095, w: 0.088, r0: 0.016, z0: 0.018, tilt: 0.100, rec: 0.028, cup: 0.026, budR: 0.048, budH: 0.128, stag: 0.54 },
      { n: 5, len: 0.118, w: 0.106, r0: 0.022, z0: 0.006, tilt: 0.092, rec: 0.048, cup: 0.028, budR: 0.062, budH: 0.140, stag: 0.36 },
      { n: 6, len: 0.140, w: 0.120, r0: 0.026, z0: -0.008, tilt: 0.076, rec: 0.068, cup: 0.028, budR: 0.076, budH: 0.148, stag: 0.18 },
      { n: 7, len: 0.156, w: 0.128, r0: 0.030, z0: -0.022, tilt: 0.056, rec: 0.085, cup: 0.026, budR: 0.088, budH: 0.152, stag: 0.0 },
    ];
    whorls.forEach((w, wi) => {
      for (let i = 0; i < w.n; i++) {
        const a = ((i + wi * 0.42) / w.n) * Math.PI * 2;
        addPetal(mb, {
          angle: a, length: w.len, width: w.w, baseR: w.r0, baseZ: w.z0,
          tiltOpen: w.tilt, recurvature: w.rec, cupDepth: w.cup,
          budRadius: w.budR, budHeight: w.budH,
          segU: 4, segV: 6, kind: 2, stagger: w.stag, tipPointy: 0.15, ruffle: 0.006,
        });
      }
    });
    return mb.upload(gl, prog);
  }

  function buildAccentBloomMesh(gl, prog, petalCount, len, width, pointy) {
    const mb = createMeshBuilder();
    addSeedDisk(mb, len * 0.24, len * 0.12, 3, 12);
    for (let i = 0; i < petalCount; i++) {
      const a = (i / petalCount) * Math.PI * 2;
      addPetal(mb, {
        angle: a, length: len, width, baseR: len * 0.16, baseZ: 0.0,
        tiltOpen: len * 0.28, recurvature: len * 0.14, cupDepth: len * 0.08,
        budRadius: len * 0.42, budHeight: len * 1.05,
        segU: 2, segV: 4, kind: 0, stagger: 0.12 * (i % 2), tipPointy: pointy,
      });
    }
    return mb.upload(gl, prog);
  }

  function buildLeafMesh(gl, prog) {
    const mb = createMeshBuilder();
    addPetal(mb, {
      angle: Math.PI * 0.5, length: 0.24, width: 0.11, baseR: 0.0, baseZ: 0.0,
      tiltOpen: 0.04, recurvature: 0.05, cupDepth: 0.015,
      budRadius: 0.05, budHeight: 0.15, segU: 3, segV: 6, kind: 5, stagger: 0.0, tipPointy: 0.72,
    });
    return mb.upload(gl, prog);
  }

  // ---------------------------------------------------------------------------
  // 4) Build Sculpted 3D Burlap Cone Wrap, Back Peak, Gingham/Satin Bow & Card
  // ---------------------------------------------------------------------------
  function buildBurlapWrapMesh(gl, prog) {
    const mb = createMeshBuilder();

    // A) Main wrapped burlap cone + pinched waist + lower flared skirt (360° solid 3D!)
    const segA = 44;
    const segV = 22;
    const rows = [];
    for (let j = 0; j <= segV; j++) {
      const v = j / segV; // 0 = bottom skirt (-0.82), 0.44 = waist (-0.36), 1.0 = top open rim
      const yBase = -0.82 + v * 0.84; // reaches +0.02 at front rim so all flowers rest cleanly ABOVE it!
      // Profile radius: lower skirt flares out, narrows at waist (v≈0.44), flares wide into floral cone!
      let rad;
      if (v < 0.44) {
        const t = v / 0.44;
        rad = 0.21 * (1.0 - t * 0.45) + 0.02 * Math.sin(t * Math.PI);
      } else {
        const t = (v - 0.44) / 0.56;
        rad = 0.118 + Math.pow(t, 1.05) * 0.31;
      }

      const row = [];
      for (let i = 0; i <= segA; i++) {
        const u = i / segA;
        const ang = u * Math.PI * 2;
        const ca = Math.cos(ang), sa = Math.sin(ang);

        // Organic cloth pleats & asymmetric florist rim (higher in back z < 0, cradling lower in front z > 0)
        const backFactor = clamp(-sa, 0.0, 1.0); // sa = +1 is front (+Z), sa = -1 is back (-Z)
        const yRimLift = v > 0.44 ? Math.pow((v - 0.44) / 0.56, 1.35) * (backFactor * 0.24 - clamp(sa, 0, 1) * 0.08) : 0.0;
        const pleat = Math.sin(ang * 6.0 + v * 3.0) * 0.014 * (0.3 + 0.7 * Math.abs(v - 0.44));
        // Slight V-cut overlap dip in front skirt
        const skirtCut = v < 0.15 ? (1.0 - v / 0.15) * 0.05 * Math.sin(ang * 2.0 + 0.6) : 0.0;

        const rFinal = rad + pleat;
        const px = ca * rFinal;
        const pz = sa * rFinal;
        const py = yBase + yRimLift + skirtCut;

        // Outward normal
        const nx = ca, ny = v > 0.44 ? -0.32 : 0.18, nz = sa;
        const nl = Math.hypot(nx, ny, nz) || 1;
        row.push(mb.pushVert(px, py, pz, nx / nl, ny / nl, nz / nl, u * 1.6, v * 1.4, px, py, pz, 6, 0, 0));
      }
      rows.push(row);
    }
    for (let j = 0; j < segV; j++) {
      for (let i = 0; i < segA; i++) {
        mb.pushQuad(rows[j][i], rows[j][i + 1], rows[j + 1][i], rows[j + 1][i + 1]);
      }
    }

    // B) Tall Sculpted Back-Peak Burlap Sheet (iconic diamond jute peak behind the sunflower!)
    const peakU = 14, peakV = 12;
    const pRows = [];
    for (let j = 0; j <= peakV; j++) {
      const v = j / peakV; // 0 = tucked inside cone, 1 = top triangular peak (+0.65)
      const widthAtV = Math.sin(Math.pow(v, 0.75) * Math.PI * 0.92) * 0.50 + (1.0 - v) * 0.24;
      const py = 0.02 + v * 0.64;
      const row = [];
      for (let i = 0; i <= peakU; i++) {
        const u = (i / peakU) * 2 - 1;
        const px = u * widthAtV + 0.03 * v;
        // Curves gently forward around the back of the bouquet
        const pz = -0.26 + u * u * 0.18 - v * 0.06;
        const nx = -u * 0.35, ny = 0.15, nz = 0.92;
        const nl = Math.hypot(nx, ny, nz) || 1;
        row.push(mb.pushVert(px, py, pz, nx / nl, ny / nl, nz / nl, u * 0.6 + 0.5, v * 0.9, px, py, pz, 6, 0, 0));
      }
      pRows.push(row);
    }
    for (let j = 0; j < peakV; j++) {
      for (let i = 0; i < peakU; i++) {
        mb.pushQuad(pRows[j][i], pRows[j][i + 1], pRows[j + 1][i], pRows[j + 1][i + 1]);
      }
    }

    return mb.upload(gl, prog);
  }

  // Helper to build a 3D ribbon strip along a parametric 3D curve
  function addRibbonStrip(mb, points, width, kind) {
    const rows = [];
    for (let i = 0; i < points.length; i++) {
      const v = i / Math.max(1, points.length - 1);
      const p = points[i];
      const prev = points[Math.max(0, i - 1)];
      const next = points[Math.min(points.length - 1, i + 1)];
      let tx = next[0] - prev[0], ty = next[1] - prev[1], tz = next[2] - prev[2];
      const tl = Math.hypot(tx, ty, tz) || 1;
      tx /= tl; ty /= tl; tz /= tl;

      // Ribbon face normal generally faces outward/forward
      let nx = p[3] !== undefined ? p[3] : 0;
      let ny = p[4] !== undefined ? p[4] : 0.2;
      let nz = p[5] !== undefined ? p[5] : 1.0;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;

      // Binormal across ribbon width = cross(tangent, normal)
      let bx = ty * nz - tz * ny;
      let by = tz * nx - tx * nz;
      let bz = tx * ny - ty * nx;
      const bl = Math.hypot(bx, by, bz) || 1;
      bx /= bl; by /= bl; bz /= bl;

      const w = width * (p[6] !== undefined ? p[6] : 1.0);
      const row = [];
      for (let k = -1; k <= 1; k += 2) {
        const px = p[0] + bx * (k * w * 0.5);
        const py = p[1] + by * (k * w * 0.5);
        const pz = p[2] + bz * (k * w * 0.5);
        row.push(mb.pushVert(px, py, pz, nx, ny, nz, k * 0.5 + 0.5, v, px, py, pz, kind, 0, 0));
      }
      rows.push(row);
    }
    for (let i = 0; i < rows.length - 1; i++) {
      mb.pushQuad(rows[i][0], rows[i][1], rows[i + 1][0], rows[i + 1][1]);
    }
  }

  function buildRibbonBowMesh(gl, prog, kind) {
    const mb = createMeshBuilder();
    const isGingham = kind === 7;
    const zOff = isGingham ? 0.016 : 0.004;
    const yKnot = -0.35;
    const zKnot = 0.135 + zOff;

    // 1) Waist band around burlap pinch
    const bandPts = [];
    for (let i = 0; i <= 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      const r = 0.128 + (isGingham ? 0.008 : 0.003);
      bandPts.push([Math.cos(a) * r, yKnot + (isGingham ? 0.006 : -0.008), Math.sin(a) * r, Math.cos(a), 0, Math.sin(a), 1.0]);
    }
    addRibbonStrip(mb, bandPts, isGingham ? 0.036 : 0.044, kind);

    // 2) Left & Right puffy bow loops
    [-1, 1].forEach((side) => {
      const loopPts = [];
      const steps = 20;
      const spreadX = isGingham ? 0.17 : 0.14;
      const spreadY = isGingham ? 0.075 : 0.095;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const phi = t * Math.PI * 2;
        const lx = side * (0.015 + Math.sin(phi * 0.5) * spreadX);
        const ly = yKnot + Math.sin(phi) * spreadY * 0.55 + (isGingham ? 0.015 : -0.012);
        const lz = zKnot + Math.sin(phi * 0.5) * 0.055 + Math.cos(phi) * 0.018;
        loopPts.push([lx, ly, lz, side * 0.3, Math.sin(phi) * 0.4, 0.9, 0.65 + 0.45 * Math.sin(phi * 0.5)]);
      }
      addRibbonStrip(mb, loopPts, isGingham ? 0.038 : 0.042, kind);
    });

    // 3) Two gracefully draping ribbon tails below the knot
    [-1, 1].forEach((side) => {
      const tailPts = [];
      const steps = 16;
      const lenY = isGingham ? 0.46 : 0.40;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const tx = side * (0.02 + Math.pow(t, 0.9) * (isGingham ? 0.16 : 0.22) + Math.sin(t * 4.0) * 0.018);
        const ty = yKnot - t * lenY;
        const tz = zKnot + 0.015 + Math.sin(t * Math.PI) * 0.065 + t * 0.02;
        tailPts.push([tx, ty, tz, side * 0.25, 0.1, 0.95, 0.85 + 0.25 * t]);
      }
      addRibbonStrip(mb, tailPts, isGingham ? 0.032 : 0.036, kind);
    });

    return mb.upload(gl, prog);
  }

  function buildGreetingCardMesh(gl, prog) {
    const mb = createMeshBuilder();
    const w = 0.19, h = 0.15;
    const rows = [];
    for (let j = 0; j <= 4; j++) {
      const v = j / 4;
      const row = [];
      for (let i = 0; i <= 4; i++) {
        const u = (i / 4) * 2 - 1;
        const px = u * w * 0.5;
        const py = v * h;
        const pz = -u * u * 0.012;
        row.push(mb.pushVert(px, py, pz, 0, 0.1, 0.99, u, v, px, py, pz, 9, 0, 0));
      }
      rows.push(row);
    }
    for (let j = 0; j < 4; j++) {
      for (let i = 0; i < 4; i++) {
        mb.pushQuad(rows[j][i], rows[j][i + 1], rows[j + 1][i], rows[j + 1][i + 1]);
      }
    }
    return mb.upload(gl, prog);
  }

  // ---------------------------------------------------------------------------
  // 5) Main Bouquet Factory
  // ---------------------------------------------------------------------------
  window.createBouquet3D = function createBouquet3D(gl) {
    const prog = createProgram(gl, BOUQUET_VS, BOUQUET_FS);
    const U = {
      viewProj: gl.getUniformLocation(prog, "uViewProj"),
      model: gl.getUniformLocation(prog, "uModel"),
      bloom: gl.getUniformLocation(prog, "uBloom"),
      time: gl.getUniformLocation(prog, "uTime"),
      breeze: gl.getUniformLocation(prog, "uBreeze"),
      seed: gl.getUniformLocation(prog, "uSeed"),
      hoverPulse: gl.getUniformLocation(prog, "uHoverPulse"),
      camPos: gl.getUniformLocation(prog, "uCamPos"),
      holoMix: gl.getUniformLocation(prog, "uHoloMix"),
      warmPulse: gl.getUniformLocation(prog, "uWarmPulse"),
      scanWave: gl.getUniformLocation(prog, "uScanWave"),
      colorBase: gl.getUniformLocation(prog, "uColorBase"),
      colorMid: gl.getUniformLocation(prog, "uColorMid"),
      colorTip: gl.getUniformLocation(prog, "uColorTip"),
    };

    // Build reusable high-detail 3D meshes
    const meshes = {
      sunflower: buildSunflowerMesh(gl, prog),
      lily: buildStargazerLilyMesh(gl, prog),
      gerbera: buildGerberaMesh(gl, prog),
      rose: buildRoseMesh(gl, prog),
      cosmos: buildAccentBloomMesh(gl, prog, 5, 0.072, 0.044, 0.25),
      miniDaisy: buildAccentBloomMesh(gl, prog, 10, 0.064, 0.022, 0.45),
      yellowMum: buildAccentBloomMesh(gl, prog, 14, 0.076, 0.024, 0.65),
      leaf: buildLeafMesh(gl, prog),
      burlap: buildBurlapWrapMesh(gl, prog),
      ginghamRibbon: buildRibbonBowMesh(gl, prog, 7),
      satinRibbon: buildRibbonBowMesh(gl, prog, 8),
      card: buildGreetingCardMesh(gl, prog),
    };

    // 6 Clickable Hero Flowers (directly matching the uploaded bouquet photo!)
    const heroFlowers = [
      {
        id: "b0",
        shortName: "Matahari",
        mesh: meshes.sunflower,
        pos: [0.00, 0.37, -0.02],
        rot: [degToRad(-12), degToRad(2), degToRad(0)],
        scale: 1.02,
        colors: [[0.14, 0.09, 0.05], [0.98, 0.78, 0.10], [1.00, 0.90, 0.28]],
        glowColor: [1.0, 0.84, 0.28],
        hitRadius: 0.17,
        seed: 1.1,
        delay: 0.04,
        bloom: 0,
        targetBloom: 1,
        manualOverride: false,
        hoverPulse: 0,
        screenPos: { x: 0, y: 0, uvX: 0.5, uvY: 0.5 },
        lore: {
          title: "01 · Matahari",
          quote: "“Di tengah buket yang ramai, selalu ada satu cahaya hangat yang menghadap ke arahmu.”",
        },
      },
      {
        id: "b1",
        shortName: "Lili Merah Muda",
        mesh: meshes.lily,
        pos: [-0.30, 0.28, 0.12],
        rot: [degToRad(-14), degToRad(-38), degToRad(22)],
        scale: 0.98,
        colors: [[0.78, 0.09, 0.38], [0.95, 0.38, 0.62], [0.99, 0.96, 0.98]],
        glowColor: [0.98, 0.45, 0.70],
        hitRadius: 0.19,
        seed: 2.3,
        delay: 0.10,
        bloom: 0,
        targetBloom: 1,
        manualOverride: false,
        hoverPulse: 0,
        screenPos: { x: 0, y: 0, uvX: 0.5, uvY: 0.5 },
        lore: {
          title: "02 · Lili Merah Muda",
          quote: "“Kelopak yang membentang lebar seperti pelukan yang tak perlu banyak kata.”",
        },
      },
      {
        id: "b2",
        shortName: "Lili Senja",
        mesh: meshes.lily,
        pos: [0.33, 0.12, 0.16],
        rot: [degToRad(4), degToRad(38), degToRad(-24)],
        scale: 0.96,
        colors: [[0.76, 0.08, 0.36], [0.94, 0.36, 0.60], [0.99, 0.96, 0.98]],
        glowColor: [0.96, 0.42, 0.68],
        hitRadius: 0.19,
        seed: 3.7,
        delay: 0.16,
        bloom: 0,
        targetBloom: 1,
        manualOverride: false,
        hoverPulse: 0,
        screenPos: { x: 0, y: 0, uvX: 0.5, uvY: 0.5 },
        lore: {
          title: "03 · Lili Senja",
          quote: "“Setiap warna merah mudanya menyimpan rasa syukur karena pernah bertemu.”",
        },
      },
      {
        id: "b3",
        shortName: "Gerbera Putih",
        mesh: meshes.gerbera,
        pos: [-0.14, 0.06, 0.28],
        rot: [degToRad(10), degToRad(-16), degToRad(8)],
        scale: 0.98,
        colors: [[0.18, 0.12, 0.07], [0.95, 0.94, 0.92], [1.00, 0.99, 0.97]],
        glowColor: [0.94, 0.95, 0.98],
        hitRadius: 0.15,
        seed: 4.9,
        delay: 0.22,
        bloom: 0,
        targetBloom: 1,
        manualOverride: false,
        hoverPulse: 0,
        screenPos: { x: 0, y: 0, uvX: 0.5, uvY: 0.5 },
        lore: {
          title: "04 · Gerbera Putih",
          quote: "“Putih yang jernih untuk ketulusan yang sederhana namun selalu menetap.”",
        },
      },
      {
        id: "b4",
        shortName: "Mawar Merah",
        mesh: meshes.rose,
        pos: [0.09, 0.06, 0.26],
        rot: [degToRad(12), degToRad(10), degToRad(-6)],
        scale: 0.96,
        colors: [[0.28, 0.02, 0.06], [0.64, 0.05, 0.13], [0.86, 0.14, 0.22]],
        glowColor: [0.90, 0.22, 0.30],
        hitRadius: 0.14,
        seed: 6.1,
        delay: 0.28,
        bloom: 0,
        targetBloom: 1,
        manualOverride: false,
        hoverPulse: 0,
        screenPos: { x: 0, y: 0, uvX: 0.5, uvY: 0.5 },
        lore: {
          title: "05 · Mawar Merah",
          quote: "“Berlapis-lapis kelopak merah tua, tempat segala rindu dilipat rapi.”",
        },
      },
      {
        id: "b5",
        shortName: "Mawar Persik",
        mesh: meshes.rose,
        pos: [0.22, 0.33, 0.00],
        rot: [degToRad(-16), degToRad(26), degToRad(-12)],
        scale: 0.88,
        colors: [[0.76, 0.44, 0.38], [0.95, 0.72, 0.64], [1.00, 0.88, 0.82]],
        glowColor: [0.98, 0.76, 0.68],
        hitRadius: 0.13,
        seed: 7.4,
        delay: 0.34,
        bloom: 0,
        targetBloom: 1,
        manualOverride: false,
        hoverPulse: 0,
        screenPos: { x: 0, y: 0, uvX: 0.5, uvY: 0.5 },
        lore: {
          title: "06 · Mawar Persik",
          quote: "“Kelembutan kecil di sudut buket, pengingat bahwa hal baik selalu tumbuh pelan.”",
        },
      },
    ];

    heroFlowers.forEach((hf) => {
      hf.model = buildModelMatrix(hf.pos, hf.rot, hf.scale);
    });

    // Colorful Companion & Filler Blossoms (resting cleanly above the burlap rim!)
    const fillerSpecs = [
      // Crimson Gerbera right-center (prominent in photo!)
      { mesh: meshes.gerbera, pos: [0.13, 0.21, 0.15], rot: [-6, 14, 5], scale: 0.84, colors: [[0.24, 0.03, 0.06], [0.78, 0.06, 0.15], [0.94, 0.16, 0.25]] },
      // Soft pink rose tucked mid-left
      { mesh: meshes.rose, pos: [-0.07, 0.15, 0.20], rot: [4, -12, 10], scale: 0.68, colors: [[0.62, 0.26, 0.38], [0.88, 0.54, 0.66], [0.98, 0.78, 0.84]] },
      // Sunny yellow mums (left-center & right-mid)
      { mesh: meshes.yellowMum, pos: [-0.14, 0.23, 0.16], rot: [-8, -18, 0], scale: 1.08, colors: [[0.78, 0.58, 0.08], [0.96, 0.86, 0.22], [1.00, 0.96, 0.56]] },
      { mesh: meshes.yellowMum, pos: [0.34, 0.24, 0.05], rot: [-10, 42, -10], scale: 1.05, colors: [[0.78, 0.58, 0.08], [0.96, 0.86, 0.22], [1.00, 0.96, 0.56]] },
      // Bright tangerine-orange mini daisies (far-left, lower-left, lower-right, upper-right)
      { mesh: meshes.miniDaisy, pos: [-0.26, 0.16, 0.22], rot: [4, -36, 12], scale: 1.02, colors: [[0.62, 0.20, 0.04], [0.96, 0.44, 0.10], [1.00, 0.66, 0.24]] },
      { mesh: meshes.miniDaisy, pos: [-0.36, 0.11, 0.14], rot: [8, -50, 20], scale: 0.95, colors: [[0.62, 0.20, 0.04], [0.96, 0.44, 0.10], [1.00, 0.66, 0.24]] },
      { mesh: meshes.miniDaisy, pos: [0.22, 0.02, 0.26], rot: [16, 28, -14], scale: 0.95, colors: [[0.62, 0.20, 0.04], [0.96, 0.44, 0.10], [1.00, 0.66, 0.24]] },
      { mesh: meshes.miniDaisy, pos: [0.36, 0.30, -0.02], rot: [-16, 48, -18], scale: 0.90, colors: [[0.62, 0.20, 0.04], [0.96, 0.44, 0.10], [1.00, 0.66, 0.24]] },
      // Soft pink cosmos blossoms (center, top, right, lower-center)
      { mesh: meshes.cosmos, pos: [0.07, 0.24, 0.23], rot: [0, 8, 12], scale: 0.92, colors: [[0.82, 0.30, 0.50], [0.98, 0.62, 0.76], [1.00, 0.82, 0.89]] },
      { mesh: meshes.cosmos, pos: [0.18, 0.16, 0.24], rot: [8, 22, -8], scale: 0.88, colors: [[0.78, 0.12, 0.38], [0.95, 0.26, 0.52], [1.00, 0.58, 0.74]] },
      { mesh: meshes.cosmos, pos: [0.01, -0.01, 0.30], rot: [18, 4, 15], scale: 0.90, colors: [[0.82, 0.30, 0.50], [0.98, 0.62, 0.76], [1.00, 0.82, 0.89]] },
      { mesh: meshes.cosmos, pos: [0.07, 0.48, -0.04], rot: [-26, 8, 0], scale: 0.86, colors: [[0.82, 0.30, 0.50], [0.98, 0.62, 0.76], [1.00, 0.82, 0.89]] },
      { mesh: meshes.cosmos, pos: [0.34, 0.38, -0.06], rot: [-24, 38, -12], scale: 0.86, colors: [[0.82, 0.30, 0.50], [0.98, 0.62, 0.76], [1.00, 0.82, 0.89]] },
      { mesh: meshes.cosmos, pos: [-0.26, 0.04, 0.22], rot: [14, -34, 14], scale: 0.88, colors: [[0.78, 0.22, 0.45], [0.94, 0.48, 0.68], [1.00, 0.72, 0.82]] },
    ].map((f, idx) => ({
      ...f,
      seed: 10.0 + idx * 1.37,
      model: buildModelMatrix(f.pos, [degToRad(f.rot[0]), degToRad(f.rot[1]), degToRad(f.rot[2])], f.scale),
    }));

    // Lush Green Foliage Collar Leaves framing the outer perimeter (never blocking the sunflower or piercing back burlap!)
    const leafSpecs = [];
    const leafAngles = [-0.95, -0.68, -0.40, 0.42, 0.72, 0.98, 1.32, 1.72, 2.08, 2.42, 2.75, -1.35];
    leafAngles.forEach((a, i) => {
      const rad = 0.22 + (i % 3) * 0.04;
      const lx = Math.sin(a) * rad * 1.35;
      const lz = Math.cos(a) * rad * 0.62 + 0.04;
      const ly = 0.06 + (i % 3) * 0.07;
      const yaw = a;
      const pitch = 0.48 + (i % 2) * 0.24; // tilt outward away from center
      leafSpecs.push({
        model: buildModelMatrix([lx, ly, lz], [pitch, yaw, (i % 2 ? 0.25 : -0.25)], 0.78 + (i % 3) * 0.12),
        colors: i % 3 === 0
          ? [[0.14, 0.28, 0.10], [0.34, 0.54, 0.18], [0.64, 0.78, 0.28]]
          : [[0.08, 0.20, 0.08], [0.18, 0.38, 0.14], [0.36, 0.54, 0.22]],
        seed: 30 + i * 0.9,
      });
    });

    const identityModel = buildModelMatrix([0, 0, 0], [0, 0, 0], 1);
    const cardModel = buildModelMatrix([0.22, 0.34, -0.14], [degToRad(-12), degToRad(-16), degToRad(-10)], 1.0);

    function drawMesh(mesh, model, bloom, seed, hover, colors) {
      gl.uniformMatrix4fv(U.model, false, model);
      gl.uniform1f(U.bloom, bloom);
      gl.uniform1f(U.seed, seed);
      gl.uniform1f(U.hoverPulse, hover);
      gl.uniform3f(U.colorBase, colors[0][0], colors[0][1], colors[0][2]);
      gl.uniform3f(U.colorMid,  colors[1][0], colors[1][1], colors[1][2]);
      gl.uniform3f(U.colorTip,  colors[2][0], colors[2][1], colors[2][2]);
      gl.bindVertexArray(mesh.vao);
      gl.drawElements(gl.TRIANGLES, mesh.count, mesh.indexType, 0);
    }

    return {
      heroFlowers,
      render(ctx) {
        const { vp, camPos, time, breezeX, breezeY, holoMix, warmPulse, scanWave, globalBloom } = ctx;

        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LEQUAL);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
        gl.disable(gl.CULL_FACE); // double-sided petals & burlap wrap

        gl.useProgram(prog);
        gl.uniformMatrix4fv(U.viewProj, false, vp);
        gl.uniform3f(U.camPos, camPos[0], camPos[1], camPos[2]);
        gl.uniform1f(U.time, time);
        gl.uniform2f(U.breeze, breezeX, breezeY);
        gl.uniform1f(U.holoMix, holoMix);
        gl.uniform1f(U.warmPulse, warmPulse);
        gl.uniform1f(U.scanWave, scanWave);

        // 1) Woven Burlap Cone Wrap & Back Peak
        drawMesh(meshes.burlap, identityModel, 1.0, 0.0, 0.0, [
          [0.44, 0.37, 0.28], [0.64, 0.56, 0.44], [0.78, 0.70, 0.56],
        ]);

        // 2) Tucked Cream Greeting Card
        drawMesh(meshes.card, cardModel, 1.0, 0.0, 0.0, [
          [0.82, 0.79, 0.74], [0.90, 0.87, 0.83], [0.96, 0.94, 0.90],
        ]);

        // 3) Gingham Checkered Ribbon & Champagne Satin Ribbon Bow + Tails
        drawMesh(meshes.ginghamRibbon, identityModel, 1.0, 0.0, 0.0, [
          [0.34, 0.23, 0.16], [0.62, 0.49, 0.39], [0.92, 0.86, 0.78],
        ]);
        drawMesh(meshes.satinRibbon, identityModel, 1.0, 0.0, 0.0, [
          [0.64, 0.56, 0.44], [0.78, 0.70, 0.57], [0.90, 0.83, 0.70],
        ]);

        // 4) Green Foliage Leaves & Filler Sprigs
        for (const lf of leafSpecs) {
          drawMesh(meshes.leaf, lf.model, 1.0, lf.seed, 0.0, lf.colors);
        }

        // 5) 6 Clickable Hero Flowers (individually animated!)
        for (const hf of heroFlowers) {
          drawMesh(hf.mesh, hf.model, hf.bloom, hf.seed, hf.hoverPulse, hf.colors);
        }

        // 6) Lush Companion & Filler Blooms
        for (const fl of fillerSpecs) {
          drawMesh(fl.mesh, fl.model, globalBloom, fl.seed, 0.0, fl.colors);
        }

        gl.enable(gl.BLEND);
      },
    };
  };
})();

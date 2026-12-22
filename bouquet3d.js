/* =============================================================================
 * bouquet3d.js — True 360° 3D Interactive Blooming Bouquet Engine (WebGL2)
 * Complete botanical 3D anatomy from every 360° & top/bottom orbit angle:
 *   - Every flower has a 3D green calyx/receptacle cup + curved solid 3D green
 *     cylindrical stem gathered through the ribbon waist down into the lower skirt
 *   - Dense compound 3-leaflet rose/mum foliage leaves + inner leafy cushion
 *     + branched lime-gold filler bud sprigs filling the entire bouquet dome
 *   - Seamless double-wrapped asymmetric florist burlap cone (anti-aliased weave,
 *     zero intersecting planes, zero hollow gap) + gingham & satin bow + card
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

  // Extract normalized world +Z forward vector of a flower's model matrix
  function getForwardFromModel(m) {
    const fx = m[8], fy = m[9], fz = m[10];
    const l = Math.hypot(fx, fy, fz) || 1;
    return [fx / l, fy / l, fz / l];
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
  // 1) Shared Vertex & Fragment Shaders for 3D Bouquet Flowers, Stems, Leaves & Wrap
  // ---------------------------------------------------------------------------
  // partKind codes:
  //   0  = standard veined petal (sunflower, gerbera, cosmos, daisy, mum)
  //   1  = stargazer lily tepal (magenta stripe, white rim, dark crimson speckles)
  //   2  = velvety rose petal (deep inner heart shading, silk rim)
  //   3  = sunflower / gerbera textured seed disk (Fibonacci phyllotaxis dots)
  //   4  = stamen filament / anther
  //   5  = green foliage leaf (veined & serrated botanical shading)
  //   6  = woven jute / burlap cone wrap (anti-aliased warp/weft weave)
  //   7  = brown-and-cream gingham checkered ribbon
  //   8  = champagne satin ribbon
  //   9  = cream greeting card
  //   10 = intrinsic green flower calyx / sepal / receptacle cup (independent of petal color!)
  //   11 = 3D cylindrical botanical stem & cut pith end
  //   12 = chartreuse / golden-lime filler sprig buds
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

      float localB = clamp((uBloom - stagger * 0.28) / max(0.001, 1.0 - stagger * 0.28), 0.0, 1.0);
      localB = localB * localB * (3.0 - 2.0 * localB);
      vBloom = localB;

      // Animated parts: petals (0..2), seed disk (3), stamens (4), calyx sepals (10)
      bool isAnimated = (kind < 4.5) || (kind > 9.5 && kind < 10.5);
      vec3 localPos = isAnimated ? mix(aBudPos, aPos, localB) : aPos;

      // Gentle living breath & petal flutter
      if (kind < 4.5) {
        float breath = sin(uTime * 1.45 + uSeed + phase * 2.0) * 0.014 * aUv.y * (0.25 + 0.75 * localB);
        localPos += aNorm * (breath + uHoverPulse * 0.022 * aUv.y);
      }

      vec3 budNorm = normalize(vec3(aBudPos.x, aBudPos.y, aBudPos.z * 0.35 + 0.02) + vec3(0.0, 0.0, 0.001));
      vec3 localNorm = isAnimated ? normalize(mix(budNorm, aNorm, localB)) : aNorm;

      vec4 wp4 = uModel * vec4(localPos, 1.0);
      vec3 wp = wp4.xyz;

      // Cohesive bouquet breeze sway (anchored firmly at ribbon waist y = -0.35)
      float swayH = clamp((wp.y + 0.38) * 0.82, 0.0, 1.2);
      float swayX = (sin(uTime * 0.95 + wp.y * 1.8) * 0.008 + uBreeze.x * 0.016) * swayH;
      float swayZ = (cos(uTime * 0.82 + wp.x * 2.1) * 0.006 + uBreeze.y * 0.011) * swayH;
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
      float wrapDiff = clamp((dot(N, L1) + 0.45) / 1.45, 0.0, 1.0);
      float backRim = max(0.0, dot(N, L2)) * 0.35;
      vec3 H1 = normalize(L1 + V);
      float spec = pow(max(0.0, dot(N, H1)), 28.0);

      vec3 col = uColorMid;

      if (kind < 0.5) {
        // === 0: Veined Flower Petal (Sunflower, Gerbera, Orange Daisy, Pink Cosmos, Yellow Mum) ===
        vec3 baseToMid = mix(uColorBase, uColorMid, smoothstep(0.0, 0.38, v));
        col = mix(baseToMid, uColorTip, smoothstep(0.42, 0.98, v));
        float vein = sin(u * 18.0) * 0.5 + 0.5;
        float centerCrease = exp(-u * u * 16.0);
        col *= 0.93 + 0.09 * vein - 0.05 * centerCrease * (1.0 - v * 0.5);
        // Slightly cooler/softer underside tint when viewing back of petal
        if (isBack) col *= vec3(0.92, 0.94, 0.88);
        float sss = pow(1.0 - ndotv, 1.8) * 0.22 + (isBack ? 0.12 : 0.0);
        col = col * (0.36 + 0.74 * wrapDiff + backRim * 0.45) + col * sss + vec3(1.0, 0.96, 0.92) * spec * 0.12;

      } else if (kind < 1.5) {
        // === 1: Stargazer Pink Lily Tepal (deep magenta center, crisp white edges, dark speckles) ===
        float edgeDist = abs(u);
        float whiteRim = smoothstep(0.60, 0.90, edgeDist) + smoothstep(0.86, 1.0, v) * 0.7;
        whiteRim = clamp(whiteRim, 0.0, 1.0);
        float midStripe = exp(-edgeDist * edgeDist * 14.0) * (1.0 - v * 0.35);
        float throat = smoothstep(0.20, 0.0, v);

        vec3 bodyPink = mix(uColorMid, uColorBase, midStripe * 0.78);
        bodyPink = mix(bodyPink, vec3(0.62, 0.78, 0.38), throat * 0.72);
        col = mix(bodyPink, uColorTip, whiteRim);

        if (!isBack && v > 0.12 && v < 0.68 && edgeDist < 0.68) {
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
        if (isBack) {
          // Outer back of lily tepal has pearly blush-pink with pale-green midrib!
          col = mix(col * 0.92 + vec3(0.06, 0.05, 0.06), vec3(0.55, 0.72, 0.38), exp(-edgeDist * edgeDist * 26.0) * (1.0 - v * 0.65) * 0.55);
        }
        float vein = sin(u * 24.0) * 0.03;
        col = col * (0.38 + 0.72 * wrapDiff + vein + backRim * 0.45) + vec3(1.0, 0.88, 0.94) * (spec * 0.18 + fresnel * 0.16);

      } else if (kind < 2.5) {
        // === 2: Velvety Multi-Whorl Rose Petal ===
        float whorlAO = mix(0.66, 1.05, smoothstep(0.0, 0.65, v));
        vec3 baseCol = mix(uColorBase, uColorMid, smoothstep(0.05, 0.65, v));
        baseCol = mix(baseCol, uColorTip, smoothstep(0.72, 1.0, v));
        float velvetRim = pow(1.0 - ndotv, 2.0) * 0.28;
        col = baseCol * whorlAO * (0.34 + 0.76 * wrapDiff + backRim * 0.4) + uColorTip * velvetRim + vec3(1.0, 0.92, 0.90) * spec * 0.10;

      } else if (kind < 3.5) {
        // === 3: Textured Seed Disk (Sunflower & Gerbera Center) ===
        float r = clamp(v, 0.0, 1.0);
        float ang = u;
        float spiral1 = sin(ang * 21.0 + r * 38.0);
        float spiral2 = sin(ang * 13.0 - r * 32.0);
        float seeds = smoothstep(-0.3, 0.7, spiral1 * spiral2);
        float goldRing = smoothstep(0.55, 0.88, r) * (1.0 - smoothstep(0.92, 1.0, r));
        vec3 diskCol = mix(uColorBase, uColorMid, seeds * 0.75 + r * 0.22);
        diskCol = mix(diskCol, uColorTip, goldRing * (0.55 + 0.45 * seeds));
        col = diskCol * (0.36 + 0.76 * diff1 + backRim * 0.3) + uColorTip * spec * 0.12 * goldRing;

      } else if (kind < 4.5) {
        // === 4: 3D Lily Stamen Filament & Rust-Brown Anther ===
        float isAnther = smoothstep(0.80, 0.90, v);
        vec3 stCol = mix(vec3(0.72, 0.84, 0.42), vec3(0.46, 0.18, 0.08), isAnther);
        col = stCol * (0.45 + 0.65 * wrapDiff) + vec3(1.0, 0.92, 0.74) * spec * 0.16;

      } else if (kind < 5.5) {
        // === 5: Botanical Foliage Leaf (Rich Veined Rose / Chrysanthemum / Eucalyptus Leaf) ===
        // Serrated rose-leaf tooth discard along outer margins!
        float toothWave = sin(v * 34.0) * 0.065 * smoothstep(0.12, 0.35, v) * (1.0 - smoothstep(0.88, 1.0, v));
        if (abs(u) > 0.93 + toothWave) discard;

        float midrib = exp(-u * u * 34.0) * (1.0 - v * 0.25);
        float latVein = pow(0.5 + 0.5 * sin((v * 11.0 - abs(u) * 5.5) * 6.28318), 3.0);
        vec3 leafCol = mix(uColorBase, uColorMid, smoothstep(0.0, 0.72, v));
        leafCol = mix(leafCol, uColorTip, midrib * 0.48 + latVein * 0.14 * (1.0 - abs(u) * 0.5));
        if (isBack) leafCol = mix(leafCol, vec3(0.26, 0.42, 0.22), 0.35);
        // Waxy leaf cuticle sheen
        float leafSpec = pow(max(0.0, dot(N, H1)), 22.0) * 0.18;
        col = leafCol * (0.34 + 0.74 * wrapDiff + backRim * 0.38) + vec3(0.82, 0.94, 0.70) * (leafSpec + fresnel * 0.10);

      } else if (kind < 6.5) {
        // === 6: Woven Jute / Burlap Hessian Wrapping (Anti-Aliased Derivative Clamping!) ===
        float wU = u * 52.0;
        float wV = v * 52.0;
        // Prevent grazing-angle Moire stripes using screen-space derivatives!
        float fw = max(fwidth(wU), fwidth(wV));
        float weaveVis = 1.0 - smoothstep(0.22, 0.72, fw);

        float warp = sin(wU * 6.28318) * 0.5 + 0.5;
        float weft = sin(wV * 6.28318) * 0.5 + 0.5;
        float checker = mod(floor(wU) + floor(wV), 2.0);
        float thread = mix(warp, weft, checker);
        float gap = smoothstep(0.08, 0.34, max(warp, weft));
        float fiberNoise = (hash21(floor(vec2(wU * 0.5, wV * 0.5))) * 0.10 - 0.05) * weaveVis;

        vec3 juteLight = uColorTip + vec3(fiberNoise);
        vec3 juteDark = uColorBase * 0.76;
        vec3 woven = mix(juteDark, juteLight, thread * 0.60 + 0.28) * mix(0.68, 1.0, gap);
        vec3 smoothJute = mix(uColorBase, uColorTip, 0.56);
        vec3 burlap = mix(smoothJute, woven, weaveVis);

        // Darken inner lining of the burlap cone naturally so inside looks shadowed & cozy
        if (isBack) burlap *= 0.68;
        float foldShade = 0.88 + 0.12 * sin(u * 18.85);
        col = burlap * foldShade * (0.34 + 0.74 * wrapDiff + backRim * 0.32) + vec3(0.95, 0.88, 0.76) * fresnel * 0.09;

      } else if (kind < 7.5) {
        // === 7: Brown & Cream Gingham Checkered Ribbon ===
        float gx = step(0.5, fract(u * 4.5));
        float gy = step(0.5, fract(v * 26.0));
        float sumG = gx + gy;
        vec3 gCol = (sumG < 0.5) ? uColorTip : ((sumG < 1.5) ? uColorMid : uColorBase);
        col = gCol * (0.36 + 0.72 * wrapDiff + backRim * 0.3) + vec3(1.0, 0.94, 0.86) * spec * 0.14;

      } else if (kind < 8.5) {
        // === 8: Champagne Satin Ribbon ===
        float satinSpec = pow(max(0.0, dot(N, H1)), 42.0) * 0.34;
        col = mix(uColorBase, uColorTip, 0.5 + 0.5 * ndotv) * (0.36 + 0.72 * wrapDiff + backRim * 0.3) + vec3(1.0, 0.95, 0.86) * (satinSpec + fresnel * 0.18);

      } else if (kind < 9.5) {
        // === 9: Tucked Cream Greeting Card ===
        vec3 paper = mix(uColorBase, uColorTip, 0.65 + 0.35 * v);
        float line1 = exp(-pow((v - 0.76) * 65.0, 2.0)) * smoothstep(0.58, 0.42, abs(u));
        float line2 = exp(-pow((v - 0.67) * 85.0, 2.0)) * smoothstep(0.42, 0.28, abs(u));
        paper = mix(paper, vec3(0.42, 0.35, 0.30), (line1 * 0.55 + line2 * 0.38));
        col = paper * (0.45 + 0.62 * wrapDiff);

      } else if (kind < 10.5) {
        // === 10: Intrinsic Botanical Green Calyx / Sepals / Hypanthium Receptacle ===
        vec3 cDark = vec3(0.09, 0.22, 0.08);
        vec3 cMid  = vec3(0.20, 0.42, 0.14);
        vec3 cTip  = vec3(0.35, 0.56, 0.20);
        float midVein = exp(-u * u * 22.0);
        vec3 gCol = mix(cDark, cMid, smoothstep(0.0, 0.65, v));
        gCol = mix(gCol, cTip, smoothstep(0.55, 1.0, v) * 0.6 + midVein * 0.25);
        col = gCol * (0.34 + 0.74 * wrapDiff + backRim * 0.35) + vec3(0.75, 0.90, 0.62) * spec * 0.10;

      } else if (kind < 11.5) {
        // === 11: Solid 3D Cylindrical Botanical Stem & Cut Pith Cap ===
        vec3 sDark = vec3(0.08, 0.20, 0.07);
        vec3 sMid  = vec3(0.18, 0.38, 0.13);
        vec3 sHigh = vec3(0.32, 0.52, 0.20);
        float fiber = 0.94 + 0.06 * sin(u * 37.7);
        // Subtle lighter cut-stem pith at very bottom tip (v > 0.985)
        vec3 stemCol = mix(sDark, sMid, 0.35 + 0.65 * (1.0 - v * 0.45)) * fiber;
        if (v > 0.985) stemCol = vec3(0.56, 0.68, 0.44);
        // Shade stems deeper inside the bouquet throat for rich 3D ambient occlusion!
        float throatAO = mix(0.62, 1.0, smoothstep(-0.36, 0.08, vWorld.y));
        col = stemCol * throatAO * (0.34 + 0.72 * wrapDiff + backRim * 0.30) + sHigh * spec * 0.12;

      } else {
        // === 12: Chartreuse / Lime-Gold Filler Buds (Solidago / Hypericum Sprig Tips) ===
        vec3 bBase = vec3(0.28, 0.52, 0.14);
        vec3 bTip  = vec3(0.92, 0.86, 0.24);
        vec3 bCol = mix(bBase, bTip, smoothstep(0.15, 0.88, v));
        col = bCol * (0.38 + 0.72 * wrapDiff + backRim * 0.35) + vec3(1.0, 0.96, 0.70) * spec * 0.16;
      }

      // Subtle Opal-Prism Hologram Mode enhancement
      if (uHoloMix > 0.01) {
        vec3 irid = prismPalette(ndotv * 0.85 + vWorld.y * 0.45 - uTime * 0.10 + uSeed * 0.2);
        float microScan = 0.972 + 0.028 * sin(vWorld.y * 760.0 - uTime * 4.2);
        float wave = exp(-pow((vWorld.y - uScanWave) * 7.5, 2.0));
        float holoRim = fresnel * (kind < 5.5 ? 0.30 : 0.16);
        col = col * mix(1.0, microScan, uHoloMix) +
              irid * holoRim * uHoloMix +
              mix(vec3(0.55, 0.88, 1.0), vec3(1.0, 0.76, 0.86), 0.5) * wave * 0.20 * uHoloMix;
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
  // 2) Geometry Builder Helpers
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

  // Add a single sculpted 3D petal or sepal rotated around local +Z axis by `angle`
  function addPetal(mb, opts) {
    const {
      angle,
      length,
      width,
      baseR = 0.02,
      baseZ = 0.0,
      tiltOpen = 0.25,
      recurvature = 0.14,
      cupDepth = 0.04,
      budRadius = 0.06,
      budHeight = 0.16,
      segU = 4,
      segV = 7,
      kind = 0,
      stagger = 0,
      tipPointy = 0.55,
      ruffle = 0.0,
    } = opts;

    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    const baseIdx = [];

    for (let j = 0; j <= segV; j++) {
      const v = j / segV;
      const swell = Math.pow(Math.sin(Math.pow(v, 0.72) * Math.PI), 0.78 + tipPointy * 0.45);
      const wHalf = width * 0.5 * Math.max(0.06, swell);

      const rOpen = baseR + length * v;
      const zOpen = baseZ + Math.sin(v * Math.PI * 0.72) * tiltOpen - Math.pow(v, 2.2) * recurvature;

      const budBelly = Math.sin(Math.pow(v, 0.75) * Math.PI);
      const rBud = baseR * 0.65 + budRadius * budBelly * (1.0 - 0.32 * v * v);
      const zBud = baseZ + Math.pow(v, 0.85) * budHeight;

      const row = [];
      for (let i = 0; i <= segU; i++) {
        const u = (i / segU) * 2 - 1;
        const lat = u * wHalf;
        const cup = (1.0 - u * u) * cupDepth * Math.sin(v * Math.PI);
        const ruf = ruffle * Math.sin(v * 9.0 + u * 3.0) * Math.abs(u) * v;

        const px = ca * rOpen - sa * lat;
        const py = sa * rOpen + ca * lat;
        const pz = zOpen - cup + ruf;

        const dzdr = (tiltOpen * 0.72 * Math.PI * Math.cos(v * Math.PI * 0.72) - 2.2 * recurvature * Math.pow(Math.max(v, 0.01), 1.2)) / Math.max(length, 0.01);
        const nr = -dzdr;
        const nLat = u * (cupDepth * 2.4 / Math.max(width, 0.02));
        let nx = ca * nr - sa * nLat;
        let ny = sa * nr + ca * nLat;
        let nz = 1.0;
        const nl = Math.hypot(nx, ny, nz) || 1;
        nx /= nl; ny /= nl; nz /= nl;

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

  // Add a 3D Green Hypanthium Receptacle Cup + Pointed Green Sepals on the back (-Z) of EVERY flower!
  function addGreenReceptacleAndCalyx(mb, opts) {
    const {
      cupRadius = 0.045,
      cupDepth = 0.065,
      stemRadius = 0.012,
      zTop = -0.004,
      numSepals = 6,
      sepalLen = 0.075,
      sepalWidth = 0.032,
      sepalSpread = -0.018, // negative = reflexes slightly back when open
      budRadius = 0.055,
      budHeight = 0.11,
    } = opts;

    // 1) Solid 3D Green Receptacle / Involucre Cup tapering smoothly down to stem attachment at z = zTop - cupDepth
    const segV = 5, segA = 14;
    const rows = [];
    for (let j = 0; j <= segV; j++) {
      const v = j / segV; // 0 = bottom stem neck (-Z), 1 = top rim under petals
      const rad = stemRadius + (cupRadius - stemRadius) * Math.pow(Math.sin(v * Math.PI * 0.52), 0.72);
      const z = (zTop - cupDepth) + v * cupDepth;
      const row = [];
      for (let i = 0; i <= segA; i++) {
        const a = (i / segA) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        const px = ca * rad, py = sa * rad;
        const nx = ca * 0.85, ny = sa * 0.85, nz = -0.52 * (1.0 - v);
        const nl = Math.hypot(nx, ny, nz) || 1;
        row.push(mb.pushVert(px, py, z, nx / nl, ny / nl, nz / nl, (i / segA) * 2 - 1, v * 0.6, px * 0.9, py * 0.9, z, 10, a, 0.0));
      }
      rows.push(row);
    }
    for (let j = 0; j < segV; j++) {
      for (let i = 0; i < segA; i++) {
        mb.pushQuad(rows[j][i], rows[j][i + 1], rows[j + 1][i], rows[j + 1][i + 1]);
      }
    }

    // 2) Pointed 3D Green Calyx Sepals hugging the closed bud & cradling the open flower back!
    for (let s = 0; s < numSepals; s++) {
      const a = ((s + 0.25) / numSepals) * Math.PI * 2;
      addPetal(mb, {
        angle: a,
        length: sepalLen,
        width: sepalWidth,
        baseR: cupRadius * 0.78,
        baseZ: zTop - 0.006,
        tiltOpen: sepalSpread,
        recurvature: 0.025,
        cupDepth: 0.008,
        budRadius,
        budHeight,
        segU: 2,
        segV: 4,
        kind: 10,
        stagger: 0.0,
        tipPointy: 0.92,
      });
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

  // Add a curved 3D cylindrical tube along a list of 3D world/local points [x, y, z, radius]
  function addCurvedTube(mb, ctrlPts, radSegs = 8, kind = 11, capBottom = true) {
    // Catmull-Rom spline sampling
    const samples = [];
    const stepsPerSeg = 5;
    for (let i = 0; i < ctrlPts.length - 1; i++) {
      const p0 = ctrlPts[Math.max(0, i - 1)];
      const p1 = ctrlPts[i];
      const p2 = ctrlPts[i + 1];
      const p3 = ctrlPts[Math.min(ctrlPts.length - 1, i + 2)];
      for (let s = 0; s < stepsPerSeg; s++) {
        const t = s / stepsPerSeg, t2 = t * t, t3 = t2 * t;
        const pt = [0, 0, 0, 0];
        for (let k = 0; k < 4; k++) {
          pt[k] = 0.5 * (
            2 * p1[k] +
            (-p0[k] + p2[k]) * t +
            (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 +
            (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3
          );
        }
        samples.push(pt);
      }
    }
    samples.push(ctrlPts[ctrlPts.length - 1]);

    const rows = [];
    for (let i = 0; i < samples.length; i++) {
      const v = i / Math.max(1, samples.length - 1);
      const cur = samples[i];
      const prev = samples[Math.max(0, i - 1)];
      const next = samples[Math.min(samples.length - 1, i + 1)];
      let tx = next[0] - prev[0], ty = next[1] - prev[1], tz = next[2] - prev[2];
      const tl = Math.hypot(tx, ty, tz) || 1;
      tx /= tl; ty /= tl; tz /= tl;

      // Orthonormal frame around stem tangent
      let refX = 0, refY = 0, refZ = 1;
      if (Math.abs(tz) > 0.9) { refX = 1; refZ = 0; }
      let ux = ty * refZ - tz * refY;
      let uy = tz * refX - tx * refZ;
      let uz = tx * refY - ty * refX;
      const ul = Math.hypot(ux, uy, uz) || 1;
      ux /= ul; uy /= ul; uz /= ul;
      const vx = ty * uz - tz * uy;
      const vy = tz * ux - tx * uz;
      const vz = tx * uy - ty * ux;

      const rad = cur[3];
      const row = [];
      for (let j = 0; j <= radSegs; j++) {
        const a = (j / radSegs) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        const nx = ux * ca + vx * sa;
        const ny = uy * ca + vy * sa;
        const nz = uz * ca + vz * sa;
        const px = cur[0] + nx * rad;
        const py = cur[1] + ny * rad;
        const pz = cur[2] + nz * rad;
        row.push(mb.pushVert(px, py, pz, nx, ny, nz, j / radSegs, v * 0.98, px, py, pz, kind, 0, 0));
      }
      rows.push(row);
    }

    for (let i = 0; i < rows.length - 1; i++) {
      for (let j = 0; j < radSegs; j++) {
        mb.pushQuad(rows[i][j], rows[i][j + 1], rows[i + 1][j], rows[i + 1][j + 1]);
      }
    }

    // Close bottom cut-stem end with a neat botanical pith disc!
    if (capBottom && samples.length > 0) {
      const end = samples[samples.length - 1];
      const lastRow = rows[rows.length - 1];
      const cIdx = mb.pushVert(end[0], end[1], end[2], 0, -1, 0, 0.5, 0.995, end[0], end[1], end[2], kind, 0, 0);
      for (let j = 0; j < radSegs; j++) {
        mb.pushQuad(lastRow[j], lastRow[j + 1], cIdx, cIdx);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 3) Build Each Distinct 3D Flower Species Mesh (with Green Calyx & Receptacle!)
  // ---------------------------------------------------------------------------
  function buildSunflowerMesh(gl, prog) {
    const mb = createMeshBuilder();
    addSeedDisk(mb, 0.115, 0.048, 7, 26);
    // Thick green involucre bract cup on the back of the sunflower (14 outer + 12 inner green phyllaries!)
    addGreenReceptacleAndCalyx(mb, {
      cupRadius: 0.106, cupDepth: 0.078, stemRadius: 0.018, zTop: -0.008,
      numSepals: 14, sepalLen: 0.105, sepalWidth: 0.038, sepalSpread: 0.018,
      budRadius: 0.115, budHeight: 0.18,
    });
    // 3 staggered tiers of golden ray petals for genuine 3D side-view volume!
    for (let i = 0; i < 18; i++) {
      const a = ((i + 0.25) / 18) * Math.PI * 2;
      addPetal(mb, {
        angle: a, length: 0.132, width: 0.052, baseR: 0.092, baseZ: 0.014,
        tiltOpen: 0.068, recurvature: 0.020, cupDepth: 0.014,
        budRadius: 0.098, budHeight: 0.165, segU: 3, segV: 5, kind: 0, stagger: 0.45, tipPointy: 0.85,
      });
    }
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      addPetal(mb, {
        angle: a, length: 0.152, width: 0.058, baseR: 0.095, baseZ: 0.004,
        tiltOpen: 0.045, recurvature: 0.032, cupDepth: 0.012,
        budRadius: 0.108, budHeight: 0.175, segU: 3, segV: 5, kind: 0, stagger: 0.22, tipPointy: 0.88,
      });
    }
    for (let i = 0; i < 22; i++) {
      const a = ((i + 0.5) / 22) * Math.PI * 2;
      addPetal(mb, {
        angle: a, length: 0.168, width: 0.064, baseR: 0.098, baseZ: -0.006,
        tiltOpen: 0.024, recurvature: 0.048, cupDepth: 0.010,
        budRadius: 0.118, budHeight: 0.185, segU: 3, segV: 5, kind: 0, stagger: 0.0, tipPointy: 0.90,
      });
    }
    return { ...mb.upload(gl, prog), stemAttachZ: -0.082, stemRad: 0.017 };
  }

  function buildStargazerLilyMesh(gl, prog) {
    const mb = createMeshBuilder();
    // Tapered green lily perianth base / pedicel neck
    addGreenReceptacleAndCalyx(mb, {
      cupRadius: 0.028, cupDepth: 0.082, stemRadius: 0.013, zTop: -0.006,
      numSepals: 3, sepalLen: 0.055, sepalWidth: 0.022, sepalSpread: 0.035,
      budRadius: 0.042, budHeight: 0.10,
    });
    // 3 inner broad tepals
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.52;
      addPetal(mb, {
        angle: a, length: 0.30, width: 0.145, baseR: 0.012, baseZ: 0.005,
        tiltOpen: 0.155, recurvature: 0.14, cupDepth: 0.028,
        budRadius: 0.068, budHeight: 0.27, segU: 5, segV: 8, kind: 1, stagger: 0.28, tipPointy: 0.78, ruffle: 0.012,
      });
    }
    // 3 outer tepals staggered by 60°
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.52 + Math.PI / 3;
      addPetal(mb, {
        angle: a, length: 0.315, width: 0.132, baseR: 0.010, baseZ: -0.010,
        tiltOpen: 0.125, recurvature: 0.16, cupDepth: 0.024,
        budRadius: 0.078, budHeight: 0.285, segU: 5, segV: 8, kind: 1, stagger: 0.0, tipPointy: 0.85, ruffle: 0.010,
      });
    }
    addLilyStamens(mb, 6, 0.21);
    return { ...mb.upload(gl, prog), stemAttachZ: -0.085, stemRad: 0.013 };
  }

  function buildGerberaMesh(gl, prog) {
    const mb = createMeshBuilder();
    addSeedDisk(mb, 0.056, 0.030, 5, 20);
    // Plump green involucre cup + 12 overlapping green bracts on the back
    addGreenReceptacleAndCalyx(mb, {
      cupRadius: 0.058, cupDepth: 0.065, stemRadius: 0.013, zTop: -0.006,
      numSepals: 12, sepalLen: 0.072, sepalWidth: 0.024, sepalSpread: 0.015,
      budRadius: 0.065, budHeight: 0.13,
    });
    const tiers = [
      { n: 18, len: 0.118, w: 0.028, r0: 0.044, z0: 0.014, tilt: 0.062, rec: 0.016, stag: 0.55 },
      { n: 22, len: 0.152, w: 0.032, r0: 0.048, z0: 0.003, tilt: 0.042, rec: 0.028, stag: 0.28 },
      { n: 24, len: 0.170, w: 0.034, r0: 0.050, z0: -0.007, tilt: 0.022, rec: 0.042, stag: 0.0 },
    ];
    tiers.forEach((tr, ti) => {
      for (let i = 0; i < tr.n; i++) {
        const a = ((i + ti * 0.37) / tr.n) * Math.PI * 2;
        addPetal(mb, {
          angle: a, length: tr.len, width: tr.w, baseR: tr.r0, baseZ: tr.z0,
          tiltOpen: tr.tilt, recurvature: tr.rec, cupDepth: 0.008,
          budRadius: 0.068 + ti * 0.012, budHeight: 0.16 + ti * 0.01,
          segU: 2, segV: 5, kind: 0, stagger: tr.stag, tipPointy: 0.45,
        });
      }
    });
    return { ...mb.upload(gl, prog), stemAttachZ: -0.068, stemRad: 0.013 };
  }

  function buildRoseMesh(gl, prog) {
    const mb = createMeshBuilder();
    // Swollen green rosehip hypanthium + 5 long pointed reflexed green rose sepals!
    addGreenReceptacleAndCalyx(mb, {
      cupRadius: 0.044, cupDepth: 0.072, stemRadius: 0.012, zTop: -0.016,
      numSepals: 5, sepalLen: 0.105, sepalWidth: 0.036, sepalSpread: -0.015,
      budRadius: 0.072, budHeight: 0.145,
    });
    const whorls = [
      { n: 4, len: 0.072, w: 0.068, r0: 0.010, z0: 0.028, tilt: 0.095, rec: 0.012, cup: 0.022, budR: 0.036, budH: 0.115, stag: 0.72 },
      { n: 4, len: 0.095, w: 0.088, r0: 0.016, z0: 0.018, tilt: 0.100, rec: 0.028, cup: 0.026, budR: 0.048, budH: 0.128, stag: 0.54 },
      { n: 5, len: 0.118, w: 0.106, r0: 0.022, z0: 0.006, tilt: 0.092, rec: 0.048, cup: 0.028, budR: 0.062, budH: 0.140, stag: 0.36 },
      { n: 6, len: 0.140, w: 0.120, r0: 0.026, z0: -0.008, tilt: 0.076, rec: 0.068, cup: 0.028, budR: 0.076, budH: 0.148, stag: 0.18 },
      { n: 7, len: 0.156, w: 0.128, r0: 0.030, z0: -0.020, tilt: 0.056, rec: 0.085, cup: 0.026, budR: 0.088, budH: 0.152, stag: 0.0 },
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
    return { ...mb.upload(gl, prog), stemAttachZ: -0.084, stemRad: 0.012 };
  }

  function buildAccentBloomMesh(gl, prog, petalCount, len, width, pointy) {
    const mb = createMeshBuilder();
    addSeedDisk(mb, len * 0.24, len * 0.14, 3, 12);
    addGreenReceptacleAndCalyx(mb, {
      cupRadius: len * 0.28, cupDepth: len * 0.55, stemRadius: 0.008, zTop: -0.004,
      numSepals: 6, sepalLen: len * 0.62, sepalWidth: width * 0.68, sepalSpread: 0.01,
      budRadius: len * 0.42, budHeight: len * 0.95,
    });
    for (let i = 0; i < petalCount; i++) {
      const a = (i / petalCount) * Math.PI * 2;
      addPetal(mb, {
        angle: a, length: len, width, baseR: len * 0.16, baseZ: 0.0,
        tiltOpen: len * 0.32, recurvature: len * 0.14, cupDepth: len * 0.08,
        budRadius: len * 0.42, budHeight: len * 1.05,
        segU: 2, segV: 4, kind: 0, stagger: 0.12 * (i % 2), tipPointy: pointy,
      });
    }
    return { ...mb.upload(gl, prog), stemAttachZ: -len * 0.56, stemRad: 0.008 };
  }

  // Compound 3-Leaflet Botanical Foliage Branch (petiole twig + terminal serrated leaf + 2 angled lateral leaves!)
  function buildCompoundLeafMesh(gl, prog) {
    const mb = createMeshBuilder();
    // Central green petiole twig along +Y / +Z
    addCurvedTube(mb, [
      [0.0, -0.06, -0.04, 0.0065],
      [0.0,  0.00, -0.01, 0.0055],
      [0.0,  0.05,  0.01, 0.0042],
    ], 6, 11, false);

    // Terminal center leaflet (extends along +Y)
    addPetal(mb, {
      angle: Math.PI * 0.5, length: 0.20, width: 0.115, baseR: 0.03, baseZ: 0.005,
      tiltOpen: 0.045, recurvature: 0.055, cupDepth: 0.018,
      budRadius: 0.05, budHeight: 0.15, segU: 4, segV: 7, kind: 5, stagger: 0.0, tipPointy: 0.65,
    });
    // Left & Right lateral leaflets (angled ±54° off the petiole!)
    [-1, 1].forEach((side) => {
      addPetal(mb, {
        angle: Math.PI * 0.5 + side * 0.92, length: 0.145, width: 0.086, baseR: 0.018, baseZ: -0.004,
        tiltOpen: 0.038, recurvature: 0.042, cupDepth: 0.014,
        budRadius: 0.04, budHeight: 0.12, segU: 3, segV: 6, kind: 5, stagger: 0.0, tipPointy: 0.65,
      });
    });
    return { ...mb.upload(gl, prog), stemAttachPos: [0.0, -0.06, -0.04] };
  }

  // Branched Chartreuse / Lime-Gold Filler Sprig (forked green stemlets + mini leaves + plump yellow-green buds!)
  function buildFillerSprigMesh(gl, prog) {
    const mb = createMeshBuilder();
    // Main sprig stalk
    addCurvedTube(mb, [
      [0.0, -0.05, -0.02, 0.0055],
      [0.0,  0.03,  0.00, 0.0045],
      [0.0,  0.11,  0.02, 0.0032],
    ], 5, 11, false);
    // Two side sub-twigs
    [-1, 1].forEach((s) => {
      addCurvedTube(mb, [
        [0.0, 0.02, 0.00, 0.0038],
        [s * 0.035, 0.07, 0.015, 0.0030],
        [s * 0.058, 0.115, 0.025, 0.0024],
      ], 5, 11, false);
      // Small bright-green bract leaflets
      addPetal(mb, {
        angle: Math.PI * 0.5 + s * 0.78, length: 0.078, width: 0.038, baseR: 0.01, baseZ: 0.0,
        tiltOpen: 0.025, recurvature: 0.02, cupDepth: 0.006,
        budRadius: 0.02, budHeight: 0.05, segU: 2, segV: 4, kind: 5, stagger: 0.0, tipPointy: 0.75,
      });
    });

    // Delicate little 3D chartreuse-gold flower buds clustered along the sprig tips
    const budOffsets = [
      [0.00, 0.125, 0.024, 0.0102],
      [-0.015, 0.105, 0.027, 0.0090],
      [0.016, 0.102, 0.025, 0.0090],
      [-0.056, 0.120, 0.025, 0.0096],
      [-0.042, 0.096, 0.029, 0.0085],
      [0.056, 0.120, 0.025, 0.0096],
      [0.042, 0.098, 0.029, 0.0085],
      [0.00, 0.082, 0.030, 0.0085],
    ];
    budOffsets.forEach(([bx, by, bz, br]) => {
      const segU = 6, segV = 4;
      const rows = [];
      for (let j = 0; j <= segV; j++) {
        const v = j / segV;
        const phi = v * Math.PI;
        const r = Math.sin(phi) * br;
        const y = by + (v - 0.35) * br * 2.3;
        const row = [];
        for (let i = 0; i <= segU; i++) {
          const a = (i / segU) * Math.PI * 2;
          const ca = Math.cos(a), sa = Math.sin(a);
          const nx = ca * Math.sin(phi), ny = -Math.cos(phi), nz = sa * Math.sin(phi);
          const px = bx + ca * r, pz = bz + sa * r;
          row.push(mb.pushVert(px, y, pz, nx, ny, nz, i / segU, v, px, y, pz, 12, 0, 0));
        }
        rows.push(row);
      }
      for (let j = 0; j < segV; j++) {
        for (let i = 0; i < segU; i++) {
          mb.pushQuad(rows[j][i], rows[j][i + 1], rows[j + 1][i], rows[j + 1][i + 1]);
        }
      }
    });

    return mb.upload(gl, prog);
  }

  // ---------------------------------------------------------------------------
  // 4) Build Seamless Asymmetric Florist-Folded Burlap Cone Wrap (Zero Intersecting Planes!)
  // ---------------------------------------------------------------------------
  function buildBurlapWrapMesh(gl, prog) {
    const mb = createMeshBuilder();

    // Helper to add a continuous wrapped burlap cone layer
    // angStart..angEnd allows building both the 360° main wrap AND a realistic overlapping inner fold sheet!
    function addWrapLayer(angStart, angSpan, stepsA, stepsV, radOffset, peakShiftAngle, uvOffset) {
      const rows = [];
      for (let j = 0; j <= stepsV; j++) {
        const v = j / stepsV; // 0 = bottom skirt (-0.82), 0.42 = gathered waist (-0.35), 1.0 = asymmetric top rim
        const row = [];
        for (let i = 0; i <= stepsA; i++) {
          const fracA = i / stepsA;
          const ang = angStart + fracA * angSpan;
          const ca = Math.cos(ang), sa = Math.sin(ang);

          // Asymmetric florist rim profile around `ang`:
          // Front (+Z, ang = +PI/2, sa = +1): low cradle (yRim ≈ -0.01)
          // Back (-Z, ang = -PI/2, sa = -1): tall graceful hooded florist peak (yRim ≈ +0.60)
          const backAlign = clamp(0.5 - 0.5 * Math.sin(ang + peakShiftAngle), 0.0, 1.0);
          // Smooth pointed florist diamond peak at the back without any sharp intersecting edges!
          const peakBell = Math.pow(backAlign, 1.85) + 0.28 * Math.pow(backAlign, 5.0);
          const yTopAtAng = -0.02 + peakBell * 0.49;

          let py, rad;
          if (v <= 0.42) {
            // Lower skirt below the ribbon waist (-0.82 up to -0.35)
            const t = v / 0.42;
            const skirtCut = (1.0 - t) * 0.055 * Math.sin(ang * 2.0 + 0.5 + peakShiftAngle);
            py = -0.82 + t * 0.47 + skirtCut;
            // Tightly gathered at waist (rad = 0.086) around the thick 46-stem bundle -> ZERO hollow hole!
            rad = (0.195 * (1.0 - t) + 0.086 * t) + 0.015 * Math.sin(t * Math.PI);
          } else {
            // Upper cone above the ribbon waist (-0.35 up to yTopAtAng)
            const t = (v - 0.42) / 0.58;
            py = -0.35 + t * (yTopAtAng + 0.35);
            // Flares smoothly outward; back hood curves gently inward near top peak to frame the sunflower!
            const hoodCurve = Math.pow(t, 1.08) * (0.29 + 0.07 * backAlign) - Math.pow(t, 3.2) * 0.045 * Math.pow(backAlign, 2.0);
            rad = 0.086 + hoodCurve;
          }

          const pleat = Math.sin(ang * 5.0 + v * 2.5 + peakShiftAngle) * 0.011 * (0.25 + 0.75 * Math.abs(v - 0.42));
          // Taper open wrap edges slightly inward on the inner overlap sheet so it tucks cleanly inside!
          const edgeTuck = angSpan < Math.PI * 1.99 ? -0.012 * Math.pow(Math.abs(fracA * 2 - 1), 2.0) : 0.0;
          const rFinal = rad + radOffset + pleat + edgeTuck;

          const px = ca * rFinal;
          const pz = sa * rFinal;

          const nx = ca;
          const ny = v > 0.42 ? -0.34 : 0.20;
          const nz = sa;
          const nl = Math.hypot(nx, ny, nz) || 1;

          // Uniform arc-length-matched UVs so the burlap weave never stretches into Moire bands!
          const uTex = (ang / (Math.PI * 2)) * 2.2 + uvOffset;
          const vTex = (py + 0.85) * 1.45 + uvOffset * 0.5;
          row.push(mb.pushVert(px, py, pz, nx / nl, ny / nl, nz / nl, uTex, vTex, px, py, pz, 6, 0, 0));
        }
        rows.push(row);
      }

      for (let j = 0; j < stepsV; j++) {
        for (let i = 0; i < stepsA; i++) {
          mb.pushQuad(rows[j][i], rows[j][i + 1], rows[j + 1][i], rows[j + 1][i + 1]);
        }
      }
    }

    // Layer 1: Full 360° outer folded burlap cone with tall graceful back peak
    addWrapLayer(0, Math.PI * 2, 56, 26, 0.0, 0.05, 0.0);
    // Layer 2: Overlapping inner florist burlap sheet folded slightly off-axis (-24°) for authentic double-layered burlap richness!
    addWrapLayer(-Math.PI * 1.18, Math.PI * 1.36, 38, 22, -0.013, -0.36, 0.37);

    return mb.upload(gl, prog);
  }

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

      let nx = p[3] !== undefined ? p[3] : 0;
      let ny = p[4] !== undefined ? p[4] : 0.2;
      let nz = p[5] !== undefined ? p[5] : 1.0;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;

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
    const zOff = isGingham ? 0.015 : 0.004;
    const yKnot = -0.35;
    const zKnot = 0.096 + zOff;

    // 1) Snug waist band around the gathered burlap waist (rad ≈ 0.094)
    const bandPts = [];
    for (let i = 0; i <= 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const r = 0.094 + (isGingham ? 0.007 : 0.003);
      bandPts.push([Math.cos(a) * r, yKnot + (isGingham ? 0.006 : -0.008), Math.sin(a) * r, Math.cos(a), 0, Math.sin(a), 1.0]);
    }
    addRibbonStrip(mb, bandPts, isGingham ? 0.036 : 0.044, kind);

    // 2) Left & Right puffy bow loops
    [-1, 1].forEach((side) => {
      const loopPts = [];
      const steps = 20;
      const spreadX = isGingham ? 0.165 : 0.138;
      const spreadY = isGingham ? 0.075 : 0.095;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const phi = t * Math.PI * 2;
        const lx = side * (0.012 + Math.sin(phi * 0.5) * spreadX);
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
      const lenY = isGingham ? 0.46 : 0.41;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const tx = side * (0.018 + Math.pow(t, 0.9) * (isGingham ? 0.165 : 0.215) + Math.sin(t * 4.0) * 0.016);
        const ty = yKnot - t * lenY;
        const tz = zKnot + 0.016 + Math.sin(t * Math.PI) * 0.075 + t * 0.035;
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

  // Build ALL 3D Curved Botanical Stems + Inner Throat Foliage Cushion in ONE fast static mesh!
  function buildStemBundleMesh(gl, prog, allFlowers, foliageItems) {
    const mb = createMeshBuilder();

    // A) Every Hero & Companion Flower gets a continuous curved 3D cylindrical green stem
    //    attaching flush into its green receptacle cup, gathering tightly through the ribbon waist (-0.35),
    //    and extending down inside the lower burlap skirt (-0.77..-0.84) with cut stem pith ends!
    allFlowers.forEach((item, idx) => {
      const fwd = getForwardFromModel(item.model);
      const attachOff = (item.mesh.stemAttachZ || -0.065) * item.scale;
      const sRad = (item.mesh.stemRad || 0.011) * Math.max(0.78, item.scale * 0.92);

      // Start slightly inside the receptacle cup so there is never a gap
      const p0 = [
        item.pos[0] + fwd[0] * (attachOff + 0.012),
        item.pos[1] + fwd[1] * (attachOff + 0.012),
        item.pos[2] + fwd[2] * (attachOff + 0.012),
        sRad,
      ];
      // Exit smoothly along the flower's backward receptacle axis
      const p1 = [
        p0[0] - fwd[0] * 0.11 + item.pos[0] * 0.04,
        p0[1] - fwd[1] * 0.11 - 0.06,
        p0[2] - fwd[2] * 0.11 + item.pos[2] * 0.04,
        sRad * 0.94,
      ];
      // Gather snugly through the tied ribbon waist (y = -0.35, radius <= 0.062)
      const wAng = idx * 2.39996; // golden angle packing inside the tied waist!
      const wRad = Math.min(0.060, 0.012 + Math.sqrt(idx / Math.max(1, allFlowers.length)) * 0.052);
      const wx = Math.cos(wAng) * wRad;
      const wz = Math.sin(wAng) * wRad;
      const p2 = [wx, -0.35, wz, sRad * 0.90];

      // Natural spiral flare of cut green stems peeking authentically at the bottom of the burlap skirt!
      const bAng = wAng + 0.32;
      const bRad = wRad * 1.65 + 0.012;
      const endY = -0.80 - ((idx * 7) % 6) * 0.016;
      const p3 = [Math.cos(bAng) * bRad, endY, Math.sin(bAng) * bRad, sRad * 0.88];

      addCurvedTube(mb, [p0, p1, p2, p3], 7, 11, true);
    });

    // B) Connect every compound foliage branch down into the gathered stem waist too!
    foliageItems.forEach((lf, idx) => {
      const m = lf.model;
      // Local petiole base is [0, -0.06, -0.04]
      const bx = m[4] * -0.06 + m[8] * -0.04 + m[12];
      const by = m[5] * -0.06 + m[9] * -0.04 + m[13];
      const bz = m[6] * -0.06 + m[10] * -0.04 + m[14];

      const wAng = (idx + 24) * 2.39996;
      const wRad = 0.035 + (idx % 4) * 0.008;
      const wx = Math.cos(wAng) * wRad;
      const wz = Math.sin(wAng) * wRad;

      addCurvedTube(mb, [
        [bx, by, bz, 0.0065],
        [bx * 0.55, (by - 0.35) * 0.5, bz * 0.55, 0.0062],
        [wx, -0.35, wz, 0.0060],
        [wx * 1.7, -0.75 - (idx % 4) * 0.015, wz * 1.7, 0.0058],
      ], 6, 11, true);
    });

    // C) Deep Interior Botanical Stem/Moss Cushion Disc inside the lower throat (y = -0.20)
    //    Guarantees 100% solid dark-green botanical interior even from directly overhead (+90° pitch)!
    const segR = 4, segA = 18;
    const cRows = [];
    for (let j = 0; j <= segR; j++) {
      const rf = j / segR;
      const r = rf * 0.145;
      const y = -0.20 + Math.cos(rf * Math.PI * 0.5) * 0.045;
      const row = [];
      for (let i = 0; i <= segA; i++) {
        const a = (i / segA) * Math.PI * 2;
        const px = Math.cos(a) * r, pz = Math.sin(a) * r;
        row.push(mb.pushVert(px, y, pz, Math.cos(a) * 0.25, 0.96, Math.sin(a) * 0.25, i / segA, rf * 0.5, px, y, pz, 11, 0, 0));
      }
      cRows.push(row);
    }
    for (let j = 0; j < segR; j++) {
      for (let i = 0; i < segA; i++) {
        mb.pushQuad(cRows[j][i], cRows[j][i + 1], cRows[j + 1][i], cRows[j + 1][i + 1]);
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

    const meshes = {
      sunflower: buildSunflowerMesh(gl, prog),
      lily: buildStargazerLilyMesh(gl, prog),
      gerbera: buildGerberaMesh(gl, prog),
      rose: buildRoseMesh(gl, prog),
      cosmos: buildAccentBloomMesh(gl, prog, 5, 0.072, 0.044, 0.25),
      miniDaisy: buildAccentBloomMesh(gl, prog, 10, 0.064, 0.022, 0.45),
      yellowMum: buildAccentBloomMesh(gl, prog, 14, 0.076, 0.024, 0.65),
      compoundLeaf: buildCompoundLeafMesh(gl, prog),
      fillerSprig: buildFillerSprigMesh(gl, prog),
      burlap: buildBurlapWrapMesh(gl, prog),
      ginghamRibbon: buildRibbonBowMesh(gl, prog, 7),
      satinRibbon: buildRibbonBowMesh(gl, prog, 8),
      card: buildGreetingCardMesh(gl, prog),
    };

    // 6 Clickable Hero Flowers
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
        pos: [-0.29, 0.28, 0.11],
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
        pos: [0.32, 0.12, 0.15],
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
        pos: [-0.13, 0.09, 0.305],
        rot: [degToRad(6), degToRad(-14), degToRad(8)],
        scale: 0.96,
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
        pos: [0.09, 0.08, 0.275],
        rot: [degToRad(10), degToRad(10), degToRad(-6)],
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
        pos: [0.21, 0.32, -0.01],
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

    // Colorful Companion & Filler Blossoms (17 blooms filling front, sides, and crown!)
    const fillerSpecs = [
      { mesh: meshes.gerbera, pos: [0.13, 0.21, 0.14], rot: [-6, 14, 5], scale: 0.84, colors: [[0.24, 0.03, 0.06], [0.78, 0.06, 0.15], [0.94, 0.16, 0.25]] },
      { mesh: meshes.rose, pos: [-0.07, 0.16, 0.19], rot: [4, -12, 10], scale: 0.68, colors: [[0.62, 0.26, 0.38], [0.88, 0.54, 0.66], [0.98, 0.78, 0.84]] },
      { mesh: meshes.rose, pos: [-0.18, 0.34, -0.04], rot: [-18, -28, 12], scale: 0.76, colors: [[0.72, 0.38, 0.44], [0.94, 0.68, 0.74], [1.00, 0.86, 0.90]] },
      { mesh: meshes.yellowMum, pos: [-0.14, 0.23, 0.15], rot: [-8, -18, 0], scale: 1.08, colors: [[0.78, 0.58, 0.08], [0.96, 0.86, 0.22], [1.00, 0.96, 0.56]] },
      { mesh: meshes.yellowMum, pos: [0.32, 0.23, 0.05], rot: [-10, 42, -10], scale: 1.05, colors: [[0.78, 0.58, 0.08], [0.96, 0.86, 0.22], [1.00, 0.96, 0.56]] },
      { mesh: meshes.miniDaisy, pos: [-0.25, 0.16, 0.21], rot: [4, -36, 12], scale: 1.02, colors: [[0.62, 0.20, 0.04], [0.96, 0.44, 0.10], [1.00, 0.66, 0.24]] },
      { mesh: meshes.miniDaisy, pos: [-0.34, 0.11, 0.13], rot: [8, -50, 20], scale: 0.95, colors: [[0.62, 0.20, 0.04], [0.96, 0.44, 0.10], [1.00, 0.66, 0.24]] },
      { mesh: meshes.miniDaisy, pos: [0.21, 0.03, 0.25], rot: [16, 28, -14], scale: 0.95, colors: [[0.62, 0.20, 0.04], [0.96, 0.44, 0.10], [1.00, 0.66, 0.24]] },
      { mesh: meshes.miniDaisy, pos: [0.33, 0.29, -0.02], rot: [-16, 48, -18], scale: 0.90, colors: [[0.62, 0.20, 0.04], [0.96, 0.44, 0.10], [1.00, 0.66, 0.24]] },
      { mesh: meshes.cosmos, pos: [0.07, 0.24, 0.22], rot: [0, 8, 12], scale: 0.92, colors: [[0.82, 0.30, 0.50], [0.98, 0.62, 0.76], [1.00, 0.82, 0.89]] },
      { mesh: meshes.cosmos, pos: [0.18, 0.16, 0.23], rot: [8, 22, -8], scale: 0.88, colors: [[0.78, 0.12, 0.38], [0.95, 0.26, 0.52], [1.00, 0.58, 0.74]] },
      { mesh: meshes.cosmos, pos: [0.00, 0.01, 0.29], rot: [18, 4, 15], scale: 0.90, colors: [[0.82, 0.30, 0.50], [0.98, 0.62, 0.76], [1.00, 0.82, 0.89]] },
      { mesh: meshes.cosmos, pos: [0.06, 0.47, -0.06], rot: [-26, 8, 0], scale: 0.86, colors: [[0.82, 0.30, 0.50], [0.98, 0.62, 0.76], [1.00, 0.82, 0.89]] },
      { mesh: meshes.cosmos, pos: [0.31, 0.37, -0.06], rot: [-24, 38, -12], scale: 0.86, colors: [[0.82, 0.30, 0.50], [0.98, 0.62, 0.76], [1.00, 0.82, 0.89]] },
      { mesh: meshes.cosmos, pos: [-0.25, 0.05, 0.21], rot: [14, -34, 14], scale: 0.88, colors: [[0.78, 0.22, 0.45], [0.94, 0.48, 0.68], [1.00, 0.72, 0.82]] },
      // Inner top-back blossoms nestled comfortably in front of the hooded burlap peak
      { mesh: meshes.rose, pos: [-0.11, 0.24, -0.11], rot: [-38, -150, 0], scale: 0.78, colors: [[0.62, 0.26, 0.38], [0.92, 0.58, 0.68], [1.00, 0.80, 0.86]] },
      { mesh: meshes.gerbera, pos: [0.12, 0.22, -0.12], rot: [-36, 150, 0], scale: 0.78, colors: [[0.20, 0.12, 0.06], [0.98, 0.78, 0.16], [1.00, 0.90, 0.36]] },
    ].map((f, idx) => ({
      ...f,
      seed: 10.0 + idx * 1.37,
      model: buildModelMatrix(f.pos, [degToRad(f.rot[0]), degToRad(f.rot[1]), degToRad(f.rot[2])], f.scale),
    }));

    // Lush Multi-Layered Compound Foliage Branches (24 compound 3-leaflet clusters = 72 sculpted 3D leaves!)
    // Placed both around the collar rim AND nestled deep inside the bouquet dome between flowers!
    const DARK_LEAF  = [[0.07, 0.19, 0.07], [0.16, 0.36, 0.13], [0.34, 0.54, 0.22]];
    const FRESH_LEAF = [[0.10, 0.24, 0.09], [0.22, 0.44, 0.16], [0.46, 0.66, 0.26]];
    const SAGE_LEAF  = [[0.11, 0.24, 0.14], [0.24, 0.43, 0.25], [0.45, 0.62, 0.40]];

    const foliagePlacements = [
      // Front & Lower Collar Leaves peeking gracefully under Gerbera, Red Rose, and Orange Daisies (just like the photo!)
      { pos: [-0.24, -0.01, 0.23], rot: [62, -32, 16],  scale: 0.92, colors: FRESH_LEAF },
      { pos: [-0.05, -0.02, 0.27], rot: [68,  -4, -8],  scale: 0.86, colors: DARK_LEAF },
      { pos: [ 0.17, -0.01, 0.24], rot: [64,  26, -14], scale: 0.88, colors: FRESH_LEAF },
      { pos: [-0.32,  0.08, 0.16], rot: [56, -58, 22],  scale: 0.95, colors: DARK_LEAF },
      { pos: [ 0.31,  0.06, 0.16], rot: [56,  58, -20], scale: 0.92, colors: DARK_LEAF },
      // Left & Right Wings framing the two Stargazer Lilies
      { pos: [-0.34,  0.22, 0.04], rot: [42, -78, 18],  scale: 0.98, colors: FRESH_LEAF },
      { pos: [-0.27,  0.34,-0.04], rot: [26, -54, 12],  scale: 0.92, colors: SAGE_LEAF },
      { pos: [ 0.34,  0.20, 0.03], rot: [42,  76, -18], scale: 0.95, colors: FRESH_LEAF },
      { pos: [ 0.29,  0.34,-0.05], rot: [26,  48, -14], scale: 0.90, colors: SAGE_LEAF },
      // Upper Crown Leaves flanking the Sunflower & Greeting Card
      { pos: [-0.14,  0.42,-0.08], rot: [12, -22, 10],  scale: 0.90, colors: FRESH_LEAF },
      { pos: [ 0.13,  0.43,-0.08], rot: [12,  18, -10], scale: 0.88, colors: SAGE_LEAF },
      // Mid-Bouquet Interior Leaves tucked directly between the Hero Flowers!
      { pos: [-0.14,  0.17, 0.18], rot: [28, -22, 15],  scale: 0.86, colors: DARK_LEAF },
      { pos: [ 0.02,  0.16, 0.20], rot: [26,   5, -10], scale: 0.88, colors: FRESH_LEAF },
      { pos: [ 0.19,  0.17, 0.17], rot: [30,  28, -14], scale: 0.85, colors: DARK_LEAF },
      { pos: [-0.11,  0.28, 0.08], rot: [14, -18, 22],  scale: 0.84, colors: SAGE_LEAF },
      { pos: [ 0.12,  0.28, 0.08], rot: [14,  20, -18], scale: 0.84, colors: FRESH_LEAF },
      // Deep Inner Throat Foliage Ring (completely fills the space between the flower stems and the burlap cone walls!)
      { pos: [-0.18,  0.04, 0.04], rot: [44, -85, 0],   scale: 0.96, colors: DARK_LEAF },
      { pos: [ 0.18,  0.04, 0.04], rot: [44,  85, 0],   scale: 0.96, colors: DARK_LEAF },
      { pos: [-0.15,  0.10,-0.10], rot: [38,-132, 0],   scale: 0.94, colors: DARK_LEAF },
      { pos: [ 0.15,  0.10,-0.10], rot: [38, 132, 0],   scale: 0.94, colors: DARK_LEAF },
      { pos: [ 0.00,  0.12,-0.14], rot: [35, 180, 0],   scale: 0.96, colors: FRESH_LEAF },
      { pos: [ 0.00,  0.02, 0.11], rot: [48,   0, 0],   scale: 0.94, colors: DARK_LEAF },
      { pos: [-0.09,  0.06,-0.02], rot: [22, -60, 0],   scale: 0.92, colors: FRESH_LEAF },
      { pos: [ 0.09,  0.06,-0.02], rot: [22,  60, 0],   scale: 0.92, colors: FRESH_LEAF },
    ].map((lf, i) => ({
      ...lf,
      seed: 30 + i * 0.91,
      model: buildModelMatrix(lf.pos, [degToRad(lf.rot[0]), degToRad(lf.rot[1]), degToRad(lf.rot[2])], lf.scale),
    }));

    // 12 Branched Chartreuse / Lime-Gold Filler Sprigs peeking out cheerfully across the bouquet (matching the photo!)
    const sprigSpecs = [
      { pos: [-0.39, 0.27, 0.08], rot: [22, -62, 28],  scale: 1.05 }, // far-left beside pink lily
      { pos: [-0.21, 0.21, 0.21], rot: [24, -26, 12],  scale: 0.95 }, // between left lily & yellow mum
      { pos: [ 0.03, 0.17, 0.25], rot: [26,   4, -6],  scale: 1.02 }, // prominent center cluster beside red gerbera!
      { pos: [ 0.14, 0.12, 0.26], rot: [32,  18, -12], scale: 0.92 }, // between red gerbera & red rose
      { pos: [-0.04,-0.01, 0.30], rot: [48,  -6, 10],  scale: 0.90 }, // lower-front between white gerbera & red rose
      { pos: [ 0.22,-0.01, 0.26], rot: [46,  32, -16], scale: 0.92 }, // lower-right beside orange daisy
      { pos: [-0.33, 0.05, 0.18], rot: [46, -48, 22],  scale: 0.92 }, // lower-left beside orange daisy
      { pos: [ 0.37, 0.33,-0.02], rot: [16,  52, -24], scale: 1.04 }, // upper-right sprig beside orange daisies
      { pos: [ 0.08, 0.46,-0.04], rot: [ 6,  10, -8],  scale: 0.94 }, // top crown above sunflower
      { pos: [-0.15, 0.43,-0.05], rot: [ 8, -22, 14],  scale: 0.92 }, // top-left crown
      { pos: [-0.20, 0.18,-0.12], rot: [34,-138, 0],   scale: 0.95 }, // back-left shoulder
      { pos: [ 0.20, 0.18,-0.12], rot: [34, 138, 0],   scale: 0.95 }, // back-right shoulder
    ].map((sp, i) => ({
      ...sp,
      seed: 60 + i * 1.13,
      model: buildModelMatrix(sp.pos, [degToRad(sp.rot[0]), degToRad(sp.rot[1]), degToRad(sp.rot[2])], sp.scale),
    }));

    // Build unified 3D Stem Bundle connecting ALL 23 flowers + ALL 24 foliage branches through the waist!
    const allFlowersForStems = [...heroFlowers, ...fillerSpecs];
    const stemBundleMesh = buildStemBundleMesh(gl, prog, allFlowersForStems, foliagePlacements);

    const identityModel = buildModelMatrix([0, 0, 0], [0, 0, 0], 1);
    const cardModel = buildModelMatrix([0.20, 0.33, -0.11], [degToRad(-10), degToRad(-18), degToRad(-10)], 1.0);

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
        gl.disable(gl.CULL_FACE);

        gl.useProgram(prog);
        gl.uniformMatrix4fv(U.viewProj, false, vp);
        gl.uniform3f(U.camPos, camPos[0], camPos[1], camPos[2]);
        gl.uniform1f(U.time, time);
        gl.uniform2f(U.breeze, breezeX, breezeY);
        gl.uniform1f(U.holoMix, holoMix);
        gl.uniform1f(U.warmPulse, warmPulse);
        gl.uniform1f(U.scanWave, scanWave);

        // 1) Seamless Double-Wrapped Florist Burlap Cone
        drawMesh(meshes.burlap, identityModel, 1.0, 0.0, 0.0, [
          [0.44, 0.37, 0.28], [0.64, 0.56, 0.44], [0.78, 0.70, 0.56],
        ]);

        // 2) Solid 3D Gathered Stem Bundle + Inner Throat Botanical Cushion
        drawMesh(stemBundleMesh, identityModel, 1.0, 0.0, 0.0, DARK_LEAF);

        // 3) Tucked Cream Greeting Card
        drawMesh(meshes.card, cardModel, 1.0, 0.0, 0.0, [
          [0.82, 0.79, 0.74], [0.90, 0.87, 0.83], [0.96, 0.94, 0.90],
        ]);

        // 4) Gingham Checkered Ribbon & Champagne Satin Ribbon Bow + Tails
        drawMesh(meshes.ginghamRibbon, identityModel, 1.0, 0.0, 0.0, [
          [0.34, 0.23, 0.16], [0.62, 0.49, 0.39], [0.92, 0.86, 0.78],
        ]);
        drawMesh(meshes.satinRibbon, identityModel, 1.0, 0.0, 0.0, [
          [0.64, 0.56, 0.44], [0.78, 0.70, 0.57], [0.90, 0.83, 0.70],
        ]);

        // 5) 24 Compound 3-Leaflet Botanical Foliage Clusters (72 3D serrated veined leaves!)
        for (const lf of foliagePlacements) {
          drawMesh(meshes.compoundLeaf, lf.model, 1.0, lf.seed, 0.0, lf.colors);
        }

        // 6) 12 Branched Chartreuse / Lime-Gold Filler Sprigs
        for (const sp of sprigSpecs) {
          drawMesh(meshes.fillerSprig, sp.model, 1.0, sp.seed, 0.0, FRESH_LEAF);
        }

        // 7) 6 Clickable Hero Flowers (each with 3D green calyx cup + staggered blooming petals!)
        for (const hf of heroFlowers) {
          drawMesh(hf.mesh, hf.model, hf.bloom, hf.seed, hf.hoverPulse, hf.colors);
        }

        // 8) 17 Companion & Filler Blooms
        for (const fl of fillerSpecs) {
          drawMesh(fl.mesh, fl.model, globalBloom, fl.seed, 0.0, fl.colors);
        }

        gl.enable(gl.BLEND);
      },
    };
  };
})();

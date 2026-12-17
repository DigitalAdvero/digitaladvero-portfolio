/* =========================================================================
   DigitalAdvero — 3D toranj od ekrana (WebGL2) s filmskom obradom slike
   Vertikalno okno od ekrana:
   - na vrhu (oko otvora) dva prstena s nazivima usluga,
   - kroz okno šest LED "spratova" s koracima rada (01–06),
   - na dnu soba: zid s projektima, LED traka i DA znak na podu.
   Čestice "vjetra" i post-obrada: sjaj (bloom), zrake svjetla, anamorfni
   odsjaj, zamućenje pokreta, razdvajanje boja, vinjeta i filmsko zrno.
   Kameru i jačinu efekata pokreće main.js na osnovu skrolanja.
   ========================================================================= */
(function () {
  'use strict';

  var TAU = Math.PI * 2;

  /* ---------------- mat4 (column-major) ---------------- */
  var M = {
    ident: function () { var m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; },
    persp: function (fovy, aspect, near, far) {
      var f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far), m = new Float32Array(16);
      m[0] = f / aspect; m[5] = f; m[10] = (far + near) * nf; m[11] = -1; m[14] = 2 * far * near * nf; return m;
    },
    mul: function (a, b) {
      var o = new Float32Array(16), i, j, k, s;
      for (i = 0; i < 4; i++) for (j = 0; j < 4; j++) { s = 0; for (k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; }
      return o;
    },
    trans: function (x, y, z) { var m = M.ident(); m[12] = x; m[13] = y; m[14] = z; return m; },
    rx: function (a) { var c = Math.cos(a), s = Math.sin(a), m = M.ident(); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; },
    ry: function (a) { var c = Math.cos(a), s = Math.sin(a), m = M.ident(); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m; },
    rz: function (a) { var c = Math.cos(a), s = Math.sin(a), m = M.ident(); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m; }
  };
  function rng(seed) { var s = seed >>> 0 || 1; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function hexToRgb(h) {
    h = (h || '#ff5a1f').replace('#', ''); if (h.length === 3) h = h.replace(/(.)/g, '$1$1');
    var n = parseInt(h, 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
  }

  /* ---------------- boje, fontovi i DA znak ---------------- */
  var ORANGE = '#ff5a1f', ORANGE_RGB = hexToRgb(ORANGE);
  var BIG = '"Archivo Expanded", "Arial Black", sans-serif';
  var TEXT = '"Inter Tight", system-ui, sans-serif';
  var MARK_D = 'M2 1H81C112 1 130 20 136 42.5L103 98C92.5 117.5 82 130 62 130H2V67H32V101H80C99.5 101 111.5 82 111.5 61.5C111.5 42 100 30.5 82 30.5H2Z';
  var MARK_A = 'M100 130L161 33L217.5 130H185L159 85L130 130Z';
  var MARK_BOX = [2, 1, 215.5, 129];
  var pathD = null, pathA = null;
  function paths() { if (!pathD) { pathD = new Path2D(MARK_D); pathA = new Path2D(MARK_A); } }
  // cijeli znak (D + A) širine w, gornji lijevi ugao u (x, y)
  function drawMark(ctx, x, y, w, colD, colA) {
    paths();
    var s = w / MARK_BOX[2];
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.translate(-MARK_BOX[0], -MARK_BOX[1]);
    if (colD) { ctx.fillStyle = colD; ctx.fill(pathD); }
    if (colA) { ctx.fillStyle = colA; ctx.fill(pathA); }
    ctx.restore();
  }
  // samo "A" iz znaka (razdjelnik u LED tekstu); vraća širinu
  function drawA(ctx, x, baseline, cap, col) {
    paths();
    var s = cap / 97;
    if (col) { ctx.save(); ctx.translate(x, baseline - cap); ctx.scale(s, s); ctx.translate(-100, -33); ctx.fillStyle = col; ctx.fill(pathA); ctx.restore(); }
    return 117.5 * s;
  }
  // veličina fonta (px) za zadanu visinu velikih slova
  var capCache = {};
  function capFont(ctx, family, weight, cap) {
    var key = family + weight;
    if (!capCache[key]) {
      ctx.font = weight + ' 200px ' + family;
      var a = ctx.measureText('H').actualBoundingBoxAscent;
      capCache[key] = a && isFinite(a) ? a / 200 : 0.72;
    }
    return cap / capCache[key];
  }

  /* ---------------- geometrija okna ---------------- */
  var CYL = { R: 6, cols: 12, rows: 48, rowH: 2.0, gapA: 0.05, gapY: 0.075, seg: 6 };
  CYL.H = CYL.rows * CYL.rowH;
  CYL.step = TAU / CYL.cols;
  CYL.baseRow = 0;                                   // LED traka u sobi
  CYL.floorRows = [7, 14, 21, 28, 35, 42];           // spratovi 01–06 (koraci rada)
  CYL.floorY = CYL.floorRows.map(function (r) { return (r + 0.5) * CYL.rowH; });
  CYL.roomYaw = 0.35;                                // zid prema kojem kamera gleda nakon doskoka
  CYL.dial = [[6.1, 7.55], [7.55, 9.0]];             // prsteni s uslugama oko otvora
  CYL.dialOuter = 9.0;
  function ledRow(r) { return r === CYL.baseRow || CYL.floorRows.indexOf(r) >= 0; }

  /* ---------------- shaderi: scena ---------------- */
  var PANEL_VS = [
    '#version 300 es',
    'in vec3 aParam; in vec2 aUV; in vec4 aCell; in vec2 aExtra;',
    'uniform mat4 uProj; uniform mat4 uView; uniform float uR;',
    'out vec2 vUV; out vec4 vCell; out float vRand; out float vDepth; out vec3 vWorld; flat out float vIndex;',
    'void main(){',
    '  vec3 p = vec3(uR * sin(aParam.x), aParam.y, -uR * cos(aParam.x));',
    '  vec4 vp = uView * vec4(p, 1.0);',
    '  vDepth = -vp.z; vUV = aUV; vCell = aCell; vRand = aExtra.x; vIndex = aExtra.y; vWorld = p;',
    '  gl_Position = uProj * vp;',
    '}'
  ].join('\n');

  // Ekrani kao TV: sken-linije, treperenje, pokretna traka, prigušeni/ugašeni ekrani,
  // tamnjenje pod oštrim uglom i u dubini, toplo svjetlo LED spratova i poda.
  var PANEL_FS = [
    '#version 300 es',
    'precision highp float;',
    'in vec2 vUV; in vec4 vCell; in float vRand; in float vDepth; in vec3 vWorld; flat in float vIndex;',
    'uniform sampler2D uAtlas; uniform vec2 uPanel; uniform float uRadius; uniform float uBright; uniform float uTime; uniform float uSat;',
    'uniform float uSrcIndex; uniform vec4 uSrcCell; uniform float uSrcHide; uniform vec3 uOrange; uniform vec3 uCam; uniform float uScan;',
    'out vec4 outColor;',
    'float sdRR(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }',
    'float hash(float n){ return fract(sin(n) * 43758.5453); }',
    'void main(){',
    '  vec2 p = (vUV - 0.5) * uPanel;',
    '  float d = sdRR(p, uPanel * 0.5, uRadius);',
    '  float aa = max(fwidth(d), 1e-4) * 1.2;',
    '  float inside = 1.0 - smoothstep(-aa, aa, d);',
    '  if (inside < 0.002) discard;',
    '  bool src = abs(vIndex - uSrcIndex) < 0.5;',
    '  vec4 cell = src ? uSrcCell : vCell;',
    '  vec2 uv = vUV;',
    '  float jit = step(0.985, hash(floor(uTime * 12.0) + vIndex * 7.13)) * 0.012;',
    '  uv.x += jit * sin(uv.y * 80.0);',
    '  vec3 col = texture(uAtlas, cell.xy + clamp(uv, 0.004, 0.996) * cell.zw).rgb;',
    '  if (!src && cell.y < 0.37) { float l = dot(col, vec3(0.299, 0.587, 0.114)); col = mix(vec3(l) * vec3(1.05, 0.97, 0.9), col, uSat); }',
    '  col = pow(col, vec3(1.18)) * 1.32;',
    '  float cls = vRand < 0.07 ? 0.12 : (vRand < 0.2 ? 0.45 : mix(0.7, 1.08, (vRand - 0.2) / 0.8));',
    '  if (src) cls = 1.0;',
    '  col *= cls * uBright;',
    '  col *= 0.9 + 0.1 * sin(vUV.y * uScan * 6.2831 + uTime * 3.0);',
    '  col *= 0.93 + 0.07 * sin(uTime * (11.0 + vRand * 9.0) + vRand * 40.0) * sin(uTime * 6.7 + vRand * 17.0);',
    '  float rb = smoothstep(0.06, 0.0, abs(fract(vUV.y * 0.6 - uTime * (0.12 + vRand * 0.1) + vRand * 5.0) - 0.5));',
    '  col += col * rb * 0.22;',
    '  vec2 e = min(vUV, 1.0 - vUV);',
    '  col *= mix(0.45, 1.0, smoothstep(0.0, 0.18, min(e.x, e.y * 1.5)));',
    '  vec3 n = normalize(vec3(-vWorld.x, 0.0, -vWorld.z));',
    '  vec3 v = normalize(uCam - vWorld);',
    '  col *= mix(0.22, 1.0, pow(clamp(dot(n, v), 0.0, 1.0), 0.7));',
    '  float dr = abs(mod(vWorld.y - 1.0 + 7.0, 14.0) - 7.0);',
    '  col += uOrange * exp(-dr * dr * 0.55) * 0.09;',
    '  col *= mix(1.0, 0.06, smoothstep(8.0, 70.0, vDepth));',
    '  col += uOrange * (1.0 - smoothstep(0.0, 4.0, vWorld.y)) * 0.05;',
    '  float bez = smoothstep(-uRadius * 0.9, -uRadius * 0.2, d);',
    '  col *= 1.0 - bez * 0.85;',
    '  if (src && uSrcHide > 0.5) {',
    '    float edge = smoothstep(-0.07, 0.0, d);',
    '    col = vec3(0.006, 0.005, 0.005) + uOrange * (0.02 + edge * 0.9);',
    '  }',
    '  outColor = vec4(col * inside, inside);',
    '}'
  ].join('\n');

  var FLOOR_VS = [
    '#version 300 es',
    'in vec2 aPos; uniform mat4 uProj; uniform mat4 uView; uniform float uR;',
    'out vec2 vXZ;',
    'void main(){ vXZ = aPos; gl_Position = uProj * uView * vec4(aPos.x * uR, 0.0, aPos.y * uR, 1.0); }'
  ].join('\n');

  // Pod: tamna bina s DA znakom (bijelo D, narandžasto A koje svijetli), toplim sjajem
  // oko znaka i svjetlom u boji aktivnog projekta uz rub. uLightOnly = 1: samo izvor zraka.
  var FLOOR_FS = [
    '#version 300 es',
    'precision highp float;',
    'in vec2 vXZ; uniform sampler2D uMark; uniform vec3 uOrange; uniform float uTime; uniform vec3 uSpill; uniform float uSpillAmt; uniform float uLightOnly;',
    'out vec4 outColor;',
    'void main(){',
    '  float r = length(vXZ);',
    '  if (r > 1.0) discard;',
    '  float edge = 1.0 - smoothstep(0.985, 1.0, r);',
    '  vec2 uv = vXZ * 0.5 + 0.5;',
    '  vec2 m = texture(uMark, uv).rg;',
    '  vec2 g1 = textureLod(uMark, uv, 3.5).rg;',
    '  vec2 g2 = textureLod(uMark, uv, 5.5).rg;',
    '  float breath = 0.9 + 0.1 * sin(uTime * 1.3);',
    '  if (uLightOnly > 0.5) {',
    '    vec3 L = uOrange * (m.g * 1.2 + g1.g * 0.6 + g2.g * 0.9) * breath + vec3(1.0, 0.86, 0.76) * (m.r * 0.28 + g2.r * 0.12);',
    '    outColor = vec4(L * edge, edge); return;',
    '  }',
    '  float spot = exp(-r * r * 3.2);',
    '  vec3 col = vec3(0.016, 0.013, 0.012) + uOrange * spot * 0.05;',
    '  col += (uOrange * (g2.g * 0.6 + g1.g * 0.45) + vec3(1.0, 0.82, 0.72) * (g2.r * 0.07 + g1.r * 0.06)) * breath;',
    '  col *= 0.93 + 0.07 * sin(r * 96.0);',
    '  vec2 q = vXZ * 120.0, fq = fract(q) - 0.5;',
    '  float wq = fwidth(q.x) + fwidth(q.y);',
    '  float dotm = 1.0 - smoothstep(0.3 - wq * 0.5, 0.3 + wq * 0.5, length(fq));',
    '  float led = mix(0.18 + 1.1 * dotm, 0.5, clamp(wq * 1.4 - 0.35, 0.0, 1.0));',
    '  col = mix(col, vec3(0.92, 0.9, 0.88) * (0.55 + 0.75 * led), m.r * 0.94);',
    '  col = mix(col, (uOrange * 1.7 * breath + vec3(0.08, 0.05, 0.03)) * (0.6 + 0.7 * led), m.g);',
    '  float ring = smoothstep(0.8, 1.0, r);',
    '  vec3 rc = mix(uOrange * 0.7, uSpill, uSpillAmt);',
    '  col += rc * ring * (0.65 + 0.35 * sin(uTime * 1.7 + atan(vXZ.y, vXZ.x) * 3.0)) * (0.18 + uSpillAmt * 0.3);',
    '  col += uSpill * uSpillAmt * spot * 0.08;',
    '  outColor = vec4(col * edge, edge);',
    '}'
  ].join('\n');

  // LED trake (spratovi u oknu, traka u sobi, prsteni oko otvora): tekst iz atlasa,
  // ponavlja se oko kruga bez šava; tanke narandžaste linije uokviruju tablu.
  var RING_VS = [
    '#version 300 es',
    'in vec3 aPos; in vec2 aUv; in float aBand;',
    'uniform mat4 uProj; uniform mat4 uView;',
    'out vec2 vUv; out float vDepth; flat out int vBand;',
    'void main(){ vec4 vp = uView * vec4(aPos, 1.0); vDepth = -vp.z; vUv = aUv; vBand = int(aBand + 0.5); gl_Position = uProj * vp; }'
  ].join('\n');

  var RING_FS = [
    '#version 300 es',
    'precision highp float;',
    'in vec2 vUv; in float vDepth; flat in int vBand;',
    'uniform sampler2D uText; uniform vec2 uTexSize; uniform float uRH; uniform float uMG; uniform float uPer; uniform float uTime;',
    'uniform vec4 uBandA[9]; uniform vec4 uBandB[9]; uniform float uBandP[9]; uniform vec3 uOrange;',
    'out vec4 outColor;',
    'void main(){',
    '  vec4 A = uBandA[vBand]; vec4 B = uBandB[vBand];',
    '  float v = vUv.y;',
    '  float vb = (v - B.x) / (B.y - B.x);',
    '  float u = vUv.x + uBandP[vBand] + uTime * A.y;',
    '  float x = mod(u, A.x);',
    '  float row = floor(x / uPer);',
    '  float xi = x - row * uPer + uMG;',
    '  vec2 tuv = vec2(xi / uTexSize.x, (A.z + row + clamp(vb, 0.0, 1.0)) * uRH / uTexSize.y);',
    '  vec2 gx = vec2(dFdx(u) / uTexSize.x, dFdx(vb) * uRH / uTexSize.y);',
    '  vec2 gy = vec2(dFdy(u) / uTexSize.x, dFdy(vb) * uRH / uTexSize.y);',
    '  vec3 t = textureGrad(uText, tuv, gx, gy).rgb;',
    '  float board = step(0.0, vb) * step(vb, 1.0);',
    '  vec3 lit = uOrange * t.r * 1.45 + vec3(1.0, 0.93, 0.87) * t.g * 1.15;',
    '  vec3 col = mix(vec3(0.008, 0.007, 0.007), vec3(0.003) + lit * A.w, board);',
    '  float lw = max(fwidth(v) * 1.1, 0.008);',
    '  float l0 = 1.0 - smoothstep(lw * 0.5, lw * 1.5, abs(v - (B.x - 0.05)));',
    '  float l1 = 1.0 - smoothstep(lw * 0.5, lw * 1.5, abs(v - (B.y + 0.05)));',
    '  col += uOrange * (l0 + l1) * (0.35 + 0.45 * A.w);',
    '  col *= mix(1.0, 0.18, smoothstep(B.z, B.z + 80.0, vDepth));',
    '  outColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  // Čestice "vjetra": tragovi u prostoru ekrana, struje uvis kroz okno
  var DUST_VS = [
    '#version 300 es',
    'in vec4 aSeed; in vec2 aCorner;',
    'uniform mat4 uProj; uniform mat4 uView; uniform vec2 uRes; uniform float uTime; uniform float uWind; uniform float uRise; uniform float uStreak;',
    'uniform float uH; uniform float uR; uniform vec3 uCamVel; uniform float uWidth;',
    'out float vAlpha; out float vAcross; out vec3 vTint;',
    'vec3 pos(float t){',
    '  float sp = 0.55 + aSeed.w;',
    '  float ang = aSeed.x * 6.2831 + t * 0.22 * (aSeed.w - 0.4);',
    '  float rad = sqrt(aSeed.y) * uR * 0.93;',
    '  float y = mod(aSeed.z * (uH + 30.0) + uRise * sp, uH + 30.0) - 6.0;',
    '  return vec3(sin(ang) * rad, y, -cos(ang) * rad);',
    '}',
    'void main(){',
    '  float sp = 0.55 + aSeed.w;',
    '  vec3 head = pos(uTime);',
    '  vec3 vel = vec3(0.0, uWind * sp, 0.0) - uCamVel;',
    '  vec3 tail = head - vel * uStreak;',
    '  vec4 c0 = uProj * uView * vec4(head, 1.0);',
    '  vec4 c1 = uProj * uView * vec4(tail, 1.0);',
    '  float behind = step(c0.w, 0.15) + step(c1.w, 0.15);',
    '  c0.w = max(c0.w, 0.15); c1.w = max(c1.w, 0.15);',
    '  vec2 s0 = c0.xy / c0.w * uRes * 0.5, s1 = c1.xy / c1.w * uRes * 0.5;',
    '  vec2 dir = s1 - s0; float len = length(dir);',
    '  dir = len > 0.001 ? dir / len : vec2(0.0, 1.0);',
    '  if (len < uWidth * 1.5) { s1 = s0 + dir * uWidth * 1.5; }',
    '  vec2 perp = vec2(-dir.y, dir.x);',
    '  vec2 sp2 = (aCorner.x < 0.5 ? s0 : s1) + perp * aCorner.y * uWidth * (0.6 + aSeed.w);',
    '  vec4 c = aCorner.x < 0.5 ? c0 : c1;',
    '  gl_Position = vec4(sp2 / (uRes * 0.5) * c.w, c.z, c.w);',
    '  float depth = c0.w;',
    '  vAlpha = (1.0 - min(behind, 1.0)) * smoothstep(0.6, 3.0, depth) * (1.0 - smoothstep(26.0, 70.0, depth)) * (aCorner.x < 0.5 ? 1.0 : 0.15) * (0.35 + aSeed.w * 0.65);',
    '  vAcross = aCorner.y;',
    '  vTint = mix(vec3(1.0, 0.9, 0.82), vec3(1.0, 0.48, 0.2), step(0.76, aSeed.x));',
    '}'
  ].join('\n');

  var DUST_FS = [
    '#version 300 es',
    'precision highp float;',
    'in float vAlpha; in float vAcross; in vec3 vTint; uniform float uDust;',
    'out vec4 outColor;',
    'void main(){',
    '  float a = vAlpha * (1.0 - smoothstep(0.2, 1.0, abs(vAcross))) * uDust;',
    '  outColor = vec4(vTint * a, 0.0);',
    '}'
  ].join('\n');

  /* ---------------- shaderi: post-obrada ---------------- */
  var QUAD_VS = [
    '#version 300 es',
    'in vec2 aPos; out vec2 vUv;',
    'void main(){ vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }'
  ].join('\n');

  var DOWN_FS = [
    '#version 300 es',
    'precision highp float;',
    'in vec2 vUv; uniform sampler2D uTex; uniform vec2 uTexel; uniform float uThreshold; uniform float uKnee; uniform float uPrefilter;',
    'out vec4 outColor;',
    'vec3 s(vec2 o){ return texture(uTex, vUv + o * uTexel).rgb; }',
    'void main(){',
    '  vec3 a = s(vec2(-2.0, 2.0)), b = s(vec2(0.0, 2.0)), c = s(vec2(2.0, 2.0));',
    '  vec3 d = s(vec2(-2.0, 0.0)), e = s(vec2(0.0, 0.0)), f = s(vec2(2.0, 0.0));',
    '  vec3 g = s(vec2(-2.0, -2.0)), h = s(vec2(0.0, -2.0)), i = s(vec2(2.0, -2.0));',
    '  vec3 j = s(vec2(-1.0, 1.0)), k = s(vec2(1.0, 1.0)), l = s(vec2(-1.0, -1.0)), m = s(vec2(1.0, -1.0));',
    '  vec3 col = e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125;',
    '  if (uPrefilter > 0.5) {',
    '    float br = max(col.r, max(col.g, col.b));',
    '    float rq = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee); rq = rq * rq / (4.0 * uKnee + 1e-4);',
    '    col *= max(rq, br - uThreshold) / max(br, 1e-4);',
    '  }',
    '  outColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  var UP_FS = [
    '#version 300 es',
    'precision highp float;',
    'in vec2 vUv; uniform sampler2D uTex; uniform vec2 uTexel; uniform float uScale;',
    'out vec4 outColor;',
    'vec3 s(vec2 o){ return texture(uTex, vUv + o * uTexel * uScale).rgb; }',
    'void main(){',
    '  vec3 col = s(vec2(0.0)) * 4.0 + (s(vec2(-1.0, 0.0)) + s(vec2(1.0, 0.0)) + s(vec2(0.0, -1.0)) + s(vec2(0.0, 1.0))) * 2.0',
    '    + s(vec2(-1.0, -1.0)) + s(vec2(1.0, -1.0)) + s(vec2(-1.0, 1.0)) + s(vec2(1.0, 1.0));',
    '  outColor = vec4(col / 16.0, 1.0);',
    '}'
  ].join('\n');

  // Zrake svjetla: radijalno razvlačenje sjaja znaka na podu (volumetrijski efekat)
  var RAYS_FS = [
    '#version 300 es',
    'precision highp float;',
    'in vec2 vUv; uniform sampler2D uTex; uniform vec2 uLight; uniform float uDensity; uniform float uDecay;',
    'out vec4 outColor;',
    'void main(){',
    '  vec2 uv = vUv; vec2 delta = (uv - uLight) * uDensity / 36.0;',
    '  float ill = 1.0; vec3 c = vec3(0.0);',
    '  for (int i = 0; i < 36; i++) { uv -= delta; c += texture(uTex, uv).rgb * ill; ill *= uDecay; }',
    '  outColor = vec4(c / 36.0, 1.0);',
    '}'
  ].join('\n');

  // Anamorfni odsjaj: vodoravno razvučeni najsvjetliji dijelovi (filmski "lens flare")
  var FLARE_FS = [
    '#version 300 es',
    'precision highp float;',
    'in vec2 vUv; uniform sampler2D uTex; uniform float uStep;',
    'out vec4 outColor;',
    'void main(){',
    '  vec3 c = vec3(0.0); float tot = 0.0;',
    '  for (int k = -20; k <= 20; k++) { float fk = float(k); float w = exp(-abs(fk) / 7.0); c += texture(uTex, vUv + vec2(fk * uStep, 0.0)).rgb * w; tot += w; }',
    '  c /= tot;',
    '  float l = max(c.r, max(c.g, c.b));',
    '  outColor = vec4(c * smoothstep(0.05, 0.5, l), 1.0);',
    '}'
  ].join('\n');

  var COMP_FS = [
    '#version 300 es',
    'precision highp float;',
    'in vec2 vUv;',
    'uniform sampler2D uScene; uniform sampler2D uBloom; uniform sampler2D uRays; uniform sampler2D uFlare;',
    'uniform vec2 uRes; uniform vec2 uCenter;',
    'uniform float uBloomStr; uniform float uRaysStr; uniform float uFlareStr; uniform float uExposure;',
    'uniform float uBlur; uniform float uSpin; uniform vec2 uPan; uniform float uCA; uniform float uVignette; uniform float uGlitch;',
    'uniform float uGrain; uniform float uTime; uniform float uFlash; uniform vec3 uFlashCol; uniform int uTaps; uniform vec3 uBgA; uniform vec3 uBgB; uniform vec3 uFlareCol;',
    'out vec4 outColor;',
    'vec3 bg(vec2 uv){ vec2 q = (uv - 0.5) * vec2(uRes.x / uRes.y, 1.0); return mix(uBgA, uBgB, smoothstep(0.0, 1.1, length(q))); }',
    'vec3 scene(vec2 uv){ vec4 s = texture(uScene, uv); return s.rgb + bg(uv) * (1.0 - s.a); }',
    'float hash(vec2 p){ p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }',
    'float h1(float n){ return fract(sin(n * 12.9898) * 43758.5453); }',
    'void main(){',
    '  vec2 uv = vUv;',
    '  if (uGlitch > 0.002) {',
    '    float band = floor(uv.y * 26.0) + floor(uTime * 24.0) * 5.3;',
    '    float on = step(1.0 - uGlitch * 0.32, h1(band));',
    '    uv.x += on * (h1(band + 3.7) - 0.5) * 0.08 * uGlitch;',
    '  }',
    '  float asp = uRes.x / uRes.y;',
    '  vec2 dir = uv - uCenter;',
    '  vec2 off = dir * (uCA + uGlitch * 0.012);',
    '  vec3 col = vec3(0.0); float tot = 0.0;',
    '  for (int i = 0; i < 12; i++) {',
    '    if (i >= uTaps) break;',
    '    float t = uTaps > 1 ? float(i) / float(uTaps - 1) - 0.5 : 0.0;',
    '    float w = 1.0 - abs(t) * 0.9;',
    '    vec2 q = dir * vec2(asp, 1.0); float a = uSpin * t, ca = cos(a), sa = sin(a);',
    '    q = vec2(ca * q.x - sa * q.y, sa * q.x + ca * q.y);',
    '    vec2 su = uCenter + q / vec2(asp, 1.0) - dir * uBlur * t - uPan * t;',
    '    col.r += scene(su - off).r * w; col.g += scene(su).g * w; col.b += scene(su + off).b * w;',
    '    tot += w;',
    '  }',
    '  col /= tot;',
    '  col += texture(uBloom, uv).rgb * uBloomStr;',
    '  col += texture(uRays, uv).rgb * uRaysStr;',
    '  vec3 fl = texture(uFlare, uv).rgb;',
    '  col += uFlareCol * dot(fl, vec3(0.3, 0.45, 0.25)) * uFlareStr;',
    '  col *= uExposure;',
    '  col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);',
    '  vec2 vq = (vUv - 0.5) * vec2(asp, 1.0);',
    '  float vig = smoothstep(1.05, 0.2, length(vq) * 1.05);',
    '  col *= mix(1.0 - uVignette, 1.0, vig);',
    '  col += uFlash * uFlashCol * (0.55 + 0.45 * vig);',
    '  col += (hash(vUv * uRes + fract(uTime * 7.31) * 1000.0) - 0.5) * uGrain;',
    '  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);',
    '}'
  ].join('\n');

  function compile(gl, type, src) {
    var sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { var log = gl.getShaderInfoLog(sh); gl.deleteShader(sh); throw new Error(log); }
    return sh;
  }
  function program(gl, vs, fs, attribs) {
    var p = gl.createProgram();
    gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
    attribs.forEach(function (name, i) { gl.bindAttribLocation(p, i, name); });
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (var i = 0; i < n; i++) { var info = gl.getActiveUniform(p, i); u[info.name] = gl.getUniformLocation(p, info.name); }
    return { p: p, u: u };
  }

  /* ---------------- sadržaj (zadano; main.js šalje tekst iz index.html) ---------------- */
  var DEFAULT_SERVICES = [
    { key: 'web', short: 'Web stranice' }, { key: 'marketing', short: 'Digitalni marketing' }, { key: 'design', short: 'Grafički dizajn' },
    { key: 'identity', short: 'Vizuelni identitet' }, { key: 'promo', short: 'Promotivni sadržaj' }, { key: 'digital', short: 'Digitalizacija' },
    { key: 'auto', short: 'Automatizacija' }, { key: 'sms', short: 'SMS obavijesti' }, { key: 'custom', short: 'Rješenja po mjeri' }
  ];
  var DEFAULT_STEPS = [
    { name: 'Upoznavanje', text: 'Razgovaramo o ciljevima i izazovima.' }, { name: 'Analiza i strategija', text: 'Plan, struktura i prijedlog rješenja.' },
    { name: 'Dizajn i koncept', text: 'Vizuelni koncept uz vaše povratne informacije.' }, { name: 'Razvoj i izrada', text: 'Brzo, sigurno i responzivno rješenje.' },
    { name: 'Testiranje i lansiranje', text: 'Provjera na svim uređajima, pa objava.' }, { name: 'Podrška i rast', text: 'Održavanje i stalno unapređenje.' }
  ];

  /* ---------------- atlas ekrana (slike projekata + ekrani usluga) ---------------- */
  var ATLAS_COLS = 4, ATLAS_ROWS = 8, IMAGE_CELLS = 12, TITLED = 12, PLAIN0 = IMAGE_CELLS + TITLED;
  var THEMES = {
    k: { bg0: '#161616', bg1: '#050505', glow: 'rgba(255,90,31,.18)', ink: '#ffffff', sub: 'rgba(255,255,255,.5)', soft: 'rgba(255,255,255,.08)', acc: ORANGE, mD: '#ffffff', mA: ORANGE },
    o: { bg0: '#ff7038', bg1: '#e4440d', glow: 'rgba(255,255,255,.28)', ink: '#0a0a0a', sub: 'rgba(10,10,10,.55)', soft: 'rgba(10,10,10,.1)', acc: '#ffffff', mD: '#0a0a0a', mA: '#ffffff' },
    w: { bg0: '#ffffff', bg1: '#e6e3df', glow: 'rgba(255,90,31,.14)', ink: '#0a0a0a', sub: 'rgba(10,10,10,.5)', soft: 'rgba(10,10,10,.07)', acc: ORANGE, mD: '#0a0a0a', mA: ORANGE }
  };
  // ekran za svaku uslugu (ključ iz data-screen u index.html) + tri ekrana brenda
  var SCREENS = {
    web: { theme: 'k', deco: 'browser' }, sms: { theme: 'o', deco: 'chat' }, marketing: { theme: 'k', deco: 'chart' },
    identity: { theme: 'w', deco: 'swatch' }, auto: { theme: 'k', deco: 'flow' }, promo: { theme: 'o', deco: 'play' },
    digital: { theme: 'w', deco: 'dash' }, design: { theme: 'k', deco: 'shapes' }, custom: { theme: 'o', deco: 'code' }
  };
  var FALLBACK_DECOS = ['browser', 'chart', 'shapes', 'swatch', 'play', 'dash', 'flow', 'chat', 'code'];
  var BRAND_SCREENS = [
    { theme: 'k', deco: 'mark', title: '' },
    { theme: 'w', deco: 'none', title: 'Digitalizujemo\nvaš biznis.' },
    { theme: 'o', deco: 'none', title: 'Vaš brend,\nnaš fokus.' }
  ];

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  // naslov: velika široka slova; jedan ili dva reda, što veće stane
  function fitTitle(ctx, text, maxW, maxH, maxPx) {
    var forced = text.indexOf('\n') >= 0;
    var up = text.toUpperCase().trim(), cands = [];
    if (forced) cands.push(up.split('\n'));
    else {
      cands.push([up]);
      var words = up.split(/\s+/);
      if (words.length > 1) {
        var best = null;
        for (var i = 1; i < words.length; i++) {
          var a = words.slice(0, i).join(' '), b = words.slice(i).join(' '), d = Math.abs(a.length - b.length);
          if (!best || d < best[2]) best = [a, b, d];
        }
        cands.push([best[0], best[1]]);
      } else if (up.length >= 10) {
        var mid = Math.floor(up.length / 2), cut = -1;
        for (var o = 0; o < 4 && cut < 0; o++) {
          [mid + o, mid - o].forEach(function (k) { if (cut < 0 && k > 2 && k < up.length - 2 && /[AEIOU]/.test(up.charAt(k - 1))) cut = k; });
        }
        if (cut > 0) cands.push([up.slice(0, cut) + '-', up.slice(cut)]);
      }
    }
    var res = null;
    ctx.font = '800 100px ' + BIG;
    cands.forEach(function (lines) {
      var wmax = Math.max.apply(null, lines.map(function (l) { return ctx.measureText(l).width; }));
      var px = Math.min(maxPx, 100 * maxW / wmax, maxH / (lines.length * 0.96));
      var score = px * (lines.length === 1 ? 1 : 0.9);
      if (!res || score > res.score) res = { lines: lines, px: px, score: score };
    });
    return res;
  }
  function drawTitle(ctx, text, x, yBottom, maxW, maxH, maxPx, col) {
    var t = fitTitle(ctx, text, maxW, maxH, maxPx);
    ctx.fillStyle = col; ctx.font = '800 ' + t.px.toFixed(1) + 'px ' + BIG; ctx.textBaseline = 'alphabetic';
    var n = t.lines.length, lh = t.px * 0.96;
    for (var i = 0; i < n; i++) ctx.fillText(t.lines[i], x, yBottom - (n - 1 - i) * lh);
  }
  function inv(T) { return T.ink === '#ffffff' ? '#0a0a0a' : '#ffffff'; }   // tekst na pozadini boje mastila
  function txt(ctx, s, x, y, px, col, weight) { ctx.fillStyle = col; ctx.font = (weight || 600) + ' ' + px.toFixed(1) + 'px ' + TEXT; ctx.fillText(s, x, y); }

  var DECO = {
    none: function () {},
    browser: function (ctx, x, y, w, h, S, T) {
      var bx = x + w * 0.47, by = y + h * 0.12, bw = w * 0.47, bh = h * 0.5;
      ctx.fillStyle = T.soft; roundRect(ctx, bx, by, bw, bh, 12 * S); ctx.fill();
      ctx.strokeStyle = T.sub; ctx.lineWidth = 1.5 * S; roundRect(ctx, bx, by, bw, bh, 12 * S); ctx.stroke();
      ctx.fillStyle = T.sub; for (var i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(bx + 16 * S + i * 11 * S, by + 15 * S, 3.4 * S, 0, TAU); ctx.fill(); }
      ctx.fillStyle = T.ink; roundRect(ctx, bx + 16 * S, by + 34 * S, bw * 0.52, 11 * S, 3 * S); ctx.fill();
      roundRect(ctx, bx + 16 * S, by + 50 * S, bw * 0.38, 11 * S, 3 * S); ctx.fill();
      ctx.fillStyle = T.sub; roundRect(ctx, bx + 16 * S, by + 72 * S, bw * 0.46, 5 * S, 2 * S); ctx.fill(); roundRect(ctx, bx + 16 * S, by + 82 * S, bw * 0.4, 5 * S, 2 * S); ctx.fill();
      ctx.fillStyle = T.acc; roundRect(ctx, bx + 16 * S, by + bh - 34 * S, 70 * S, 20 * S, 10 * S); ctx.fill();
      var ig = ctx.createLinearGradient(bx + bw * 0.66, by + 32 * S, bx + bw * 0.92, by + bh - 16 * S); ig.addColorStop(0, T.acc); ig.addColorStop(1, 'rgba(255,90,31,.25)');
      ctx.fillStyle = ig; roundRect(ctx, bx + bw * 0.66, by + 32 * S, bw * 0.26, bh - 48 * S, 7 * S); ctx.fill();
    },
    chat: function (ctx, x, y, w, h, S, T) {
      var bx = x + w * 0.4, bw = w * 0.54;
      ctx.fillStyle = T.ink; roundRect(ctx, bx, y + h * 0.12, bw, 52 * S, 16 * S); ctx.fill();
      txt(ctx, 'Podsjetnik: vaš termin je', bx + 16 * S, y + h * 0.12 + 22 * S, 14 * S, inv(T));
      txt(ctx, 'sutra u 10:30.', bx + 16 * S, y + h * 0.12 + 40 * S, 14 * S, inv(T));
      ctx.fillStyle = T.acc; roundRect(ctx, bx + bw * 0.42, y + h * 0.12 + 62 * S, bw * 0.58, 32 * S, 16 * S); ctx.fill();
      txt(ctx, 'Potvrđujem dolazak', bx + bw * 0.42 + 14 * S, y + h * 0.12 + 83 * S, 13 * S, '#0a0a0a');
      txt(ctx, 'Poslano u 09:00', bx + 2 * S, y + h * 0.12 + 112 * S, 11 * S, T.sub, 500);
    },
    chart: function (ctx, x, y, w, h, S, T, r) {
      var bx = x + w * 0.5, base = y + h * 0.6, bw = 20 * S, gap = 11 * S;
      for (var i = 0; i < 7; i++) {
        var bh = (26 + i * 15 + r() * 14) * S;
        ctx.fillStyle = i === 6 ? T.acc : 'rgba(255,90,31,' + (0.25 + i * 0.09).toFixed(2) + ')';
        roundRect(ctx, bx + i * (bw + gap), base - bh, bw, bh, 4 * S); ctx.fill();
      }
      ctx.strokeStyle = T.ink; ctx.lineWidth = 3 * S; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(bx, base - 52 * S); ctx.lineTo(bx + 70 * S, base - 66 * S); ctx.lineTo(bx + 120 * S, base - 58 * S); ctx.lineTo(bx + 205 * S, base - 132 * S); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bx + 186 * S, base - 132 * S); ctx.lineTo(bx + 205 * S, base - 132 * S); ctx.lineTo(bx + 205 * S, base - 113 * S); ctx.stroke();
    },
    swatch: function (ctx, x, y, w, h, S, T) {
      ctx.fillStyle = T.ink; ctx.font = '800 ' + (96 * S).toFixed(1) + 'px ' + BIG; ctx.fillText('Aa', x + w * 0.5, y + h * 0.48);
      var cols = ['#0a0a0a', ORANGE, '#ffffff'];
      cols.forEach(function (c, n) {
        ctx.beginPath(); ctx.arc(x + w * 0.53 + n * 40 * S, y + h * 0.62, 15 * S, 0, TAU); ctx.fillStyle = c; ctx.fill();
        if (n === 2) { ctx.strokeStyle = 'rgba(10,10,10,.25)'; ctx.lineWidth = 1.5 * S; ctx.stroke(); }
      });
    },
    flow: function (ctx, x, y, w, h, S, T) {
      var nodes = [[0.46, 0.14, 'Upit'], [0.72, 0.3, 'Potvrda'], [0.46, 0.46, 'SMS']];
      ctx.strokeStyle = T.acc; ctx.lineWidth = 2.5 * S; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x + w * 0.56, y + h * 0.14 + 30 * S); ctx.bezierCurveTo(x + w * 0.6, y + h * 0.28, x + w * 0.66, y + h * 0.3, x + w * 0.72, y + h * 0.3 + 15 * S);
      ctx.moveTo(x + w * 0.82, y + h * 0.3 + 30 * S); ctx.bezierCurveTo(x + w * 0.78, y + h * 0.5, x + w * 0.7, y + h * 0.48, x + w * 0.66, y + h * 0.46 + 15 * S); ctx.stroke();
      nodes.forEach(function (nd) {
        var nx = x + w * nd[0], ny = y + h * nd[1];
        ctx.fillStyle = T.soft; roundRect(ctx, nx, ny, 104 * S, 30 * S, 9 * S); ctx.fill();
        ctx.strokeStyle = T.sub; ctx.lineWidth = 1.5 * S; roundRect(ctx, nx, ny, 104 * S, 30 * S, 9 * S); ctx.stroke();
        ctx.fillStyle = T.acc; ctx.beginPath(); ctx.arc(nx + 15 * S, ny + 15 * S, 4.5 * S, 0, TAU); ctx.fill();
        txt(ctx, nd[2], nx + 27 * S, ny + 20 * S, 13 * S, T.ink);
      });
    },
    play: function (ctx, x, y, w, h, S, T) {
      var cx = x + w * 0.72, cy = y + h * 0.33;
      ctx.fillStyle = T.ink; ctx.beginPath(); ctx.arc(cx, cy, 46 * S, 0, TAU); ctx.fill();
      ctx.fillStyle = inv(T); ctx.beginPath(); ctx.moveTo(cx - 14 * S, cy - 21 * S); ctx.lineTo(cx + 24 * S, cy); ctx.lineTo(cx - 14 * S, cy + 21 * S); ctx.closePath(); ctx.fill();
      ctx.fillStyle = T.soft; roundRect(ctx, x + w * 0.46, y + h * 0.58, w * 0.48, 6 * S, 3 * S); ctx.fill();
      ctx.fillStyle = T.ink; roundRect(ctx, x + w * 0.46, y + h * 0.58, w * 0.21, 6 * S, 3 * S); ctx.fill();
    },
    dash: function (ctx, x, y, w, h, S, T) {
      var bx = x + w * 0.46, by = y + h * 0.12;
      ctx.fillStyle = T.ink; roundRect(ctx, bx, by, w * 0.22, 54 * S, 8 * S); ctx.fill(); roundRect(ctx, bx + w * 0.25, by, w * 0.22, 54 * S, 8 * S); ctx.fill();
      txt(ctx, '128', bx + 12 * S, by + 36 * S, 22 * S, inv(T), 700); txt(ctx, '24', bx + w * 0.25 + 12 * S, by + 36 * S, 22 * S, ORANGE, 700);
      for (var i = 0; i < 4; i++) {
        var ry = by + 70 * S + i * 18 * S;
        ctx.fillStyle = T.soft; roundRect(ctx, bx, ry, w * 0.47, 12 * S, 4 * S); ctx.fill();
        ctx.fillStyle = i === 1 ? ORANGE : T.sub; ctx.beginPath(); ctx.arc(bx + w * 0.47 - 10 * S, ry + 6 * S, 3.5 * S, 0, TAU); ctx.fill();
      }
    },
    shapes: function (ctx, x, y, w, h, S, T) {
      ctx.fillStyle = T.acc; ctx.beginPath(); ctx.arc(x + w * 0.66, y + h * 0.32, 52 * S, 0, TAU); ctx.fill();
      ctx.save(); ctx.translate(x + w * 0.83, y + h * 0.4); ctx.rotate(0.35); ctx.fillStyle = T.ink; ctx.fillRect(-34 * S, -34 * S, 68 * S, 68 * S); ctx.restore();
      ctx.strokeStyle = T.ink; ctx.lineWidth = 2 * S; ctx.beginPath(); ctx.arc(x + w * 0.66, y + h * 0.32, 74 * S, -2.2, 0.4); ctx.stroke();
    },
    code: function (ctx, x, y, w, h, S, T) {
      ctx.fillStyle = T.ink; ctx.font = '800 ' + (72 * S).toFixed(1) + 'px ' + BIG; ctx.fillText('</>', x + w * 0.5, y + h * 0.36);
      var ws = [0.36, 0.26, 0.42];
      ws.forEach(function (f, n) { ctx.fillStyle = n === 1 ? '#ffffff' : T.soft.replace('.1)', '.22)'); roundRect(ctx, x + w * 0.5 + (n === 1 ? 18 * S : 0), y + h * 0.45 + n * 15 * S, w * f, 7 * S, 3 * S); ctx.fill(); });
    },
    mark: function (ctx, x, y, w, h, S, T) {
      var mw = w * 0.5, mh = mw * MARK_BOX[3] / MARK_BOX[2];
      var g = ctx.createRadialGradient(x + w * 0.62, y + h * 0.46, 0, x + w * 0.62, y + h * 0.46, w * 0.42);
      g.addColorStop(0, 'rgba(255,90,31,.32)'); g.addColorStop(1, 'rgba(255,90,31,0)'); ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
      drawMark(ctx, x + (w - mw) / 2, y + (h - mh) / 2 + 6 * S, mw, T.mD, T.mA);
    }
  };

  function drawScreen(ctx, x, y, w, h, spec, seed) {
    var T = THEMES[spec.theme] || THEMES.k, S = w / 512, r = rng(seed + 3);
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.textBaseline = 'alphabetic';
    var g = ctx.createLinearGradient(x, y, x + w * 0.5, y + h); g.addColorStop(0, T.bg0); g.addColorStop(1, T.bg1);
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    var rg = ctx.createRadialGradient(x + w * 0.85, y + h * 0.05, 0, x + w * 0.85, y + h * 0.05, w * 0.85);
    rg.addColorStop(0, T.glow); rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg; ctx.fillRect(x, y, w, h);
    if (spec.deco !== 'mark') drawMark(ctx, x + 24 * S, y + 22 * S, 38 * S, T.mD, T.mA);
    (DECO[spec.deco] || DECO.none)(ctx, x, y, w, h, S, T, r);
    if (spec.skeleton) drawSkeleton(ctx, x, y, w, h, S, T, r);
    if (spec.title) {
      var big = spec.deco === 'none';
      drawTitle(ctx, spec.title, x + 24 * S, y + h - 24 * S, w - 48 * S, big ? h * 0.56 : h * 0.34, big ? 66 * S : 44 * S, T.ink);
    }
    ctx.restore();
  }
  function drawImageCover(ctx, img, x, y, w, h) {
    var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    var s = Math.max(w / iw, h / ih), sw = w / s, sh = h / s;
    ctx.drawImage(img, (iw - sw) / 2, (ih - sh) * 0.12, sw, sh, x, y, w, h);
  }
  // ekrani bez naslova (za ostatak tornja): ista grafika, druga tema, "tekst" kao kosturne linije
  var PLAIN_THEMES = ['w', 'k', 'o', 'k', 'w', 'k', 'o', 'w'];
  function plainScreen(screens, n) {
    var s0 = screens[n % Math.min(9, screens.length)] || screens[0];
    var deco = s0.deco === 'none' || s0.deco === 'mark' ? FALLBACK_DECOS[n % FALLBACK_DECOS.length] : s0.deco;
    return { theme: PLAIN_THEMES[n % PLAIN_THEMES.length], deco: deco, title: '', skeleton: true };
  }
  function drawSkeleton(ctx, x, y, w, h, S, T, r) {
    var bx = x + 24 * S, by = y + h - 24 * S;
    ctx.fillStyle = T.ink; roundRect(ctx, bx, by - 70 * S, w * (0.24 + r() * 0.12), 17 * S, 4 * S); ctx.fill();
    roundRect(ctx, bx, by - 47 * S, w * (0.16 + r() * 0.1), 17 * S, 4 * S); ctx.fill();
    ctx.fillStyle = T.sub; roundRect(ctx, bx, by - 14 * S, w * (0.3 + r() * 0.08), 6 * S, 3 * S); ctx.fill();
    ctx.fillStyle = T.acc; roundRect(ctx, bx + w * 0.5, by - 22 * S, 64 * S, 22 * S, 11 * S); ctx.fill();
  }
  function Atlas(size) {
    this.size = size; this.canvas = document.createElement('canvas'); this.canvas.width = size; this.canvas.height = Math.round(size * ATLAS_ROWS / 6);
    this.ctx = this.canvas.getContext('2d'); this.cw = size / ATLAS_COLS; this.ch = this.canvas.height / ATLAS_ROWS;
  }
  Atlas.prototype.rect = function (i) { return [(i % ATLAS_COLS) / ATLAS_COLS, Math.floor(i / ATLAS_COLS) / ATLAS_ROWS, 1 / ATLAS_COLS, 1 / ATLAS_ROWS]; };
  Atlas.prototype.drawScreens = function (screens) {
    var pad = Math.round(this.size / 512), cells = ATLAS_COLS * ATLAS_ROWS;
    this.ctx.fillStyle = '#050505'; this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    for (var i = 0; i < cells; i++) {
      var spec = i < PLAIN0 ? screens[(i % IMAGE_CELLS) % screens.length] : plainScreen(screens, i - PLAIN0);
      drawScreen(this.ctx, (i % ATLAS_COLS) * this.cw + pad, Math.floor(i / ATLAS_COLS) * this.ch + pad, this.cw - pad * 2, this.ch - pad * 2, spec, i * 17 + 5);
    }
  };
  Atlas.prototype.drawImages = function (imgs) {
    var pad = Math.round(this.size / 512);
    for (var i = 0; i < Math.min(imgs.length, IMAGE_CELLS); i++) {
      var x = (i % ATLAS_COLS) * this.cw, y = Math.floor(i / ATLAS_COLS) * this.ch;
      this.ctx.fillStyle = '#050505'; this.ctx.fillRect(x, y, this.cw, this.ch);
      drawImageCover(this.ctx, imgs[i], x + pad, y + pad, this.cw - pad * 2, this.ch - pad * 2);
    }
  };

  /* ---------------- LED tekst: atlas traka ---------------- */
  // Svaka traka ima jedinicu teksta koja se ponavlja k puta oko kruga (bez šava).
  // Kanali: R = narandžasto svjetlo, G = bijelo svjetlo.
  var CH = { o: '#ff0000', w: '#00ff00', w2: '#00a800' };
  function measureBand(ctx, b, RH, scale) {
    if (b.kind === 'line') {
      b.cap = RH * 0.46 * scale; b.f = capFont(ctx, BIG, 800, b.cap);
      ctx.font = '800 ' + b.f + 'px ' + BIG;
      b.itemW = b.items.map(function (s) { return ctx.measureText(s).width; });
      b.sepW = drawA(null, 0, 0, b.cap * 0.92, null); b.gap = b.cap * 0.95;
      b.natW = b.itemW.reduce(function (a, c) { return a + c; }, 0) + b.items.length * (b.sepW + 2 * b.gap);
    } else {
      b.cap = RH * 0.34 * scale; b.f = capFont(ctx, BIG, 800, b.cap);
      ctx.font = '800 ' + b.f + 'px ' + BIG;
      b.numW = ctx.measureText(b.num).width; b.nameW = ctx.measureText(b.name).width; b.g1 = b.cap * 0.85;
      b.f2 = RH * 0.2 * scale; ctx.font = '500 ' + b.f2 + 'px ' + TEXT; b.subW = ctx.measureText(b.sub).width;
      b.contentW = Math.max(b.numW + b.g1 + b.nameW, b.numW + b.g1 + b.subW);
      b.sepW = drawA(null, 0, 0, b.cap * 0.7, null); b.gap = b.cap * 1.3;
      b.natW = b.contentW + b.sepW + 2 * b.gap;
    }
  }
  function drawBand(ctx, b, x0, ry, RH) {
    var x = x0;
    if (b.kind === 'line') {
      var n = b.items.length, e = (b.unit - b.natW) / (2 * n), base = ry + RH * 0.5 + b.cap / 2;
      for (var i = 0; i < n; i++) {
        ctx.font = '800 ' + b.f + 'px ' + BIG; ctx.fillStyle = CH[b.ink];
        ctx.fillText(b.items[i], x, base); x += b.itemW[i] + b.gap + e;
        drawA(ctx, x, base - b.cap * 0.04, b.cap * 0.92, CH[b.sep]); x += b.sepW + b.gap + e;
      }
    } else {
      var e2 = (b.unit - b.natW) / 2, b1 = ry + RH * 0.47, b2 = ry + RH * 0.8;
      ctx.font = '800 ' + b.f + 'px ' + BIG;
      ctx.fillStyle = CH.w; ctx.fillText(b.num, x, b1);
      ctx.fillStyle = CH.o; ctx.fillText(b.name, x + b.numW + b.g1, b1);
      ctx.font = '500 ' + b.f2 + 'px ' + TEXT; ctx.fillStyle = CH.w2; ctx.fillText(b.sub, x + b.numW + b.g1, b2);
      x += b.contentW + b.gap + e2;
      drawA(ctx, x, ry + RH * 0.5 + b.cap * 0.35, b.cap * 0.7, CH.o);
    }
  }
  function TextAtlas(bands, small) {
    var TW = small ? 1024 : 2048, RH = Math.round(TW * 3 / 64), MG = Math.round(TW / 128), P = TW - 2 * MG;
    var cv = document.createElement('canvas'), ctx = cv.getContext('2d'), rows = 0;
    bands.forEach(function (b) {
      var boardH = (b.v1 - b.v0) * (b.type === 'dial' ? (b.r1 - b.r0) : CYL.rowH);
      var rMid = b.type === 'dial' ? b.r1 - (b.r1 - b.r0) * (b.v0 + b.v1) / 2 : CYL.R;
      b.C = TAU * rMid * RH / boardH;                       // obim kruga u px atlasa
      measureBand(ctx, b, RH, 1);
      if (b.natW > b.C) measureBand(ctx, b, RH, b.C / b.natW * 0.98);
      b.k = Math.max(1, Math.floor(b.C / b.natW)); b.unit = b.C / b.k;
      b.base = rows; b.nRows = Math.ceil(b.unit / P); rows += b.nRows;
    });
    cv.width = TW; cv.height = Math.max(RH, rows * RH);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.globalCompositeOperation = 'lighter'; ctx.textBaseline = 'alphabetic';
    bands.forEach(function (b) {
      for (var j = 0; j < b.nRows; j++) {
        var ry = (b.base + j) * RH;
        ctx.save(); ctx.beginPath(); ctx.rect(0, ry, TW, RH); ctx.clip();
        for (var c = -1; c <= 1; c++) drawBand(ctx, b, MG - j * P + c * b.unit, ry, RH);
        ctx.restore();
      }
    });
    this.canvas = cv; this.TW = TW; this.TH = cv.height; this.RH = RH; this.MG = MG; this.P = P;
  }

  function makeMarkCanvas(size) {
    var cv = document.createElement('canvas'); cv.width = cv.height = size;
    var ctx = cv.getContext('2d');
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, size, size);
    ctx.globalCompositeOperation = 'lighter';
    var mw = size * 0.52, mh = mw * MARK_BOX[3] / MARK_BOX[2];
    drawMark(ctx, (size - mw) / 2, (size - mh) / 2, mw, '#ff0000', '#00ff00');
    return cv;
  }

  function texture(gl, canvas, aniso) {
    var t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    return t;
  }

  /* ---------------- scena ---------------- */
  function Zoetrope(canvas, opts) {
    opts = opts || {};
    var gl = canvas.getContext('webgl2', { alpha: false, premultipliedAlpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.preserve });
    if (!gl) throw new Error('WebGL2 nije dostupan');
    this.gl = gl; this.canvas = canvas; this.lost = false;
    this.small = Math.min(window.innerWidth, window.innerHeight) < 700;
    this.maxDpr = opts.maxDpr || (this.small ? 1.5 : 1.75);
    this.cam = { x: 0, y: CYL.H + 18, z: 0, yaw: 0, pitch: Math.PI / 2, pan: 0, roll: 0, fov: 55 };
    this.prevCam = null; this.camVel = [0, 0, 0];
    this.orange = ORANGE_RGB;
    this.src = { index: -1, cell: [0, 0, 0.25, 1 / 6], hide: 0 };
    this.bright = 1;
    // efekti (main.js ih mijenja prema brzini i događajima)
    this.fx = { blur: 0, spin: 0, pan: [0, 0], ca: 0.0012, bloom: 0.38, rays: 0.5, flare: 0.24, exposure: 1.0, vignette: 0.6, grain: 0.04, sat: 0.62,
      flash: 0, flashCol: ORANGE_RGB.slice(), glitch: 0, wind: 6, streak: 0.045, dust: 1, width: 1.6, spill: ORANGE_RGB.slice(), spillAmt: 0 };
    this.rise = 0;

    var hf = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
    this.hdr = !!hf;
    gl.getExtension('OES_texture_float_linear');
    this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');

    this.pPanel = program(gl, PANEL_VS, PANEL_FS, ['aParam', 'aUV', 'aCell', 'aExtra']);
    this.pFloor = program(gl, FLOOR_VS, FLOOR_FS, ['aPos']);
    this.pRing = program(gl, RING_VS, RING_FS, ['aPos', 'aUv', 'aBand']);
    this.pDust = program(gl, DUST_VS, DUST_FS, ['aSeed', 'aCorner']);
    this.pDown = program(gl, QUAD_VS, DOWN_FS, ['aPos']);
    this.pUp = program(gl, QUAD_VS, UP_FS, ['aPos']);
    this.pComp = program(gl, QUAD_VS, COMP_FS, ['aPos']);
    this.pRays = program(gl, QUAD_VS, RAYS_FS, ['aPos']);
    this.pFlare = program(gl, QUAD_VS, FLARE_FS, ['aPos']);

    // sadržaj: usluge i koraci rada (iz index.html preko main.js)
    var services = (opts.services && opts.services.length ? opts.services : DEFAULT_SERVICES).filter(function (s) { return s && s.short; });
    var steps = opts.steps && opts.steps.length ? opts.steps : DEFAULT_STEPS;
    var screens = services.slice(0, 9).map(function (s, i) {
      var sp = SCREENS[s.key] || { theme: ['k', 'o', 'w'][i % 3], deco: FALLBACK_DECOS[i % FALLBACK_DECOS.length] };
      return { theme: sp.theme, deco: sp.deco, title: s.short };
    });
    var brand = BRAND_SCREENS.map(function (b, i) { return { theme: b.theme, deco: b.deco, title: i === 1 && opts.slogan ? opts.slogan + '.' : b.title }; });
    while (screens.length < 9) screens.push(brand[screens.length % 3]);
    this.screens = screens.concat(brand);                    // 12 ekrana za ćelije 12–23

    // ekrani: atlas sa slikama projekata (ćelije 0–11) i ekranima usluga (12–23)
    var maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    this.atlas = new Atlas(Math.min(opts.atlas || (this.small ? 1024 : 2048), Math.floor(maxTex * 0.75)));
    this.atlas.drawScreens(this.screens);
    this.tex = gl.createTexture();
    this.upload();

    // LED trake: 0 = traka u sobi, 1–6 = spratovi, 7–8 = prsteni s uslugama oko otvora
    var names = services.map(function (s) { return s.short.toUpperCase(); }), half = Math.ceil(names.length / 2);
    var bands = [{ type: 'wall', row: CYL.baseRow, kind: 'line', items: [(opts.slogan || 'Digitalizujemo vaš biznis').toUpperCase()], ink: 'w', sep: 'o', v0: 0.24, v1: 0.76, speed: 26, fade: 14 }];
    CYL.floorRows.forEach(function (row, i) {
      var st = steps[i] || { name: '', text: '' };
      bands.push({ type: 'wall', row: row, kind: 'floor', num: String(i + 1).padStart(2, '0'), name: String(st.name).toUpperCase(), sub: String(st.text), v0: 0.15, v1: 0.85, speed: 0, fade: 16 });
    });
    bands.push({ type: 'dial', r0: CYL.dial[0][0], r1: CYL.dial[0][1], kind: 'line', items: names.slice(0, half), ink: 'o', sep: 'w', v0: 0.2, v1: 0.8, speed: 16, fade: 40 });
    bands.push({ type: 'dial', r0: CYL.dial[1][0], r1: CYL.dial[1][1], kind: 'line', items: names.slice(half), ink: 'o', sep: 'w', v0: 0.2, v1: 0.8, speed: -12, fade: 40 });
    this.bands = bands;
    this.textAtlas = new TextAtlas(bands, this.small);
    this.ttex = texture(gl, this.textAtlas.canvas, this.aniso);
    this.bandA = new Float32Array(bands.length * 4); this.bandB = new Float32Array(bands.length * 4);
    this.bandBright = new Float32Array(bands.length); this.bandBright.fill(1);
    this.bandPhase = new Float32Array(bands.length);
    this.motion = opts.motion !== false;
    bands.forEach(function (b, i) { this.bandB.set([b.v0, b.v1, b.fade, b.type === 'dial' ? 1 : 0], i * 4); }, this);

    // DA znak na podu
    this.mtex = texture(gl, makeMarkCanvas(this.small ? 512 : 1024), null);

    // ekrani na zidu
    var arr = [], r = rng(31), atlas = this.atlas, cellCount = ATLAS_COLS * ATLAS_ROWS;
    var wallSlots = [];
    this.panels = [];
    for (var row = 0; row < CYL.rows; row++) {
      var yc = (row + 0.5) * CYL.rowH, half2 = CYL.rowH * (1 - CYL.gapY) / 2;
      var off = (row % 2) * CYL.step * 0.5;
      for (var col = 0; col < CYL.cols; col++) {
        var t0 = col * CYL.step + off + CYL.step * CYL.gapA / 2, t1 = t0 + CYL.step * (1 - CYL.gapA);
        var idx = row * CYL.cols + col;
        this.panels.push({ t0: t0, t1: t1, y0: yc - half2, y1: yc + half2, led: ledRow(row) });
        var pick = r();
        var cellIdx = pick < 0.56 ? Math.floor(r() * IMAGE_CELLS) : (pick < 0.88 ? PLAIN0 + Math.floor(r() * (cellCount - PLAIN0)) : IMAGE_CELLS + Math.floor(r() * TITLED));
        var rnd = r();
        if (ledRow(row)) continue;
        // zid usluga: ekrani ispred kamere nakon doskoka (redovi 1 i 2)
        var tc = (t0 + t1) / 2, dRoom = Math.atan2(Math.sin(tc - CYL.roomYaw), Math.cos(tc - CYL.roomYaw));
        if ((row === 1 || row === 2) && Math.abs(dRoom) < 1.32) { wallSlots.push({ row: row, d: dRoom, start: arr.length }); rnd = 0.2 + 0.8 * (0.6 + 0.4 * r()); }
        var cell = atlas.rect(cellIdx);
        for (var s = 0; s < CYL.seg; s++) {
          var u0 = s / CYL.seg, u1 = (s + 1) / CYL.seg, ta = t0 + (t1 - t0) * u0, tb = t0 + (t1 - t0) * u1;
          var V = [[ta, yc + half2, u0, 0], [tb, yc + half2, u1, 0], [tb, yc - half2, u1, 1], [ta, yc + half2, u0, 0], [tb, yc - half2, u1, 1], [ta, yc - half2, u0, 1]];
          for (var k = 0; k < 6; k++) arr.push(V[k][0], V[k][1], yc, V[k][2], V[k][3], cell[0], cell[1], cell[2], cell[3], rnd, idx);
        }
      }
    }
    // poredaj zid usluga: gornji red lijevo → desno, pa donji (ekrani usluga, pa DA znak)
    wallSlots.sort(function (a, b) { return b.row - a.row || a.d - b.d; });
    var order = [];
    for (var q = 0; q < Math.min(9, services.length); q++) order.push(IMAGE_CELLS + q);
    order.push(IMAGE_CELLS + 9, IMAGE_CELLS + 10, IMAGE_CELLS + 11);
    wallSlots.forEach(function (sl, n) {
      var c2 = atlas.rect(order[n % order.length]);
      for (var v2 = 0; v2 < CYL.seg * 6; v2++) { var o2 = sl.start + v2 * 11 + 5; arr[o2] = c2[0]; arr[o2 + 1] = c2[1]; arr[o2 + 2] = c2[2]; arr[o2 + 3] = c2[3]; }
    });
    this.count = arr.length / 11;
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
    var vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
    var st = 44;
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, st, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, st, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, st, 20);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 2, gl.FLOAT, false, st, 36);

    // LED trake: geometrija (zid okna ili prsten oko otvora)
    var NSEG = this.small ? 128 : 192, bArr = [], self = this;
    this.wallBandVerts = 0;
    bands.forEach(function (b, bi) {
      for (var sg = 0; sg < NSEG; sg++) {
        var a0 = sg / NSEG * TAU, a1 = (sg + 1) / NSEG * TAU, u0 = sg / NSEG * b.C, u1 = (sg + 1) / NSEG * b.C, P;
        if (b.type === 'wall') {
          var yT = (b.row + 1) * CYL.rowH, yB = b.row * CYL.rowH, R = CYL.R;
          P = [[R * Math.sin(a0), yT, -R * Math.cos(a0)], [R * Math.sin(a1), yT, -R * Math.cos(a1)], [R * Math.sin(a1), yB, -R * Math.cos(a1)], [R * Math.sin(a0), yB, -R * Math.cos(a0)]];
        } else {
          var y = CYL.H + 0.02;
          P = [[b.r1 * Math.sin(a0), y, -b.r1 * Math.cos(a0)], [b.r1 * Math.sin(a1), y, -b.r1 * Math.cos(a1)], [b.r0 * Math.sin(a1), y, -b.r0 * Math.cos(a1)], [b.r0 * Math.sin(a0), y, -b.r0 * Math.cos(a0)]];
        }
        [[0, u0, 0], [1, u1, 0], [2, u1, 1], [0, u0, 0], [2, u1, 1], [3, u0, 1]].forEach(function (q) { bArr.push(P[q[0]][0], P[q[0]][1], P[q[0]][2], q[1], q[2], bi); });
      }
      if (b.type === 'wall') self.wallBandVerts += NSEG * 6;
    });
    this.bandVerts = bArr.length / 6;
    this.bandVao = gl.createVertexArray(); gl.bindVertexArray(this.bandVao);
    var bb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(bArr), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 24, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 24, 20);

    // pod
    this.floorVao = gl.createVertexArray(); gl.bindVertexArray(this.floorVao);
    var fb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, fb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    // čestice
    var nDust = opts.dust || (this.small ? 900 : 1800), dr = rng(77), dArr = [];
    var corners = [[0, -1], [0, 1], [1, 1], [0, -1], [1, 1], [1, -1]];
    for (var di = 0; di < nDust; di++) {
      var sd = [dr(), dr(), dr(), dr()];
      for (var ck = 0; ck < 6; ck++) dArr.push(sd[0], sd[1], sd[2], sd[3], corners[ck][0], corners[ck][1]);
    }
    this.dustCount = dArr.length / 6;
    this.dustVao = gl.createVertexArray(); gl.bindVertexArray(this.dustVao);
    var db = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, db); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(dArr), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 24, 16);
    // ekranski trougao
    this.triVao = gl.createVertexArray(); gl.bindVertexArray(this.triVao);
    var tb2 = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, tb2);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    this.panelSize = [CYL.R * CYL.step * (1 - CYL.gapA), CYL.rowH * (1 - CYL.gapY)];

    gl.disable(gl.DEPTH_TEST);
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); self.lost = true; if (opts.onLost) opts.onLost(); });
    this.targets = null;
    this.resize();
  }

  Zoetrope.prototype.upload = function () {
    var gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.atlas.canvas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(this.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  };

  Zoetrope.prototype.loadImages = function (urls) {
    var self = this;
    if (!urls.length || location.protocol === 'file:') return Promise.resolve(false);
    return Promise.all(urls.slice(0, IMAGE_CELLS).map(function (u) {
      return new Promise(function (res) {
        var img = new Image(); img.decoding = 'async';
        img.onload = function () { (img.decode ? img.decode() : Promise.resolve()).then(function () { res(img); }, function () { res(img); }); };
        img.onerror = function () { res(null); };
        img.src = u;
      });
    })).then(function (imgs) {
      imgs = imgs.filter(Boolean);
      if (!imgs.length || self.lost) return false;
      var list = []; for (var i = 0; i < IMAGE_CELLS; i++) list.push(imgs[i % imgs.length]);
      try { self.atlas.drawImages(list); self.upload(); return true; } catch (e) { return false; }
    });
  };

  // poravnaj tekst trake tako da sredina sadržaja stoji na uglu theta (radijani) — za sprat koji kamera prolazi
  Zoetrope.prototype.alignBand = function (i, theta) {
    var b = this.bands[i]; if (!b || b.type !== 'wall') return;
    var cc = b.kind === 'floor' ? b.contentW / 2 : b.itemW[0] / 2;
    var uc = (((theta % TAU) + TAU) % TAU) / TAU * b.C;
    this.bandPhase[i] = (((cc - uc) % b.unit) + b.unit) % b.unit;
  };
  // ugaona širina sadržaja trake (radijani): koliko kamera treba preći da pročita cijeli sprat
  Zoetrope.prototype.bandSpan = function (i) {
    var b = this.bands[i]; if (!b || b.type !== 'wall') return 0;
    return (b.kind === 'floor' ? b.contentW : b.itemW[0]) / b.C * TAU;
  };
  Zoetrope.prototype.cellOf = function (imageIndex) { return this.atlas.rect(imageIndex % IMAGE_CELLS); };

  function makeTarget(gl, w, h, hdr) {
    var tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (hdr) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    var fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    var ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return ok ? { tex: tex, fbo: fbo, w: w, h: h } : null;
  }
  function freeTarget(gl, t) { if (t) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fbo); } }

  Zoetrope.prototype.resize = function () {
    var gl = this.gl;
    var dpr = Math.min(window.devicePixelRatio || 1, this.maxDpr);
    var w = Math.round(window.innerWidth * dpr), h = Math.round(window.innerHeight * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    this.cssW = window.innerWidth; this.cssH = window.innerHeight; this.aspect = this.cssW / this.cssH;
    if (this.targets && this.targets.w === w && this.targets.h === h) return;
    if (this.targets) { var old = this.targets; [old.scene, old.light, old.rays, old.flare].concat(old.blur).forEach(function (t) { freeTarget(gl, t); }); }
    var hdr = this.hdr, scene = makeTarget(gl, w, h, hdr);
    if (!scene && hdr) { this.hdr = hdr = false; scene = makeTarget(gl, w, h, false); }
    var blur = [], bw = w, bh = h, levels = this.small ? 4 : 5;
    for (var i = 0; i < levels; i++) { bw = Math.max(1, bw >> 1); bh = Math.max(1, bh >> 1); blur.push(makeTarget(gl, bw, bh, hdr)); }
    var qw = Math.max(1, w >> 2), qh = Math.max(1, h >> 2);
    this.targets = { w: w, h: h, scene: scene, blur: blur, light: makeTarget(gl, qw, qh, hdr), rays: makeTarget(gl, qw, qh, hdr), flare: makeTarget(gl, qw, qh, hdr) };
  };

  Zoetrope.prototype.matrices = function () {
    var c = this.cam;
    this.proj = M.persp(c.fov * Math.PI / 180, this.aspect, 0.1, 260);
    this.view = M.mul(M.mul(M.mul(M.mul(M.rz(c.roll || 0), M.ry(c.pan || 0)), M.rx(c.pitch)), M.ry(c.yaw)), M.trans(-c.x, -c.y, -c.z));
    this.vp = M.mul(this.proj, this.view);
  };

  Zoetrope.prototype.project = function (x, y, z) {
    var m = this.vp, cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13], cw = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (cw <= 0.05) return null;
    return [(cx / cw * 0.5 + 0.5) * this.cssW, (1 - (cy / cw * 0.5 + 0.5)) * this.cssH];
  };
  Zoetrope.prototype.panelQuad = function (index) {
    var p = this.panels[index]; if (!p) return null;
    var R = CYL.R, self = this;
    var pt = function (t, y) { return self.project(R * Math.sin(t), y, -R * Math.cos(t)); };
    var q = [pt(p.t0, p.y1), pt(p.t1, p.y1), pt(p.t1, p.y0), pt(p.t0, p.y0)];
    return q.every(Boolean) ? q : null;
  };
  Zoetrope.prototype.panelAt = function (row, theta) {
    var off = (row % 2) * CYL.step * 0.5;
    var col = Math.round((theta - off - CYL.step / 2) / CYL.step);
    col = ((col % CYL.cols) + CYL.cols) % CYL.cols;
    return row * CYL.cols + col;
  };

  Zoetrope.prototype.pass = function (prog, target) {
    var gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fbo : null);
    gl.viewport(0, 0, target ? target.w : this.canvas.width, target ? target.h : this.canvas.height);
    gl.useProgram(prog.p);
    gl.bindVertexArray(this.triVao);
  };

  Zoetrope.prototype.drawFloor = function (time, lightOnly) {
    var gl = this.gl, F = this.pFloor, fx = this.fx;
    gl.useProgram(F.p);
    gl.uniformMatrix4fv(F.u.uProj, false, this.proj); gl.uniformMatrix4fv(F.u.uView, false, this.view);
    gl.uniform1f(F.u.uR, CYL.R * 0.998); gl.uniform3fv(F.u.uOrange, this.orange); gl.uniform1f(F.u.uTime, time);
    gl.uniform3fv(F.u.uSpill, fx.spill); gl.uniform1f(F.u.uSpillAmt, fx.spillAmt); gl.uniform1f(F.u.uLightOnly, lightOnly ? 1 : 0);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.mtex); gl.uniform1i(F.u.uMark, 0);
    gl.bindVertexArray(this.floorVao); gl.drawArrays(gl.TRIANGLES, 0, 6);
  };

  Zoetrope.prototype.drawBands = function (time) {
    var gl = this.gl, Rg = this.pRing, TA = this.textAtlas, c = this.cam;
    for (var i = 0; i < this.bands.length; i++) {
      var b = this.bands[i];
      this.bandA[i * 4] = b.unit; this.bandA[i * 4 + 1] = this.motion ? b.speed : 0; this.bandA[i * 4 + 2] = b.base; this.bandA[i * 4 + 3] = this.bandBright[i];
    }
    gl.useProgram(Rg.p);
    gl.uniformMatrix4fv(Rg.u.uProj, false, this.proj); gl.uniformMatrix4fv(Rg.u.uView, false, this.view);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.ttex); gl.uniform1i(Rg.u.uText, 0);
    gl.uniform2f(Rg.u.uTexSize, TA.TW, TA.TH); gl.uniform1f(Rg.u.uRH, TA.RH); gl.uniform1f(Rg.u.uMG, TA.MG); gl.uniform1f(Rg.u.uPer, TA.P);
    gl.uniform1f(Rg.u.uTime, time); gl.uniform3fv(Rg.u.uOrange, this.orange);
    gl.uniform4fv(Rg.u['uBandA[0]'], this.bandA); gl.uniform4fv(Rg.u['uBandB[0]'], this.bandB); gl.uniform1fv(Rg.u['uBandP[0]'], this.bandPhase);
    gl.bindVertexArray(this.bandVao);
    gl.drawArrays(gl.TRIANGLES, 0, this.wallBandVerts);
    if (c.y > CYL.H - 0.3) gl.drawArrays(gl.TRIANGLES, this.wallBandVerts, this.bandVerts - this.wallBandVerts);
  };

  // time: sekunde, dt: sekunde od prošlog kadra
  Zoetrope.prototype.render = function (time, dt) {
    if (this.lost || !this.targets || !this.targets.scene) return;
    var gl = this.gl, c = this.cam, fx = this.fx, T = this.targets;
    time = time || 0; dt = dt || 0;
    this.matrices();
    if (this.prevCam && dt > 0) {
      var k = 1 - Math.exp(-dt * 10);
      for (var a = 0; a < 3; a++) {
        var v = ([c.x, c.y, c.z][a] - this.prevCam[a]) / dt;
        this.camVel[a] += (Math.max(-160, Math.min(160, v)) - this.camVel[a]) * k;
      }
    }
    this.prevCam = [c.x, c.y, c.z];
    this.rise += (fx.wind || 0) * dt;

    // 1) scena: pod, ekrani, LED trake, čestice
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.scene.fbo);
    gl.viewport(0, 0, T.w, T.h);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.drawFloor(time);
    var P = this.pPanel;
    gl.useProgram(P.p);
    gl.uniformMatrix4fv(P.u.uProj, false, this.proj); gl.uniformMatrix4fv(P.u.uView, false, this.view);
    gl.uniform1f(P.u.uR, CYL.R);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.uniform1i(P.u.uAtlas, 0);
    gl.uniform2fv(P.u.uPanel, this.panelSize); gl.uniform1f(P.u.uRadius, 0.1); gl.uniform1f(P.u.uBright, this.bright); gl.uniform1f(P.u.uSat, fx.sat);
    gl.uniform1f(P.u.uSrcIndex, this.src.index); gl.uniform4fv(P.u.uSrcCell, this.src.cell); gl.uniform1f(P.u.uSrcHide, this.src.hide);
    gl.uniform3fv(P.u.uOrange, this.orange); gl.uniform3f(P.u.uCam, c.x, c.y, c.z);
    gl.uniform1f(P.u.uTime, time); gl.uniform1f(P.u.uScan, 64);
    gl.bindVertexArray(this.vao); gl.drawArrays(gl.TRIANGLES, 0, this.count);
    this.drawBands(time);
    if (fx.dust > 0.001) {
      gl.blendFunc(gl.ONE, gl.ONE);
      var D = this.pDust;
      gl.useProgram(D.p);
      gl.uniformMatrix4fv(D.u.uProj, false, this.proj); gl.uniformMatrix4fv(D.u.uView, false, this.view);
      gl.uniform2f(D.u.uRes, T.w, T.h); gl.uniform1f(D.u.uTime, time); gl.uniform1f(D.u.uWind, fx.wind); gl.uniform1f(D.u.uRise, this.rise);
      gl.uniform1f(D.u.uStreak, fx.streak); gl.uniform1f(D.u.uH, CYL.H); gl.uniform1f(D.u.uR, CYL.R);
      gl.uniform3fv(D.u.uCamVel, this.camVel); gl.uniform1f(D.u.uWidth, fx.width * (T.h / 900));
      gl.uniform1f(D.u.uDust, fx.dust);
      gl.bindVertexArray(this.dustVao); gl.drawArrays(gl.TRIANGLES, 0, this.dustCount);
    }

    // 2) izvor zraka: samo znak na podu (u četvrtini rezolucije)
    var rays = fx.rays > 0.001 && T.light && T.rays;
    if (rays) {
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, T.light.fbo);
      gl.viewport(0, 0, T.light.w, T.light.h);
      gl.clear(gl.COLOR_BUFFER_BIT);
      this.drawFloor(time, true);
    }
    gl.disable(gl.BLEND);

    // 3) sjaj (bloom): prefilter + spuštanje
    var B = T.blur, Dn = this.pDown, Up = this.pUp, i;
    var srcTex = T.scene.tex, srcW = T.w, srcH = T.h;
    for (i = 0; i < B.length; i++) {
      this.pass(Dn, B[i]);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, srcTex); gl.uniform1i(Dn.u.uTex, 0);
      gl.uniform2f(Dn.u.uTexel, 1 / srcW, 1 / srcH);
      gl.uniform1f(Dn.u.uPrefilter, i === 0 ? 1 : 0); gl.uniform1f(Dn.u.uThreshold, this.hdr ? 0.62 : 0.5); gl.uniform1f(Dn.u.uKnee, 0.3);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      srcTex = B[i].tex; srcW = B[i].w; srcH = B[i].h;
    }
    // 4) anamorfni odsjaj iz 1/4 nivoa (prije podizanja, da ostane tanak)
    var flare = fx.flare > 0.001 && T.flare && B.length > 1;
    if (flare) {
      var Fl = this.pFlare;
      this.pass(Fl, T.flare);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, B[1].tex); gl.uniform1i(Fl.u.uTex, 0);
      gl.uniform1f(Fl.u.uStep, 0.0085);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    // 5) zrake svjetla prema izvoru (centar poda na ekranu)
    if (rays) {
      var Rp = this.pRays, lp = this.projectUv(0, 0, 0);
      this.pass(Rp, T.rays);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.light.tex); gl.uniform1i(Rp.u.uTex, 0);
      gl.uniform2f(Rp.u.uLight, lp[0], lp[1]); gl.uniform1f(Rp.u.uDensity, 0.9); gl.uniform1f(Rp.u.uDecay, 0.965);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    // 6) sjaj: podizanje
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (i = B.length - 1; i > 0; i--) {
      this.pass(Up, B[i - 1]);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, B[i].tex); gl.uniform1i(Up.u.uTex, 0);
      gl.uniform2f(Up.u.uTexel, 1 / B[i].w, 1 / B[i].h); gl.uniform1f(Up.u.uScale, 1.0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.disable(gl.BLEND);

    // 7) kompozit na ekran
    var C = this.pComp;
    this.pass(C, null);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.scene.tex); gl.uniform1i(C.u.uScene, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, B[0].tex); gl.uniform1i(C.u.uBloom, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, rays ? T.rays.tex : B[0].tex); gl.uniform1i(C.u.uRays, 2);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, flare ? T.flare.tex : B[0].tex); gl.uniform1i(C.u.uFlare, 3);
    gl.uniform2f(C.u.uRes, this.canvas.width, this.canvas.height);
    gl.uniform2f(C.u.uCenter, 0.5, 0.5);
    gl.uniform1f(C.u.uBloomStr, fx.bloom); gl.uniform1f(C.u.uRaysStr, rays ? fx.rays : 0); gl.uniform1f(C.u.uFlareStr, flare ? fx.flare : 0);
    gl.uniform1f(C.u.uExposure, fx.exposure);
    gl.uniform1f(C.u.uBlur, fx.blur); gl.uniform1f(C.u.uSpin, fx.spin); gl.uniform2f(C.u.uPan, fx.pan[0], fx.pan[1]);
    gl.uniform1f(C.u.uCA, fx.ca); gl.uniform1f(C.u.uVignette, fx.vignette); gl.uniform1f(C.u.uGlitch, fx.glitch);
    gl.uniform1f(C.u.uGrain, fx.grain); gl.uniform1f(C.u.uTime, time); gl.uniform1f(C.u.uFlash, fx.flash); gl.uniform3fv(C.u.uFlashCol, fx.flashCol);
    var moving = Math.abs(fx.blur) + Math.abs(fx.spin) + Math.abs(fx.pan[0]) + Math.abs(fx.pan[1]) > 0.002;
    gl.uniform1i(C.u.uTaps, moving ? (this.small ? 7 : 11) : 1);
    gl.uniform3f(C.u.uBgA, 0.02, 0.017, 0.015); gl.uniform3f(C.u.uBgB, 0.003, 0.003, 0.003);
    gl.uniform3f(C.u.uFlareCol, 1.0, 0.52, 0.26);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0);
  };

  // tačka u prostoru → uv koordinate ekrana (0..1, y prema gore), ograničeno
  Zoetrope.prototype.projectUv = function (x, y, z) {
    var m = this.vp, cx = m[0] * x + m[4] * y + m[8] * z + m[12], cy = m[1] * x + m[5] * y + m[9] * z + m[13], cw = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (cw <= 0.05) return [0.5, -1.5];
    var u = cx / cw * 0.5 + 0.5, v = cy / cw * 0.5 + 0.5;
    return [Math.max(-1.5, Math.min(2.5, u)), Math.max(-1.5, Math.min(2.5, v))];
  };

  window.DAZoetrope = {
    CYL: CYL,
    ORANGE: ORANGE_RGB,
    supported: function () {
      try { var c = document.createElement('canvas'); return !!(window.WebGL2RenderingContext && c.getContext('webgl2')); } catch (e) { return false; }
    },
    create: function (canvas, opts) { return new Zoetrope(canvas, opts); },
    hexToRgb: hexToRgb
  };
})();

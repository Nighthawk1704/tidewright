// GLSL chunks shared by sky + sea so reflections match the sky exactly.
export const SKY_UNIFORMS = /* glsl */ `
uniform float uTime;
uniform float uNight;      // 1 = night, 0 = dawn
uniform vec3 uMoonDir;
uniform float uMoonGlow;
uniform vec3 uSunDir;
uniform vec3 uZenithN, uHorizonN, uZenithD, uHorizonD, uMoonCol, uSunCol;
`;

export const NOISE = /* glsl */ `
float hash21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x), mix(hash21(i+vec2(0,1)),hash21(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<5;i++){ s+=a*vnoise(p); p*=2.03; a*=.5; } return s; }
`;

export const SKY_FN = /* glsl */ `
vec3 skyColor(vec3 d){
  float h = max(d.y, 0.0);
  vec3 night = mix(uHorizonN, uZenithN, pow(h, 0.42));
  vec3 dawn  = mix(uHorizonD, uZenithD, pow(h, 0.55));
  float sd = max(dot(d, uSunDir), 0.0);
  dawn += uSunCol * (pow(sd, 6.0) * 0.22 + pow(sd, 64.0) * 0.4);
  // low warm band hugging the horizon at dawn
  dawn += uSunCol * 0.12 * exp(-h * 9.0);
  vec3 col = mix(dawn, night, uNight);
  float md = max(dot(d, uMoonDir), 0.0);
  col += uMoonCol * (pow(md, 140.0) * 0.22 + pow(md, 12.0) * 0.03) * uMoonGlow * uNight;
  return col;
}
`;

export const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main(){
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww; // pin to far plane
}`;

export const SKY_FRAG = /* glsl */ `
${SKY_UNIFORMS}
uniform float uStars;
varying vec3 vDir;
${NOISE}
${SKY_FN}
float starLayer(vec3 d, float scale, float thresh){
  vec2 uv = vec2(atan(d.z, d.x) * 1.6, d.y * 2.2) * scale;
  vec2 id = floor(uv), f = fract(uv) - .5;
  float h = hash21(id);
  vec2 o = vec2(hash21(id + 7.1), hash21(id + 3.7)) - .5;
  float s = smoothstep(.09, 0., length(f - o * .7)) * step(thresh, h);
  float tw = .6 + .4 * sin(uTime * (1.5 + h * 4.) + h * 40.);
  return s * tw * (h - thresh) / (1. - thresh);
}
void main(){
  vec3 d = normalize(vDir);
  vec3 col = skyColor(d);
  float horizonFade = smoothstep(0.0, 0.25, d.y);
  float st = starLayer(d, 26., .965) * 2.2 + starLayer(d, 60., .955) * 1.1;
  col += vec3(.85, .9, 1.) * st * horizonFade * uStars * uNight;
  // faint high cloud veils
  float cl = fbm(vec2(atan(d.z, d.x) * 3., d.y * 9.) + vec2(uTime * .004, 0.));
  col = mix(col, col * 1.18 + vec3(.012, .014, .02) * uNight, smoothstep(.55, .9, cl) * horizonFade * .6);
  // moon disc with maria + limb darkening
  float ang = acos(clamp(dot(d, uMoonDir), -1., 1.));
  float R = 0.052;
  if (ang < R * 1.02) {
    vec3 up = vec3(0., 1., 0.);
    vec3 tx = normalize(cross(up, uMoonDir)), ty = cross(uMoonDir, tx);
    vec2 p = vec2(dot(d - uMoonDir, tx), dot(d - uMoonDir, ty)) / R;
    float r = length(p);
    float limb = sqrt(max(0., 1. - r * r));
    float maria = fbm(p * 2.3 + 4.) * .55 + fbm(p * 7. + 1.) * .25;
    vec3 m = uMoonCol * (0.75 + 0.45 * limb) * (1.05 - smoothstep(.45, .8, maria) * .35);
    float edge = smoothstep(1.02, .96, r);
    col = mix(col, m * (0.28 + 0.55 * uMoonGlow), edge * mix(.35, 1., uNight));
  }
  gl_FragColor = vec4(col, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const SEA_VERT = /* glsl */ `
uniform float uTime, uWaveAmp, uTide;
uniform sampler2D uRipple;
uniform vec4 uRippleBounds; // minX, minZ, sizeX, sizeZ
varying vec3 vWorld;
float waves(vec2 p, float t){
  float h = 0.;
  h += sin(dot(p, vec2(0.12, 0.31)) * 1.0 + t * 0.9) * 0.36;
  h += sin(dot(p, vec2(-0.27, 0.19)) * 1.3 + t * 1.15) * 0.22;
  h += sin(dot(p, vec2(0.41, -0.05)) * 1.7 + t * 1.5) * 0.12;
  h += sin(dot(p, vec2(0.07, 0.63)) * 2.3 + t * 1.9) * 0.07;
  return h;
}
float rippleH(vec2 xz){
  vec2 uv = (xz - uRippleBounds.xy) / uRippleBounds.zw;
  if (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) return 0.;
  vec2 e = smoothstep(0., .08, uv) * smoothstep(1., .92, uv);
  return texture2D(uRipple, uv).r * e.x * e.y;
}
void main(){
  vec4 w = modelMatrix * vec4(position, 1.);
  w.y += waves(w.xz, uTime) * uWaveAmp + rippleH(w.xz) * 0.22 + uTide;
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

export const SEA_FRAG = /* glsl */ `
${SKY_UNIFORMS}
uniform float uWaveAmp, uBiolum, uAudio;
uniform sampler2D uRipple;
uniform vec4 uRippleBounds;
uniform vec3 uDeepN, uDeepD, uGlass, uEmber;
uniform vec3 uLanternPos[8];
uniform float uLanternI[8];
varying vec3 vWorld;
${NOISE}
${SKY_FN}
float waves(vec2 p, float t){
  float h = 0.;
  h += sin(dot(p, vec2(0.12, 0.31)) * 1.0 + t * 0.9) * 0.36;
  h += sin(dot(p, vec2(-0.27, 0.19)) * 1.3 + t * 1.15) * 0.22;
  h += sin(dot(p, vec2(0.41, -0.05)) * 1.7 + t * 1.5) * 0.12;
  h += sin(dot(p, vec2(0.07, 0.63)) * 2.3 + t * 1.9) * 0.07;
  // fine chop (fragment only) — scales with the sea's energy
  h += (vnoise(p * 1.7 + t * vec2(.3, .5)) - .5) * 0.10;
  h += (vnoise(p * 4.1 - t * vec2(.6, .2)) - .5) * 0.035;
  return h;
}
vec2 rippleUV(vec2 xz){ return (xz - uRippleBounds.xy) / uRippleBounds.zw; }
float rippleH(vec2 xz){
  vec2 uv = rippleUV(xz);
  if (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) return 0.;
  vec2 e = smoothstep(0., .08, uv) * smoothstep(1., .92, uv);
  return texture2D(uRipple, uv).r * e.x * e.y;
}
float H(vec2 p){ return waves(p, uTime) * max(uWaveAmp, 0.06) + rippleH(p) * 0.22; }
void main(){
  vec2 p = vWorld.xz;
  float dist = length(cameraPosition.xz - p);
  float eps = 0.04 + dist * 0.004;
  float h0 = H(p);
  vec3 N = normalize(vec3(h0 - H(p + vec2(eps, 0.)), eps, h0 - H(p + vec2(0., eps))));
  N = normalize(mix(N, vec3(0., 1., 0.), smoothstep(30., 220., dist))); // calm the far field (anti-alias)
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 R = reflect(-V, N); R.y = abs(R.y);
  float F = 0.02 + 0.98 * pow(1. - max(dot(N, V), 0.), 5.);
  vec3 refl = skyColor(R);
  float md = max(dot(R, uMoonDir), 0.);
  refl += uMoonCol * (pow(md, 900.) * 22. + pow(md, 60.) * 0.55) * uMoonGlow * uNight;
  float sd = max(dot(R, uSunDir), 0.);
  refl += uSunCol * (pow(sd, 700.) * 26. + pow(sd, 40.) * 0.4) * (1. - uNight);
  vec3 deep = mix(uDeepD, uDeepN, uNight);
  float crest = clamp(h0 * 1.6 + .3, 0., 1.);
  deep += uGlass * crest * 0.025 * uWaveAmp;
  vec3 col = mix(deep, refl, F);
  // bioluminescent ripple light
  vec2 ruv = rippleUV(p);
  float rg = 0.;
  if (ruv.x > 0. && ruv.y > 0. && ruv.x < 1. && ruv.y < 1.) {
    vec2 px = vec2(1.0 / 256.);
    float a = texture2D(uRipple, ruv + vec2(px.x, 0.)).r - texture2D(uRipple, ruv - vec2(px.x, 0.)).r;
    float b = texture2D(uRipple, ruv + vec2(0., px.y)).r - texture2D(uRipple, ruv - vec2(0., px.y)).r;
    rg = clamp(length(vec2(a, b)) * 2.6, 0., 1.2);
    rg = rg * rg; // only the steep crest lines glow
  }
  col += uGlass * rg * uBiolum * (0.8 + uAudio * 0.6);
  // lanterns: reflected streaks + warm pools on the water
  for (int i = 0; i < 8; i++) {
    float I = uLanternI[i];
    if (I <= 0.001) continue;
    vec3 L = uLanternPos[i] - vWorld; float d = length(L); vec3 Ld = L / d;
    float s = pow(max(dot(R, Ld), 0.), 160.) * 5. + pow(max(dot(R, Ld), 0.), 18.) * 0.07;
    float pool = exp(-length(L.xz) * 1.3) * 0.16;
    col += uEmber * I * (s + pool) / (1. + d * 0.06);
  }
  // horizon haze → sky
  float fogT = smoothstep(40., 300., dist);
  vec3 hz = skyColor(normalize(vec3(-V.x, 0.015, -V.z)));
  col = mix(col, hz, fogT);
  gl_FragColor = vec4(col, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const SIM_VERT = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
export const SIM_FRAG = /* glsl */ `
uniform sampler2D uPrev;
uniform vec2 uTexel;
uniform vec4 uDrops[8]; // xy=uv, z=radius(uv), w=strength
uniform int uDropCount;
uniform float uDamping;
varying vec2 vUv;
void main(){
  vec4 c = texture2D(uPrev, vUv);
  float n = texture2D(uPrev, vUv + vec2(uTexel.x, 0.)).r + texture2D(uPrev, vUv - vec2(uTexel.x, 0.)).r
          + texture2D(uPrev, vUv + vec2(0., uTexel.y)).r + texture2D(uPrev, vUv - vec2(0., uTexel.y)).r;
  float h = (n * 0.5 - c.g) * uDamping;
  for (int i = 0; i < 8; i++) {
    if (i >= uDropCount) break;
    float d = length((vUv - uDrops[i].xy) * vec2(1.0, 1.0)) / uDrops[i].z;
    if (d < 1.) h -= (cos(d * 3.14159) * .5 + .5) * uDrops[i].w;
  }
  gl_FragColor = vec4(h, c.r, 0., 1.);
}`;

export const LANTERN_VERT = /* glsl */ `
varying vec3 vN; varying vec3 vView; varying vec2 vUv; varying float vY;
void main(){
  vUv = uv; vY = position.y;
  vec4 mv = modelViewMatrix * vec4(position, 1.);
  vN = normalize(normalMatrix * normal); vView = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;
export const LANTERN_FRAG = /* glsl */ `
uniform float uGlow, uTime, uSeed, uHover;
uniform vec3 uPaper, uEmber;
varying vec3 vN; varying vec3 vView; varying vec2 vUv; varying float vY;
void main(){
  float ribs = 0.82 + 0.18 * abs(sin(vUv.x * 3.14159 * 10.));
  float band = smoothstep(.0, .08, vUv.y) * smoothstep(1., .9, vUv.y);
  float flick = 0.88 + 0.12 * sin(uTime * 9.3 + uSeed * 10.) * sin(uTime * 5.1 + uSeed);
  float fres = pow(1. - abs(dot(normalize(vN), normalize(vView))), 2.);
  float core = 1. - abs(vUv.y - .45) * 1.6;
  vec3 dim = uPaper * (0.05 + 0.12 * fres) + uEmber * uHover * 0.15;
  vec3 lit = mix(uEmber, vec3(1., .9, .72), core * .45) * (0.55 + core * 1.15) * flick * ribs;
  vec3 col = mix(dim, lit, uGlow) * band + uPaper * .02;
  // dark caps
  col *= mix(0.25, 1., band);
  gl_FragColor = vec4(col, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const HALO_FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uI;
varying vec2 vUv;
void main(){
  float d = length(vUv - .5) * 2.;
  float a = exp(-d * d * 6.) * uI * .45 + exp(-d * 14.) * uI * .3;
  gl_FragColor = vec4(uColor * a, a);
  #include <colorspace_fragment>
}`;
export const BILLBOARD_VERT = /* glsl */ `
varying vec2 vUv;
void main(){
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(0., 0., 0., 1.);
  vec2 s = vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));
  mv.xy += position.xy * s;
  gl_Position = projectionMatrix * mv;
}`;

export const MOTE_VERT = /* glsl */ `
uniform float uTime, uTravel, uSize, uAudio, uSpan, uPix;
attribute float aSeed;
varying float vSeed; varying float vFade;
void main(){
  vec3 p = position;
  p.z = mod(p.z + uTravel + uSpan * .5, uSpan) - uSpan * .5; // infinite stream toward the camera
  p.x += sin(uTime * .4 + aSeed * 20.) * .3;
  p.y += cos(uTime * .3 + aSeed * 13.) * .3;
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * mv;
  float near = smoothstep(.2, 2.5, -mv.z), far = 1. - smoothstep(uSpan * .35, uSpan * .5, -mv.z);
  vFade = near * far; vSeed = aSeed;
  gl_PointSize = uSize * uPix * (0.4 + aSeed * 1.2) * (1. + uAudio * .6) / max(-mv.z, .5);
}`;
export const MOTE_FRAG = /* glsl */ `
uniform vec3 uA, uB; uniform float uBright;
varying float vSeed; varying float vFade;
void main(){
  float d = length(gl_PointCoord - .5);
  float a = smoothstep(.5, .0, d); a *= a;
  vec3 c = mix(uA, uB, step(.86, vSeed));
  gl_FragColor = vec4(c * a * vFade * uBright, a * vFade);
  #include <colorspace_fragment>
}`;

export const SHAFT_FRAG = /* glsl */ `
uniform float uTime, uI; uniform vec3 uColor;
varying vec2 vUv;
${NOISE}
void main(){
  float x = vUv.x;
  float beams = 0.;
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float c = .5 + .38 * sin(uTime * .05 * (fi + 1.) + fi * 2.1);
    beams += smoothstep(.07 + fi * .015, 0., abs(x - c - (1. - vUv.y) * .12 * (fi - 1.5)));
  }
  float fall = pow(vUv.y, 1.6);
  float n = .6 + .4 * fbm(vec2(x * 6., vUv.y * 2. - uTime * .05));
  float a = beams * fall * n * uI * .35;
  gl_FragColor = vec4(uColor * a, a);
  #include <colorspace_fragment>
}`;

export const FINAL_FRAG = /* glsl */ `
uniform sampler2D tDiffuse;
uniform float uTime, uGrain, uVignette, uVeil, uAberr;
uniform vec3 uVeilColor;
uniform vec2 uRes;
varying vec2 vUv;
${NOISE}
void main(){
  vec2 uv = vUv;
  vec2 c = uv - .5;
  float r2 = dot(c, c);
  vec2 off = c * r2 * uAberr;
  vec3 col = vec3(texture2D(tDiffuse, uv + off).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - off).b);
  col *= 1. - smoothstep(.12, .9, r2 * 1.6) * uVignette;
  float g = hash21(uv * uRes + fract(uTime * 13.7) * 100.) - .5;
  col += g * uGrain;
  // ink-tide veil: an organic noise threshold that floods the frame during cuts
  if (uVeil > 0.001) {
    float n = fbm(uv * vec2(uRes.x / uRes.y, 1.) * 3. + vec2(0., uTime * .05));
    float edge = n * .6 + (1. - uv.y) * .4;
    float t = uVeil * 1.3 - .1;               // 0 → nothing covered, 1 → fully covered
    float k = smoothstep(1. - t - .08, 1. - t + .08, edge);
    float rimMask = k * (1. - k) * 4.;          // bright band on the advancing edge
    col = mix(col, uVeilColor, k);
    col += uVeilColor * rimMask * .6;
  }
  gl_FragColor = vec4(col, 1.);
}`;

// bioluminescent speed threads: line segments whose tail stretches with velocity
export const THREAD_VERT = /* glsl */ `
uniform float uTime, uTravel, uSpan, uStreak;
attribute float aSeed; attribute float aEnd;
varying float vA;
void main(){
  vec3 p = position;
  p.z = mod(p.z + uTravel + uSpan * .5, uSpan) - uSpan * .5;
  p.z -= aEnd * uStreak * (0.4 + aSeed);
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * mv;
  float near = smoothstep(.5, 4., -mv.z), far = 1. - smoothstep(uSpan * .3, uSpan * .5, -mv.z);
  vA = near * far * (1. - aEnd * .85);
}`;
export const THREAD_FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uBright;
varying float vA;
void main(){ gl_FragColor = vec4(uColor * vA * uBright, vA); 
  #include <colorspace_fragment>
}`;

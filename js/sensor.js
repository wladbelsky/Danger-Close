'use strict';
/* ===== The sensor: vision modes, the heat term in every material, the render target and the post pass =====
   The scene is drawn into a render target, then one fullscreen pass turns it into the picture of the current mode.
   Thermal is not a recolouring: while uThermal is on, every material writes its HEAT (0 cold … 1 white-hot) instead of
   its colour; the post pass maps that to white-hot or black-hot. Switching a mode only changes uniforms: no recompiles. */
const SENSOR_MODES = ['tv', 'wh', 'bh', 'nv'];
const SENSOR_LABEL = { tv: 'TV', wh: 'IR WHT', bh: 'IR BLK', nv: 'NVG' };
const SENSOR_INDEX = { tv: 0, wh: 1, bh: 2, nv: 3 };
const SU = { uThermal: { value: 0 }, uGain: { value: 1 }, uAmbHeat: { value: 0.36 }, uLit: { value: 1 }, uLampMap: { value: null }, uLampRect: { value: new THREE.Vector3(0, 0, 0) }, uCamW: { value: new THREE.Matrix4() }, uPlaneMap: { value: null }, uPlaneA: { value: new THREE.Vector4() }, uPlaneB: { value: new THREE.Vector3() }, uPlaneC: { value: new THREE.Vector3() }, uPlaneS: { value: new THREE.Vector3(0, 1, 0) } };   // (uLit: how much light there is, for what is not lit by the lights: smoke, dust, clouds)   // shared by every material

const PSH_SIZE = 64;   // the gunship's shadow mask's side, m (PSH.size in js/gunship.js)
/* the gunship's shadow (PLANE_SHADOW, js/gunship.js): the sunbeam through the fragment, followed up to the plane of the aircraft's
   wings (banked: the low wing's shadow and the high one's fall differently), read in its soft outline there; it dims the direct light
   only. uPlaneA: the aircraft's place (xyz), depth (0: none); uPlaneB: its nose, uPlaneC: its right wing (unit vectors); uPlaneS: the sun */
const PLANE_SHADE_FS = `if (uPlaneA.w > 0.0) {
      vec3 pw = (uCamW * vec4(-vViewPosition, 1.0)).xyz, pn = cross(uPlaneB, uPlaneC), pq = pw + uPlaneS * (dot(uPlaneA.xyz - pw, pn) / dot(uPlaneS, pn)) - uPlaneA.xyz;
      vec2 puv = vec2(dot(pq, uPlaneB), dot(pq, uPlaneC)) / ${PSH_SIZE.toFixed(1)} + 0.5;
      if (all(greaterThan(puv, vec2(0.0))) && all(lessThan(puv, vec2(1.0)))) { float psh = 1.0 - uPlaneA.w * texture2D(uPlaneMap, puv).a; reflectedLight.directDiffuse *= psh; reflectedLight.directSpecular *= psh; }
    }
    `;
/* the one hook every material uses (a single function source: one program per material kind, no variants) */
function sensorHook(shader) {
  shader.uniforms.uThermal = SU.uThermal; shader.uniforms.uGain = SU.uGain; shader.uniforms.uAmbHeat = SU.uAmbHeat;
  shader.uniforms.uMatHeat = { value: this.userData.heat || 0 };         // the material's own heat
  shader.uniforms.uBaked = { value: this.userData.noBake ? 0 : 1 };      // 0: ignore aHeat (a wreck's burnt material on a merged mesh)
  shader.uniforms.uAlbK = { value: this.userData.albK != null ? this.userData.albK : 0.22 };   // how much the visible colour shows in thermal
  shader.vertexShader = 'attribute float aHeat; varying float vHeat;\n' + shader.vertexShader.replace('#include <begin_vertex>', 'vHeat = aHeat;\n#include <begin_vertex>');
  let fs = shader.fragmentShader;
  if (this.isMeshPhongMaterial && !this.userData.noLamp) {   // the lamps' light (js/lights.js): a map of it seen from above, read at the fragment's place in the world
    shader.uniforms.uLampMap = SU.uLampMap; shader.uniforms.uLampRect = SU.uLampRect; shader.uniforms.uCamW = SU.uCamW;
    shader.uniforms.uPlaneMap = SU.uPlaneMap; shader.uniforms.uPlaneA = SU.uPlaneA; shader.uniforms.uPlaneB = SU.uPlaneB; shader.uniforms.uPlaneC = SU.uPlaneC; shader.uniforms.uPlaneS = SU.uPlaneS;
    fs = fs.replace('#include <aomap_fragment>', PLANE_SHADE_FS + '#include <aomap_fragment>');   // the gunship's shadow on the sun's light (js/gunship.js: PLANE_SHADOW)
    fs = 'uniform sampler2D uLampMap, uPlaneMap; uniform vec3 uLampRect; uniform mat4 uCamW; uniform vec4 uPlaneA; uniform vec3 uPlaneB, uPlaneC, uPlaneS;\n' + fs.replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * texture2D(uLampMap, ((uCamW * vec4(-vViewPosition, 1.0)).xz - uLampRect.xy) * uLampRect.z + 0.5).rgb;\n#include <opaque_fragment>');
  }
  shader.fragmentShader = 'uniform float uThermal, uGain, uAmbHeat, uMatHeat, uBaked, uAlbK; varying float vHeat;\n' + fs.replace('#include <opaque_fragment>', `#include <opaque_fragment>
    if (uThermal > 0.5) {
      float alb = pow(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)), 0.4545), sol = pow(dot(reflectedLight.directDiffuse, vec3(0.333)) + 0.03, 0.4545) - 0.203;   // (the heat is a display value: the colour and the sunlight go into it as they look)
      gl_FragColor.rgb = vec3(clamp(uAmbHeat + (alb - 0.35) * uAlbK + sol * 0.12 + uMatHeat + vHeat * uBaked, 0.0, 1.0));
    } else gl_FragColor.rgb *= uGain;`);
  if (this.userData.extend) this.userData.extend(shader);   // a material's own additions (the ground); it then needs a customProgramCacheKey
}
function sensorMat(mat, heat) { mat.onBeforeCompile = sensorHook; if (heat != null) mat.userData.heat = heat; return mat; }

const POST_FS = `
  uniform sampler2D tMap; uniform sampler2D tAbc; uniform float uMode, uTime, uNight, uExp, uFx, uBlur; uniform vec2 uPx; varying vec2 vUv;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  /* linear light → the display: a soft shoulder for what is over 1 (flashes, snow in the sun), then the sRGB curve. Thermal frames hold heat, not light: taken as they are */
  vec3 show(vec3 c) { if (uMode > 0.5 && uMode < 2.5) return c; c *= uExp; c = c / (1.0 + max(c - 0.8, 0.0) * 0.55); return pow(clamp(c, 0.0, 1.0), vec3(0.4545)); }
  vec3 over(float lod) { vec3 x = max(textureLod(tMap, vUv, lod).rgb * uExp - vec3(1.9), vec3(0.0)); return x / (1.0 + x); }
  vec3 bright(float lod, float cut) { return max(show(textureLod(tMap, vUv, lod).rgb) - vec3(cut), vec3(0.0)); }
  float hot(vec2 p) { return max(textureLod(tMap, p, 1.5).r - 0.8, 0.0); }   // (thermal: what saturates the detector)
  void main() {
    vec3 raw = texture2D(tMap, vUv).rgb;
    if (uBlur > 0.004) {                                        // the lens refocusing after a zoom: a ring of taps from a blurred level
      vec3 s = vec3(0.0); float r = uBlur * 7.0;
      for (int i = 0; i < 8; i++) { float a = float(i) * 0.7854 + 0.39; s += textureLod(tMap, vUv + vec2(cos(a), sin(a)) * r * uPx, uBlur * 2.4).rgb; }
      raw = mix(raw, s * 0.125, smoothstep(0.0, 0.3, uBlur));
    }
    vec3 c = show(raw);
    vec3 glow = uMode > 0.5 && uMode < 2.5 ? bright(2.0, 0.74) * 0.55 + bright(3.5, 0.66) * 0.75 + bright(5.5, 0.56) * 0.9   // thermal: what is hot blooms
      : over(2.0) * 0.55 + over(3.5) * 0.75 + over(5.5) * 0.9;                                                          // light: only what is brighter than a white surface in the sun (flashes, tracers, fire)
    vec2 q = vUv - 0.5; float vig = 1.0 - dot(q, q) * 0.62;
    float grain = hash(gl_FragCoord.xy * 0.73 + fract(uTime) * 311.7) - 0.5;
    float scan = 0.5 + 0.5 * sin(gl_FragCoord.y * 2.094);       // a line every 3 pixels
    vec3 o;
    if (uMode < 0.5) {                                          // TV: a slightly crushed video picture
      c += glow * 0.8; float l = dot(c, vec3(0.299, 0.587, 0.114));
      o = mix(vec3(l), c, mix(0.86, 0.45, uNight)); o = smoothstep(0.0, 1.0, o) * 0.35 + o * 0.65; o += grain * 0.055; o *= 1.0 - scan * 0.13;
    } else if (uMode < 2.5) {                                   // thermal: the heat is in the red channel
      float h = c.r + glow.r * 0.9;
      if (uFx > 0.5) {
        float st = 0.0; for (int i = 1; i <= 8; i++) { float dx = float(i) * 0.009, w = 1.0 - float(i) / 9.0; st += (hot(vUv + vec2(dx, 0.0)) + hot(vUv - vec2(dx, 0.0))) * w * w; }
        h += st * 0.4;                                         // blooming: a saturated hot spot leaks along its row of the detector
      }
      h = smoothstep(0.08, 0.92, h);
      if (uMode > 1.5) h = 1.0 - h;
      h += grain * 0.05; o = vec3(h) * vec3(0.985, 1.0, 0.99); o *= 1.0 - scan * 0.07;
    } else {                                                    // night vision: amplified mono, in the phosphor's green
      float l = dot(c, vec3(0.299, 0.587, 0.114)) + glow.g * 0.9;
      if (uFx > 0.5) { float m = texture2D(tAbc, vec2(0.5)).r * uExp; l *= 1.0 / (1.0 + max(m - 0.3, 0.0) * 1.6); }   // the tube's automatic brightness control: a bright frame (a flare, a fire) is turned down whole
      l = pow(clamp(l, 0.0, 1.0), 0.82);
      vec3 a = vec3(0.01, 0.07, 0.03), b = vec3(0.16, 0.52, 0.19), d = vec3(0.80, 0.98, 0.70);
      o = l < 0.5 ? mix(a, b, l * 2.0) : mix(b, d, (l - 0.5) * 2.0);
      o += grain * 0.085 * (0.6 + l); o *= 1.0 - scan * 0.09;
    }
    gl_FragColor = vec4(o * vig, 1.0);
  }`;

/* the sensor's own character (CFG.sensorFx, the property "Sensor effects"): the lens out of focus for a moment after a zoom;
   blooming along the row of a saturated hot spot (thermal); the night vision tube's automatic brightness control. (A thermal
   calibration with a frozen frame was tried and taken out at the user's request: it looked like the wallpaper lagging.) */
const SENSOR_FX = { zoomRate: [0.12, 0.9], blurIn: 7, blurOut: 2.2, blur: 1, abcT: 0.6 };
const SENSOR = {
  mode: 'tv', rt: null, post: null, postScene: null, postCam: null,
  build(renderer) {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    this.rt = new THREE.WebGLRenderTarget(size.x, size.y, { samples: CFG.msaa, depthBuffer: true, type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    this.post = new THREE.ShaderMaterial({
      uniforms: { tMap: { value: this.rt.texture }, uMode: { value: 0 }, uTime: { value: 0 }, uNight: { value: 0 }, uExp: { value: 1.6 }, uFx: { value: 1 }, uBlur: { value: 0 }, tAbc: { value: null }, uPx: { value: new THREE.Vector2(1 / size.x, 1 / size.y) } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: POST_FS, depthTest: false, depthWrite: false
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.post); quad.frustumCulled = false;
    this.postScene = new THREE.Scene(); this.postScene.add(quad);
    this.postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    // the night vision tube's brightness control follows the frame's mean slowly (SENSOR_FX.abcT): a 1×1 target eased frame to frame
    const o = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
    this.abc = [new THREE.WebGLRenderTarget(1, 1, o), new THREE.WebGLRenderTarget(1, 1, o)]; this.abcI = 0; this.abcRT = 0;
    this.abcMat = new THREE.ShaderMaterial({
      uniforms: { tMap: { value: this.rt.texture }, tPrev: { value: null }, uK: { value: 1 } },
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D tMap, tPrev; uniform float uK; void main() { float m = dot(textureLod(tMap, vec2(0.5), 12.0).rgb, vec3(0.299, 0.587, 0.114)); gl_FragColor = vec4(mix(texture2D(tPrev, vec2(0.5)).r, m, uK), 0.0, 0.0, 1.0); }',
      depthTest: false, depthWrite: false
    });
    const aq = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.abcMat); aq.frustumCulled = false; this.abcScene = new THREE.Scene(); this.abcScene.add(aq);
  },
  resize(renderer) {
    const s = renderer.getDrawingBufferSize(new THREE.Vector2());
    this.rt.setSize(s.x, s.y); this.post.uniforms.uPx.value.set(1 / Math.max(1, s.x), 1 / Math.max(1, s.y));
  },
  /* set the vision mode; a click on the HUD comes here (never saved: the property gives the default at every start) */
  set(mode) {
    if (!SENSOR_MODES.includes(mode)) return;
    this.mode = mode; this.post.uniforms.uMode.value = SENSOR_INDEX[mode];
    SU.uThermal.value = mode === 'wh' || mode === 'bh' ? 1 : 0;
    this.env();
  },
  /* the mode the settings' auto wants now (null: not auto): 'auto' = TV by day, white-hot at night; 'autonv' = TV by day, night vision at night */
  auto() { const v = CFG.vision; return v === 'auto' || v === 'autonv' ? (ENV.night > 0.5 ? (v === 'auto' ? 'wh' : 'nv') : 'tv') : null; },
  /* the default from the settings */
  initial() { return this.auto() || CFG.vision; },
  /* what depends on the mode and the time of day: gain, ambient heat, the fog's colour (or heat) */
  env() {
    const thermal = SU.uThermal.value > 0.5;
    SU.uGain.value = GAMMA(this.mode === 'nv' ? lerp(1.0, 2.5, ENV.night) : lerp(1, 1.3, ENV.night));   // (the TV camera is a low-light one too; the factors are display-space ones)
    this.post.uniforms.uNight.value = ENV.night;
    this.post.uniforms.uExp.value = TERRAIN.season === 'winter' ? 1.65 : 2.05;   // (the exposure: stopped down over snow)
    SU.uAmbHeat.value = lerp(0.3, 0.4, ENV.day);
    if (thermal) { scene.fog.color.setScalar(SU.uAmbHeat.value + 0.04); return; }
    scene.fog.color.multiplyScalar(SU.uGain.value);
  },
  /* a step of the sensor's own life (SENSOR_FX): the lens refocusing after a zoom */
  zmPrev: 0, blur: 0,
  update(dt) {
    const U = this.post.uniforms, F = SENSOR_FX, on = CFG.sensorFx; U.uFx.value = on ? 1 : 0;
    const zm = GUNSHIP.zm * CFG.zoom, rate = this.zmPrev && dt > 0 ? Math.abs(Math.log(zm / this.zmPrev)) / dt : 0; this.zmPrev = zm;
    const bt = on ? smoothstep(F.zoomRate[0], F.zoomRate[1], rate) : 0;
    this.blur = bt > this.blur ? Math.min(bt, this.blur + dt * F.blurIn) : Math.max(bt, this.blur - dt * F.blurOut); U.uBlur.value = this.blur * F.blur;
  },
  render() {
    this.post.uniforms.uTime.value = T % 100;
    LAMPS.draw();
    // (render() clears the target itself; every render() into it also makes its mipmaps for the bloom: when the guns are drawn
    // over the world, only their render does)
    const guns = GUNS.pose(), tex = this.rt.texture;
    renderer.setRenderTarget(this.rt); tex.generateMipmaps = !guns; renderer.render(scene, camera); tex.generateMipmaps = true;
    if (guns) GUNS.render();
    if (this.mode === 'nv' && CFG.sensorFx) {   // (the tube's brightness control: the mean eased over abcT s of real time, from scratch when it starts again)
      const now = RT(), dt = now - this.abcRT, K = this.abcRT && dt < 0.5 ? 1 - Math.exp(-dt / SENSOR_FX.abcT) : 1, a = this.abc[this.abcI], b = this.abc[1 - this.abcI];
      this.abcRT = now; this.abcMat.uniforms.tMap.value = tex; this.abcMat.uniforms.tPrev.value = a.texture; this.abcMat.uniforms.uK.value = K;
      renderer.setRenderTarget(b); renderer.render(this.abcScene, this.postCam); this.abcI = 1 - this.abcI; this.post.uniforms.tAbc.value = b.texture;
    } else this.abcRT = 0;
    renderer.setRenderTarget(null); renderer.render(this.postScene, this.postCam);
  }
};

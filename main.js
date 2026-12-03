/* loopwithout */

document.getElementById("year").textContent = new Date().getFullYear();

/* ------------------------------------------------------------------
   Hero WebGL: a living loop of drifting strands with a travelling pulse.
   Plain WebGL, no libraries. Falls back to the CSS glow if unavailable.
   ------------------------------------------------------------------ */
(() => {
  "use strict";

  const canvas = document.getElementById("heroGl");
  const hero = canvas && canvas.closest(".hero");
  if (!canvas) return;

  const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return;

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const VERT = `
    attribute vec2 a_pos;
    void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }
  `;

  const FRAG = `
    precision highp float;
    uniform vec2 u_res;
    uniform float u_time;
    uniform vec2 u_mouse;

    float hash(vec3 p) {
      p = fract(p * 0.3183099 + 0.1);
      p *= 17.0;
      return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
    }

    float noise(vec3 x) {
      vec3 i = floor(x);
      vec3 f = fract(x);
      f = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
            mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
        mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
            mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
    }

    float fbm(vec3 p) {
      float v = 0.0, a = 0.5;
      for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.02; a *= 0.5; }
      return v;
    }

    void main() {
      vec2 uv = (gl_FragCoord.xy - 0.5 * u_res) / u_res.y;
      float aspect = u_res.x / u_res.y;
      bool wide = aspect > 1.1;

      float R = wide ? 0.30 : 0.19;
      vec2 c = wide ? vec2(min(0.5 * aspect - R - 0.06, 0.58), 0.0) : vec2(0.12, -0.38);
      float gain = wide ? 1.0 : 0.75;
      c += u_mouse * 0.025;

      vec2 p = uv - c;
      float r = length(p);
      float a = atan(p.y, p.x);
      vec2 dir = vec2(cos(a), sin(a));
      float t = u_time;

      vec3 orange = vec3(1.0, 0.416, 0.169);
      vec3 cream  = vec3(0.93, 0.92, 0.886);
      vec3 col = vec3(0.0);

      // drifting strands
      for (int i = 0; i < 7; i++) {
        float fi = float(i);
        float n = fbm(vec3(dir * 1.25 + fi * 1.7, t * 0.11 + fi * 0.37));
        float rr = R + (n - 0.5) * 0.17 * (0.35 + 0.65 * fi / 6.0);
        float d = abs(r - rr);
        float glow = (0.0015 + 0.0005 * fi) / (d + 0.0022);
        col += mix(orange, cream, fi / 9.0) * glow * 0.2;
      }

      // travelling pulse: the loop's heartbeat
      float pa = mod(t * 0.55, 6.2831853);
      float da = abs(mod(a - pa + 3.14159265, 6.2831853) - 3.14159265);
      float band = exp(-pow((r - R) / 0.075, 2.0));
      col += orange * exp(-da * da * 5.0) * band * 0.9;
      col += cream * exp(-da * da * 60.0) * exp(-pow((r - R) / 0.02, 2.0)) * 0.8;

      // soft haze around the ring
      col += orange * 0.055 * exp(-pow((r - R) / 0.2, 2.0));

      col *= gain;
      // keep the headline side calm
      if (wide) col *= mix(0.4, 1.0, smoothstep(c.x - R - 0.05, c.x + 0.05, uv.x));
      col = max(col, 0.0);
      col = 1.0 - exp(-col * 1.4);

      // film grain
      col += (hash(vec3(gl_FragCoord.xy, floor(t * 24.0))) - 0.5) * 0.025 * length(col);

      float alpha = clamp(max(col.r, max(col.g, col.b)), 0.0, 1.0);
      gl_FragColor = vec4(col, alpha);
    }
  `;

  function compile(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.warn(gl.getShaderInfoLog(s));
      return null;
    }
    return s;
  }

  const vs = compile(gl.VERTEX_SHADER, VERT);
  const fs = compile(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return;

  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "a_pos");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  const uRes = gl.getUniformLocation(prog, "u_res");
  const uTime = gl.getUniformLocation(prog, "u_time");
  const uMouse = gl.getUniformLocation(prog, "u_mouse");

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.round(canvas.clientWidth * dpr);
    const h = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    gl.uniform2f(uRes, w, h);
  }

  // Mouse parallax, eased
  const target = { x: 0, y: 0 };
  const mouse = { x: 0, y: 0 };
  window.addEventListener("pointermove", (e) => {
    target.x = (e.clientX / window.innerWidth) * 2 - 1;
    target.y = -((e.clientY / window.innerHeight) * 2 - 1);
  }, { passive: true });

  let visible = true;
  let raf = null;
  const start = performance.now();

  function draw(time) {
    mouse.x += (target.x - mouse.x) * 0.04;
    mouse.y += (target.y - mouse.y) * 0.04;
    resize();
    gl.uniform1f(uTime, time);
    gl.uniform2f(uMouse, mouse.x, mouse.y);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function frame(now) {
    draw((now - start) / 1000 + 4);
    raf = visible && !document.hidden ? requestAnimationFrame(frame) : null;
  }

  function play() {
    if (reduceMotion) return;
    if (!raf && visible && !document.hidden) raf = requestAnimationFrame(frame);
  }

  if (reduceMotion) {
    draw(8);
    window.addEventListener("resize", () => draw(8));
  } else {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      play();
    }).observe(canvas);
    document.addEventListener("visibilitychange", play);
    play();
  }

  hero.classList.add("has-gl");
})();

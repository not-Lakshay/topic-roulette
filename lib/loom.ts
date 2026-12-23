/** The threads and the cloth behind every page. Plain WebGL2, no library.
    It draws only while something moves, so a page you're reading costs nothing. */
import { paint, rgb, type Band } from "./draft.ts";

const CELL = 4; // CSS pixels per crossing of threads
/** How long the shuttle takes to cross, and how far above the cloth it flies (share of the screen height). */
export const SHUTTLE = 640, RISE = .12;
const V_THREAD = `#version 300 es
precision highp float;
layout(location=0) in vec2 a_p; layout(location=1) in vec3 a_i;
uniform vec2 u_res, u_mouse; uniform float u_yc, u_lh, u_fell, u_twist, u_tight, u_push, u_w, u_lean;
out float v_s, v_y, v_len, v_z, v_rnd; out vec2 v_px;
vec3 at(float t) {
  float top = -.05 * u_res.y, y = mix(top, u_fell, t);
  float far = clamp(max((u_yc - u_lh - y) / (u_yc - u_lh - top), (y - u_yc - u_lh) / max(u_fell - u_yc - u_lh, 1.)), 0., 1.);
  float near = 1. - far, a = u_twist * near * near * (3. - 2. * near);
  float c = mix(1., .024, u_tight * smoothstep(0., .8, near));
  float x = a_i.x * .53 * u_res.x * c;
  vec3 p = vec3(x * cos(a), y, x * sin(a));
  p.x *= 1. / (1. - p.z / (1.7 * u_res.x));
  vec2 d = vec2(.5 * u_res.x + p.x, y) - u_mouse;
  float h = u_res.y;
  p.x += d.x / (abs(d.x) + .014 * h) * exp(-d.x * d.x / (.016 * h * h) - d.y * d.y / (.07 * h * h)) * u_push;
  p.x += (a_i.z + u_lean * (.4 + a_i.y)) * sin(3.14159 * clamp(t, 0., 1.)) * (1. - u_tight);
  return p;
}
void main() {
  vec3 p = at(a_p.y), q = at(a_p.y + .01);
  vec2 dir = normalize(q.xy - p.xy + vec2(0., 1e-4));
  float w = u_w * (.7 + .7 * a_i.y) / (1. - p.z / (1.7 * u_res.x));
  vec2 px = vec2(.5 * u_res.x + p.x, p.y) + vec2(-dir.y, dir.x) * a_p.x * w;
  gl_Position = vec4(px.x / u_res.x * 2. - 1., 1. - px.y / u_res.y * 2., -p.z / u_res.x, 1.);
  v_s = a_p.x; v_y = p.y; v_len = a_p.y * u_res.y; v_z = p.z / (.53 * u_res.x); v_rnd = a_i.y; v_px = px;
}`;
const F_THREAD = `#version 300 es
precision highp float;
in float v_s, v_y, v_len, v_z, v_rnd; in vec2 v_px; out vec4 o;
uniform vec2 u_res, u_mouse, u_calm; uniform vec3 u_ground, u_old, u_dye; uniform float u_yc, u_wet, u_vis, u_tight, u_scale;
void main() {
  float n = sqrt(max(0., 1. - v_s * v_s));
  float ply = .86 + .14 * sin(v_len / u_scale * .8 + v_s * 2.4);
  // ikat: every thread takes the dye at its own speed
  float front = u_wet * u_res.y * (.5 + .9 * v_rnd) + 10. * u_scale * sin(v_y / u_scale * .11 + v_rnd * 50.);
  float wet = smoothstep(0., 34. * u_scale, front - abs(v_y - u_yc)) * step(.001, u_wet);
  vec3 col = mix(u_old, u_dye, wet) * (.3 + .75 * n) * ply * mix(.42, 1.12, smoothstep(-.12, .12, v_z) * u_tight + (1. - u_tight));
  vec2 m = (v_px - u_mouse) / u_res.y; col *= 1. + .9 * exp(-dot(m, m) * 26.);
  vec2 k = (v_px - vec2(.5 * u_res.x, u_yc)) / u_res.y;
  float calm = u_calm.x * exp(-k.x * k.x * 2.6 - pow(max(0., k.y + .05), 2.) * u_calm.y);
  o = vec4(mix(u_ground, col, u_vis * (1. - calm)), 1.);
}`;
const V_QUAD = `#version 300 es
const vec2 P[3] = vec2[3](vec2(-1,-1), vec2(3,-1), vec2(-1,3)); void main() { gl_Position = vec4(P[gl_VertexID], .999, 1.); }`;
const F_QUAD = `#version 300 es
precision highp float; precision highp sampler2D;
uniform vec2 u_res, u_light; uniform ivec2 u_size; uniform vec3 u_ground, u_dye;
uniform float u_yc, u_fell, u_cell, u_roll, u_first, u_total, u_gap, u_band, u_glow, u_scale, u_seen, u_sink; uniform sampler2D u_tex; out vec4 o;
vec3 room(vec2 p) {
  vec2 d = (p - vec2(.5 * u_res.x, u_yc)) / u_res.y; float g = exp(-dot(d, d) * 1.9);
  return u_ground * (.66 + .55 * g) + u_dye * g * u_glow;
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y);
  float y = p.y - u_fell + u_roll, a = u_fell - u_gap; bool open = p.y < u_fell;
  if (u_gap > 0.) { // the newest row is still in the air: it follows the shuttle across, then drops
    if (p.y >= a && p.y < a + u_band && p.x < u_seen * u_res.x) { y = p.y - a; open = false; }
    else { open = p.y < u_fell + u_sink; y = p.y - u_fell + u_band - u_sink; }
  }
  if (open || y >= u_total) { o = vec4(room(p), 1.); return; }
  float fx = p.x / u_res.y, fy = y / u_res.y, wave = fx * 4.6 + sin(fy * 2.3 + .6) * 1.3, fold = sin(wave) * .6 + sin(fx * 9.5 - fy * 3.1) * .25;
  vec2 cell = vec2(p.x, y) / u_cell - vec2(0., u_first), f = fract(cell) * 2. - 1.;
  vec4 t = texelFetch(u_tex, ivec2(int(cell.x) % u_size.x, clamp(int(cell.y), 0, u_size.y - 1)), 0);
  bool over = t.a > .5; float across = over ? f.y : f.x, along = over ? f.x : f.y;
  vec3 n = over ? vec3(along * .3, across * .88, 0.) : vec3(across * .88, along * .3, 0.);
  n.x -= cos(wave) * .3; n.z = sqrt(max(.06, 1. - dot(n.xy, n.xy)));
  vec3 l = normalize(vec3(u_light - p, .42 * u_res.y));
  float dif = max(0., dot(normalize(n), l)), spec = pow(max(0., dot(normalize(n), normalize(l + vec3(0., 0., 1.)))), 30.);
  float ply = .92 + .08 * sin((over ? cell.x : cell.y) * 7. + across * 2.), seam = 1. - .62 * pow(abs(across), 3.);
  vec3 c = t.rgb * (.3 + 1.02 * dif) * ply * seam * (1. + fold * .2) + (t.rgb + .12) * spec * (over ? .34 : .16);
  c *= mix(1.25, 1., smoothstep(0., 3. * u_scale, p.y - u_fell));
  o = vec4(c, 1.);
}`;

type RGB = number[];
const unit = (hex: string): RGB => rgb(hex).map((x) => x / 255);
const reduced = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
type Goal = { fell: number; vis: number; calm: number; spread: number; yc: number; lh: number; glow: number };

function create() {
  let gl: WebGL2RenderingContext | null = null, cv: HTMLCanvasElement | null = null, threads: WebGLProgram, quad: WebGLProgram;
  let vao: WebGLVertexArrayObject, blank: WebGLVertexArrayObject, dyn: WebGLBuffer, tex: WebGLTexture;
  const uni = new Map<WebGLProgram, Record<string, WebGLUniformLocation>>();
  let W = 0, H = 0, S = 1, N = 0, inst = new Float32Array(0), vel = new Float32Array(0), raf = 0, last = 0, awake = 0, calmMode = false;
  const SEG = 56, goal: Goal = { fell: .8, vis: .5, calm: .3, spread: 9, yc: .4, lh: .16, glow: .05 }, cur: Goal = { ...goal };
  let ground = unit("#1f0c22"), groundTo = ground, old = unit("#b9a98f"), dye = old, wet = 0, wetting = false;
  const twist = { x: 0, v: 0, to: 0 }, tight = { x: 0, v: 0, to: 0 }; let held = false;
  let mx = -9999, my = -9999, lx = 0, ly = 0, pushing = 0, roll = 0, gap = 0, seen = 1, sink = 0, lean = 0, leanTo = 0;
  let bands: Band[] = [], total = 0, have = { from: 0, count: 0, cols: 0 }, stale = true, drop: null | { t0: number; from: number; done: () => void } = null;
  const still = () => calmMode || reduced();

  function program(v: string, f: string) {
    const g = gl!, p = g.createProgram()!;
    for (const [type, src] of [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]] as const) {
      const s = g.createShader(type)!; g.shaderSource(s, src); g.compileShader(s);
      if (!g.getShaderParameter(s, g.COMPILE_STATUS) && !g.isContextLost()) throw new Error(g.getShaderInfoLog(s) ?? "shader");
      g.attachShader(p, s);
    }
    g.linkProgram(p);
    const u: Record<string, WebGLUniformLocation> = {};
    for (let i = 0; i < (g.getProgramParameter(p, g.ACTIVE_UNIFORMS) ?? 0); i++) { const name = g.getActiveUniform(p, i)!.name; u[name] = g.getUniformLocation(p, name)!; }
    uni.set(p, u); return p;
  }
  function setup() {
    const g = gl!;
    threads = program(V_THREAD, F_THREAD); quad = program(V_QUAD, F_QUAD);
    vao = g.createVertexArray()!; blank = g.createVertexArray()!; g.bindVertexArray(vao);
    const strip = new Float32Array((SEG + 1) * 4);
    for (let i = 0; i <= SEG; i++) strip.set([-1, i / SEG, 1, i / SEG], i * 4);
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, strip, g.STATIC_DRAW);
    g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    dyn = g.createBuffer()!; g.bindBuffer(g.ARRAY_BUFFER, dyn); g.enableVertexAttribArray(1); g.vertexAttribPointer(1, 3, g.FLOAT, false, 0, 0); g.vertexAttribDivisor(1, 1);
    tex = g.createTexture()!; g.bindTexture(g.TEXTURE_2D, tex);
    for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, k, g.NEAREST);
    for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE);
    g.pixelStorei(g.UNPACK_ALIGNMENT, 1); g.enable(g.DEPTH_TEST); g.depthFunc(g.LEQUAL); stale = true;
  }
  function resize() {
    if (!cv) return;
    S = Math.min(devicePixelRatio || 1, 1.5); W = Math.round(cv.clientWidth * S); H = Math.round(cv.clientHeight * S); cv.width = W; cv.height = H;
    const n = Math.max(36, Math.min(130, Math.round(cv.clientWidth / 12.5)));
    if (n !== N) {
      N = n; inst = new Float32Array(N * 3); vel = new Float32Array(N);
      for (let i = 0; i < N; i++) inst.set([(i / (N - 1)) * 2 - 1, (Math.sin(i * 127.1) * 43758.5453) % 1 * .5 + .5, 0], i * 3);
    }
    stale = true; wake();
  }
  const set = (p: WebGLProgram, k: string, ...v: number[]) => { const l = uni.get(p)![k]; if (l) (gl as unknown as Record<string, (l: WebGLUniformLocation, ...v: number[]) => void>)[`uniform${v.length}f`](l, ...v); };

  function draw(time: number) {
    const g = gl!, fell = cur.fell * H, cols = Math.ceil(W / S / CELL), cell = CELL * S;
    const first = Math.floor(roll / CELL), need = Math.max(0, Math.ceil((H - fell) / cell)) + 2; // the cloth can start below the screen
    if (cols > 0 && (stale || cols !== have.cols || first < have.from || first + need > have.from + have.count)) {
      const from = Math.max(0, first - 60), count = need + 120;
      g.bindTexture(g.TEXTURE_2D, tex); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, cols, count, 0, g.RGBA, g.UNSIGNED_BYTE, paint(bands, cols, from, count));
      have = { from, count, cols }; stale = false;
    }
    g.viewport(0, 0, W, H); g.clear(g.DEPTH_BUFFER_BIT);
    g.useProgram(quad); g.bindVertexArray(blank); g.depthMask(false);
    const q = (k: string, ...v: number[]) => set(quad, k, ...v);
    q("u_res", W, H); q("u_light", lx * S, ly * S); q("u_ground", ...ground); q("u_dye", ...dye); q("u_yc", cur.yc * H); q("u_fell", fell); q("u_cell", cell); q("u_roll", roll * S);
    q("u_first", have.from); q("u_total", total * cell); q("u_gap", gap * S); q("u_band", (bands[0]?.threads ?? 0) * cell); q("u_glow", cur.glow); q("u_scale", S); q("u_seen", seen); q("u_sink", sink * (bands[0]?.threads ?? 0) * cell);
    g.uniform2i(uni.get(quad)!.u_size, have.cols, have.count);
    g.drawArrays(g.TRIANGLES, 0, 3); g.depthMask(true);
    if (cur.vis > .01 && fell > 4) {
      g.useProgram(threads); g.bindVertexArray(vao); g.bindBuffer(g.ARRAY_BUFFER, dyn); g.bufferData(g.ARRAY_BUFFER, inst, g.DYNAMIC_DRAW);
      const t = (k: string, ...v: number[]) => set(threads, k, ...v);
      t("u_res", W, H); t("u_mouse", mx * S, my * S); t("u_yc", cur.yc * H); t("u_lh", cur.lh * H); t("u_fell", fell + 2 * S + (gap ? sink * (bands[0]?.threads ?? 0) * cell : 0)); t("u_twist", twist.x); t("u_tight", Math.max(0, Math.min(1, tight.x)));
      t("u_push", pushing * 26 * S); t("u_w", 1.15 * S); t("u_lean", (lean + (still() ? 0 : Math.sin(time * .0007) * 2.2)) * S); t("u_ground", ...ground.map((x) => x * .8)); t("u_old", ...old); t("u_dye", ...dye); t("u_wet", wet); t("u_vis", cur.vis); t("u_calm", cur.calm, cur.spread); t("u_scale", S);
      g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, (SEG + 1) * 2, N);
    }
  }
  function step(now: number) {
    raf = 0; if (!gl || !cv || gl.isContextLost()) return;
    const dt = Math.min(.034, Math.max(0, now - last) / 1000 || .016); last = now; // after a stall a frame can be stamped earlier than the wake-up
    const ease = (r: number) => 1 - Math.exp(-dt * r); let busy = false;
    for (const k of Object.keys(goal) as (keyof Goal)[]) { const d = goal[k] - cur[k]; if (Math.abs(d) > .0004) { cur[k] = still() ? goal[k] : cur[k] + d * ease(5); busy = true; } }
    if (ground.some((x, i) => Math.abs(x - groundTo[i]) > .002)) { ground = ground.map((x, i) => x + (groundTo[i] - x) * ease(3)); busy = true; }
    if (!held) for (const s of [twist, tight]) { // let go: the threads spring back open
      s.v += (-(s.x - s.to) * 60 - s.v * 9) * dt; s.x += s.v * dt;
      if (Math.abs(s.x - s.to) + Math.abs(s.v) > .002) busy = true; else { s.x = s.to; s.v = 0; }
    } else busy = true;
    if (wetting) { wet += dt * (still() ? 9 : .95); busy = true; if (wet > 2.2) { old = dye; wet = 0; wetting = false; } }
    lx += ((mx > -999 ? mx : W / S * .3) - lx) * ease(7); ly += ((my > -999 ? my : H / S * .2) - ly) * ease(7);
    const want = mx > -999 && !still() ? 1 : 0; pushing += (want - pushing) * ease(6);
    leanTo *= 1 - ease(6); lean += (leanTo - lean) * ease(9); if (Math.abs(lean) > .05) busy = true;
    let energy = 0;
    for (let i = 0; i < N; i++) { const o = i * 3 + 2; vel[i] += (-inst[o] * 900 - vel[i] * 3.4) * dt; inst[o] += vel[i] * dt; energy = Math.max(energy, Math.abs(inst[o]) + Math.abs(vel[i]) * .02); }
    if (energy > .08) busy = true;
    if (drop) {
      const t = now - drop.t0, a = Math.min(1, t / SHUTTLE), k = Math.max(0, Math.min(1, (t - SHUTTLE - 90) / 380)); busy = true;
      seen = a < .5 ? 2 * a * a : 1 - 2 * (1 - a) * (1 - a); gap = Math.max(.01, drop.from * (1 - k * k * k)); sink = Math.max(0, (k - .7) / .3);
      if (k >= 1) { gap = sink = 0; seen = 1; const d = drop.done; drop = null; for (let i = 0; i < N; i++) vel[i] += Math.sin(i * 1.7) * 130; d(); }
    }
    draw(now);
    // keep swaying for a while after the last touch, then rest
    if (busy || (!still() && now < awake)) raf = requestAnimationFrame(step);
  }
  const wake = (ms = 0) => { awake = Math.max(awake, performance.now() + ms); if (!raf && gl) { last = performance.now(); raf = requestAnimationFrame(step); } };

  return {
    /** Returns false when the browser can't do it; the page then shows plain CSS threads instead. */
    mount(canvas: HTMLCanvasElement): (() => void) | null {
      const g = canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "low-power" });
      if (!g) return null;
      gl = g; cv = canvas;
      try { setup(); } catch (e) { console.warn("loom:", e); gl = null; return null; }
      const move = (e: PointerEvent) => {
        if (e.pointerType === "touch" && e.type === "pointermove" && !e.isPrimary) return;
        const x = e.clientX, y = e.clientY;
        if (mx > -999 && !still() && y < cur.fell * H / S && tight.x < .3) { // brushing past threads sets them swinging
          const w = W / S * 1.06, a = ((mx - W / S / 2) / w + .5) * (N - 1), b = ((x - W / S / 2) / w + .5) * (N - 1), speed = Math.max(-60, Math.min(60, x - mx));
          for (let i = Math.max(0, Math.ceil(Math.min(a, b))); i <= Math.min(N - 1, Math.max(a, b)); i++) vel[i] += speed * 5;
        }
        mx = x; my = y; wake(9000);
      };
      const out = () => { mx = my = -9999; wake(400); };
      const ro = new ResizeObserver(resize); ro.observe(canvas);
      addEventListener("pointermove", move, { passive: true }); addEventListener("pointerdown", move, { passive: true }); document.documentElement.addEventListener("pointerleave", out);
      const lost = (e: Event) => e.preventDefault(), back = () => { uni.clear(); setup(); wake(500); };
      canvas.addEventListener("webglcontextlost", lost); canvas.addEventListener("webglcontextrestored", back);
      resize(); Object.assign(cur, goal); wake(12000);
      return () => {
        ro.disconnect(); removeEventListener("pointermove", move); removeEventListener("pointerdown", move); document.documentElement.removeEventListener("pointerleave", out);
        canvas.removeEventListener("webglcontextlost", lost); canvas.removeEventListener("webglcontextrestored", back); cancelAnimationFrame(raf); raf = 0; gl = null; cv = null;
      };
    },
    /** Move towards a new arrangement. Everything is a share of the screen height. */
    set(p: Partial<Goal>) { Object.assign(goal, p); wake(6000); },
    /** Take the new arrangement at once, for things tied to scrolling. */
    jump() { cur.fell = goal.fell; wake(); },
    calm(on: boolean) { calmMode = on; wake(100); },
    ground(hex: string, now = false) { groundTo = unit(hex); if (now) ground = groundTo; wake(); },
    /** Soak the threads in a new colour, from the label outwards. */
    soak(hex: string, now = false) { const c = unit(hex); if (now) { old = dye = c; wet = 0; wetting = false; } else { if (wetting) old = dye; dye = c; wet = .001; wetting = true; } wake(); },
    /** While the label turns: wind the threads up. */
    wind(angle: number) { held = true; twist.x = Math.min(11, Math.abs(angle) * .42) * Math.sign(angle || 1); tight.x = 1 - Math.exp(-Math.abs(angle) * .32); twist.v = tight.v = 0; wake(); },
    release() { if (!held) return; held = false; for (let i = 0; i < N; i++) vel[i] += (inst[i * 3] * 420 + Math.sin(i * 2.3) * 160) * (still() ? 0 : 1); wake(9000); },
    rows(b: Band[], threadCount: number) { bands = b; total = threadCount; stale = true; wake(); },
    /** Which part of the cloth is in view, in CSS pixels from the newest row. */
    roll(px: number) { roll = Math.max(0, px); wake(); },
    /** Scrolling pulls on the threads a little. */
    tug(px: number) { if (!still()) { leanTo = Math.max(-34, Math.min(34, leanTo + px * .22)); wake(2500); } },
    /** Weave the newest row: it follows the shuttle across, then drops into place. Resolves when it lands. */
    beat(): Promise<void> { return new Promise((done) => { if (!gl || still() || !bands.length) return done(); drop = { t0: performance.now(), from: H / S * RISE, done }; gap = drop.from; seen = 0; wake(); }); },
    /** A picture of the cloth to keep or post. */
    async picture(width = 1200, height = 1500): Promise<Blob | null> {
      if (!gl || !cv) return null;
      const keep = { W, H, S, w: cv.width, h: cv.height, cur: { ...cur }, roll, mx, my, lx, ly };
      S = 1.5; W = cv.width = width; H = cv.height = height; Object.assign(cur, { fell: 0, vis: 0 }); roll = 0; lx = width / S * .3; ly = height / S * .15; stale = true;
      draw(0);
      const blob = await new Promise<Blob | null>((r) => cv!.toBlob(r, "image/png"));
      ({ W, H, S, roll, mx, my, lx, ly } = keep); cv.width = keep.w; cv.height = keep.h; Object.assign(cur, keep.cur); stale = true; wake();
      return blob;
    },
    get cell() { return CELL; },
  };
}
export const loom = create();

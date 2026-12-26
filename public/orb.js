// The circle of voice mode: soft liquid light that flows slowly and swells with the voice. It is drawn by the graphics chip
// from a thread of its own, so nothing else in the app can make it stutter.
const FS = `precision highp float;uniform float t,l,m,px;varying vec2 p;
void main(){vec2 q=p*1.36;float r=length(q),a=atan(q.y,q.x);
float w=(sin(a*2.+t*.55)*.5+sin(a*3.-t*.42+1.7)*.32+sin(a*4.+t*.31+4.)*.18)*(.006+l*.022);
float R=.90+l*.085+w,d=r-R,e=px*1.36,in_=1.-smoothstep(-e,e,d);vec2 u=q/R;
vec2 s=u;s+=.34*sin(s.yx*1.7+vec2(t*.37,-t*.29));s+=.22*sin(s.yx*2.5+vec2(-t*.31,t*.43)+1.3);s+=(.08+l*.10)*sin(s.yx*3.4+vec2(t*.52,t*.47)+2.6);
float k=sin(t*.13)*.55+.35,f=dot(s,vec2(sin(k),-cos(k)));
vec3 deep=vec3(.36,.30,.98),mid=vec3(.44,.56,1.),milk=vec3(.95,.94,1.),rose=vec3(.80,.70,1.);
vec3 c=mix(deep,mid,smoothstep(-.95,.05,f+s.x*.18));c=mix(c,milk,smoothstep(-.18,.42,f));c=mix(c,rose,smoothstep(.35,1.25,f+s.x*.25)*.75);
c=mix(c,c*vec3(1.02,.90,1.04),m*.5);c+=.05*l;float z=1.-smoothstep(.55,1.,length(u));c*=.94+.06*z;
float g=exp(-max(d,0.)*7.)*(1.-smoothstep(.20,.46,d))*(.16+l*.30);vec3 o=mix(vec3(.46,.40,1.)*g,c,in_);float al=mix(g,1.,in_);
o+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.*al;gl_FragColor=vec4(o,al);}`; // the last line hides colour steps
function run(canvas, now) { // now(): what is heard and whether it thinks
  const g = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' }); if (!g) return null;
  const sh = (k, s) => { const x = g.createShader(k); g.shaderSource(x, s); g.compileShader(x); return x; }, p = g.createProgram(); g.attachShader(p, sh(g.VERTEX_SHADER, 'attribute vec2 a;varying vec2 p;void main(){p=a;gl_Position=vec4(a,0,1);}')); g.attachShader(p, sh(g.FRAGMENT_SHADER, FS)); g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) return null;
  g.useProgram(p); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); const a = g.getAttribLocation(p, 'a'); g.enableVertexAttribArray(a); g.vertexAttribPointer(a, 2, g.FLOAT, false, 0, 0); g.viewport(0, 0, canvas.width, canvas.height);
  const u = n => g.getUniformLocation(p, n), T = u('t'), L = u('l'), M = u('m'); g.uniform1f(u('px'), 2.2 / canvas.width); let on = true, last = 0, t = 20 + Math.random() * 60, l = 0, v = 0, goal = 0, m = 0;
  const draw = at => { if (!on) return; let d = last ? Math.min(.05, (at - last) / 1000) : .016; last = at; const n = now();
    goal += (n.level - goal) * (1 - Math.exp(-d * (n.level > goal ? 14 : 5))); // quick to rise, slow to settle, like something thick
    for (let i = 0; i < 2; i++) { v += ((goal - l) * 90 - v * 17) * d / 2; l += v * d / 2; } m += ((n.think ? 1 : 0) - m) * (1 - Math.exp(-d * 2.5)); t += d * (n.calm ? .35 : .85 + Math.max(0, l) * 1.9 + m * 1.1);
    g.uniform1f(T, t); g.uniform1f(L, Math.max(0, Math.min(1.1, l))); g.uniform1f(M, m); g.drawArrays(g.TRIANGLES, 0, 3); requestAnimationFrame(draw); };
  requestAnimationFrame(draw); return () => { on = false; g.getExtension('WEBGL_lose_context')?.loseContext(); };
}
if (typeof document === 'undefined') { let s = { level: 0, think: false }; onmessage = e => { if (e.data.canvas) { if (!run(e.data.canvas, () => s)) postMessage('no'); } else s = e.data; }; }
// Puts the circle into box. now() gives { level: 0 to 1, think }. Returns a function that removes it.
export function orb(box, now) {
  const c = document.createElement('canvas'), calm = matchMedia('(prefers-reduced-motion:reduce)').matches, flat = () => box.classList.add('flat'); c.setAttribute('aria-hidden', 'true'); box.classList.remove('flat'); box.replaceChildren(c);
  const side = Math.min(1100, Math.round((c.clientWidth || 340) * Math.min(3, devicePixelRatio || 1))); c.width = c.height = side; let worker = null, stop = null, on = true;
  if (c.transferControlToOffscreen && window.Worker) try { worker = new Worker('/orb.js', { type: 'module' }); worker.onmessage = flat; worker.onerror = flat; const o = c.transferControlToOffscreen(); worker.postMessage({ canvas: o }, [o]); (function tick() { if (!on) return; const n = now(); worker.postMessage({ level: n.level, think: n.think, calm }); requestAnimationFrame(tick); })(); } catch { worker?.terminate(); worker = null; flat(); }
  else { stop = run(c, () => ({ ...now(), calm })); if (!stop) flat(); }
  return () => { on = false; stop?.(); worker?.terminate(); box.replaceChildren(); };
}

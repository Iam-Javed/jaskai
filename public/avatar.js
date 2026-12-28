// A person in voice calls who is busy with something and talks with you meanwhile, like a friend on a call. The people do not exist: the scenes were made with AI, and the call says so.
// faces/scenes.json: { "male": [{ "clip": "male-desk.mp4", "still": "male-desk.webp", "mouth": "male-desk-inside.webp", "data": "male-desk-lips.json" }], "female": [...] }. The clip is one endless take with a closed mouth.
// mouth: the inside of the same person's mouth, twice: looking down at the work, and looking at you. data: where the lips and the chin are in every picture of the clip, and the widest opening while talking (open, in widths of the mouth).
// While JaskAi talks, the lips and the jaw move with the sound of that moment (lips.js). While it listens, nothing moves them.
import { lips } from './lips.js';
let all = null; const last = {};
const list = async () => all ||= await (await fetch('/faces/scenes.json', { cache: 'no-cache' })).json();
const good = s => ['clip', 'still', 'mouth', 'data'].every(k => /^[\w-]+\.(mp4|webp|json)$/.test(s?.[k]));
const VS = 'attribute vec2 a;varying vec2 p;void main(){p=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0,1);}';
// The lips and the jaw of the live picture itself are moved, so skin, light and head always fit. Between the lips are the same person's own teeth and tongue, from a moment of the same take in which the mouth was open.
// L: left corner of the closed mouth, X: from there to the right corner, Y: as long as X, towards the chin. In these units u goes along the mouth and v down. line: the closed lips, v = u(1-u)(a+bu+cuu). turn: 0 looks down, 1 looks at you.
const FS = `precision highp float;varying vec2 p;uniform sampler2D A,S;uniform vec2 L,X,Y,size;uniform vec3 line;uniform vec4 box;uniform float open,round_,turn,soft;
float lineAt(float u){float k=clamp(u,0.,1.);return k*(1.-k)*(line.x+line.y*k+line.z*k*k);}
void main(){vec2 q=p*size-L;float D=X.x*Y.y-X.y*Y.x;vec2 t=vec2(q.x*Y.y-q.y*Y.x,q.y*X.x-q.x*X.y)/D;gl_FragColor=vec4(texture2D(A,p).rgb,1.);if(open<=0.||abs(t.x-.5)>1.5||t.y<-.6||t.y>2.)return;
 float u=t.x,e=u-.5;u=.5+e*(1.+round_*.42*exp(-e*e*1.6-(t.y-.05)*(t.y-.05)*5.));
 float edge=mix(.13,.03,smoothstep(0.,.8,open)),k=clamp((u-edge)/(1.-2.*edge),0.,1.),gap=open*pow(4.*k*(1.-k),.65),up=gap*.16,down=gap*.84,c=lineAt(u),jaw=open*.84*exp(-(u-.5)*(u-.5)*1.5),v=t.y-c,h;vec3 o;
 float a=smoothstep(-up-soft,-up+soft,v)*(1.-smoothstep(down-soft,down+soft,v))*smoothstep(0.,soft*2.,gap);
 if(v<(down-up)*.5){h=-v;for(int i=0;i<4;i++)h=-v-up*(1.-smoothstep(0.,.32,h));h=max(h,.004);v=-h;}
 else{h=v;for(int i=0;i<6;i++)h=v-mix(down,jaw,smoothstep(.02,.45,h))*(1.-.35*smoothstep(.3,1.,h))*(1.-smoothstep(.95,1.7,h));h=max(h,.004);v=h;}
 o=texture2D(A,(L+u*X+(v+c)*Y)/size).rgb;
 if(a>0.){vec2 z=clamp((vec2(t.x,t.y)-box.xy)/(box.zw-box.xy),.004,.996);vec3 n=mix(texture2D(S,vec2(z.x*.5,z.y)).rgb,texture2D(S,vec2(z.x*.5+.5,z.y)).rgb,smoothstep(.3,.7,turn));
  float w=t.y-c;n*=mix(.62,1.,smoothstep(-up,-up+.06,w))*mix(.8,1.,smoothstep(0.,.05,down-w))*mix(.35,1.,smoothstep(0.,.3,k*(1.-k)*2.))*mix(.84,1.,smoothstep(0.,.16,gap));o=mix(o,n,a);}
 gl_FragColor=vec4(o,1.);}`;
function painter(canvas, sheet, d) {
  const g = canvas.getContext('webgl', { alpha: false, antialias: false }); if (!g) throw Error('no webgl'); const sh = (k, s) => { const x = g.createShader(k); g.shaderSource(x, s); g.compileShader(x); return x; }, pr = g.createProgram(); g.attachShader(pr, sh(g.VERTEX_SHADER, VS)); g.attachShader(pr, sh(g.FRAGMENT_SHADER, FS)); g.linkProgram(pr); if (!g.getProgramParameter(pr, g.LINK_STATUS)) throw Error('shader ' + g.getProgramInfoLog(pr)); g.useProgram(pr);
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); const a = g.getAttribLocation(pr, 'a'); g.enableVertexAttribArray(a); g.vertexAttribPointer(a, 2, g.FLOAT, false, 0, 0); g.viewport(0, 0, canvas.width, canvas.height);
  const U = Object.fromEntries(['A', 'S', 'L', 'X', 'Y', 'size', 'line', 'box', 'open', 'round_', 'turn', 'soft'].map(n => [n, g.getUniformLocation(pr, n)]));
  [U.A, U.S].forEach((u, k) => { g.activeTexture(g.TEXTURE0 + k); g.bindTexture(g.TEXTURE_2D, g.createTexture()); for (const [n, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, n, v); g.uniform1i(u, k); });
  const put = (k, src) => { g.activeTexture(g.TEXTURE0 + k); g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, src); }; put(1, sheet); g.uniform2f(U.size, d.w, d.h); g.uniform4f(U.box, ...d.inside);
  return { put, draw(f, lip) { const x = f[2] - f[0], y = f[3] - f[1], l = Math.hypot(x, y); g.uniform2f(U.L, f[0], f[1]); g.uniform2f(U.X, x, y); g.uniform2f(U.Y, f[4] * l, f[5] * l); g.uniform3f(U.line, f[6], f[7], f[8]); g.uniform1f(U.turn, f[9]); g.uniform1f(U.soft, .9 * d.w / canvas.width / l); g.uniform1f(U.open, lip.open * d.open); g.uniform1f(U.round_, lip.round); g.drawArrays(g.TRIANGLES, 0, 3); }, end() { g.getExtension('WEBGL_lose_context')?.loseContext(); } };
}
const image = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
// Puts the scene into box. now() gives { speak, an, lag }. Returns a function that removes it. fail: there is no scene, or this device cannot play it.
export function scene(box, who, now, fail) {
  const stage = document.createElement('div'), v = document.createElement('video'); stage.id = 'stage'; let on = true, late = 0, paint = null; const end = () => { on = false; clearTimeout(late); paint?.end(); v.onerror = null; v.pause(); v.removeAttribute('src'); v.load(); stage.remove(); delete box.dataset.scene; }, no = e => { if (on) { console.warn('scene', e?.message || ''); end(); fail?.(); } };
  (async () => {
    const l = await list(); if (!on) return; const fits = (l[who] || []).filter(good); if (!fits.length) return no(Error('none')); const left = fits.filter(s => s !== last[who]), s = last[who] = (left.length ? left : fits)[Math.random() * (left.length || fits.length) | 0]; // another one than last time
    v.muted = v.loop = v.playsInline = true; v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.disablePictureInPicture = true; v.preload = 'auto'; v.tabIndex = -1; v.setAttribute('aria-hidden', 'true'); v.onerror = no; v.src = '/faces/' + s.clip;
    const c = document.createElement('canvas'), tag = document.createElement('span'); c.setAttribute('aria-hidden', 'true'); tag.textContent = 'AI'; tag.title = 'Made with AI. This is not a real person.'; stage.style.backgroundImage = `url(/faces/${s.still})`; stage.append(v, c, tag); box.prepend(stage); box.dataset.scene = who; v.play().catch(() => {}); late = setTimeout(() => { if (!stage.dataset.on) no(Error('too slow')); }, 12000);
    const [d, sheet] = await Promise.all([fetch('/faces/' + s.data).then(r => r.json()), image('/faces/' + s.mouth)]); if (!on) return; c.width = 720; c.height = Math.round(720 * d.h / d.w); paint = painter(c, sheet, d);
    const lip = lips(), exact = !!v.requestVideoFrameCallback; let shown = 0, fresh = true, woke = 0, drawn = -1; if (exact) (function f(_, m) { if (!on) return; if (m) { shown = m.mediaTime; fresh = true; } v.requestVideoFrameCallback(f); })(); // which picture is on, exactly: the mouth must sit on it
    (function draw(t) {
      if (!on) return; requestAnimationFrame(draw); if (!t) return; if (v.paused && !document.hidden && t - woke > 700) { woke = t; v.play().catch(() => {}); } if (v.readyState < 2) return;
      const n = now(), mouth = lip.step(t, { an: n.an, lag: n.lag, talking: n.speak }); if (!exact) { shown = v.currentTime; fresh = true; } if (!fresh && mouth.open === drawn) return; if (fresh) { paint.put(0, v); fresh = false; } drawn = mouth.open; paint.draw(d.frames[Math.round(shown * d.fps) % d.frames.length], mouth); stage.dataset.on = 1;
    })();
  })().catch(no);
  return end;
}

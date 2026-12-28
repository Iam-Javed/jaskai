// A person in voice calls who is busy with something and talks with you meanwhile, like a friend on a call. The people do not exist: the scenes were made with AI, and the call says so.
// faces/scenes.json: { "male": [{ "clip": "male-desk.mp4", "still": "male-desk.webp", "mouth": "male-desk-mouth.webp", "data": "male-desk.json" }], "female": [] }. The clip is one endless take with a closed mouth.
// mouth: two sheets with the same person's own mouth from the same take, from closed to wide open: looking down at the work, and looking at you. data: for every picture, where the face is and which sheet fits.
// While JaskAi talks, the mouth that fits the sound at that moment (lips.js) is laid over the face. While it listens, nothing is.
import { lips } from './lips.js';
let all = null; const last = {};
const list = async () => all ||= await (await fetch('/faces/scenes.json', { cache: 'no-cache' })).json();
const good = s => ['clip', 'still', 'mouth', 'data'].every(k => /^[\w-]+\.(mp4|webp|json)$/.test(s?.[k]));
const VS = 'attribute vec2 a;varying vec2 p;void main(){p=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0,1);}';
// q: the place in the picture. m0, m1: from there to the place on the sheet. sheet_: first or second. tight: only the lips, while the head turns.
const FS = `precision highp float;varying vec2 p;uniform sampler2D A,S;uniform vec3 m0,m1;uniform vec2 size,grid,at;uniform float open,round_,tile,levels,wide,sheet_,tight;
vec4 cell(vec2 x,float k){vec2 c=vec2(mod(k,grid.x),floor(k/grid.x+.001));return texture2D(S,(c+clamp(x/tile,.004,.996))/grid);}
void main(){vec2 q=p*size;vec3 c=texture2D(A,p).rgb,h=vec3(q,1.);vec2 x=vec2(dot(m0,h),dot(m1,h));gl_FragColor=vec4(c,1.);if(open<=0.||x.x<0.||x.y<0.||x.x>tile||x.y>tile)return;
 float first=sheet_*(levels+1.),w=cell(x,first+levels).r*smoothstep(0.,.05,open);vec2 d=(x-at)/wide;w*=mix(1.,1.-smoothstep(.55,1.,length(d*vec2(1.35,1.75))),tight);if(w<.004)return;
 x.x=at.x+(x.x-at.x)*(1.+.17*round_*exp(-dot(d,d)*1.6));float k=clamp(open,0.,1.)*(levels-1.),i=min(floor(k),levels-2.);gl_FragColor=vec4(mix(c,mix(cell(x,first+i).rgb,cell(x,first+i+1.).rgb,k-i),w),1.);}`;
function painter(canvas, sheet, d) {
  const g = canvas.getContext('webgl', { alpha: false, antialias: false }); if (!g) throw Error('no webgl'); const sh = (k, s) => { const x = g.createShader(k); g.shaderSource(x, s); g.compileShader(x); return x; }, pr = g.createProgram(); g.attachShader(pr, sh(g.VERTEX_SHADER, VS)); g.attachShader(pr, sh(g.FRAGMENT_SHADER, FS)); g.linkProgram(pr); if (!g.getProgramParameter(pr, g.LINK_STATUS)) throw Error('shader ' + g.getProgramInfoLog(pr)); g.useProgram(pr);
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); const a = g.getAttribLocation(pr, 'a'); g.enableVertexAttribArray(a); g.vertexAttribPointer(a, 2, g.FLOAT, false, 0, 0); g.viewport(0, 0, canvas.width, canvas.height);
  const U = Object.fromEntries(['A', 'S', 'm0', 'm1', 'size', 'grid', 'at', 'open', 'round_', 'tile', 'levels', 'wide', 'sheet_', 'tight'].map(n => [n, g.getUniformLocation(pr, n)]));
  [U.A, U.S].forEach((u, k) => { g.activeTexture(g.TEXTURE0 + k); g.bindTexture(g.TEXTURE_2D, g.createTexture()); for (const [n, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, n, v); g.uniform1i(u, k); });
  const put = (k, src) => { g.activeTexture(g.TEXTURE0 + k); g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, src); }; put(1, sheet); g.uniform2f(U.size, d.w, d.h); g.uniform2f(U.grid, d.cols, d.rows); g.uniform1f(U.tile, d.tile); g.uniform1f(U.levels, d.levels);
  return { put, draw(f, lip) { const m = d.mouths[f[6]]; g.uniform3f(U.m0, f[0], f[1], f[2]); g.uniform3f(U.m1, f[3], f[4], f[5]); g.uniform1f(U.sheet_, f[6]); g.uniform1f(U.tight, f[7]); g.uniform2f(U.at, m.at[0], m.at[1]); g.uniform1f(U.wide, m.size); g.uniform1f(U.open, lip.open * (1 - .4 * f[7])); g.uniform1f(U.round_, lip.round); g.drawArrays(g.TRIANGLES, 0, 3); }, end() { g.getExtension('WEBGL_lose_context')?.loseContext(); } };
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

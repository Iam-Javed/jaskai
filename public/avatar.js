// A face for voice calls. The two people do not exist: the pictures were made with AI, and the call says so.
// The picture stays a photo. A small program on the graphics chip moves only what moves in a real face: eyelids, lips and jaw, and a little sway.
// Where things are, in parts of a 992 pixel picture. eyes: outer corner, inner corner, height of the upper and lower lid. lips: corners and how far the middle hangs.
const AT = {
  female: { eyes: [[361, 384, 457, 393, 24, 8], [539, 391, 633, 383, 25, 7]], lips: [419, 554, 578, 553, 14.5], head: [497, 400], chin: 675, lid: .8 },
  male: { eyes: [[366, 396, 454, 393, 21, 6], [544, 392, 628, 387, 20, 8]], lips: [427, 563, 578, 560, 7], head: [500, 390], chin: 700, lid: 1 },
};
const FS = `precision highp float;varying vec2 p;uniform sampler2D s;uniform vec4 e0,e1,lp;uniform vec2 h0,h1,head,sway;uniform float sag,o,b,chin,lift,tone;
float arc(float x,float a,float c){float u=(x-(a+c)*.5)/((c-a)*.5);return max(0.,1.-u*u);}
// A closing lid: skin of the colour under the eye comes down, with the lashes as a soft dark line at its edge. x: how far down the lid, y: how much is lid, z: how much is lash.
vec3 lid(vec2 q,vec4 e,vec2 h){float a=arc(q.x,e.x,e.z);if(a<=0.||b<=.001)return vec3(q.y,0.,0.);float base=mix(e.y,e.w,(q.x-e.x)/(e.z-e.x)),k=sqrt(a),top=base-h.x*a,bot=base+h.y*a,crease=top-11.*k,edge=mix(top,bot,b);
 float on=smoothstep(0.,.3,b)*smoothstep(0.,.12,a),lash=on*(1.-smoothstep(.4,3.4,abs(q.y-edge)))*smoothstep(0.,.45,a);
 if(q.y>crease&&q.y<edge+1.)return vec3((q.y-crease)/max(1.,edge-crease),on*smoothstep(-1.,11.,q.y-crease)*smoothstep(.0,.45,a)*(1.-smoothstep(-1.,1.,q.y-edge)),lash);return vec3(q.y,0.,lash);}
void main(){vec2 q=vec2(p.x*.5+.5,.5-p.y*.5)*992.;float dark=0.,deep=0.;
 vec2 d=(q-head)/vec2(300.,340.);float w=exp(-dot(d,d)*dot(d,d)*.55);q-=sway*w;q.y+=lift*smoothstep(560.,992.,q.y);
 float a=arc(q.x,lp.x,lp.z),seam=mix(lp.y,lp.w,(q.x-lp.x)/(lp.z-lp.x))+sag*a,wide=(lp.z-lp.x)*.5,side=exp(-pow((q.x-(lp.x+lp.z)*.5)/(wide*1.35),4.));
 float up=o*.22*a,dn=o*.78*a,jaw=o*.78*side;
 if(q.y<seam){float f=1.-smoothstep(0.,34.,seam-up-q.y);q.y=min(q.y+up*f,seam+0.);if(q.y>=seam-.01&&a>0.)dark=1.;}
 float y=q.y-seam;if(y>0.){float gap=dn;if(y<gap){dark=1.;deep=y/max(gap,.001);}else{float reach=chin-seam+60.,m=mix(jaw,gap,exp(-y/16.));float t=y;for(int i=0;i<3;i++)t=y-m*(1.-smoothstep(.0,1.,t/reach));q.y=seam+max(t,.0);}}
 vec3 l0=lid(q,e0,h0),l1=lid(q,e1,h1),l=l0.y+l0.z>l1.y+l1.z?l0:l1;bool one=l0.y+l0.z>l1.y+l1.z;vec4 e=one?e0:e1;
 vec3 c=texture2D(s,q/992.).rgb;if(l.y>0.){float v=clamp((q.x-e.x)/(e.z-e.x),0.,1.),yy=(e.y+e.w)*.5+44.;vec3 A=texture2D(s,vec2(mix(e.x,e.z,.34),yy)/992.).rgb,B=texture2D(s,vec2(mix(e.x,e.z,.66),yy)/992.).rgb;vec2 g=q+vec2(0.,95.);vec3 grain=texture2D(s,g/992.).rgb-(texture2D(s,(g+vec2(5.,0.))/992.).rgb+texture2D(s,(g-vec2(5.,0.))/992.).rgb+texture2D(s,(g+vec2(0.,5.))/992.).rgb+texture2D(s,(g-vec2(0.,5.))/992.).rgb)*.25;vec3 skin=mix(A,B,smoothstep(.1,.9,v))*(.70+.24*sin(3.1416*clamp(l.x*.75+.05,0.,1.)))*(.84+.16*sin(3.1416*v))+grain*.3;c=mix(c,skin*tone,l.y);}c=mix(c,vec3(.085,.060,.055),l.z*.72);
 if(dark>.5){vec3 lip=texture2D(s,vec2(q.x,seam)/992.).rgb;vec3 in_=mix(vec3(.115,.050,.045),vec3(.17,.075,.07),deep);float teeth=smoothstep(7.,12.,o)*(1.-smoothstep(.10,.42,deep))*smoothstep(.25,.75,a);in_=mix(in_,vec3(.47,.42,.38),teeth*.55);c=mix(lip*.75,in_,smoothstep(1.,6.,o*a));}
 gl_FragColor=vec4(c,1.);}`;
const pics = {}; const picture = who => pics[who] ||= new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { delete pics[who]; no(Error('no picture')); }; i.src = `/faces/${who}.webp`; });
export const ready = who => picture(who).catch(() => {});
// Puts the face into box. now() gives { level: 0 to 1, speak, think }. Returns a function that removes it. fail: this device cannot show it.
export function face(box, who, now, fail) {
  const c = document.createElement('canvas'), k = AT[who], calm = matchMedia('(prefers-reduced-motion:reduce)').matches; c.setAttribute('aria-hidden', 'true'); box.classList.remove('flat'); box.classList.add('face'); const tag = document.createElement('span'); tag.textContent = 'AI'; tag.title = 'This face was made with AI. It is not a real person.'; box.replaceChildren(c, tag);
  c.width = c.height = Math.min(992, Math.round((box.clientWidth || 300) * Math.min(3, devicePixelRatio || 1))); let on = true, g = null; const end = () => { on = false; g?.getExtension('WEBGL_lose_context')?.loseContext(); box.classList.remove('face'); box.style.removeProperty('--say'); box.replaceChildren(); };
  picture(who).then(img => {
    if (!on) return; g = c.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' }); if (!g) throw Error('no webgl');
    const sh = (t, x) => { const q = g.createShader(t); g.shaderSource(q, x); g.compileShader(q); return q; }, pr = g.createProgram(); g.attachShader(pr, sh(g.VERTEX_SHADER, 'attribute vec2 a;varying vec2 p;void main(){p=a;gl_Position=vec4(a,0,1);}')); g.attachShader(pr, sh(g.FRAGMENT_SHADER, FS)); g.linkProgram(pr); if (!g.getProgramParameter(pr, g.LINK_STATUS)) throw Error('shader');
    g.useProgram(pr); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); const at = g.getAttribLocation(pr, 'a'); g.enableVertexAttribArray(at); g.vertexAttribPointer(at, 2, g.FLOAT, false, 0, 0); g.viewport(0, 0, c.width, c.height);
    g.bindTexture(g.TEXTURE_2D, g.createTexture()); g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, img); for (const [n, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, n, v);
    const u = n => g.getUniformLocation(pr, n), [e, f] = k.eyes, U = { o: u('o'), b: u('b'), sway: u('sway'), lift: u('lift') }; g.uniform4f(u('e0'), e[0], e[1], e[2], e[3]); g.uniform4f(u('e1'), f[0], f[1], f[2], f[3]); g.uniform2f(u('h0'), e[4], e[5]); g.uniform2f(u('h1'), f[4], f[5]); g.uniform4f(u('lp'), ...k.lips.slice(0, 4)); g.uniform1f(u('sag'), k.lips[4]); g.uniform2f(u('head'), ...k.head); g.uniform1f(u('chin'), k.chin); g.uniform1f(u('tone'), k.lid);
    let last = 0, t = Math.random() * 50, open = 0, blink = 0, next = 1.5 + Math.random() * 2, since = 0, nod = 0;
    const draw = ms => {
      if (!on) return; const d = last ? Math.min(.05, (ms - last) / 1000) : .016; last = ms; t += d; since += d; const n = now(), s = n.speak ? Math.min(1, n.level * 1.15) : 0;
      const goal = s < .07 ? 0 : (3 + 13 * s) * (.72 + .28 * Math.sin(t * 21) * Math.sin(t * 13.7)); open += (goal - open) * (1 - Math.exp(-d * (goal > open ? 26 : 18))); nod += (s - nod) * (1 - Math.exp(-d * 3));
      if (since > next) { since = 0; next = Math.random() < .14 ? .28 : 2.2 + Math.random() * 3.6; } const x = since / .2; blink = x < 1 && t > 1 ? (x < .35 ? x / .35 : Math.max(0, 1 - (x - .35) / .65)) : 0; blink = blink * blink * (3 - 2 * blink); // shuts fast, opens slower
      const m = calm ? 0 : 1; g.uniform1f(U.o, open); g.uniform1f(U.b, calm ? 0 : blink); g.uniform2f(U.sway, m * (3.2 * Math.sin(t * .43) + 1.8 * Math.sin(t * 1.03 + 1) + nod * 2 * Math.sin(t * 2.1)), m * (2.2 * Math.sin(t * .37 + 2) + nod * 3 * Math.sin(t * 2.9) + (n.think ? 2 : 0))); g.uniform1f(U.lift, m * 2.2 * Math.sin(t * 1.55));
      g.drawArrays(g.TRIANGLES, 0, 3); box.style.setProperty('--say', (n.speak ? n.level : 0).toFixed(2)); requestAnimationFrame(draw);
    }; requestAnimationFrame(draw);
  }).catch(() => { if (on) { end(); fail?.(); } });
  return end;
}

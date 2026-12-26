// The festival show: fire, sparks, powder, petals and snow with real physics, drawn by the graphics chip.
// Everything is worked out once, before the show. Then each frame is a single draw call, so it stays smooth on phones.
// The lamps, flowers, lanterns and kites are small 3D-rendered pictures in /fest. No pictures of gods, out of respect.

/* ---------- the engine. One "bit" = 24 numbers: A place and speed, B start, life, air drag, gravity, C size, kind, seed, spin,
   D colour and strength, E sway, sway speed, growth, moment it is lit, F picture, blur, stretch, extra ---------- */
const N = 24, SPARK = 0, GLOW = 1, SMOKE = 2, PETAL = 3, FLAME = 4, FIRE = 5, STAND = 6, HANG = 7, KITE = 8, STRING = 9, SNOW = 10, ORBIT = 11, BLAZE = 12;
const VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 q;layout(location=1) in vec4 A;layout(location=2) in vec4 B;layout(location=3) in vec4 C;layout(location=4) in vec4 D;layout(location=5) in vec4 E;layout(location=6) in vec4 F;
uniform float T;uniform vec2 V;uniform vec4 cell[8];uniform float tall[8];
out vec2 uv;out vec2 tx;out vec4 col;flat out vec4 k;flat out vec4 m;out float sh;
float h(float n){return fract(sin(n*12.9898)*43758.5453);}
float wob(float t,float s){return sin(t*2.1+s)*.5+sin(t*5.3+s*1.7)*.3+sin(t*11.7+s*2.3)*.2;}
void main(){
  float age=T-B.x,u=age/B.y,s=C.x,seed=C.z,amp=D.a;int K=int(C.y+.5);
  if(age<0.||u>1.){gl_Position=vec4(2.,2.,2.,1.);return;}
  float g=max(B.z,.02),ex=exp(-g*age),far=(1.-ex)/g;
  vec2 pos=A.xy+A.zw*far-vec2(0.,B.w/g*(age-far)),vel=A.zw*ex-vec2(0.,B.w*far),off=vec2(0.);
  if(K==11){float a=E.y*age+seed;pos=A.xy+vec2(A.z*cos(a),A.w*sin(a));vel=vec2(-A.z*sin(a),A.w*cos(a))*E.y;s*=1.-.4*sin(a);amp*=(.72-.38*sin(a))*smoothstep(0.,.12,u)*smoothstep(1.,.85,u);}
  else if(K!=7&&K!=6){pos.x+=E.x*(sin(E.y*age+seed)-sin(seed));vel.x+=E.x*E.y*cos(E.y*age+seed);}
  int c=int(F.x+.5);float H=tall[c];vec2 w=q*.5+.5;sh=1.;uv=q;m=vec4(1.,F.y,F.w,0.);col=vec4(D.rgb,amp);
  float ease=smoothstep(0.,min(.7,B.y*.2),age)*smoothstep(0.,min(.9,B.y*.2),B.y-age);
  if(K==0||K==11){
    float core=max(s,1.15/V.y),dim=clamp(s/core,.3,1.);vec2 d=normalize(vel+vec2(1e-5,0.)),n=vec2(-d.y,d.x);
    float L=length(vel)*F.z*.5,hw=core*4.,hl=L+hw;off=d*(q.x*hl-L)+n*q.y*hw;uv=vec2(q.x*hl,q.y*hw)/core;m.x=max(L/core,.001);
    if(K==0){col.rgb=mix(vec3(1.,.93,.8),D.rgb,smoothstep(0.,.14,u));col.rgb=mix(col.rgb,D.rgb*vec3(1.,.5,.28),smoothstep(.55,1.,u));
      amp*=smoothstep(1.,.42,u)*(1.-.4*u);amp*=mix(1.,step(.45,h(floor(age*26.)+seed))*1.7,smoothstep(.35,.65,u)*F.w);}
    col.a=amp*dim;
  }else if(K==1){off=q*s*vec2(1.,F.z);col.a=amp*(F.w>.5?ease*(1.+.09*wob(T,seed)):pow(1.-u,2.4)*smoothstep(0.,.03,u));}
  else if(K==2||K==5){s*=1.+E.z*far*g;float a=seed+C.w*age,cs=cos(a),sn=sin(a);off=mat2(cs,sn,-sn,cs)*q*s;}
  else if(K==3){float a=C.w*age+seed,b=C.w*.71*age+seed*2.3,z=C.w*.43*age+seed*3.1;vec3 X=vec3(cos(z)*cos(a),sin(z)*cos(a),-sin(a)),Y=vec3(-sin(z)*cos(b)+cos(z)*sin(a)*sin(b),cos(z)*cos(b)+sin(z)*sin(a)*sin(b),cos(a)*sin(b));
    off=q.x*s*X.xy+q.y*s*H*Y.xy;vec3 n=cross(X,Y);sh=.42+.5*abs(n.z)+.35*pow(abs(dot(n,normalize(vec3(.4,.7,.6)))),6.);col.a=amp*smoothstep(0.,.35,age)*smoothstep(0.,.8,B.y-age);}
  else if(K==4){float on=min(1.,age/.45);on*=1.+.35*exp(-age*5.)*sin(age*16.);off=vec2(q.x*s,w.y*s*3.2)*on;col.a=amp*smoothstep(0.,.9,B.y-age);uv=vec2(q.x,w.y);}
  else if(K==12){off=vec2(q.x*s,w.y*s*2.7);uv=vec2(q.x,w.y);col.a=amp*smoothstep(0.,1.4,age)*smoothstep(0.,1.2,B.y-age);}
  else if(K==6){off=vec2(q.x*s,w.y*2.*s*H*F.z);col.a=amp*ease;}
  else if(K==7){float a=E.x*sin(E.y*T+seed)+C.w,cs=cos(a),sn=sin(a);off=mat2(cs,sn,-sn,cs)*vec2(q.x*s,-(1.-w.y)*2.*s*H*F.z);col.a=amp*ease;}
  else if(K==8){float a=C.w+.30*sin(E.y*age+seed+1.1)+.05*wob(T,seed),cs=cos(a),sn=sin(a);off=mat2(cs,sn,-sn,cs)*vec2(q.x*s*(.93+.07*sin(T*3.+seed)),q.y*s*H);sh=.92+.12*sin(T*2.3+seed);col.a=amp*ease;}
  else if(K==9){vec2 an=F.xy,d=pos-an;uv=w;off=(an-pos)+vec2(d.x*(w.x*1.1-.05),d.y*w.y);uv=vec2(w.x*1.1-.05,w.y);m=vec4(abs(d.x)*V.y,abs(d.y)*V.y,0.,0.);col.a=amp*ease;}
  else{float r=max(s,1./V.y);off=q*r;col.a=amp*pow(clamp(s/r,.4,1.),2.)*smoothstep(0.,.6,age)*smoothstep(0.,.9,B.y-age);}
  if(K==6||K==7){float on=E.w<=0.?1.:smoothstep(0.,.55,T-E.w);col.rgb*=mix(vec3(.17,.18,.25),vec3(1.+(E.w>0.?.07*wob(T,E.w*9.):0.)),on);}
  vec4 r=cell[c];tx=vec2(mix(r.x,r.z,w.x),mix(r.w,r.y,w.y));k=vec4(float(K==11?0:K),seed,u,age);
  vec2 p=pos+off;gl_Position=vec4(p.x/V.x*2.-1.,p.y*2.-1.,0.,1.);
}`;
const FS = `#version 300 es
precision highp float;
in vec2 uv;in vec2 tx;in vec4 col;flat in vec4 k;flat in vec4 m;in float sh;out vec4 o;
uniform sampler2D pic;uniform sampler2D noise;uniform float T;
vec4 lit(vec3 c){c=1.-exp(-c*1.5);c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;c=max(c,0.);return vec4(c,max(c.r,max(c.g,c.b)));}
void main(){
  int K=int(k.x+.5);float r=dot(uv,uv);
  if(K==0){float e=max(abs(uv.x)-m.x,0.),d=e*e+uv.y*uv.y,t=clamp(uv.x/m.x*.5+.5,0.,1.),c=exp(-d*1.5),a=(c+.2*exp(-d*.32))*mix(mix(.10,.85,m.y),1.,t*t)*smoothstep(16.,9.,d);o=lit((col.rgb*a+vec3(1.,.95,.88)*c*c*.55*t)*col.a*1.7);}
  else if(K==1){if(r>1.)discard;float f=1.-r;o=lit(col.rgb*col.a*f*f*(.35+.65/(1.+22.*r)));}
  else if(K==2){if(r>1.)discard;float a=k.y,n=texture(noise,uv*.21+vec2(a*.37,a*.61)+k.w*.012).r,n2=texture(noise,uv*.55+vec2(a*.71,a*.13)-k.w*.02).r,f=smoothstep(.26,1.02,(1.-r)*(.35+n*1.1)*(.62+.6*n2));
    float al=f*col.a*smoothstep(0.,.07,k.z)*pow(1.-k.z,1.3),l=.62+.62*n+.18*uv.y;o=vec4(min(col.rgb*l,1.)*al,al);}
  else if(K==5){if(r>1.)discard;float n=texture(noise,uv*.3+vec2(k.y*.37,k.y*.61-k.w*.35)).r,u=k.z,f=smoothstep(u*.75,u*.75+.38,(1.-r)*(.25+n*1.25));vec3 c=mix(vec3(1.,.74,.32),vec3(1.,.30,.05),smoothstep(0.,.45,u));c=mix(c,vec3(.45,.05,.01),smoothstep(.45,1.,u));o=lit(c*f*(1.-r)*(1.-r)*col.a*(1.-u)*smoothstep(0.,.08,u));}
  else if(K==4){float t=T+k.y*7.,y=uv.y/(.80+.13*texture(noise,vec2(t*.23,k.y)).r),x=uv.x-(texture(noise,vec2(t*.31-uv.y*.12,k.y+.3)).r-.5)*1.25*uv.y*uv.y;
    if(y>1.)discard;float w=.60*pow(y,.42)*pow(1.-y,.62)*1.25+.001,d=abs(x)/w,b=smoothstep(1.,.45,d),in1=smoothstep(.85,0.,d)*smoothstep(.04,.30,y);
    vec3 c=mix(vec3(1.,.42,.07),vec3(1.,.80,.42),in1)*b*(.35+1.5*smoothstep(.02,.35,y));c+=vec3(1.,.93,.75)*in1*in1*1.5*smoothstep(1.,.35,y);c+=vec3(.08,.20,.75)*b*smoothstep(.22,0.,y)*.8;o=lit(c*col.a);}
  else if(K==12){ // a wood fire: tongues torn off by rising noise
    float t=T*.62+k.y,y=uv.y/max(col.a,.05),lick=texture(noise,vec2(uv.x*.16+k.y,uv.y*.20-t*.55)).r-.5,x=uv.x+lick*1.5*y*(1.1-.3*y)+.10*sin(T*1.7+k.y)*y*y;
    float n=texture(noise,vec2(x*.24+k.y*.7,uv.y*.26-t*.95)).r,n2=texture(noise,vec2(x*.62-k.y,uv.y*.52-t*1.7)).r,w=.70*pow(max(1.-y*.92,0.),.75)*smoothstep(-.06,.16,y)+.001,d=abs(x)/w;
    float f=(1.-d*d*.85)*1.15+(n-.5)*2.3*(.25+y)+(n2-.5)*1.1*(.2+y)-y*.62;f*=smoothstep(.98,.60,y)*smoothstep(1.,.72,abs(uv.x))*smoothstep(0.,.07,uv.y);f=clamp(f,0.,1.35);
    vec3 c=vec3(1.,.27,.035)*smoothstep(.04,.42,f)*.75+vec3(1.,.55,.10)*smoothstep(.30,.80,f)*.9+vec3(1.,.86,.50)*smoothstep(.72,1.25,f)*1.3;o=lit(c*1.05);}
  else if(K==9){float f=pow(clamp(uv.y,0.,1.),1.8),sl=1.8*pow(clamp(uv.y,.001,1.),.8)*m.x/max(m.y,1.),d=abs(uv.x-f)*m.x/sqrt(1.+sl*sl),a=smoothstep(1.1,.2,d)*col.a;o=vec4(col.rgb*a,a);}
  else if(K==10){float a=smoothstep(1.,1.-max(m.y,.05),sqrt(r))*col.a;o=vec4(col.rgb*a,a);}
  else{vec4 c=texture(pic,tx,m.y);float g=K==8?mix(.48,1.02,smoothstep(-1.1,1.1,uv.x*.55-uv.y*.75)):1.;o=vec4(min(c.rgb*col.rgb*sh*g,c.a),c.a)*min(col.a,1.);}
  if(o.a<.002)discard;
}`;
function noise() { // soft tileable clouds
  const n = 256, out = new Uint8Array(n * n), f = new Float32Array(n * n); let amp = 1, all = 0;
  for (let s = 4; s <= 64; s *= 2, amp *= .55) { const g = Float32Array.from({ length: s * s }, Math.random); all += amp; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const X = x * s / n, Y = y * s / n, i = X | 0, j = Y | 0, a = X - i, b = Y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), i2 = (i + 1) % s, j2 = (j + 1) % s; f[y * n + x] += amp * ((g[j * s + i] * (1 - u) + g[j * s + i2] * u) * (1 - v) + (g[j2 * s + i] * (1 - u) + g[j2 * s + i2] * u) * v); } }
  for (let i = 0; i < f.length; i++) out[i] = 255 * Math.min(1, Math.max(0, (f[i] / all - .5) * 1.7 + .5)); return out;
}

/* ---------- building blocks. The height of the picture is 1, its width is W. y = 0 is the bottom ---------- */
const GOLD = [1, .68, .26], SILVER = [.86, .92, 1], RED = [1, .2, .13], GREEN = [.3, 1, .42], BLUE = [.28, .48, 1], PINK = [1, .3, .62], VIOLET = [.66, .36, 1], AMBER = [1, .5, .14], WHITE = [1, 1, 1], WARM = [1, .52, .17];
export function compose(id, W, floor, top, small, rand = Math.random) {
  const bits = [], cues = [], S = Math.min(1, W * 1.35), much = small ? .62 : 1, r = (a, b) => a + rand() * (b - a), pick = a => a[rand() * a.length | 0], many = n => Math.max(1, Math.round(n * much)), pics = PICS[id], pic = n => { const i = pics.indexOf(n); if (i < 0) throw Error(id + ' has no ' + n); return i; };
  const add = (layer, kind, t, life, x, y, { vx = 0, vy = 0, drag = 0, g = 0, size = .002, spin = 0, c = WHITE, a = 1, sway = 0, rate = 1, grow = 0, lit = 0, cell = 0, blur = 0, long = 1, x: more = 0, seed = r(0, 6.283) } = {}) => { bits.push({ layer, b: [x, y, vx, vy, t, life, drag, g, size, kind, seed, spin, ...c, a, sway, rate, grow, lit, cell, blur, long, more] }); };
  const cue = (t, s, x = W / 2, v = 1) => cues.push({ t, s, pan: Math.max(-1, Math.min(1, x / W * 2 - 1)), v });
  const glow = (t, life, x, y, size, c, a, steady = 1, long = 1, layer = 0) => add(layer, GLOW, t, life, x, y, { size, c, a, long, x: steady });
  const k = {
    W, S, floor, top, r, pick, add, cue, glow, many,
    flame(t, end, x, y, s, a = 1) { add(6, FLAME, t, end - t, x, y, { size: s, a }); glow(t, end - t, x, y + s * 1.3, s * 7, WARM, .30); glow(t, end - t, x, y + s, s * 22, WARM, .085); },
    // one lamp after another, left to right, each lit by a tiny travelling spark
    diyas(t, end, n, gap = .28, size = .041 * (.5 + .5 * S)) {
      for (let i = 0; i < n; i++) { const x = (i + .5) / n * W, y = floor + .006 + (i % 2 ? .012 : 0), on = t + i * gap; add(i % 2 ? 3 : 4, STAND, Math.max(0, t - .9), end - Math.max(0, t - .9), x, y, { size, lit: on + .05, cell: pic('diya') }); k.flame(on, end + r(-.2, .1), x + size * .93, y + size * .60, size * .27); glow(on, end - on, x, y, size * 3.2, WARM, .30, 1, .22, 2);
        for (let j = 0; j < 7; j++) add(7, SPARK, on, r(.3, .7), x + size * .93, y + size * .7, { vx: r(-.05, .05), vy: r(.03, .13), g: .15, size: .0011, c: GOLD, long: .03 }); cue(on, 'light', x, .6); }
    },
    burst(t, x, y, R, c, { c2 = 0, kind = 'peony', n = 150 } = {}) {
      n = many(n); const will = kind === 'willow', lag = will ? 9 : 5, drag = will ? 1.5 : 1.9, life = will ? 3.3 : 2;
      for (let i = 0; i < n; i++) { // points on a ball, seen from the side, so it looks round and deep
        const z = r(-1, 1), a = r(0, 6.283), q = Math.sqrt(1 - z * z), v = R * drag * r(.9, 1.08) * 1.12, vx = Math.cos(a) * q * v, vy = Math.sin(a) * q * v, l = life * r(.78, 1.12), hue = c2 && i % 3 === 0 ? c2 : c, seed = r(0, 6);
        for (let j = 0; j < lag; j++) add(8, SPARK, t + j * (will ? .055 : .034), l - j * .03, x, y, { vx, vy, drag, g: will ? .115 : .085, size: (j ? .0013 : .0019) * (.6 + .4 * S), c: hue, a: j ? .8 * (1 - j / lag) : 1.5, long: (will ? .055 : .034) * 1.12, blur: j ? 1 : .85, x: kind === 'crackle' || i % 4 === 0 ? 1 : .15, seed });
      }
      glow(t, .55, x, y, R * 2.8, c, .75, 0); glow(t, .28, x, y, R * .5, WHITE, 1.5, 0); glow(t, 2.4, x, y, R * 2, c, .34, 0);
      for (let i = 0; i < 5; i++) add(1, SMOKE, t + .15, r(2.6, 4), x + r(-.3, .3) * R, y + r(-.3, .3) * R, { vx: r(.01, .03), vy: .008, size: R * .55, grow: .7, drag: .6, c: [.30, .29, .34], a: .13, spin: r(-.1, .1) });
      cue(t, kind === 'crackle' ? 'crack' : 'boom', x, Math.min(1, .45 + R * 1.6));
    },
    rocket(t, x0, x, y, R, c, o) { // goes up from the ground, slows down and opens at the top
      const up = 1.15, H = y - floor, vy = 2 * H / up, g = vy / up, vx = (x - x0) / up; cue(t, 'rise', x0, .7); add(8, SPARK, t, up, x0, floor, { vx, vy, g, size: .0019, c: GOLD, a: 1.7, long: .035 });
      const n = many(130); for (let i = 0; i < n; i++) { const a = i / n * up, px = x0 + vx * a, py = floor + vy * a - g * a * a / 2; add(7, SPARK, t + a, r(.35, .95), px, py, { vx: vx * .2 + r(-.03, .03), vy: (vy - g * a) * .18 + r(-.05, .02), drag: 1.5, g: .16, size: .0011, c: AMBER, a: .9, long: .03 }); }
      for (let i = 0; i < 8; i++) { const a = i / 8 * up; add(1, SMOKE, t + a, 2.4, x0 + vx * a, floor + vy * a - g * a * a / 2, { size: .018, grow: 1.6, drag: .8, c: [.36, .33, .33], a: .10, vx: .012 }); } k.burst(t + up, x, y, R, c, o);
    },
    anar(t, len, x, h, y0 = floor) { // a flower pot: a golden fountain from the ground
      cue(t, 'fountain', x, .8); const n = many(1700), v = Math.sqrt(2 * .95 * h) * 1.28;
      for (let i = 0; i < n; i++) { const a = Math.pow(rand(), .85) * len, power = Math.min(1, .3 + a / (len * .3)) * Math.min(1, (len - a) / .7 + .25), s = v * r(.55, 1) * power; add(7, SPARK, t + a, r(.7, 1.25), x + r(-.002, .002), y0 + .012, { vx: s * r(-.17, .17), vy: s, drag: .55, g: .95, size: r(.0010, .0018), c: rand() < .25 ? SILVER : GOLD, a: r(.7, 1.4), long: .042, x: rand() < .4 ? 1 : 0 }); }
      glow(t, len + .3, x, y0 + h * .3, h * 1.1, GOLD, .26); glow(t, len + .3, x, y0 + .02, .09, GOLD, .9); glow(t, len + .3, x, y0, .42 * S, GOLD, .32, 1, .13);
      for (let i = 0; i < 9; i++) add(1, SMOKE, t + r(.5, len), 3, x + r(-.02, .02), y0 + h * r(.6, .95), { size: .05 * S, grow: 1.5, drag: .7, vy: .04, vx: r(-.01, .03), c: [.42, .33, .24], a: .11 });
    },
    bonfire(t, end, x, w) { cue(t, 'fire', x, .8); cues.at(-1).len = end - t; add(5, BLAZE, t, end - t, x, floor + w * .22, { size: w * 1.15 }); add(5.1, BLAZE, t, end - t, x + w * .12, floor + w * .18, { size: w * .72 }); add(4, STAND, Math.max(0, t - 1), end - Math.max(0, t - 1), x, floor - w * .10, { size: w * 1.15, lit: t + .4, cell: pic('logs') });
      const m = many(130); for (let i = 0; i < m; i++) add(7, SPARK, t + rand() * (end - t - 1), r(1.2, 3), x + r(-w, w) * .7, floor + r(.02, .1), { vy: r(.1, .3), vx: r(-.03, .05), drag: .35, g: -.03, sway: r(.008, .03), rate: r(1.5, 4), size: r(.0009, .0016), c: AMBER, a: r(.7, 1.4), long: .025, x: .4 }); glow(t, end - t, x, floor + .07, w * 6, WARM, .42); glow(t, end - t, x, floor, w * 7, WARM, .3, 1, .14); },
    // petals falling from the top, turning in the air. Some are close and out of focus
    petals(t, end, n, kinds, o = {}) { n = many(n); for (let i = 0; i < n; i++) { const near = rand() < .12, z = near ? r(1.7, 2.5) : r(.65, 1.15), [name, size, tint = WHITE] = kinds[i % kinds.length], fall = r(.10, .15) * (.7 + z * .4), at = t + rand() * Math.max(.1, end - t - 3.2); add(near ? 9 : z < .85 ? 2 : 5, PETAL, at, Math.min(end - at, 1.15 / fall), r(-.05, W * 1.02), o.from ?? 1.04, { vx: r(-.012, .03), vy: -fall, size: size * z * (.62 + .38 * S), spin: r(.7, 2.2) * pick([-1, 1]), sway: r(.012, .045), rate: r(.8, 1.9), cell: pic(name), blur: near ? 2.6 : z < .8 ? .7 : 0, c: tint.map(v => v * r(.88, 1.05)), a: near ? .75 : 1 }); } },
    snow(t, end, n) { n = many(n); for (let i = 0; i < n; i++) { const z = Math.pow(rand(), 2.2), at = t - 8 + rand() * (end - t + 6), v = .045 + z * .10; add(z > .75 ? 9 : 2, SNOW, at, Math.min(1.12 / v, end - at), r(-.12, W * 1.02), 1.04, { vx: .012 + z * .02, vy: -v, sway: r(.006, .022), rate: r(.5, 1.6), size: .0013 + z * .0068, blur: .55 + z * .4, c: [.90, .95, 1], a: z > .75 ? .34 : r(.45, .95) }); } },
    powder(t, x, y, vx, vy, c, R = .2) { cue(t, 'puff', x, .8); const dark = c.map(v => v * .72); for (let i = 0; i < 46; i++) { const s = r(.04, 1.08); add(i % 3 ? 2 : 5, SMOKE, t + r(0, .1), r(3.6, 6.2), x, y, { vx: vx * s + r(-.17, .17) * S, vy: vy * s + r(-.06, .10), drag: 2.1, g: .012, size: R * r(.15, .40) * (.6 + s * .5), grow: 1.5, c: i % 4 ? c : dark, a: r(.26, .5), spin: r(-.25, .25), sway: .008, rate: .6 }); }
      const n = many(150); for (let i = 0; i < n; i++) { const s = r(.3, 1.35); add(6, SNOW, t, r(1.4, 3.4), x, y, { vx: vx * s + r(-.32, .32) * S, vy: vy * s + r(-.1, .24), drag: 2.4, g: r(.10, .24), size: r(.0007, .0021), blur: .7, c, a: r(.5, 1) }); } },
    toran(t, end) { // marigold garland with mango leaves, hung from left to right
      const loops = Math.max(2, Math.round(W / .30)), lw = W / loops, sag = .055 * (.6 + .4 * S), sz = .0125 * (.62 + .38 * S); for (let i = 0; i < loops; i++) { const n = Math.round(lw / (sz * 1.55)); for (let j = 0; j <= n; j++) { const f = j / n, x = (i + f) * lw, y = top - sag * 4 * f * (1 - f) + sz, on = t + x / W * 1.1; add(4, HANG, on, end - on, x, y + sz * .3, { size: sz * r(.93, 1.1), spin: r(-.5, .5), sway: .03, rate: 1.2, c: [.92, .86, .84], seed: x * 4, cell: pic((j >> 1) % 2 ? 'marigold2' : 'marigold') }); if (j % 4 === 2) add(3, HANG, on, end - on, x, y, { size: sz * .62, sway: .09, rate: 1.5, seed: x * 5 + r(0, .7), spin: r(-.08, .08), cell: pic('leaf') }); } for (let j = 0; j < 4; j++) add(4, HANG, t + i * lw / W, end - t - i * lw / W, i * lw, top - j * sz * 1.5 + sz * .6, { size: sz * (1.1 - j * .1), sway: .04 * j, rate: 1.4, seed: i, cell: pic(j % 2 ? 'marigold2' : 'marigold') }); } },
    lamp(t, end, x, size, y = floor) { const H = 1.812 * 2 * size, on = t; add(4, STAND, Math.max(0, t - 1), end - Math.max(0, t - 1), x, y, { size, lit: on, cell: pic('lamp') }); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * .72; k.flame(on + i * .16, end, x + Math.cos(a) * size * .97, y + H * .805 + Math.sin(a) * size * .32 + size * .06, size * .115, .95); } glow(on, end - on, x, y, size * 3, WARM, .28, 1, .2, 2); cue(on, 'bell', x, .7); },
    stars(t, end, n) { for (let i = 0; i < n; i++) add(1, SPARK, t + r(0, 1.5), 60, r(0, W), r(.35, 1), { size: r(.0006, .0013), c: pick([SILVER, SILVER, GOLD]), a: r(.3, .9), long: 0 }); },
    motes(t, end, n, c, up = 1) { n = many(n); for (let i = 0; i < n; i++) { const at = t + rand() * (end - t - 2.5); add(6, SPARK, at, r(2.5, 5), r(0, W), up ? r(0, .7) : r(.2, 1), { vy: r(.02, .07) * (up ? 1 : -1), vx: r(-.01, .01), sway: r(.01, .04), rate: r(.6, 1.6), size: r(.0009, .0019), c, a: r(.5, 1.2), long: .02, x: .35 }); } },
    fanoos(t, end, n) { for (let i = 0; i < n; i++) { const x = (i + .5) / n * W, d = [.10, .23, .15, .27, .12][i % 5] * (.55 + .45 * S), s = .040 * (.55 + .45 * S) * [1, 1.2, .9, 1.1, 1][i % 5], on = t + i * .42, y = top - d + .05; add(3, STRING, Math.max(0, t - 1), end - t + 1, x, y, { sway: 0, cell: x + .0005, blur: top + .12, c: [.62, .46, .24], a: .7 }); add(4, HANG, Math.max(0, t - 1), end - Math.max(0, t - 1), x, y, { size: s, lit: on, sway: .05, rate: 1.1, seed: i * 1.3, cell: pic('fanoos') }); glow(on, end - on, x, y - s * 2.5, s * 5.5, WARM, .42, 1, 1, 2); glow(on, end - on, x, y - s * 2.5, s * 14, WARM, .10, 1, 1, 0); cue(on, 'light', x, .6); } },
    moon(t, end, x, y, s) { add(1, STAND, t, end - t, x, y, { size: s, cell: pic('moon') }); glow(t, end - t, x + s * .35, y + s * .85, s * 5, [.75, .82, 1], .20); },
    kites(t, end, list) { for (const [x0, x, y, s, n, at] of list) { const b = t + at, d = .75, vx = (x - x0) * d, vy = (y - floor + .06) * d, sway = .05 * S, rate = r(1, 1.5), seed = r(0, 6), o = { vx, vy, drag: d, sway, rate, seed }; add(2, STRING, b, end - b, x0, floor - .06, { ...o, cell: x0 * .7 + W * .15, blur: floor - .02, c: WHITE, a: .38 }); add(4, KITE, b, end - b, x0, floor - .06, { ...o, size: s * (.6 + .4 * S), spin: (x - x0) * -.7, cell: pic('kite' + n) }); cue(b, 'wind', x0, .7); } },
    trail(t, len, y, c, n = 90) { // coloured smoke behind an aircraft, left to right
      n = many(n); for (let i = 0; i < n; i++) { const a = i / n, x = -.05 + a * (W + .15), Y = y + Math.sin(a * 2.4) * .06; add(3, SMOKE, t + a * len, r(5, 7.5), x + r(-.004, .004), Y + r(-.004, .004), { vx: r(-.012, .004), vy: r(-.006, .006), size: .030 * (.6 + .4 * S), grow: 1.5, drag: .35, c, a: .52, spin: r(-.15, .15) }); } add(8, SPARK, t, len, -.05, y, { vx: (W + .15) / len, size: .0026, c: WHITE, a: 2.6, long: .02 }); },
    ring(t, end, x, y, R, n, c, speed) { n = many(n); for (let i = 0; i < n; i++) { const a = i / n * 6.283, q = R * r(.96, 1.04); for (let j = 0; j < 7; j++) add(6, ORBIT, t + a * .22 + j * .028, end - t - a * .22, x, y + r(-.004, .004), { vx: q, vy: q * .26, rate: speed, seed: a - 0, size: .0024 - j * .00015, c: j ? pick(c) : c[i % c.length], a: 1.5 * (1 - j / 7.5), long: .03 }); } },
    pookalam(t, end, x, y, R) { const L = [['jasmine', .15, 8], ['marigold', .34, 14], ['marigold2', .54, 22], ['rose', .74, 34, 1], ['marigold', .95, 38]]; L.forEach(([p, f, n, flat], i) => { for (let j = 0; j < n; j++) { const a = j / n * 6.283 + i, on = t + i * .38 + ((j / n * 6.283 + i) % 6.283) * .05, px = x + Math.cos(a) * R * f, py = y + Math.sin(a) * R * f * .30; add(3 + (Math.sin(a) < 0 ? .5 : 0) - Math.sin(a) * .1, STAND, on, end - on, px, py - R * .05, { size: R * .105 * (1 - Math.sin(a) * .12), long: flat ? .45 : .62, cell: pic(p) }); } }); },
  };
  const len = SHOW[id](k); bits.sort((a, b) => a.layer - b.layer); const data = new Float32Array(bits.length * N); bits.forEach((o, i) => data.set(o.b, i * N)); return { data, n: bits.length, len, cues: cues.sort((a, b) => a.t - b.t) };
}
/* ---------- the pictures each festival needs, and what happens, in the order of the ritual ---------- */
const TORAN = ['marigold', 'marigold2', 'leaf'];
export const PICS = {
  diwali: ['diya', ...TORAN], gurpurab: ['diya', ...TORAN], newyear: [], christmas: ['pine'], sankranti: ['logs', 'kite1', 'kite2', 'kite3'], republic: ['petal', 'rose', 'jasmine'], independence: ['petal', 'rose', 'jasmine'], holi: [], ugadi: ['diya', ...TORAN, 'jasmine'], vishu: ['lamp', 'petal', ...TORAN],
  ramzan: ['fanoos', 'moon'], eid: ['fanoos', 'moon'], bakrid: ['fanoos', 'moon'], rakhi: ['diya', 'rose', 'petal', 'jasmine'], janmashtami: ['feather', 'diya', 'jasmine', 'rose'], onam: ['lamp', 'marigold', 'marigold2', 'jasmine', 'rose', 'petal'], ganesh: ['diya', ...TORAN, 'petal', 'rose'], navratri: ['lamp', 'petal', 'rose', ...TORAN], dussehra: [...TORAN, 'petal', 'logs'],
};
const flag = k => { const E = 15; [[1, .47, .10], [.95, .96, .97], [.07, .50, .16]].forEach((c, i) => k.trail(.5 + i * .16, 3.2, .80 - i * .075, c)); k.cue(.3, 'jet', 0, .9); k.petals(3.6, E, 95, [['petal', .013], ['jasmine', .013], ['rose', .013, [.28, 1.5, .5]], ['petal', .012], ['jasmine', .011]]); return E; };
const night = (k, eid) => { const E = 15; k.stars(0, E, 90); k.moon(.4, E, k.W * .80, .41, .062 * (.6 + .4 * k.S)); k.fanoos(1.2, E, k.W < .8 ? 3 : 5); k.motes(2, E, 60, GOLD, 0); if (eid) { k.burst(5.2, k.W * .22, .62, .15 * k.S, GOLD, { kind: 'willow', n: 70 }); k.burst(7.3, k.W * .55, .72, .17 * k.S, SILVER, { c2: GOLD, n: 80 }); k.burst(9.4, k.W * .30, .68, .17 * k.S, GOLD, { c2: GREEN, n: 80 }); } return E; };
export const SHOW = {
  diwali(k) { const { W, S } = k, E = 16; k.toran(0, E); k.diyas(.9, E, W < .8 ? 5 : 9, .26); k.anar(3.1, 4.6, W * .22, .30 * S + .08, k.floor + .05); k.anar(3.7, 4.6, W * .78, .30 * S + .08, k.floor + .05); k.rocket(6.6, W * .40, W * .28, .70, .20 * S, GOLD, { kind: 'willow' }); k.rocket(7.7, W * .60, W * .74, .76, .19 * S, RED, { c2: GOLD }); k.rocket(8.9, W * .5, W * .5, .66, .23 * S, GREEN, { c2: SILVER }); k.rocket(10, W * .35, W * .22, .78, .17 * S, VIOLET, { c2: GOLD }); k.rocket(10.3, W * .7, W * .80, .64, .17 * S, GOLD, { kind: 'crackle' }); k.rocket(11.2, W * .5, W * .52, .76, .27 * S, GOLD, { kind: 'willow', n: 140 }); return E; },
  gurpurab(k) { const { W, S } = k, E = 15.5; k.toran(0, E); k.diyas(.8, E, W < .8 ? 7 : 14, .2, .029 * (.55 + .45 * S)); k.motes(3, E, 70, GOLD); for (const [t, x, y, c] of [[5, .3, .7, GOLD], [6.6, .7, .76, SILVER], [8.2, .48, .66, GOLD], [10, .25, .76, AMBER], [10.7, .76, .68, GOLD]]) k.rocket(t, W * (x * .6 + .2), W * x, y, .19 * S, c, { kind: c === GOLD ? 'willow' : 'peony', c2: GOLD }); return E; },
  newyear(k) { const { W, S } = k, E = 16; for (const [t, x, y, R, c, o] of [[.3, .5, .72, .22, GOLD, { kind: 'willow' }], [1.7, .25, .66, .19, RED, { c2: GOLD }], [2.2, .77, .74, .19, BLUE, { c2: SILVER }], [3.7, .48, .64, .23, VIOLET, { c2: GOLD }], [4.9, .22, .77, .18, GREEN, { c2: GOLD }], [5.3, .78, .64, .20, GOLD, { kind: 'crackle' }], [6.7, .5, .74, .25, PINK, { c2: SILVER }], [8, .28, .68, .20, SILVER, { kind: 'crackle' }], [8.2, .74, .72, .20, AMBER, {}], [9.6, .2, .74, .2, GOLD, { kind: 'willow' }], [9.8, .8, .74, .2, GOLD, { kind: 'willow' }], [10.9, .5, .70, .30, GOLD, { kind: 'willow', c2: SILVER, n: 150 }]]) k.rocket(t, W * (x * .6 + .2), W * x, y, R * S, c, o); k.motes(11, E, 50, GOLD, 0); return E; },
  christmas(k) { const { W, S, top } = k, E = 16, pw = Math.max(W / 2, .62), n = Math.round(pw * 2 / .085), y0 = top + .055; k.snow(0, E, 950); k.add(4, HANG, 0, E, W / 2, y0, { size: pw * 1.02, sway: .004, rate: .7, cell: 0 });
    for (let i = 0; i < n; i++) { const f = (i + .5) / n, x = W / 2 + (f * 2 - 1) * pw; if (x < -.02 || x > W + .02) continue; const y = y0 - pw * .20 - Math.sin(f * 6.283 * 2.5) * pw * .035 + k.r(-.012, .012), c = [WARM, WARM, [1, .16, .08], WARM, [.18, .9, .3], WARM, [.22, .42, 1]][i % 7], on = 1 + x / W * 2.6; k.glow(on, E - on, x, y, .055, c, .75, 1, 1, 6); k.glow(on, E - on, x, y, .0085, [1, .85, .6], 2.6, 1, 1, 7); k.glow(on, E - on, x, y - .02, .20, c, .07, 1, 1, 1); if (i % 2) k.cue(on, 'light', x, .5); }
    for (let i = 0; i < 16; i++) k.add(0, SNOW, 2, E - 2, k.r(0, W), k.r(.08, .6), { size: k.r(.014, .034), blur: .22, c: k.pick([[1, .6, .25], [1, .32, .2], [1, .75, .42], [.4, .85, .5]]), a: k.r(.05, .13), sway: .005, rate: .4 }); return E; },
  sankranti(k) { const { W } = k, E = 16; k.bonfire(.4, E - .2, W * .5, .092 * (.6 + .4 * k.S)); k.kites(1.4, E, W < .8 ? [[W * .15, W * .24, .74, .060, 1, 0], [W * .9, W * .74, .60, .052, 2, .9], [W * .4, W * .58, .86, .038, 3, 1.9]] : [[W * .12, W * .20, .72, .066, 1, 0], [W * .92, W * .78, .62, .060, 2, .7], [W * .35, W * .42, .84, .042, 3, 1.5], [W * .7, W * .62, .76, .046, 1, 2.3], [W * .2, W * .33, .50, .036, 2, 3]]); return E; },
  republic: flag, independence: flag,
  holi(k) { const { W, S, floor } = k, E = 15, P = [[1, .06, .42], [1, .72, .03], [.05, .72, .30], [.10, .38, 1], [1, .32, .03], [.62, .12, .92]], v = .95; [[.3, .08, .25], [1, .36, .05], [1.7, .64, -.05], [2.4, .92, -.25], [4.2, .2, .15], [4.9, .8, -.15], [6.4, .5, 0], [8, .1, .3], [8.3, .9, -.3]].forEach(([t, x, dx], i) => k.powder(t, W * x, floor - .02, dx * v * Math.min(1, W), v * k.r(.95, 1.25), P[i % 6], .24 * (.55 + .45 * S))); return E; },
  ugadi(k) { const E = 15; k.toran(0, E); k.diyas(1.2, E, k.W < .8 ? 3 : 5, .4); k.petals(1.5, E, 90, [['leaf', .0075], ['jasmine', .012], ['jasmine', .010], ['marigold2', .013]]); k.motes(2, E, 40, GOLD); return E; },
  vishu(k) { const { W } = k, E = 15, s = .068 * (.6 + .4 * k.S); k.toran(0, E); k.lamp(1.2, E, W * .17, s); k.lamp(1.9, E, W * .83, s); k.petals(2, E, 130, [['petal', .0115, [1.05, 1.5, .5]], ['petal', .010, [1.05, 1.6, .55]], ['marigold2', .012]]); k.anar(4, 5, W * .5, .28 * k.S + .06); return E; },
  ramzan: k => night(k), eid: k => night(k, 1), bakrid: k => night(k),
  rakhi(k) { const { W, floor } = k, E = 15; k.diyas(.8, E, W < .8 ? 5 : 8, .28); const n = k.many(620); for (let i = 0; i < n; i++) { const a = i / n, x = a * (W + .1) - .05, y = .60 + Math.sin(a * 7.5) * .085; k.add(7, SPARK, 2.6 + a * 3.4, k.r(1.2, 4.2), x, y, { vx: k.r(-.015, .015), vy: k.r(-.02, .012), g: .010, drag: .6, size: k.r(.0010, .0019), c: i % 5 ? GOLD : PINK, a: k.r(.8, 1.7), long: .02, x: .8 }); if (i % 12 === 0) k.glow(2.6 + a * 3.4, 1.1, x, y, .10, GOLD, .34, 0); } k.cue(2.6, 'shimmer', 0, .9); k.petals(4.5, E, 90, [['rose', .013], ['rose', .012, [1, .75, .8]], ['jasmine', .011], ['petal', .011]]); return E; },
  janmashtami(k) { const { W, S } = k, E = 16; k.stars(0, E, 60); k.diyas(.9, E, W < .8 ? 5 : 8, .28); k.motes(1, E, 110, [.42, .66, 1]); k.motes(1.5, E, 60, GOLD); for (const [t, x, s, d] of [[.2, .5, .040, 1], [2.6, .22, .029, -1], [3.8, .80, .032, 1]]) k.add(5, KITE, t, E - t, W * x, 1.18, { vy: -.082, vx: .004 * d, sway: .085 * S, rate: .95, size: s * (.62 + .38 * S), spin: .35 * d, cell: 0 }); k.petals(3, E, 70, [['jasmine', .012], ['rose', .012]]); return E; },
  onam(k) { const { W, floor } = k, E = 16, R = Math.min(.24, W * .40), s = .062 * (.6 + .4 * k.S), y = floor + R * .36; k.pookalam(.3, E, W * .5, y, R); k.lamp(2.7, E, W * .5, s, y - s * .2); if (W > .8) { k.lamp(3.3, E, W * .17, s * 1.1); k.lamp(3.8, E, W * .83, s * 1.1); } k.petals(3.4, E, 110, [['petal', .012], ['jasmine', .012], ['rose', .012], ['petal', .011, [1.05, 1.5, .5]]]); return E; },
  ganesh(k) { const { W, S, floor } = k, E = 15; k.toran(0, E); k.diyas(.8, E, W < .8 ? 5 : 8, .24); [[2.2, .1, .22], [2.9, .9, -.22], [5.2, .3, .1], [5.8, .72, -.1], [8.2, .5, 0]].forEach(([t, x, dx], i) => k.powder(t, W * x, floor, dx * Math.min(1, W), k.r(.85, 1.1), i % 2 ? [1, .42, .04] : [.92, .05, .14], .21 * (.55 + .45 * S))); k.petals(3, E, 110, [['petal', .012], ['rose', .012], ['petal', .011, [1.05, 1.4, .5]], ['marigold', .014]]); return E; },
  navratri(k) { const { W, floor } = k, E = 16, s = .066 * (.6 + .4 * k.S), x = W / 2, y = floor + .15; k.toran(0, E); k.lamp(.9, E, x, s, floor + .02); k.ring(2, E, x, y, Math.min(.27, W * .30), 16, [GOLD, AMBER], 1.5); k.ring(3, E, x, y, Math.min(.44, W * .44), 24, [PINK, GOLD, [.2, .85, .9]], -1.15); for (let t = 3; t < E - 1.5; t += 1.6) k.cue(t, 'sticks', k.r(0, W), .5); k.petals(4, E, 80, [['petal', .012], ['rose', .012]]); return E; },
  dussehra(k) { // the burning arrow flies from left to right, then the fire and the sky answer
    const { W, S, floor } = k, E = 16; k.toran(0, E); const T = 1.7, t0 = 1, x0 = -.04, y0 = .30, x1 = W * .80, y1 = floor + .13, g = .30, vx = (x1 - x0) / T, vy = (y1 - y0 + g * T * T / 2) / T; k.cue(t0 - .1, 'arrow', 0, 1); k.add(8, SPARK, t0, T, x0, y0, { vx, vy, g, size: .004, c: AMBER, a: 3, long: .10 }); const n = k.many(420);
    for (let i = 0; i < n; i++) { const a = i / n * T, x = x0 + vx * a, y = y0 + vy * a - g * a * a / 2; if (i % 3) k.add(7, SPARK, t0 + a, k.r(.5, 1.5), x, y, { vx: vx * .12 + k.r(-.04, .04), vy: k.r(-.05, .04), drag: 1.2, g: .13, size: k.r(.0010, .0018), c: AMBER, a: 1.2, long: .03, x: .5 }); else k.add(5, FIRE, t0 + a, k.r(.35, .7), x, y, { vx: vx * .15, vy: .04, size: k.r(.016, .032), grow: .5, drag: 1, a: .9 }); if (i % 14 === 0) k.glow(t0 + a, .5, x, y, .20, WARM, .42, 0); }
    const hit = t0 + T; k.burst(hit, x1, y1 + .05, .15 * S, GOLD, { kind: 'crackle' }); k.bonfire(hit, E, x1, .098 * (.6 + .4 * S)); for (const [t, x, y, c, o] of [[5, .3, .72, RED, { c2: GOLD }], [6.4, .62, .76, GOLD, { kind: 'willow' }], [7.9, .2, .66, GREEN, { c2: GOLD }], [9.2, .48, .74, GOLD, { kind: 'crackle' }], [10.6, .5, .70, GOLD, { kind: 'willow', n: 130 }]]) k.rocket(t, W * (x * .7 + .1), W * x, y, .20 * S, c, o); k.petals(8, E, 40, [['petal', .012]]); return E; },
};

/* ---------- on the screen ---------- */
let gl = null, canvas = null, set = null, raf = 0;
const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(s)); return s; };
function engine() {
  canvas = document.createElement('canvas'); gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, powerPreference: 'high-performance' }); if (!gl) return false;
  const p = gl.createProgram(); gl.attachShader(p, shader(gl.VERTEX_SHADER, VS)); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p)); gl.useProgram(p);
  const u = n => gl.getUniformLocation(p, n); set = { T: u('T'), V: u('V'), cell: u('cell'), tall: u('tall'), buf: gl.createBuffer(), pic: gl.createTexture() }; gl.uniform1i(u('pic'), 0); gl.uniform1i(u('noise'), 1);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, set.buf); for (let i = 0; i < 6; i++) { gl.enableVertexAttribArray(i + 1); gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, N * 4, i * 16); gl.vertexAttribDivisor(i + 1, 1); }
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 256, 256, 0, gl.RED, gl.UNSIGNED_BYTE, noise()); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.activeTexture(gl.TEXTURE0); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0); return true;
}
async function pictures(names) { // all pictures of one festival on one sheet
  const all = await Promise.all(names.map(async n => { const i = new Image(); i.src = `/fest/${n}.webp`; await i.decode(); return i; })), c = document.createElement('canvas'), pad = 8; let x = 0, y = 0, row = 0; const at = all.map(i => { if (x + i.width + pad * 2 > 1200) { x = 0; y += row; row = 0; } const p = [x + pad, y + pad]; x += i.width + pad * 2; row = Math.max(row, i.height + pad * 2); return p; });
  c.width = 1200; c.height = Math.max(4, y + row); const g = c.getContext('2d'); all.forEach((i, n) => g.drawImage(i, ...at[n])); const cell = new Float32Array(32), tall = new Float32Array(8).fill(1); all.forEach((i, n) => { cell.set([at[n][0] / c.width, at[n][1] / c.height, (at[n][0] + i.width) / c.width, (at[n][1] + i.height) / c.height], n * 4); tall[n] = i.height / i.width; }); return { c, cell, tall };
}
export function stop() { cancelAnimationFrame(raf); raf = 0; canvas?.remove(); if (gl) { gl.getExtension('WEBGL_lose_context')?.loseContext(); gl = canvas = set = null; } } // gives the memory back
// Plays the show inside box. Gives back its cues and length, or null when the device cannot draw it.
export async function start(id, box, { floor = .1, top = .92, ready = () => {}, done = () => {} } = {}) {
  stop(); if (!SHOW[id]) return null; const [p, ok] = await Promise.all([pictures(PICS[id]), Promise.resolve().then(engine)]); if (!ok) { stop(); return null; }
  const w = box.clientWidth, h = box.clientHeight, small = Math.min(w, h) < 600 || (navigator.deviceMemory || 8) < 4; let q = Math.min(devicePixelRatio || 1, small ? 2 : 1.5); const show = compose(id, w / h, floor, top, small), size = () => { canvas.width = Math.round(w * q); canvas.height = Math.round(h * q); gl.viewport(0, 0, canvas.width, canvas.height); gl.uniform2f(set.V, w / h, canvas.height); };
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.bindTexture(gl.TEXTURE_2D, set.pic); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, p.c); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const d of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, d, gl.CLAMP_TO_EDGE);
  gl.uniform4fv(set.cell, p.cell); gl.uniform1fv(set.tall, p.tall); gl.bufferData(gl.ARRAY_BUFFER, show.data, gl.STATIC_DRAW); size(); box.replaceChildren(canvas);
  const my = canvas, draw = t => { gl.uniform1f(set.T, t); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, show.n); }; let t0 = 0, last = 0, slow = 0, seen = 0; show.at = () => t0 ? (performance.now() - t0) / 1000 : 0; show.draw = draw; draw(0);
  const frame = now => { if (canvas !== my) return; if (!t0) { t0 = now; ready(show); } const dt = now - last; last = now; if (dt > 1500 && seen) t0 += dt - 16; // the tab was away: carry on from the same moment
    else if (seen++ > 4) { slow = slow * .9 + dt * .1; if (slow > 21 && seen > 20 && q > .7) { q *= .8; seen = 5; slow = 16; size(); } else if (slow > 400) { stop(); done(); return; } } // a slow phone gets fewer pixels, not fewer frames
    const t = (now - t0) / 1000; if (t > show.len) { stop(); done(); return; } draw(t); raf = requestAnimationFrame(frame); }; raf = requestAnimationFrame(frame); return show;
}

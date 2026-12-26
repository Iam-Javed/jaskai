// The moving light of voice mode: slow violet and blue currents that rise with the voice. Drawn by the graphics chip.
const FS = `precision mediump float;uniform float t,l,m;varying vec2 p;
float h(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float f(vec2 q){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*n(q);q=mat2(1.6,1.2,-1.2,1.6)*q;a*=.5;}return s;}
void main(){float r=length(p);if(r>1.){gl_FragColor=vec4(0);return;}
vec2 q=p*1.25+vec2(0,-t*.12);vec2 w=vec2(f(q+t*.10),f(q+vec2(5.2,1.3)-t*.08));float a=f(q+w*(1.6+l*1.4)+t*.05),b=smoothstep(.35,.75,a+l*.12);
vec3 c=mix(vec3(.12,.10,.50),vec3(.42,.27,.96),smoothstep(.2,.62,a));c=mix(c,vec3(.10,.62,1.),smoothstep(.35,.8,w.y));c=mix(c,vec3(.93,.88,1.),b*b*(.55+l*.45));c=mix(c,c.brg*.9+vec3(.12,.03,0.),m*.45);
float z=sqrt(1.-r*r);c*=.62+.5*z;c+=vec3(.5,.6,1.)*pow(1.-z,3.)*.35;gl_FragColor=vec4(c,1.)*smoothstep(1.,.985,r);}`;
export function orb(canvas, level, thinking) {
  const g = canvas.getContext('webgl', { alpha: true, antialias: false }); if (!g) return () => {}; // the still picture of the style sheet stays
  const sh = (k, s) => { const x = g.createShader(k); g.shaderSource(x, s); g.compileShader(x); return x; }, p = g.createProgram(); g.attachShader(p, sh(g.VERTEX_SHADER, 'attribute vec2 a;varying vec2 p;void main(){p=a;gl_Position=vec4(a,0,1);}')); g.attachShader(p, sh(g.FRAGMENT_SHADER, FS)); g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) return () => {};
  g.useProgram(p); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); const a = g.getAttribLocation(p, 'a'); g.enableVertexAttribArray(a); g.vertexAttribPointer(a, 2, g.FLOAT, false, 0, 0);
  const u = n => g.getUniformLocation(p, n), T = u('t'), L = u('l'), M = u('m'), calm = matchMedia('(prefers-reduced-motion:reduce)').matches; let on = true, last = performance.now(), t = 40, l = 0, m = 0;
  const draw = now => { if (!on) return; const d = Math.min(.05, (now - last) / 1000); last = now; l += (level() - l) * Math.min(1, d * 9); m += ((thinking() ? 1 : 0) - m) * Math.min(1, d * 3); t += d * (calm ? .3 : 1 + l * 3.5 + m); g.uniform1f(T, t); g.uniform1f(L, l); g.uniform1f(M, m); g.drawArrays(g.TRIANGLES, 0, 3); requestAnimationFrame(draw); };
  requestAnimationFrame(draw); return () => { on = false; };
}

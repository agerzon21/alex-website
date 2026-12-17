import { crisp, isPhone, sizeOf } from './loop';
import { CORNERS, loadGrain } from './noise';
const VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const FRAG = `precision highp float;
uniform vec2 res;uniform float t;uniform vec3 m;uniform float gone;uniform float unit;uniform vec3 m2;uniform vec4 clear;uniform float full;
${CORNERS}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec4 c=corners(i);return mix(mix(c.x,c.y,f.x),mix(c.z,c.w,f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
// Folded noise: round lobes with soft creases, like the cloud in the logo.
float puff(vec2 p){float a=.55,s=0.;for(int i=0;i<4;i++){s+=a*abs(2.*n(p)-1.);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.48;}return s;}
float smoke(vec2 u){
  vec2 q=vec2(fbm(u*1.5+vec2(0.,-t*.16)),fbm(u*1.5+vec2(5.2,-t*.2)));
  float r=fbm(u*1.9+q*2.1+vec2(0.,-t*.34));
  float column=.13*sin(u.x*4.6+q.x*4.+t*.15);
  float lobes=puff(u*2.3+q*.9+vec2(0.,-t*.22));
  return r*.62+lobes*.46+column+(.5-u.y*unit/res.y)*.2;
}
void main(){
  vec2 u=gl_FragCoord.xy/unit,v=u,c=m.xy*res/unit;
  vec2 d=u-c;float l=length(d*vec2(1.,.85))+1e-4;
  float tight=11.+full*5.,part=exp(-l*l*tight)*m.z;
  u+=d/l*part*-.16;
  vec2 e=(v-m2.xy*res/unit)*vec2(1.,.85);part=max(part,exp(-dot(e,e)*tight)*m2.z);
  vec2 o=max(abs(v-(clear.xy+clear.zw)*.5)-(clear.zw-clear.xy)*.5,0.);
  float a=smoke(u),b=smoke(u+vec2(-.035,.05));
  // Behind a whole screen of a phone it is thicker, and what the finger pushes aside gathers around the hole.
  float more=full*(.07+.16*smoothstep(.01,.12,part));a+=more;b+=more;
  float near=exp(-dot(o,o)*90.),den=smoothstep(.2,.5,a)*(1.-smoothstep(.12,.6,part))*(1.-gone*near);
  den=clamp(den,0.,1.);
  float light=clamp(.5+(a-b)*3.,0.,1.);
  vec3 col=mix(mix(vec3(.30,.27,.60),vec3(.70,.69,.90),smoothstep(0.,.5,light)),vec3(.93,.92,1.),smoothstep(.45,1.,light));
  col=mix(col,vec3(.18,.155,.42)+col*.25,full*near);
  float alpha=den*.97;
  gl_FragColor=vec4(col*alpha,alpha);
}`;

/** Thick smoke that rolls upward and parts around a point. Returns null when WebGL is missing. */
export function createSmoke(cv: HTMLCanvasElement) {
  const gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return null;
  const prog = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  loadGrain(gl);
  const u = (n: string) => gl.getUniformLocation(prog, n);
  const res = u('res'), time = u('t'), mouse = u('m'), gone = u('gone'), unit = u('unit'), second = u('m2'), clear = u('clear'), whole = u('full');
  /** `full`: the smoke behind a whole screen of a phone. `unit` is the height of the scene, `clear` the part with the words, which is in shadow and which `cleared` counts for (left, bottom, right, top), `card` what covers it. */
  return (t: number, x: number, y: number, strength: number, cleared: number, full?: { unit: number; x2: number; y2: number; k2: number; clear: number[]; card?: number[] }) => {
    const s = sizeOf(cv), k = isPhone() ? crisp(s.w, s.h, 4.5e5, 1.5) : Math.min(0.5, Math.sqrt(6e5 / Math.max(1, s.w * s.h))), w = Math.max(1, Math.round(s.w * k)), h = Math.max(1, Math.round(s.h * k));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    gl.viewport(0, 0, w, h);
    gl.uniform2f(res, w, h); gl.uniform1f(time, t); gl.uniform1f(gone, cleared); gl.uniform3f(mouse, x, 1 - y, strength);
    const size = full ? full.unit * k : h, area = full ? full.clear.map((v) => v / full.unit) : [-9, -9, 9, 9], card = full?.card;
    gl.uniform1f(unit, size); gl.uniform3f(second, full?.x2 ?? x, 1 - (full?.y2 ?? y), full?.k2 ?? 0); gl.uniform4f(clear, area[0], area[1], area[2], area[3]); gl.uniform1f(whole, full ? 1 : 0);
    if (!card) { gl.disable(gl.SCISSOR_TEST); gl.drawArrays(gl.TRIANGLES, 0, 3); return; }
    // Around the card only: above it, below it and at its sides.
    const px = (v: number, most: number) => Math.max(0, Math.min(most, Math.round(v * k))), l = px(card[0] + 4, w), r = px(card[2] - 4, w), top = px(card[1] + 40, h), end = px(card[3] - 40, h);
    gl.enable(gl.SCISSOR_TEST);
    for (const [a, b, c, d] of [[0, 0, w, top], [0, top, l, end], [r, top, w, end], [0, Math.max(top, end), w, h]]) if (c > a && d > b) { gl.scissor(a, h - d, c - a, d - b); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  };
}

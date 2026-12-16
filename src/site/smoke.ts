import { sizeOf } from './loop';
const VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const FRAG = `precision highp float;
uniform vec2 res;uniform float t;uniform vec3 m;uniform float gone;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
// Folded noise: round lobes with soft creases, like the cloud in the logo.
float puff(vec2 p){float a=.55,s=0.;for(int i=0;i<4;i++){s+=a*abs(2.*n(p)-1.);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.48;}return s;}
float smoke(vec2 u){
  vec2 q=vec2(fbm(u*1.5+vec2(0.,-t*.16)),fbm(u*1.5+vec2(5.2,-t*.2)));
  float r=fbm(u*1.9+q*2.1+vec2(0.,-t*.34));
  float column=.13*sin(u.x*4.6+q.x*4.+t*.15);
  float lobes=puff(u*2.3+q*.9+vec2(0.,-t*.22));
  return r*.62+lobes*.46+column+(.5-u.y)*.2;
}
void main(){
  vec2 u=gl_FragCoord.xy/res.y,c=m.xy*vec2(res.x/res.y,1.);
  vec2 d=u-c;float l=length(d*vec2(1.,.85))+1e-4;
  float part=exp(-l*l*11.)*m.z;
  u+=d/l*part*-.16;
  float a=smoke(u),b=smoke(u+vec2(-.035,.05));
  float den=smoothstep(.2,.5,a)*(1.-smoothstep(.12,.6,part))*(1.-gone);
  den=clamp(den,0.,1.);
  float light=clamp(.5+(a-b)*3.,0.,1.);
  vec3 col=mix(mix(vec3(.30,.27,.60),vec3(.70,.69,.90),smoothstep(0.,.5,light)),vec3(.93,.92,1.),smoothstep(.45,1.,light));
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
  const u = (n: string) => gl.getUniformLocation(prog, n);
  const res = u('res'), time = u('t'), mouse = u('m'), gone = u('gone');
  return (t: number, x: number, y: number, strength: number, cleared: number) => {
    const s = sizeOf(cv), k = Math.min(0.5, Math.sqrt(6e5 / Math.max(1, s.w * s.h))), w = Math.max(1, Math.round(s.w * k)), h = Math.max(1, Math.round(s.h * k));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    gl.viewport(0, 0, w, h);
    gl.uniform2f(res, w, h); gl.uniform1f(time, t); gl.uniform1f(gone, cleared); gl.uniform3f(mouse, x, 1 - y, strength);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

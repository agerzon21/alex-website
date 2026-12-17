import { crisp, isPhone } from './loop';
import { CORNERS, loadGrain } from './noise';

const VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const FRAG = `precision highp float;
uniform vec2 res;uniform float t;uniform vec2 m;uniform vec3 col;uniform float beat;
${CORNERS}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);vec4 c=corners(i);return mix(mix(c.x,c.y,f.x),mix(c.z,c.w,f.x),f.y);}
float land(vec2 u){
  float l=length(u-m*vec2(res.x/res.y,1.));
  return n(u*1.35+vec2(t*.05,-t*.03))*.7+n(u*2.7-vec2(t*.04,t*.02))*.3+exp(-l*l*5.)*.34+beat*.16*sin(l*14.-beat*9.)*exp(-l*2.);
}
void main(){
  vec2 u=gl_FragCoord.xy/res.y;
  float v=land(u)*8.5,f=fract(v),lvl=floor(v)/8.5;
  // Cut-paper layers: each step casts a soft shadow on the one below it.
  float up=land(u+vec2(-.012,.016))*8.5;
  float shade=smoothstep(0.,1.,clamp(floor(up)-floor(v),0.,1.))*.4;
  float aa=smoothstep(0.,.035,f);
  vec3 ink=vec3(.043,.055,.09);
  vec3 c=mix(ink,col,smoothstep(.12,1.05,lvl));
  c=mix(c+.05*col,c,aa)*(1.-shade);
  gl_FragColor=vec4(c,1.);
}`;

/** Slowly moving layers of cut paper that rise under the pointer, in one color. Null without WebGL. */
export function createFlow(cv: HTMLCanvasElement) {
  const gl = cv.getContext('webgl', { antialias: false });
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
  const u = (n: string) => gl.getUniformLocation(prog, n), res = u('res'), time = u('t'), mouse = u('m'), col = u('col'), beatU = u('beat');
  return (t: number, x: number, y: number, rgb: number[], beat: number) => {
    const k = isPhone() ? crisp(cv.clientWidth, cv.clientHeight, 1.7e6, 2) : 1, w = Math.max(1, Math.round(cv.clientWidth * k)), h = Math.max(1, Math.round(cv.clientHeight * k));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    gl.viewport(0, 0, w, h);
    gl.uniform2f(res, w, h); gl.uniform1f(time, t); gl.uniform2f(mouse, x, 1 - y); gl.uniform3f(col, rgb[0], rgb[1], rgb[2]); gl.uniform1f(beatU, beat);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

/**
 * Smooth noise for the shaders, read from a small picture of random numbers. Calculated in the shader, a corner that two squares share came out differently
 * in each of them on some Android phones (Mali), and the smoke broke into blocks. One pixel holds all four corners of a square, so it is also one look instead of four sums.
 */
const N = 256;
export const CORNERS = `uniform sampler2D grain;vec4 corners(vec2 i){return texture2D(grain,fract((i+.5)/${N}.));}`;
let pixels: Uint8Array | undefined;
const make = () => {
  const one = new Uint8Array(N * N), all = new Uint8Array(N * N * 4);
  let s = 20261216;
  for (let i = 0; i < one.length; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; one[i] = s >>> 24; }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const x1 = (x + 1) % N, y1 = ((y + 1) % N) * N;
    all.set([one[y * N + x], one[y * N + x1], one[y1 + x], one[y1 + x1]], (y * N + x) * 4);
  }
  return all;
};
/** Puts the picture where `corners` looks for it. */
export const loadGrain = (gl: WebGLRenderingContext) => {
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels ??= make());
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.REPEAT);
};

/** 1.3 prototypes: small mesh helpers (a grid, a camera). */
import { lookAt, mat4, multiply, perspective, type Vec3 } from '../../engine/math';

export interface Grid { vao: WebGLVertexArrayObject; count: number; buf: WebGLBuffer; ibuf: WebGLBuffer; n: number }

/** An n×n grid over [-1, 1]² (attribute 0: vec2), drawn as indexed triangles. */
export function createGrid(gl: WebGL2RenderingContext, n: number): Grid {
  const v = new Float32Array(n * n * 2);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { v[(j * n + i) * 2] = (i / (n - 1)) * 2 - 1; v[(j * n + i) * 2 + 1] = (j / (n - 1)) * 2 - 1; }
  const idx = new Uint32Array((n - 1) * (n - 1) * 6);
  let k = 0;
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
    idx[k++] = a; idx[k++] = c; idx[k++] = b; idx[k++] = b; idx[k++] = c; idx[k++] = d;
  }
  const vao = gl.createVertexArray()!;
  gl.bindVertexArray(vao);
  const buf = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const ibuf = gl.createBuffer()!;
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibuf);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, count: idx.length, buf, ibuf, n };
}
export function drawGrid(gl: WebGL2RenderingContext, g: Grid): void {
  gl.bindVertexArray(g.vao);
  gl.drawElements(gl.TRIANGLES, g.count, gl.UNSIGNED_INT, 0);
  gl.bindVertexArray(null);
}
export function deleteGrid(gl: WebGL2RenderingContext, g: Grid | null): void {
  if (!g) return;
  gl.deleteVertexArray(g.vao); gl.deleteBuffer(g.buf); gl.deleteBuffer(g.ibuf);
}

/** View-projection for an eye looking at a target. */
export function viewProj(eye: Vec3, target: Vec3, fovY: number, aspect: number, near = 0.05, far = 200): Float32Array {
  const v = lookAt(mat4(), eye, target, [0, 1, 0]);
  const p = perspective(mat4(), fovY, aspect, near, far);
  return multiply(mat4(), p, v);
}

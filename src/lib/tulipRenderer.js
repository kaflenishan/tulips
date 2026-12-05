// WebGL point-line renderer for the procedural tulips.
import { tulipGeometry } from './tulipGeometry.js';
import { VERTEX_SHADER, FRAGMENT_SHADER } from './shaders.js';

const STRIDE = 48; // 12 floats * 4 bytes

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader) || 'Shader compile failed');
  }
  return shader;
}

export function createTulipRenderer(canvas) {
  const gl = canvas.getContext('webgl', {
    antialias: true,
    alpha: true,
    premultipliedAlpha: true,
    preserveDrawingBuffer: false,
  });
  if (!gl) throw new Error('WebGL is not available in this browser.');

  const program = gl.createProgram();
  gl.attachShader(program, compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER));
  gl.attachShader(program, compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program) || 'Program link failed');
  }
  gl.useProgram(program);

  const attributes = {};
  for (const name of ['aPos', 'aCol', 'aVec', 'aSF', 'aFlex']) {
    attributes[name] = gl.getAttribLocation(program, name);
  }
  const uniforms = {};
  for (const name of ['uR', 'uT', 'uF', 'uAsp', 'uPs', 'uAlpha', 'uBias', 'uHair']) {
    uniforms[name] = gl.getUniformLocation(program, name);
  }

  function makeBuffer(data) {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return { buffer, count: data.length / 12 };
  }

  const buffers = {
    points: makeBuffer(tulipGeometry.points),
    hair: makeBuffer(tulipGeometry.hair),
    conn: makeBuffer(tulipGeometry.conn),
  };

  function bindBuffer({ buffer, count }) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(attributes.aPos);
    gl.vertexAttribPointer(attributes.aPos, 3, gl.FLOAT, false, STRIDE, 0);
    gl.enableVertexAttribArray(attributes.aCol);
    gl.vertexAttribPointer(attributes.aCol, 3, gl.FLOAT, false, STRIDE, 12);
    gl.enableVertexAttribArray(attributes.aVec);
    gl.vertexAttribPointer(attributes.aVec, 3, gl.FLOAT, false, STRIDE, 24);
    gl.enableVertexAttribArray(attributes.aSF);
    gl.vertexAttribPointer(attributes.aSF, 2, gl.FLOAT, false, STRIDE, 36);
    gl.enableVertexAttribArray(attributes.aFlex);
    gl.vertexAttribPointer(attributes.aFlex, 1, gl.FLOAT, false, STRIDE, 44);
    return count;
  }

  let width = 0;
  let height = 0;
  let aspect = 1;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    aspect = canvas.width / canvas.height;
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  const rotationState = { targetYaw: 0, yaw: 0 };
  let lastRotation = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  let lastU_F = 3.0;

  function addYaw(deltaRad) {
    rotationState.targetYaw += deltaRad;
  }

  function hitTestWhiteTulip(clientX, clientY) {
    const nx = (clientX / window.innerWidth) * 2 - 1;
    const ny = 1 - (clientY / window.innerHeight) * 2;
    const R = lastRotation;
    for (const wt of tulipGeometry.whiteTulips) {
      const [px, py, pz] = wt.center;
      const qx = R[0] * px + R[3] * py + R[6] * pz;
      const qy = R[1] * px + R[4] * py + R[7] * pz;
      const qz = R[2] * px + R[5] * py + R[8] * pz;
      const w = 6.0 - qz;
      const sx = (qx * lastU_F) / aspect / w;
      const sy = ((qy + 0.14) * lastU_F) / w;
      const srX = (wt.radius * lastU_F) / aspect / w;
      const srY = (wt.radius * lastU_F) / w;
      const dx = (nx - sx) / srX;
      const dy = (ny - sy) / srY;
      if (dx * dx + dy * dy <= 1.25) return true;
    }
    return false;
  }

  function render(time) {
    rotationState.yaw += (rotationState.targetYaw - rotationState.yaw) * 0.12;

    // 360° horizontal-only turntable rotation (auto-spin + full horizontal drag), fixed pitch
    const ay = time * 0.22 + rotationState.yaw;
    const ax = 0.08;
    const cy = Math.cos(ay);
    const sy = Math.sin(ay);
    const cx = Math.cos(ax);
    const sx = Math.sin(ax);

    // R = Rx * Ry (column-major)
    const rotation = [cy, sx * sy, -cx * sy, 0, cx, sx, sy, -sx * cy, cx * cy];
    lastRotation = rotation;
    lastU_F = Math.min(6.0 / 2.02, (6.0 * aspect) / 2.02);

    gl.depthMask(true);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);

    gl.uniformMatrix3fv(uniforms.uR, false, rotation);
    gl.uniform1f(uniforms.uT, time);
    gl.uniform1f(uniforms.uAsp, aspect);
    gl.uniform1f(uniforms.uF, lastU_F);
    gl.uniform1f(
      uniforms.uPs,
      Math.max(1.6, (Math.min(canvas.height, canvas.width * 1.2) / 900) * 2.5),
    );
    gl.uniform1f(uniforms.uHair, 1.0 + 0.45 * Math.sin(time * 0.55));

    gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.uniform1f(uniforms.uAlpha, 1);
    gl.uniform1f(uniforms.uBias, 0);
    gl.drawArrays(gl.POINTS, 0, bindBuffer(buffers.points));

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    if (buffers.conn.count > 0) {
      gl.uniform1f(uniforms.uAlpha, 0.18);
      gl.drawArrays(gl.LINES, 0, bindBuffer(buffers.conn));
    }
    gl.uniform1f(uniforms.uAlpha, 0.7);
    gl.uniform1f(uniforms.uBias, 0.004);
    gl.drawArrays(gl.LINES, 0, bindBuffer(buffers.hair));
  }

  resize();

  return {
    resize,
    render,
    addYaw,
    hitTestWhiteTulip,
    dispose() {
      gl.deleteBuffer(buffers.points.buffer);
      gl.deleteBuffer(buffers.hair.buffer);
      gl.deleteBuffer(buffers.conn.buffer);
      gl.deleteProgram(program);
    },
  };
}

// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Frank Beutell
// Small WebGL preview without a library: rotate, zoom, flat shading, drop shadow.
(() => {
  'use strict';
  const VS = `#version 300 es
in vec3 p; uniform mat4 mvp; uniform float flat_; out vec3 q;
void main(){ vec3 r = flat_ > 0. ? vec3(p.xy + vec2(.9,-1.1)*(p.z+flat_), -flat_) : p; q = p; gl_Position = mvp*vec4(r,1.); }`;
  const FS = `#version 300 es
precision highp float; in vec3 q; uniform vec3 color; uniform float flat_; out vec4 o;
void main(){ if(flat_>0.){ o=vec4(color,1.); return; }
 vec3 n = normalize(cross(dFdx(q),dFdy(q))); n.z = abs(n.z); // the back is lit like the front
 float l = .64 + .44*max(0.,dot(n,normalize(vec3(-.45,.6,1.1)))) ;
 o = vec4(min(vec3(1.),color*l + .05*max(0.,n.y-n.x)),1.); }`;
  const mul = (a, b) => {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++)
      for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[4 * c + r] += a[4 * k + r] * b[4 * c + k];
    return o;
  };
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);

  // Magnets in their pockets, only for the preview
  const DISC = 40,
    discs = (spots, { d, h, top }) => {
      const v = [],
        t = [];
      for (const [x, y] of spots) {
        const a = v.length / 3;
        for (let i = 0; i < DISC; i++)
          for (const z of [top - h, top]) {
            const w = (2 * Math.PI * i) / DISC;
            v.push(x + (d / 2) * Math.cos(w), y + (d / 2) * Math.sin(w), z);
          }
        for (let i = 0; i < DISC; i++) {
          const p = a + 2 * i,
            q = a + 2 * ((i + 1) % DISC);
          t.push(p, q, p + 1, q, q + 1, p + 1);
          if (i > 1) t.push(a, p, p - 2);
        }
      }
      return { v: new Float32Array(v), t: new Uint32Array(t), filament: 0 };
    };

  globalThis.Viewer = class {
    constructor(cv) {
      this.cv = cv;
      this.parts = [];
      this.home = [-0.32, 0.72];
      [this.yaw, this.pitch] = this.home;
      this.zoom = 1;
      this.shadow = '#d9a400';
      this.colors = ['#ffffff', '#1a1a1a'];
      const gl = (this.gl = cv.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true }));
      if (!gl) throw new Error('WebGL2 is not available');
      this.prepare();
      // The browser may take the graphics memory away, for example on a phone in the background
      cv.addEventListener('webglcontextlost', e => {
        e.preventDefault();
        this.parts = [];
      });
      cv.addEventListener('webglcontextrestored', () => {
        this.prepare();
        this.setModel(this.model);
      });
      this.ro = new ResizeObserver(() => this.redraw());
      this.ro.observe(cv);
      const f = new Map();
      let dist = 0;
      cv.addEventListener('pointerdown', e => {
        cv.setPointerCapture(e.pointerId);
        f.set(e.pointerId, [e.clientX, e.clientY]);
        dist = 0;
      });
      cv.addEventListener('pointermove', e => {
        const a = f.get(e.pointerId);
        if (!a) return;
        const dx = e.clientX - a[0],
          dy = e.clientY - a[1];
        f.set(e.pointerId, [e.clientX, e.clientY]);
        if (f.size === 2) {
          const [p, q] = [...f.values()],
            d = Math.hypot(p[0] - q[0], p[1] - q[1]);
          if (dist) this.setZoom((this.zoom * d) / dist);
          dist = d;
        } else this.rotate(dx * 0.008, dy * 0.008);
      });
      for (const t of ['pointerup', 'pointercancel'])
        cv.addEventListener(t, e => {
          f.delete(e.pointerId);
          dist = 0;
        });
      cv.addEventListener(
        'wheel',
        e => {
          e.preventDefault();
          this.setZoom(this.zoom * Math.exp(-e.deltaY * 0.0015));
        },
        { passive: false },
      );
      cv.addEventListener('keydown', e => {
        const d = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, -0.12], ArrowDown: [0, 0.12] }[e.key];
        if (d) this.rotate(...d);
        else if (e.key === '+') this.setZoom(this.zoom * 1.15);
        else if (e.key === '-') this.setZoom(this.zoom / 1.15);
        else return;
        e.preventDefault();
      });
    }
    prepare() {
      const { gl } = this,
        sh = (t, s) => {
          const x = gl.createShader(t);
          gl.shaderSource(x, s);
          gl.compileShader(x);
          if (!gl.getShaderParameter(x, gl.COMPILE_STATUS) && !gl.isContextLost())
            throw new Error(gl.getShaderInfoLog(x));
          return x;
        };
      const pr = (this.pr = gl.createProgram());
      gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS));
      gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
      gl.bindAttribLocation(pr, 0, 'p');
      gl.linkProgram(pr);
      gl.useProgram(pr);
      gl.enable(gl.DEPTH_TEST);
    }
    u(name) {
      return this.gl.getUniformLocation(this.pr, name);
    }
    rotate(a, b) {
      this.yaw += a;
      this.pitch = Math.min(3.1, Math.max(0, this.pitch - b));
      this.redraw();
    }
    setZoom(z) {
      this.zoom = Math.min(8, Math.max(0.5, z));
      this.redraw();
    }
    view(d, k) {
      this.yaw = d;
      this.pitch = k;
      this.zoom = 1;
      this.redraw();
    }
    setModel(k) {
      const gl = this.gl;
      this.model = k;
      if (gl.isContextLost()) return; // follows when the context is back
      for (const t of this.parts) {
        gl.deleteVertexArray(t.vao);
        gl.deleteBuffer(t.b);
        gl.deleteBuffer(t.i);
      }
      this.parts = !k
        ? []
        : [...k.parts, ...(k.magnets.length ? [discs(k.magnets, k.magnet)] : [])].map(t => {
            const vao = gl.createVertexArray(),
              b = gl.createBuffer(),
              i = gl.createBuffer();
            gl.bindVertexArray(vao);
            gl.bindBuffer(gl.ARRAY_BUFFER, b);
            gl.bufferData(gl.ARRAY_BUFFER, t.v, gl.STATIC_DRAW);
            gl.enableVertexAttribArray(0);
            gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
            gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, i);
            gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, t.t, gl.STATIC_DRAW);
            return { vao, b, i, n: t.t.length, f: t.filament };
          });
      if (k) {
        this.center = [...k.center, k.size[2] / 2];
        this.size = k.size;
      }
      this.redraw();
    }
    redraw() {
      if (!this.pending)
        this.pending = requestAnimationFrame(() => {
          this.pending = 0;
          this.draw();
        });
    }
    draw() {
      const { gl, cv } = this,
        dpr = Math.min(2, devicePixelRatio || 1),
        W = Math.round(cv.clientWidth * dpr),
        H = Math.round(cv.clientHeight * dpr);
      if (!W || !H) return;
      if (cv.width !== W || cv.height !== H) {
        cv.width = W;
        cv.height = H;
      }
      gl.viewport(0, 0, W, H);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (!this.parts.length) return;
      const [bx, by] = this.size,
        asp = W / H,
        fov = 0.5,
        t = Math.tan(fov / 2);
      // Distance so that the part fits in width and height
      const ck = Math.cos(this.pitch),
        turn = [Math.abs(Math.cos(this.yaw)), Math.abs(Math.sin(this.yaw))],
        wide = bx * turn[0] + by * turn[1],
        deep = bx * turn[1] + by * turn[0],
        tall = deep * Math.max(0.35, Math.abs(ck)),
        near = (deep / 2) * Math.abs(Math.sin(this.pitch));
      const dist = ((Math.max(wide / asp, tall) * 0.57) / t + near) / this.zoom,
        n = Math.max(1, dist / 50),
        f = dist + 1000;
      const P = new Float32Array([
        1 / (t * asp),
        0,
        0,
        0,
        0,
        1 / t,
        0,
        0,
        0,
        0,
        -(f + n) / (f - n),
        -1,
        0,
        0,
        (-2 * f * n) / (f - n),
        0,
      ]);
      const c = Math.cos(this.yaw),
        s = Math.sin(this.yaw),
        k = Math.cos(this.pitch),
        l = Math.sin(this.pitch),
        m = this.center;
      const T = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -m[0], -m[1], -m[2], 1]);
      const Rz = new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
        Rx = new Float32Array([1, 0, 0, 0, 0, k, -l, 0, 0, l, k, 0, 0, 0, 0, 1]);
      const V = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -dist, 1]);
      gl.uniformMatrix4fv(this.u('mvp'), false, mul(P, mul(V, mul(Rx, mul(Rz, T)))));
      if (this.pitch < 1.5) {
        gl.uniform1f(this.u('flat_'), Math.max(1.5, bx * 0.02));
        gl.uniform3fv(this.u('color'), rgb(this.shadow));
        this.drawPart(this.parts[0]);
      }
      gl.uniform1f(this.u('flat_'), 0);
      for (const x of this.parts) {
        gl.uniform3fv(this.u('color'), rgb(this.colors[x.f - 1] || '#3a424c'));
        this.drawPart(x);
      }
    }
    drawPart(x) {
      this.gl.bindVertexArray(x.vao);
      this.gl.drawElements(this.gl.TRIANGLES, x.n, this.gl.UNSIGNED_INT, 0);
    }
  };
})();

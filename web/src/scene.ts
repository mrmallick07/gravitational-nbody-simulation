import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import {
  add,
  sub,
  norm,
  mul,
  zero,
  diagnostics,
  AU,
  type Body,
  type Vec,
  type Collision,
  type State,
} from "./physics";
import { random, skins, type Setup } from "./presets";
import * as shader from "./shaders";

export const opts = {
  quality: 2,
  enhanced: true,
  scale: 1,
  labels: true,
  trails: true,
  length: 900,
  brightness: 1,
  barycentre: true,
  orbits: false,
  grid: false,
  axes: false,
  velocity: false,
  acceleration: false,
  fx: true,
  bloom: true,
};
const point = ([x, y, z]: Vec) => new T.Vector3(x, z, -y);
const physical = (v: T.Vector3): Vec => [v.x, -v.z, v.y];
const rgb = (s: string) => new T.Color(s).convertLinearToSRGB();
const v3 = () => new T.Vector3();
const PI = Math.PI;
const direction = (angle: number, az: number) =>
  new T.Vector3(
    Math.cos(angle) * Math.sin(az),
    Math.sin(angle),
    Math.cos(angle) * Math.cos(az),
  );
const N = 2048;
// A doubled circular buffer keeps the visible line contiguous across wraparound.
class Trail {
  geo = new T.BufferGeometry();
  positions = new T.BufferAttribute(new Float32Array(N * 6), 3).setUsage(
    T.DynamicDrawUsage,
  );
  stamps = new T.BufferAttribute(new Float32Array(N * 2), 1);
  count = 0;
  uploaded = 0;
  lastEnd = 0;
  prevLen = 0;
  line: T.Line;
  constructor(c: string) {
    this.geo.setAttribute("position", this.positions);
    this.geo.setAttribute("stamp", this.stamps);
    this.geo.setDrawRange(0, 0);
    const material = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      uniforms: {
        end: { value: 1 },
        duration: { value: 200 },
        color: { value: rgb(c) },
        intensity: { value: 1 },
      },
      vertexShader: `attribute float stamp;uniform float end,duration; varying float opacity;
 void main(){opacity=clamp(1.-(end-stamp)/duration,0.,1.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying float opacity;uniform vec3 color;uniform float intensity;
 void main(){gl_FragColor=vec4(color,intensity*(.072+1.04*pow(opacity,1.6)));}`,
    });
    this.line = new T.Line(this.geo, material);
    this.line.frustumCulled = false;
  }
  push(p: Vec) {
    const i = this.count % N;
    for (const j of [i, i + N]) {
      this.positions.setXYZ(j, p[0], p[2], -p[1]);
      this.stamps.setX(j, this.count);
    }
    this.count++;
  }
  update(factor: number, head: Vec) {
    const total = this.count;
    this.push(head);
    const len = Math.min(this.count, N, opts.length),
      end = ((this.count - 1) % N) + N;
    this.geo.setDrawRange(end + 1 - len, len);
    const n = Math.min(len, Math.max(2, this.count - this.uploaded + 1));
    for (const attr of [this.stamps, this.positions]) {
      attr.clearUpdateRanges();
      if (
        this.uploaded === 0 ||
        end < this.lastEnd ||
        this.count - this.uploaded > N ||
        len > this.prevLen + 1
      )
        attr.addUpdateRange(
          (end - len + 1) * attr.itemSize,
          len * attr.itemSize,
        );
      else
        attr.addUpdateRange((end - n + 1) * attr.itemSize, n * attr.itemSize);
      attr.needsUpdate = true;
    }
    this.uploaded = this.count;
    this.lastEnd = end;
    this.prevLen = len;
    const u = (this.line.material as T.ShaderMaterial).uniforms;
    u.end.value = total;
    u.duration.value = Math.min(opts.length, Math.max(len, 80));
    u.intensity.value = opts.brightness * factor;
    this.count = total;
  }
}
type Model = {
  root: T.Group;
  ball: T.Mesh;
  flare?: T.Mesh;
  label: HTMLButtonElement;
  trail: Trail;
  vel: T.ArrowHelper;
  acc: T.ArrowHelper;
};
export class Universe {
  scene = new T.Scene();
  camera = new T.PerspectiveCamera(38, 1, 0.001, 10000);
  renderer: T.WebGLRenderer;
  controls: OrbitControls;
  models: Model[] = [];
  paths = new T.Group();
  guides = new T.Group();
  grid = new T.GridHelper(2, 20, 0x395271, 0x243550);
  axes = new T.AxesHelper(1);
  com = new T.Group();
  sky = new T.Group();
  stars!: T.Points;
  clock = { value: 0 };
  quality = { value: 2 };
  bloom = { value: 1 };
  map = new T.TextureLoader().load(import.meta.env.BASE_URL + "land.svg");
  noise: T.DataTexture;
  origin = v3();
  mode = "System";
  follow = -1;
  selected = -1;
  frame = -1;
  cinema = false;
  touring = false;
  tourTimer = 0;
  span = 4;
  index = 0;
  setup!: Setup;
  delta?: T.Vector3;
  goal?: T.Vector3;
  ray = new T.Raycaster();
  labels: HTMLElement;
  onPick = (id: number, _focus: boolean) => {};
  batch?: T.InstancedMesh;
  effects: { root: T.Group; life: number; size: number }[] = [];
  pointer = new T.ArrowHelper(v3().set(1, 0, 0), v3(), 1, 0x8feaff);
  constructor(public canvas: HTMLCanvasElement) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.labels = document.querySelector("#labels")!;
    const rnd = random(123);
    const bytes = Uint8Array.from({ length: 256 * 256 }, () => rnd() * 256);
    this.noise = new T.DataTexture(bytes, 256, 256, T.RedFormat);
    this.noise.magFilter = this.noise.minFilter = T.LinearFilter;
    this.noise.wrapS = this.noise.wrapT = T.RepeatWrapping;
    this.noise.needsUpdate = true;
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.088;
    this.controls.zoomSpeed = 1.15;
    this.controls.panSpeed = 0.85;
    this.controls.addEventListener("start", () => {
      this.goal = this.delta = undefined;
      this.cinema = false;
      this.touring = false;
      this.mode = this.follow >= 0 ? "Follow" : "Free";
    });
    this.scene.add(
      this.grid,
      this.axes,
      this.sky,
      this.com,
      this.guides,
      this.paths,
      this.pointer,
    );
    this.pointer.visible = false;
    for (const v of [new T.Vector3(1, 0, 0), new T.Vector3(0, 1, 0)]) {
      const g = new T.BufferGeometry().setFromPoints([v.clone().negate(), v]);
      this.com.add(new T.Line(g, new T.LineBasicMaterial({ color: 0xffefd1 })));
    }
    this.com.add(
      new T.Mesh(
        new T.RingGeometry(0.58, 0.66, 48),
        new T.MeshBasicMaterial({ color: 0xffcc84, side: T.DoubleSide }),
      ),
    );
    this.background();
    this.resize();
    window.addEventListener("resize", () => this.resize());
  }
  material(fragmentShader: string, color: string, quad = false) {
    return new T.ShaderMaterial({
      vertexShader: quad ? shader.quad : shader.surfaceVertex,
      fragmentShader,
      uniforms: {
        tex: { value: this.noise },
        mapTex: { value: this.map },
        tint: { value: rgb(color) },
        quality: this.quality,
        clock: this.clock,
        bloom: this.bloom,
        sun: { value: v3() },
        kind: { value: 0 },
        phase: { value: 0 },
        slope: { value: 0.5 },
      },
    });
  }
  background() {
    const target = new T.WebGLRenderTarget(2048, 1024);
    const plane = new T.PlaneGeometry(2, 2),
      mat = this.material(shader.dust, "white", true);
    const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
    camera.position.z = 1;
    this.renderer.setRenderTarget(target);
    this.renderer.render(new T.Mesh(plane, mat), camera);
    this.renderer.setRenderTarget(null);
    plane.dispose();
    mat.dispose();
    const sphere = new T.Mesh(
      new T.SphereGeometry(1, 64, 48),
      new T.MeshBasicMaterial({
        side: T.BackSide,
        map: target.texture,
        depthWrite: false,
      }),
    );
    sphere.material.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace(
        "#include <colorspace_fragment>",
        "",
      );
    };
    sphere.rotation.y = -1.14;
    sphere.renderOrder = -100;
    this.sky.add(sphere);
    const rnd = random(429),
      pts = [],
      attrs = [];
    for (let i = 0; i < 43000; i++) {
      const u = 2 * PI * rnd(),
        lat =
          i % 3 ? Math.asin(2 * rnd() - 1) : 0.13 + 0.35 * (rnd() + rnd() - 1);
      const v = direction(lat, u)
        .applyAxisAngle(new T.Vector3(0, 0, 1), -0.45)
        .multiplyScalar(0.96);
      pts.push(v.x, v.y, v.z);
      attrs.push(
        0.59 + Math.pow(rnd(), 4) * 1.14 + Math.pow(rnd(), 140) * 2.74,
        rnd(),
        rnd(),
      );
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pts, 3));
    g.setAttribute("glint", new T.Float32BufferAttribute(attrs, 3));
    this.stars = new T.Points(
      g,
      new T.ShaderMaterial({
        depthWrite: false,
        blending: T.AdditiveBlending,
        transparent: true,
        uniforms: { dpr: { value: 1 } },
        vertexShader: `attribute vec3 glint;varying vec3 a;uniform float dpr;
 void main(){a=glint;gl_PointSize=max(1.5,glint.x*2.26*dpr);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `varying vec3 a;void main(){vec2 p=gl_PointCoord-.5;float r=length(p);
 float glow=exp(-r*7.)+.92*exp(-r*r*39.);
 if(a.x>2.)glow+=.32*exp(-min(abs(p.x),abs(p.y))*44.-r*3.);
 vec3 c=mix(vec3(.52,.75,1.),vec3(1.,.82,.64),a.y);
 gl_FragColor=vec4(c,glow*(.41+a.z*.63)*min(1.6,a.x));}`,
      }),
    );
    this.stars.renderOrder = -99;
    this.sky.add(this.stars);
  }
  resize() {
    const w = innerWidth,
      h = innerHeight,
      q = opts.quality;
    const prev = this.camera.aspect;
    if (this.setup) {
      const adjust = Math.max(1, 1.28 / (w / h)) / Math.max(1, 1.28 / prev);
      this.camera.position
        .sub(this.controls.target)
        .multiplyScalar(adjust)
        .add(this.controls.target);
      this.goal?.multiplyScalar(adjust);
    }
    this.quality.value = q;
    const dpr = Math.min(devicePixelRatio, [0.85, 1, 1.55, 2][q]);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.stars.geometry.setDrawRange(0, [12000, 23000, 35000, 43000][q]);
    (this.stars.material as T.ShaderMaterial).uniforms.dpr.value = dpr;
  }
  clear(root: T.Object3D) {
    root.traverse((x) => {
      if (x instanceof T.Mesh || x instanceof T.Line || x instanceof T.Points) {
        x.geometry.dispose();
        x.material.dispose();
      }
    });
    root.clear();
  }
  load(s: State, index: number, setup: Setup, reset = true) {
    this.index = index;
    this.setup = setup;
    this.span = setup.span;
    this.frame = index === 2 && s.b.some((x) => x.id === 4) ? 4 : -1;
    this.labels.replaceChildren();
    this.clear(this.paths);
    this.clear(this.guides);
    for (const m of this.models) {
      this.clear(m.root);
      this.scene.remove(m.root);
    }
    if (reset) {
      for (const effect of this.effects) {
        this.scene.remove(effect.root);
        this.clear(effect.root);
      }
      this.effects = [];
    }
    if (this.batch) {
      this.scene.remove(this.batch);
      this.batch.geometry.dispose();
      (this.batch.material as T.Material).dispose();
      this.batch.dispose();
      this.batch = undefined;
    }
    const dense = s.b.length > 32;
    if (dense) {
      this.batch = new T.InstancedMesh(
        new T.PlaneGeometry(2, 2),
        new T.ShaderMaterial({
          transparent: true,
          blending: T.AdditiveBlending,
          depthWrite: false,
          vertexShader: `varying vec2 v;varying vec3 col;void main(){v=position.xy;col=instanceColor;
 vec4 p=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);p.xy+=position.xy*instanceMatrix[0][0];gl_Position=projectionMatrix*p;}`,
          fragmentShader: `varying vec2 v;varying vec3 col;void main(){float d=length(v);
 gl_FragColor=vec4(mix(col,vec3(1.),.58*exp(-d*9.)),(exp(-d*5.)*.65+1.08*exp(-d*d*80.))*(1.-smoothstep(.7,1.,d)));}`,
        }),
        s.b.length,
      );
      this.batch.frustumCulled = false;
      this.scene.add(this.batch);
    }
    this.models = s.b.map((x, i) => {
      const root = new T.Group(),
        trail = new Trail(x.color);
      const kind = skins.indexOf(x.skin),
        bh = x.kind === "Compact object",
        star = x.kind === "Star";
      const label = document.createElement("button");
      label.className = "tag";
      label.textContent = x.name;
      label.style.setProperty("--star", x.color);
      label.onclick = () => this.onPick(x.id, false);
      label.ondblclick = () => this.onPick(x.id, true);
      this.labels.append(label);
      const vel = new T.ArrowHelper(v3().set(1, 0, 0), v3(), 1, 0x68e0ff),
        acc = new T.ArrowHelper(v3().set(1, 0, 0), v3(), 1, 0xff9968);
      root.add(trail.line, vel, acc);
      const ball = new T.Mesh(),
        model: Model = { root, ball, trail, label, vel, acc };
      if (!dense) {
        ball.geometry = bh
          ? new T.PlaneGeometry(11, 11)
          : new T.SphereGeometry(1, 80, 56);
        const mat = this.material(
          bh ? shader.black : star ? shader.star : shader.planet,
          x.color,
          bh,
        );
        mat.uniforms.kind.value = kind;
        if (bh) {
          mat.transparent = true;
          mat.premultipliedAlpha = true;
          mat.depthWrite = false;
          mat.blending = T.CustomBlending;
          mat.blendSrc = T.OneFactor;
          mat.blendDst = T.OneMinusSrcAlphaFactor;
        }
        ball.material = mat;
        root.add(ball);
        if (star) {
          const flareMat = this.material(shader.halo, x.color, true);
          flareMat.transparent = true;
          flareMat.blending = T.AdditiveBlending;
          flareMat.depthWrite = false;
          model.flare = new T.Mesh(new T.PlaneGeometry(12, 12), flareMat);
          root.add(model.flare);
        }
        if (x.skin === "Saturn") {
          const mat = this.material(shader.ring, x.color);
          mat.side = T.DoubleSide;
          mat.transparent = true;
          mat.depthWrite = false;
          const rings = new T.Mesh(new T.RingGeometry(1.18, 2.33, 160), mat);
          rings.rotation.x = -PI / 2;
          ball.add(rings);
        }
      } else this.batch!.setColorAt(i, rgb(x.color));
      this.scene.add(root);
      return model;
    });
    if (index === 1 || index === 2) this.orbitLines(s);
    if (index === 1 || index === 2)
      for (const m of this.models)
        (m.trail.line.material as T.Material).blending = T.NormalBlending;
    this.grid.scale.setScalar(this.span * 1.6);
    this.axes.scale.setScalar(this.span * 0.45);
    if (reset) {
      this.selected = -1;
      this.reset(s, true);
    }
  }
  orbitLines(s: State) {
    // Instantaneous osculating conics in the plane of each relative orbit.
    const center = s.b.find((x) => x.id === (this.index === 2 ? 4 : 1));
    if (!center) return;
    for (const x of s.b) {
      if (x === center || x.id === 1) continue;
      const r = point(sub(x.p, center.p)),
        v = point(sub(x.v, center.v)),
        mu = s.G * (x.m + center.m);
      const h = r.clone().cross(v),
        l = h.lengthSq() / mu,
        e = v.clone().cross(h).divideScalar(mu).sub(r.clone().normalize());
      const ecc = e.length();
      if (ecc >= 1 || l === 0) continue;
      const u = ecc > 1e-7 ? e.normalize() : r.normalize(),
        w = h.normalize().cross(u);
      const points = Array.from({ length: 513 }, (_, i) => {
        const a = (i * PI) / 256;
        return u
          .clone()
          .multiplyScalar(Math.cos(a))
          .addScaledVector(w, Math.sin(a))
          .multiplyScalar(l / (1 + ecc * Math.cos(a)));
      });
      this.guides.add(
        new T.Line(
          new T.BufferGeometry().setFromPoints(points),
          new T.LineBasicMaterial({
            transparent: true,
            color: x.color,
            opacity: 0.43,
            depthWrite: false,
          }),
        ),
      );
    }
  }
  radius(x: Body) {
    if (!opts.enhanced) return x.r;
    const shrink =
      this.index === 1
        ? T.MathUtils.clamp(
            (this.goal?.length() ?? this.camera.position.length()) / 42,
            0.18,
            1,
          )
        : 1;
    return x.size * opts.scale * shrink;
  }
  distance() {
    return this.span * 1.47 * Math.max(1, 1.28 / this.camera.aspect);
  }
  reset(s: State, instant = false) {
    this.cinema = this.touring = false;
    this.mode = this.index === 2 ? "Earth tracking" : "System";
    this.follow = this.frame;
    const origin = this.anchor(s);
    this.controls.target.set(0, 0, 0);
    this.delta = origin;
    this.goal = direction(this.setup.angle, this.setup.az).multiplyScalar(
      this.distance(),
    );
    if (instant) {
      this.controls.minDistance = 0;
      this.controls.maxDistance = Infinity;
      this.origin.copy(origin);
      this.camera.position.copy(this.goal);
      this.delta = this.goal = undefined;
      this.controls.update();
    }
  }
  anchor(s: State) {
    const x = s.b.find((x) => x.id === this.follow);
    if (x) return point(x.p);
    if (this.mode === "Barycentre") return point(diagnostics(s).c);
    return this.delta || v3();
  }
  view(name: string, s: State, id = this.selected) {
    this.cinema = this.touring = false;
    this.mode = name;
    const x = s.b.find((a) => a.id === id);
    let d = this.camera.position.distanceTo(this.controls.target),
      dir = this.camera.position.clone().sub(this.controls.target).normalize();
    const offset = this.origin.clone().add(this.controls.target);
    if (name === "System") {
      this.reset(s);
      return;
    }
    if (name === "Follow" || name === "Focus") {
      if (!x) return;
      this.follow = id;
      if (name === "Focus") {
        d =
          Math.max(
            (this.index === 1 && opts.enhanced
              ? x.size * 0.18 * opts.scale
              : this.radius(x)) * 6.4,
            1e-9,
          ) * Math.max(1, 0.95 / this.camera.aspect);
        if (x.skin === "Saturn") d *= 1.65;
      }
    } else if (name === "Barycentre") this.follow = -1;
    else if (name === "Top") dir = direction(1.566, 0);
    else if (name === "Side") dir = direction(0.025, 0);
    else if (name === "Inner") {
      this.follow = 1;
      d = 5.4 * Math.max(1, 1.26 / this.camera.aspect);
      dir = direction(0.94, 0.29);
    } else if (name === "Cinematic") this.cinema = true;
    else if (name === "Tour") {
      this.touring = true;
      this.tourTimer = 0;
    } else if (name === "Free") this.follow = -1;
    this.delta = name === "System" ? v3() : offset;
    this.goal = dir.multiplyScalar(d);
  }
  track(s: State, dt: number) {
    if (this.touring && s.b.length) {
      this.tourTimer -= dt;
      if (this.tourTimer <= 0) {
        const i = (s.b.findIndex((b) => b.id === this.follow) + 1) % s.b.length;
        this.view("Focus", s, s.b[i].id);
        this.touring = true;
        this.tourTimer = 7;
        this.mode = "Tour";
      }
    }
    const k = 1 - Math.exp(-dt * 6.4);
    if (this.goal) {
      const d = this.camera.position.length(),
        r = this.goal.length();
      this.camera.position
        .lerp(this.goal.clone().normalize().multiplyScalar(d), k)
        .normalize()
        .multiplyScalar(
          Math.exp(T.MathUtils.lerp(Math.log(d), Math.log(r), k)),
        );
      this.controls.target.lerp(v3(), k);
      if (this.goal.distanceTo(this.camera.position) < r * 0.0005) {
        this.camera.position.copy(this.goal);
        this.goal = undefined;
        this.controls.target.set(0, 0, 0);
      }
    }
    if (this.follow >= 0 || this.mode === "Barycentre" || this.delta) {
      const desired = this.anchor(s);
      if (this.goal) this.origin.lerp(desired, Math.min(1, k * 1.75));
      else this.origin.copy(desired);
      if (this.follow >= 0 || this.mode === "Barycentre")
        this.delta = undefined;
    }
    const focus = s.b.find((x) => x.id === this.follow);
    const min = focus ? this.radius(focus) * 1.32 : 1e-10;
    this.controls.minDistance = min;
    this.controls.maxDistance = Math.max(this.span * 200, 20);
    this.controls.autoRotate = this.cinema || this.touring;
    this.controls.autoRotateSpeed = 0.34;
    this.controls.update(dt);
    const d = this.camera.position.distanceTo(this.controls.target);
    this.camera.near = d * 0.00015;
    this.camera.far = Math.max(d * 100, this.span * 80, 5);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    this.sky.position.copy(this.camera.position);
    this.sky.scale.setScalar(this.camera.far * 0.68);
  }
  samples(s: State, samples: Vec[][]) {
    const index = s.b.findIndex((x) => x.id === this.frame);
    for (const sample of samples) {
      if (sample.length !== this.models.length) continue;
      const ref = index < 0 ? zero() : sample[index];
      sample.forEach((p, i) => this.models[i].trail.push(sub(p, ref)));
    }
  }
  forecast(s: State, paths: Vec[][], id: number) {
    this.clear(this.paths);
    const i = s.b.findIndex((x) => x.id === id),
      ref = s.b.findIndex((x) => x.id === this.frame);
    if (i < 0 || !paths[i]) return;
    const line = new T.Line(
      new T.BufferGeometry().setFromPoints(
        paths[i].map((p, j) => point(ref < 0 ? p : sub(p, paths[ref][j]))),
      ),
      new T.LineDashedMaterial({
        color: 0xa4eaff,
        dashSize: this.span * 0.013,
        gapSize: this.span * 0.009,
        transparent: true,
        opacity: 0.8,
      }),
    );
    line.computeLineDistances();
    this.paths.add(line);
  }
  project(p: Vec) {
    const v = point(p).sub(this.origin).project(this.camera);
    return {
      x: ((v.x + 1) * innerWidth) / 2,
      y: ((1 - v.y) * innerHeight) / 2,
      z: v.z,
    };
  }
  pick(s: State, x: number, y: number) {
    let id = -1,
      min = Infinity;
    for (const b of s.b) {
      const p = this.project(b.p),
        d = Math.hypot(x - p.x, y - p.y);
      const r = this.pixels(b);
      if (p.z < 1 && p.z > -1 && d < Math.max(r, 14) && d < min) {
        min = d;
        id = b.id;
      }
    }
    return id;
  }
  pixels(x: Body) {
    return (
      (innerHeight * this.radius(x)) /
      (2 *
        Math.tan((this.camera.fov * PI) / 360) *
        point(x.p).sub(this.origin).distanceTo(this.camera.position))
    );
  }
  plane(x: number, y: number, z = 0) {
    this.ray.setFromCamera(
      new T.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2),
      this.camera,
    );
    const p = this.ray.ray.intersectPlane(
      new T.Plane(new T.Vector3(0, 1, 0), this.origin.y - z),
      v3(),
    );
    return p ? physical(p.add(this.origin)) : undefined;
  }
  arrow(obj: T.ArrowHelper, p: Vec, v: Vec, scale: number) {
    const d = point(v);
    obj.position.copy(point(p).sub(this.origin));
    obj.setLength(d.length() * scale);
    obj.setDirection(d.normalize());
  }
  splash(ev: Collision) {
    if (!opts.fx) return;
    const root = new T.Group();
    const g = new T.BufferGeometry().setFromPoints(
      Array.from({ length: 32 * (opts.quality + 1) }, () =>
        v3()
          .randomDirection()
          .multiplyScalar(0.25 + Math.random()),
      ),
    );
    root.add(
      new T.Points(
        g,
        new T.PointsMaterial({
          color: 0xffb464,
          size: 2,
          sizeAttenuation: false,
          transparent: true,
        }),
      ),
      new T.Mesh(
        new T.SphereGeometry(0.72, 32, 24),
        new T.MeshBasicMaterial({
          color: 0xffcd88,
          transparent: true,
          blending: T.AdditiveBlending,
          depthWrite: false,
        }),
      ),
    );
    root.position.copy(point(ev.p));
    this.scene.add(root);
    this.effects.push({ root, life: 1, size: ev.size });
  }
  draw(s: State, a: Vec[], dt: number, clean = false, paused = false) {
    this.track(s, dt);
    if (!paused) this.clock.value += dt;
    const ref = s.b.find((x) => x.id === this.frame)?.p ?? zero();
    const base = point(ref).sub(this.origin);
    this.paths.position.copy(base);
    this.grid.position.copy(base);
    this.axes.position.copy(base);
    this.guides.position.copy(
      point(
        s.b.find((x) => x.id === (this.index === 2 ? 4 : 1))?.p ?? zero(),
      ).sub(this.origin),
    );
    this.guides.visible = opts.orbits && !clean;
    this.grid.visible = opts.grid && !clean;
    this.axes.visible = opts.axes && !clean;
    this.com.visible = opts.barycentre && !clean && s.b.length > 1;
    this.bloom.value = opts.bloom ? [0.5, 0.76, 1, 1.16][opts.quality] : 0;
    if (this.com.visible) {
      this.com.position.copy(point(diagnostics(s).c).sub(this.origin));
      this.com.quaternion.copy(this.camera.quaternion);
      this.com.scale.setScalar(
        (this.camera.position.distanceTo(this.com.position) * 7.8) /
          innerHeight,
      );
    }
    const stars = s.b.filter((b) => b.kind === "Star");
    const bounds: number[][] = [];
    s.b.forEach((x, i) => {
      const { label, ball, flare, trail, vel, acc } = this.models[i];
      const r = this.radius(x),
        pos = point(x.p).sub(this.origin);
      if (this.batch) {
        this.batch.setMatrixAt(
          i,
          new T.Matrix4().makeScale(r * 6, r * 6, r * 6).setPosition(pos),
        );
      } else {
        ball.position.copy(pos);
        ball.scale.setScalar(r);
        const u = (ball.material as T.ShaderMaterial).uniforms;
        if (x.kind === "Compact object") {
          ball.quaternion.copy(this.camera.quaternion);
          u.slope.value = Math.abs(this.camera.position.clone().normalize().y);
        } else {
          const t = s.G === AU ? s.t * 365.25 : s.t;
          ball.rotation.set(
            0,
            2 * PI * ((t / x.spin) % 1),
            (x.tilt * PI) / 180,
            "ZXY",
          );
          if (flare) {
            flare.position.copy(pos);
            flare.quaternion.copy(this.camera.quaternion);
            flare.scale.setScalar(r);
          } else {
            const light = v3();
            for (const star of stars) {
              const d = point(sub(star.p, x.p));
              light.addScaledVector(
                d,
                star.m / Math.max(1e-20, d.length() ** 3),
              );
            }
            if (!light.lengthSq()) light.set(1, 1, 1);
            u.sun.value.copy(
              light.transformDirection(this.camera.matrixWorldInverse),
            );
            u.phase.value = 0.014 * t;
          }
        }
      }
      trail.line.position.copy(base);
      trail.line.visible =
        opts.trails && opts.length > 0 && x.id !== this.frame;
      if (!trail.line.visible) trail.uploaded = 0;
      else
        trail.update(
          this.batch ? 0.38 : this.index === 1 ? 0.65 : 1,
          sub(x.p, ref),
        );
      vel.visible = opts.velocity && !clean;
      acc.visible = opts.acceleration && !clean;
      if (vel.visible)
        this.arrow(vel, x.p, x.v, (this.span * 0.11) / (norm(x.v) || 1));
      if (acc.visible && a[i])
        this.arrow(acc, x.p, a[i], (this.span * 0.08) / (norm(a[i]) || 1));
      const visible =
        !clean &&
        ((opts.labels && !this.batch && (this.index !== 7 || !i)) ||
          this.selected === x.id);
      label.hidden = !visible;
      if (visible) {
        const p = this.project(x.p),
          radius = this.pixels(x),
          side = p.x > innerWidth * 0.5 ? 1 : -1;
        const y =
          p.y -
          Math.min(114, radius * 0.82 + 19) +
          (this.index === 1 && i % 2 === 1 && i > 0 ? 44 : 0);
        const xx = T.MathUtils.clamp(
          p.x + side * (radius * 0.8 + 15),
          side < 0 ? 68 : 14,
          innerWidth - (side > 0 ? 68 : 14),
        );
        label.hidden =
          p.x < 0 ||
          p.x > innerWidth ||
          p.z > 1 ||
          p.z < -1 ||
          y < 70 ||
          y > innerHeight - 72 ||
          xx < 20 ||
          xx > innerWidth - 20 ||
          radius > innerHeight * 0.25 ||
          bounds.some(
            ([a, b]) => Math.abs(a - xx) < 66 && Math.abs(b - y) < 19,
          );
        if (!label.hidden) {
          bounds.push([xx, y]);
          label.classList.toggle("left", side < 0);
          label.classList.toggle("chosen", x.id === this.selected);
          label.style.transform = `translate(${xx}px,${y}px) translate(${side < 0 ? "-100%" : "0"},-50%)`;
        }
      }
    });
    if (this.batch) this.batch.instanceMatrix.needsUpdate = true;
    for (const e of this.effects) {
      e.life -= dt * 0.9;
      e.root.scale.setScalar(e.size * (10 - 9 * e.life));
      for (const c of e.root.children)
        (c as T.Mesh<T.BufferGeometry, T.Material>).material.opacity = Math.max(
          0,
          e.life ** 3,
        );
      if (e.life <= 0) {
        this.scene.remove(e.root);
        this.clear(e.root);
      }
    }
    this.effects = this.effects.filter((e) => e.life > 0);
    this.renderer.render(this.scene, this.camera);
  }
}

import * as T from "three";
import { createSpine, loadPlumage } from "./kunpeng-spine";
import { type Flight, createKunpeng, HIT, RADIUS, RELEASE } from "./kunpeng-flight";
import { LAB_ASSETS } from "./look";
import { HERO, CENTRE } from "./dragon-skills-v3";

const { sin, cos, PI } = Math;
const { smoothstep: ease, clamp } = T.MathUtils;
const seeds = Float32Array.from({ length: 320 }, (_, i) =>
  T.MathUtils.euclideanModulo(sin(i * 78.233 + 154) * 43758.5453, 1),
);


// Use atlas pixels as intensity masks. The two 8×4 Firefly sources
// are reduced at decode for a 128 px cell and kept out of the player build.
async function loadArt() {
  const loader = new T.TextureLoader();
  const mask = (name: string) => loader.loadAsync(LAB_ASSETS + name + ".png");
  async function atlas(id: string) {
    const res = await fetch(LAB_ASSETS + "vfx/wind/wind-" + id + ".atlas.png");
    if (!res.ok) throw Error(id + " " + res.status);
    const data = await createImageBitmap(await res.blob(), {
      imageOrientation: "flipY",
      resizeWidth: 1024,
      resizeHeight: 512,
      resizeQuality: "high",
    });
    const map = new T.Texture(data);
    map.needsUpdate = true;
    return map;
  }
  const [sheet, star, light, streak, silk, swirl, burst] = await Promise.all([
    loader.loadAsync("/art-src/concept/astral-kunpeng/kunpeng-components.v1-try3.png"),
    mask("tex/star_04"),
    mask("tex/star_05"),
    mask("tex/trace_01"),
    mask("vfx/silk-wind/demo-2d-v3/G8.v1-try1-alpha"),
    atlas("ring-burst-v2"),
    atlas("ground-impact"),
  ]);
  function crop(x: number, y: number, w: number, h: number) {
    const map = sheet.clone();
    map.offset.set(x / 1536, 1 - (y + h) / 1024);
    map.repeat.set(w / 1536, h / 1024);
    return map;
  }
  return { sheet, star, light, streak, silk, swirl, burst, ring: crop(776, 640, 564, 230), dust: crop(204, 635, 491, 238) };
}

// Trace the fourth primary inside the wing cell, from the pointed tip
// to the covert feathers. The colour and contour come from the painting.
function feather(variant = 0) {
  const geo = new T.PlaneGeometry(1, 1, 16, 1);
  const uv = geo.getAttribute("uv"),
    pos = geo.getAttribute("position");
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i),
      v = uv.getY(i);
    if (variant) {
      // Two other primaries from 410, sampled from tip to shaft.
      const x = variant === 1 ? 311 + u * 111 : 382 + u * 95;
      const bend = sin(PI * u);
      const y = variant === 1 ? 521 + 15 * bend - 6 * u : 550 + 10 * bend - 23 * u;
      const width = (variant === 1 ? 17 : 11) * sin(PI * u * 0.74);
      uv.setXY(i, x / 1536, 1 - (y - (v - 0.5) * width) / 1024);
      pos.setY(i, ((v - 0.5) * width) / 22 - bend * (variant === 1 ? 0.38 : 0.21));
      continue;
    }
    const upper = 468 + 16 * sin(PI * u * 0.8);
    const lower = 468 + 35 * sin(PI * u * 0.62);
    uv.setXY(i, (257 + 121 * u) / 1536, 1 - (upper * v + lower * (1 - v)) / 1024);
    pos.setY(i, ((v - 0.5) * (lower - upper)) / 25 - 0.62 * sin(PI * u));
  }
  geo.userData.cut = variant === 1 ? 0.277 : variant === 2 ? 0.31 : 0.246;
  return geo;
}

function film(root: T.Group, map: T.Texture, order: number) {
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { atlas: { value: map }, frame: { value: 0 }, intensity: { value: 1 } },
    vertexShader: `varying vec2 st;
      void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
      varying vec2 st;
      uniform sampler2D atlas;
      uniform float frame, intensity;
      vec3 readCell(float n) {
        vec2 tile=vec2(mod(n,8.),3.-floor(n/8.));
        return texture2D(atlas,(tile+clamp(st,.012,.988))/vec2(8.,4.)).rgb;
      }
      void main(){
        vec3 c=mix(readCell(floor(frame)),readCell(min(31.,floor(frame)+1.)),fract(frame));
        gl_FragColor=vec4(min(vec3(.9),vec3(.21,.65,1.)*c.g*intensity),1.);
      }`,
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(), material);
  mesh.rotation.x = -PI / 2;
  mesh.renderOrder = order;
  root.add(mesh);
  return (x: number, z: number, d: number, angle: number, frame: number, intensity: number) => {
    // Do not keep drawing an exhausted one-shot while the water drains.
    mesh.visible = intensity > 0.001 && frame < 32;
    mesh.position.set(x, 0.1, z);
    mesh.rotation.z = angle;
    mesh.scale.setScalar(d);
    material.uniforms.frame!.value = clamp(frame, 0, 31);
    material.uniforms.intensity!.value = intensity;
  };
}

// J1 supplies the water surface, broken up by an eroding smoke mask.
// Two opposing samples of J2 catch the blue light as the water retreats.
function puddle(root: T.Group, edge: T.Texture, surface: T.Texture, wave: T.Texture, flight: Flight) {
  const uniforms = {
    edge: { value: edge }, surface: { value: surface }, wave: { value: wave },
    phase: { value: 0 }, opacity: { value: 0 }, drain: { value: 0 },
  };
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms,
    vertexShader: `varying vec2 st;
      void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
      varying vec2 st;
      uniform sampler2D edge, surface, wave;
      uniform float phase, opacity, drain;
      void main() {
        float bank = texture2D(edge, st).a;
        float fill = texture2D(edge,1.-st).a;
        vec2 flow = texture2D(edge, st*.73 + .1 + vec2(phase*.034,0.)).ra - .24;
        vec2 uv = st + flow * .098;
        vec3 paint = texture2D(surface, uv).rgb;
        float level = .5*bank + .45*fill + .24*paint.b - drain*.31;
        float wet = smoothstep(.078,.18,level);
        float rim = wet - smoothstep(.18,.25,level);
        float a = texture2D(wave,vec2(uv.x,fract(uv.y*16.2-phase*.39 + fill*1.47))).g;
        float b = texture2D(wave,vec2(1.-uv.x,fract(uv.y*12.1+phase*.31 + bank*1.32))).g;
        vec3 color = vec3(.002,.016,.072) + paint*vec3(.018,.074,.21)
                   + vec3(.28,.68,.9)*(a*b*.55+.19*rim+.035*a);
        gl_FragColor=vec4(min(color,vec3(.9)),opacity*wet);
      }`,
  });
  const pool = new T.Mesh(new T.PlaneGeometry(), material);
  pool.rotation.x = -PI / 2;
  pool.renderOrder = 1;

  root.add(pool);
  return (age: number, angle: number, aspect: number) => {
    if (flight.lane) age *= 1.21;
    pool.visible = age > 0 && age < 2.86;
    if (!pool.visible) return;
    const drain = ease(age, 1.83, 2.86);
    const diameter = (19 + aspect * 2) * (1 - (1 - clamp(age / 0.5, 0, 1)) ** 3) * (1 - 0.21 * drain);
    pool.position.set(CENTRE.x + flight.landing.x, 0.086, CENTRE.z + flight.landing.y);
    pool.rotation.z = (angle - 0.5) * 0.53;
    pool.scale.set(diameter, diameter * (0.95 + 0.22 * aspect), 1).multiplyScalar(flight.lane ? 0.46 : 1);
    uniforms.phase.value = age + 2 * aspect;
    uniforms.drain.value = drain;
    uniforms.opacity.value = (flight.lane ? 0.46 : 0.69) * ease(age, 0, 0.22) * (1 - ease(age, 2.38, 2.86));
  };
}

export async function createWater(parent: T.Group, camera: T.PerspectiveCamera, reduced: boolean, silkOn: boolean, flights: Flight[], seed: number) {
  const solo = flights.length === 1;
  const values = solo ? seeds : new Float32Array(2048);
  function reseed(n: number) {
    let state = n;
    for (let i = 0; i < values.length; i++) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      values[i] = state / 4294967296;
    }
  }
  if (!solo) reseed(seed);
  const random = (i: number) => values[i % values.length]!;
  const flat = new URLSearchParams(location.search).get("kpFlat") === "1";
  const [art, plumage] = await Promise.all([loadArt(), flat ? null : loadPlumage()]);
  const loader = new T.TextureLoader();
  const extra = solo ? null : await Promise.all([
    "tex/smoke_07", "tex/circle_05", "tex/circle_01",
    "vfx/ice/components-xm31/J1.v1.black", "vfx/ice/components-xm31/J2.v2.black",
  ].map(name => loader.loadAsync(LAB_ASSETS + name + ".png")));
  const layer = new T.Group(),
    sky = new T.Group();
  parent.add(layer);
  layer.add(sky);
  const light = new T.PointLight(0x479eff, 0, 21, 1.65);
  parent.add(light);
  const plane = new T.PlaneGeometry();
  const matrix = new T.Matrix4(),
    orientation = new T.Quaternion(),
    spin = new T.Quaternion();
  const axis = new T.Vector3(0, 0, 1),
    at = new T.Vector3(),
    scale = new T.Vector3(),
    tint = new T.Color();
  const floor = new T.Quaternion().setFromEuler(new T.Euler(-PI / 2, 0, 0));
  const identity = new T.Quaternion();
  const batches: T.InstancedMesh[] = [];
  // As in xa151c, the instance colour carries gain. No extra mesh per mote.
  function sprites(map: T.Texture, max: number, ground: boolean, order: number, geo = plane) {
    const mat = new T.MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      fog: false,
    });
    // The depth-writing spine masks the far wing. Keep foreground flashes
    // and detached spray over the dissolving body at contact.
    if (!flat && !ground && order >= 9) mat.depthTest = false;
    if (geo !== plane) {
      mat.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <map_fragment>",
          `
          #include <map_fragment>
          diffuseColor.a*=1.-smoothstep(${geo.userData.cut - 0.042},${geo.userData.cut},vMapUv.x);
        `,
        );
      };
    }
    const mesh = new T.InstancedMesh(geo, mat, max);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    (ground ? layer : sky).add(mesh);
    batches.push(mesh);
    return (x: number, y: number, w: number, h: number, angle: number, colour: T.Color, power: number) => {
      if (power < 0.001 || mesh.count >= max) return;
      orientation.copy(ground ? floor : identity).multiply(spin.setFromAxisAngle(axis, angle));
      if (ground) at.set(x, 0.115, y);
      else at.set(x, y, 0);
      matrix.compose(at, orientation, scale.set(w, h, 1));
      mesh.setMatrixAt(mesh.count, matrix);
      mesh.setColorAt(mesh.count++, tint.copy(colour).multiplyScalar(power));
    };
  }
  const stars = sprites(art.star, 780, false, 12),
    rays = sprites(art.streak, 165, false, 9);
  const glow = sprites(art.light, 15, false, 4),
    reflect = sprites(art.light, 6, true, 1);
  const spray = sprites(art.dust, 48, false, 9);
  const rings = sprites(art.ring, 12, true, 3);
  const dust = sprites(art.dust, 12, false, 9),
    feathers = Array.from({length: solo ? 1 : 3}, (_, i) => sprites(art.sheet, 80, false, 11, feather(i)));
  const mist = extra && sprites(extra[0]!, 128, false, 4);
  const bead = extra && sprites(extra[1]!, 800, false, 10);
  const ripples = extra && sprites(extra[2]!, 100, true, 3);
  const jet = extra && sprites(extra[4]!, 54, false, 10);

  const whirl = film(layer, art.swirl, 2),
    foam = film(layer, art.burst, 3);
  // Drop a G8 silk strip along each wing tip's past trajectory. Keep the
  // leading end close even on the outside turn, where speed nearly doubles.
  const pathPoint = new T.Vector2(),
    tangent = new T.Vector2(),
    next = new T.Vector2();
  const flock = flights.map((flight) => {
    const animal = new T.Group();
    sky.add(animal);
    const whale = plumage
      ? createSpine(animal, reduced, art.dust, plumage, flight)
      : createKunpeng(animal, art.sheet, reduced, flight);
    // One draw for the pair. Skip the joining row between the two 25 x 5 grids.
    const geo = new T.PlaneGeometry(1, 1, 24, 9);
    const index = geo.getIndex()!;
    const rowSize = 24 * 6;
    geo.setIndex([...index.array.slice(0, 4 * rowSize), ...index.array.slice(5 * rowSize)]);
    const mesh = new T.Mesh(
      geo,
      new T.MeshBasicMaterial({
        map: art.silk,
        color: new T.Color(0.29 * flight.tint.r, 0.6 * flight.tint.g, 0.9 * flight.tint.b),
        vertexColors: true,
        transparent: true,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
        depthWrite: false,
      }),
    );
    mesh.material.forceSinglePass = true;
    const uv = mesh.geometry.getAttribute("uv");
    const energy = new T.BufferAttribute(new Float32Array(uv.count * 3), 3);
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i);
      uv.setXY(i, 0.33 + 0.67 * u, 1 - (Math.floor(i / 25) % 5) / 4);
      const intensity = 1 - ease(u, 0.05, 0.94);
      energy.setXYZ(i, intensity, intensity, intensity);
    }
    mesh.geometry.setAttribute("color", energy);
    mesh.renderOrder = 4;
    mesh.frustumCulled = false;
    (mesh.geometry.getAttribute("position") as T.BufferAttribute).setUsage(T.DynamicDrawUsage);
    sky.add(mesh);
    const glint = new T.Color(0.74, 0.95, 1).multiply(flight.tint);
    const halo = new T.Color(0.06, 0.33, 1).multiply(flight.tint);
    const origin = new T.Vector3();
    const waterline = extra && puddle(layer, extra[0]!, extra[3]!, extra[4]!, flight);
    return { whale, animal, flight, trail: mesh, glint, halo, origin, waterline };
  });
  type Bird = (typeof flock)[number];
  function wind({ whale, trail, flight }: Bird, t: number, gain: number) {
    trail.visible = silkOn && gain > 0.001;
    if (!trail.visible) return;
    const positions = trail.geometry.getAttribute("position");
    trail.material.opacity = gain;
    for (let j = 0; j < 2; j++) {
      for (let i = 0; i <= 24; i++) {
        const age = t - i * 0.0105;
        whale.sample(j, age, pathPoint);
        whale.sample(j, age + 0.028, next);
        whale
          .sample(j, age - 0.028, tangent)
          .sub(next)
          .normalize()
          .multiplyScalar((0.24 + 0.18 * i) * flight.size);
        // Subdivide across the brush as well as along it. A single row
        // visibly kinks the fine fibres where the turn is tight.
        for (let row = 0; row <= 4; row++) {
          const across = 1 - row * 0.5;
          positions.setXYZ(i + 25 * (row + 5 * j), pathPoint.x - tangent.y * across, pathPoint.y + tangent.x * across, 0);
        }
      }
    }
    positions.needsUpdate = true;
  }
  const white = new T.Color(0.74, 0.95, 1),
    blue = new T.Color(0.06, 0.33, 1),
    ice = new T.Color(0.23, 0.82, 1);
  const n = reduced ? 0.6 : 1;
  const source = new T.Vector3(),
    target = new T.Vector3(),
    centre = new T.Vector3(CENTRE.x, 0, -3.4);
  const toScreen = (point: T.Vector3) =>
    point
      .sub(centre)
      .applyQuaternion(orientation.copy(camera.quaternion).invert())
      .multiplyScalar(51 / Math.max(0.001, 51 - point.z));
  function splash(x: number, y: number, age: number, radius: number, gain: number) {
    if (age < 0 || age > 1.65) return;
    for (let i = 0; i < 36; i++) {
      const u = (age - 0.04 - 0.06 * random(i)) / (0.48 + random(i + 35) * 0.53);
      if (u <= 0 || u >= 1) continue;
      const a = 2.4 * i,
        r = radius * (0.56 + 0.52 * random(i + 6)) * (1 - (1 - u) ** 3);
      const height = 3.5 * sin(PI * u) * random(i);
      const dir = a + 0.3 * sin(a);
      const size = 4 + random(i) * 5;
      spray(x + r * cos(a), y + 0.77 * r * sin(a) + height, size, size * 0.36, dir - 0.4, ice, gain * 1.15 * (1 - u));
    }
    const flash = n * gain * (1 - ease(age, 0.033, 0.26));
    stars(x, y, 20 * n, 16 * n, 0, white, 5 * flash);
    rays(x, y, 4, 31 * n, PI / 2, ice, 4 * flash);
    for (let i = 0; i < 235 * n; i++) {
      const a = i * 2.39996,
        speed = random(i + 4),
        lift = random(i + 75);
      const u = (age - 0.04 * random(i)) / (0.52 + lift);
      if (u <= 0 || u >= 1) continue;
      const r = radius * (0.46 + 0.88 * speed) * (1 - (1 - u) ** 3);
      const dx = r * cos(a),
        dy = r * 0.73 * sin(a) + 4.2 * lift * sin(PI * u);
      const size = 0.28 + 1.24 * random(i + 31) ** 4;
      const brightness = gain * (1 - u) ** 1.5;
      stars(x + dx, y + dy, size, size, u, white, brightness * 3);
      if (i < 122 && u < 0.55)
        rays(
          x + dx,
          y + dy,
          size * 0.78,
          2 + 9 * speed,
          Math.atan2(-dx, dy),
          ice,
          brightness * 1.85 * (1 - ease(u, 0.13, 0.55)),
        );
    }
  }
  function impact(bird: Bird, age: number, flashAge: number) {
    if (!jet || !bead || !ripples || !mist || age < 0 || age > 2.4) return;
    const { lane, size, landing } = bird.flight;
    const { x, y } = bird.origin;
    const gx = CENTRE.x + landing.x, gz = CENTRE.z + landing.y;
    const salt = 400 * (lane + 1);
    const gain = lane ? 0.61 : 1;
    const flash = gain * n * (1 - ease(flashAge, 0.033, 0.19));
    stars(x, y, 22 * size * n, 19 * size * n, 0, white, 5.8 * flash);
    rays(x, y, 5 * size, 34 * size * n, PI / 2, ice, 5.5 * flash);
    if (lane) {
      const d = 10 * (1 - (1 - clamp((age - 0.033) / 0.28, 0, 1)) ** 3);
      rings(gx, gz, d, d * 1.19, lane - age, bird.glint, 0.78 * (1 - ease(age, 0.16, 0.86)));
    }
    // The first jet rises vertically. Shorter fans break out on either side.
    for (let i = 0; i < (lane ? 8 : 21); i++) {
      const j = i + salt;
      const u = (age - 0.033 - 0.12 * random(j)) / (0.46 + random(j + 18) * 0.46);
      if (u <= 0 || u >= 1) continue;
      const a = i ? (i % 2 ? -1 : 1) * (0.13 + random(j + 41) * 1.64) : (random(j + 23) - 0.5) * 0.41;
      const h = size * (i ? 5.1 + 6.2 * random(j + 70) : 11.4);
      const extent = h * (1 - (1 - clamp(u * 2.4, 0, 1)) ** 3);
      const dx = sin(a) * extent * (0.53 + 0.48 * u);
      const dy = cos(a) * extent * (0.54 + 0.36 * u - 0.96 * u * u);
      const power = gain * (1 - ease(u, 0.23, 0.93));
      const curl = a + 0.48 * sin(j + 1.6 * u) * u;
      jet(x + dx, y + dy, extent * (1.39 - 0.92 * u), size * (i ? 2.25 + random(j + 22) : 4.5) * (1 + u), PI / 2 - curl, ice, power * 0.89);
      spray(x + dx, y + dy, extent * 0.89, extent * 0.48, -curl, white, power * 1.35);
      mist(x + dx, y + dy, extent * 0.72, extent * 0.57, a, ice, power * 0.48);
    }
    // Ballistic spray. Compute landing times from the same gravity as
    // the visible drops so a ripple starts exactly when its bead returns.
    for (let i = 0; i < (lane ? 86 : 362) * n; i++) {
      const j = i + salt;
      const a = 2.39996 * i + random(j) * 0.63;
      const dt = age - 0.042 - random(j + 30) * 0.12;
      if (dt < 0) continue;
      const vy = (7 + random(j + 42) * 17) * Math.sqrt(size);
      const life = vy / 16;
      const radius = size * (3.8 + 9.1 * random(j + 81));
      const dx = radius * cos(a), dz = radius * sin(a);
      const w = (0.16 + 0.62 * random(j + 79) ** 4) * size;
      if (dt > life) {
        const u = (dt - life) / 0.52;
        if (i % 4 === 0 && u < 1)
          ripples(gx + dx, gz + dz, 2.8 * u, 2.8 * u, a, ice, 0.57 * gain * (1 - u));
        continue;
      }
      const h = dt * (vy - 16 * dt);
      const pos = toScreen(source.set(gx + dx * dt / life, h, gz + dz * dt / life));
      const dir = Math.atan2(-dx / life, (vy - 32 * dt) * 0.574 - dz / life * 0.819);
      bead(pos.x, pos.y, w, w * (1.2 + Math.abs(vy - 32 * dt) * 0.148), dir, ice, 3.2 * gain);
      if (i % 4 === 0) stars(pos.x, pos.y, w * 3, w * 3, a, white, gain * 1.82);
      if (i % 3 === 0 && dt < 0.4) rays(pos.x, pos.y, w, 5 * size, dir, ice, 2 * gain * (1 - ease(dt, 0.05, 0.4)));
    }
  }
  function fly(bird: Bird, t: number) {
    const { whale, animal, glint, halo, flight: { size } } = bird;
    whale.update(t);
    const { shoulder: p, tip, tips, fluke } = whale;
    const flying = ease(t - RELEASE, 0.06, 0.57) * (1 - ease(t - HIT, -0.12, 0.22)) * size;
    const beat = solo || !animal.visible ? 1 : 0.73 + 0.27 * bird.flight.motion(t)[7]!;
    wind(bird, t, flying * ease(t, 1.3, 1.65) * beat);
    if (animal.visible) {
      const angle = Math.atan2(tip.y - p.y, tip.x - p.x);
      glow(p.x, p.y, 27 * size, 16 * size, angle, halo, 0.27 * flying);
      reflect(CENTRE.x + p.x, centre.z - p.y / 0.82, 20 * size, 12 * size, angle, halo, 0.65 * flying);
      stars(tip.x, tip.y, 2.2 * size, 2.2 * size, t, ice, 2.1 * flying);
      stars(
        p.x - size * 0.54 * cos(angle) + size * 0.45 * sin(angle),
        p.y - size * 0.54 * sin(angle) - size * 0.45 * cos(angle),
        4.2 * size,
        4.2 * size,
        0.1 * t,
        ice,
        2.6 * flying,
      );
      dust(fluke.x, fluke.y, 11 * size, 5.5 * size, angle - 0.35, glint, 0.63 * flying);
      for (const wing of tips) {
        glow(wing.x, wing.y, 9 * size, 8 * size, 0, halo, 0.4 * flying);
        stars(wing.x, wing.y, 1.95 * size, 1.95 * size, t, glint, 1.7 * flying);
      }
      const salt = (1 + bird.flight.lane) * 387;
      if (mist && bead) {
        // A wake left in world space, shedding spray off both wrists,
        // the fluke and the belly. The stroke drives the gust, not its clock.
        for (let i = 0; i < 104 * size * size * n; i++) {
          const j = i + salt;
          const u = (t * (0.96 + random(j) * 0.8) + random(j + 109)) % 1;
          const slot = i % 4;
          whale.sample(slot, t - u * (slot === 2 ? 0.69 : 0.48), pathPoint);
          const alpha = flying * sin(PI * u);
          const dx = pathPoint.x + size * (random(j + 225) - 0.5) * (1.5 + u);
          const dy = pathPoint.y - size * (0.5 + 4.3 * u * u);
          if (i < 27 && slot !== 3) {
            const w = (1.8 + 3.1 * u) * size;
            mist(dx, dy + u, w * 1.53, 0.48 * w, angle + u, halo, 0.21 * alpha * beat);
          } else {
            const w = (0.12 + 0.34 * random(j + 141) ** 3) * size;
            bead(dx, dy, w, w * (1 + u * 1.5), 0, ice, alpha * 2.25);
          }
        }
      }
      for (let i = 0; i < 225 * size * size * n; i++) {
        const tail = i % 3 === 0;
        const u = (t * 0.85 + random(solo ? i : i + salt)) % 1;
        const a = random(i + 10) * 6.28,
          r = random(i + 63) * 2.4 * size;
        whale.sample(tail ? 2 : i % 2, t - u * (tail ? 0.55 : 0.36), pathPoint);
        const px = pathPoint.x + cos(a) * r - cos(angle) * 2 * u;
        const py = pathPoint.y + sin(a) * r - sin(angle) * 2 * u;
        const s = 0.19 + 1.08 * random(i + 90) ** 5;
        stars(px, py, s, s, a, glint, flying * (1.72 + sin(14 * t + i)) * sin(PI * u));
      }
    }
  }
  const surge = (a: number) => (a < 0 ? 0 : Math.exp(-6.5 * a));
  function update(t: number, enabled: boolean, real: number) {
    layer.visible = enabled;
    light.intensity = 0;
    if (!enabled) return;
    for (const b of batches) b.count = 0;
    // Keep the view-facing strips above the stage on the play camera's rays.
    sky.quaternion.copy(camera.quaternion);
    sky.position.copy(centre).lerp(camera.position, 11 / 51);
    sky.scale.setScalar(40 / 51);
    toScreen(source.set(HERO.x, 0.2, HERO.z));
    toScreen(target.set(CENTRE.x, 0.2, CENTRE.z));
    const launch = t - RELEASE,
      age = t - HIT;
    const charge = ease(t, 0, 0.7) * (1 - ease(launch, 0.3, 1.22));
    const radius = 4.32 * ease(t, 0, 0.91) + 2.1 * ease(launch, 0, 0.35);
    const flood = ease(age, 0.025, 0.38) * (1 - ease(age, 1.16, 2.25));
    const pool = 1 - ease(age, 0.38, 2.15);

    const flashAge = solo ? age : real - HIT;
    const power = 0.58 * surge(launch) + surge(flashAge);
    // First spiral under the caster. After contact, the same water drains at the target.
    const after = age >= 0;
    const x = after ? CENTRE.x : HERO.x,
      z = after ? CENTRE.z : HERO.z;
    const d = after ? 23 * (1 - 0.9 * ease(age, 0.76, 2.28)) : radius * 2.54;
    whirl(x, z, d, -t * 1.86, after ? 4 + age * 11 : t * 10, after ? flood * (solo ? 0.69 : 0.29) : charge * 1.21);
    reflect(x, z, d * 1.22, d * 1.22, 0, blue, 0.88 * (after ? pool : charge));
    if (!after) rings(x, z, radius * 2.32, radius * 2.68, t * 1.85, white, 0.85 * charge);
    foam(x, z, after ? 25 : 17, -0.2 * t, (after ? age : launch) * 25, (after && !solo ? 0.94 : 1.28) * surge((after ? age : launch) * 0.41));
    for (let i = 0; charge > 0 && i < 135 * n; i++) {
      const u = (t * 0.9 + random(i)) % 1,
        a = 2.4 * i + 5 * u;
      const r = 1.3 + 7.6 * (1 - u),
        s = 0.19 + 0.55 * random(i + 2);
      stars(source.x + r * cos(a), source.y + r * 0.7 * sin(a) + 1.7 * (1 - u), s, s, a, ice, 2.1 * charge * sin(PI * u));
    }
    splash(source.x, source.y, launch, 6, 0.66);
    for (const bird of flock) fly(bird, bird.flight.localTime(t));
    const p = flock[0]!.whale.shoulder;
    const flying = ease(launch, 0.06, 0.57) * (1 - ease(age, -0.12, 0.22));
    light.position.set(CENTRE.x + p.x * flying, 2.5, T.MathUtils.lerp(z, centre.z - p.y / 0.82, flying));
    light.intensity = 49 * charge + 61 * flying + 44 * flood + 540 * power * n;
    if (!solo && after) light.position.set(x, 2.5, z);
    if (!solo) {
      for (const bird of flock) {
        const { landing, hit, lane } = bird.flight;
        toScreen(bird.origin.set(CENTRE.x + landing.x, 0.08, CENTRE.z + landing.y));
        bird.waterline!(t - hit, random(1250 + lane), random(1254 + lane));
        impact(bird, t - hit, lane ? t - hit : flashAge);
      }
    }
    if (after) {
      if (!solo && ripples) {
        for (let i = 0; i < 19; i++) {
          const u = (age - 0.75 - 1.47 * random(1420 + i)) / 0.83;
          if (u <= 0 || u >= 1) continue;
          const a = 2.4 * i, r = 5.9 * random(1500 + i);
          const w = 0.35 + 3.6 * u;
          ripples(x + cos(a) * r, z + sin(a) * r, w, w * 0.63, 0, ice, 0.49 * sin(PI * u));
        }
      }
      if (solo) splash(target.x, target.y, age, 9.6, 1.35);
      for (let i = 0; i < 2; i++) {
        const a = age - 0.033 - 0.15 * i;
        if (a < 0) continue;
        const diameter = 2 * RADIUS * (1 - (1 - Math.min(1, a / 0.35)) ** 3);
        // The painted ellipse peaks at about 496 × 167 pixels.
        rings(x, z, (diameter * 564) / 496, (diameter * 230) / 167, i * 2 - a, white, 0.9 * (1 - ease(a, 0.65, 1.35)));
      }
      for (let i = 0; i < 70 * n; i++) {
        const bird = flock[i % flock.length]!;
        const u = ((t - bird.flight.hit) - 0.08 - random(i) * 0.41) / (1.5 + 0.42 * random(i + 91));
        if (u < 0 || u > 1) continue;
        const spread = bird.flight.size;
        const offset = spread === 1 ? 0 : 1 - ease(u, 0, 0.85);
        const px = bird.origin.x * offset + (2 * random(i + 1) - 1) * 16 * spread + 1.7 * sin(i + u * 6);
        const py = T.MathUtils.lerp(target.y, bird.origin.y, offset) + (random(i + 9) * 9 - 4) * spread - u * 8 + 1.3 * sin(PI * u);
        const s = 0.5 + random(i + 71) * 1.45,
          life = ease(u, 0, 0.13) * (1 - ease(u, 0.46, 1));
        const plume = feathers[Math.floor(random(i + 97) * feathers.length)]!;
        const flutter = solo ? 7 : 4 + 7 * random(i + 128);
        const spin = solo ? 3 : 8 * random(i + 157) - 4;
        plume(px, py, s, s * (0.08 + 0.18 * Math.abs(cos(i + u * flutter))), i + u * spin, bird.glint, 1.62 * life);
        stars(px, py, s, s, u, ice, life);
      }
      for (let i = 0; i < 7; i++) {
        const a = i * 2.4 + age * 0.32,
          r = 2 + 12 * random(i);
        dust(target.x + r * cos(a), target.y + r * 0.57 * sin(a) - age, 10, 5, a, white, 0.66 * flood);
      }
    }
    for (const b of batches) {
      b.visible = b.count > 0;
      b.instanceMatrix.needsUpdate = true;
      if (b.instanceColor) b.instanceColor.needsUpdate = true;
    }
  }
  function dispose() {
    for (const texture of Object.values(art)) {
      if (texture.image instanceof ImageBitmap) texture.image.close();
      texture.dispose();
    }
    layer.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.geometry.dispose();
        o.material.dispose();
      }
      if (o instanceof T.InstancedMesh) o.dispose();
    });
    if (extra) for (const texture of extra) texture.dispose();
    if (plumage) for (const texture of Object.values(plumage)) texture.dispose();
    light.dispose();
  }
  function reset(n: number) {
    if (solo) return;
    reseed(n);
    for (const bird of flock) {
      bird.flight.reset(n);
      if ("bake" in bird.whale) bird.whale.bake();
    }
  }
  return { update, dispose, reset };
}

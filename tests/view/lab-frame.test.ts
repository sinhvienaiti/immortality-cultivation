/** What lets an unchanged lab module stand in the game: lamps that link nothing, volumes that march from the module's own eye, a page drawn at another size. */
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { ForgeFrame } from "../../src/view/skills/forge/frame";
import { labHost } from "../../src/view/skills/forge/lab/host";
import { PageLamp } from "../../src/view/skills/forge/lab/lamp";

const own = (vertex: string, fragment: string, local = false) => {
  const m = new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment }); if (local) m.userData.localRays = true;
  return new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m);
};
describe("a lab module in the game's frame", () => {
  it("keeps a lamp out of the scene's lights, so that none is linked anew", () => {
    const lamp = new PageLamp(0xff8040, 3, 12); expect((lamp as unknown as THREE.Light).isLight).toBeUndefined(); expect(lamp.distance).toBe(12); expect(lamp.decay).toBe(2);
  });
  it("turns a marched solid that has a model matrix only where its rays start", () => {
    const parent = new THREE.Group(), frame = new ForgeFrame(parent, "trial"), v = "varying vec3 vL; void main() { vL = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", f = "varying vec3 vL; void main() { gl_FragColor = vec4(cameraPosition - vL, 1.); }";
    const plain = own(v, f), marched = own(v, f, true); frame.root.add(plain, marched); frame.adopt(true, undefined, true);
    expect(plain.material.fragmentShader).toBe(f); expect(marched.material.vertexShader).toBe(v); expect(marched.material.fragmentShader).not.toContain("vec4(cameraPosition - vL");
  });
  it("sees the module's metres whatever the size of the page", () => {
    const parent = new THREE.Group(), frame = new ForgeFrame(parent, "trial"), eye = new THREE.PerspectiveCamera(28, 16 / 9, 1, 400); eye.position.set(3, 26, 20); eye.lookAt(3, 0, 0); eye.updateMatrixWorld();
    frame.place(3, 0, 0, -1, 1.3); frame.look(eye); expect(frame.camera.position.y).toBeCloseTo(20, 4); expect(frame.camera.position.x).toBeCloseTo(0, 4); expect(new THREE.Vector3().setFromMatrixColumn(frame.camera.matrixWorld, 1).length()).toBeCloseTo(1, 5);
  });
  it("hands every module the whole of the lab's page", () => {
    const page = new Proxy({}, { get: () => () => {} }) as Parameters<typeof labHost>[0], host = labHost(page) as unknown as Record<string, unknown>;
    for (const call of ["caster", "hand", "blow", "knock", "launch", "jolt", "dim", "glow", "act", "release", "slow", "hush", "sound", "mountPass", "light", "lamp"]) expect(typeof host[call], call).toBe("function");
  });
});

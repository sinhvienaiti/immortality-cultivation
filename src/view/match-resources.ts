import type { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";

type Resource = { dispose(): void };

// Ownership is by identity, never by URL, mesh name or Texture.source.
// A clone with its own sampler is private until its producer says otherwise.
const cached = new WeakSet<Resource>();
let released = new WeakSet<Resource>();
const borrowed = new WeakSet<Resource>();
export function ownedElsewhere<T extends Resource>(resource: T): T {
  borrowed.add(resource);
  return resource;
}

export function isShared(resource: Resource): boolean {
  return borrowed.has(resource);
}

export function disposePrivate(resource: Resource): void {
  if (!borrowed.has(resource)) resource.dispose();
  else if (cached.has(resource)) {
    if (stages) { released.delete(resource); resident.add(resource); }
    else releaseCached(resource);
  }
}

// Module caches can outlive a renderer. Keep the CPU data, but release each
// GPU handle once when the last overlapping stage leaves. Register cache hits
// too, so a new match with the same JS objects has its own teardown.
let resident = new Set<Resource>();
let stages = 0;
// Consume the registration before dispatching dispose. Another tree (or the
// renderer) can return the same loan. A later match may reuse an existing
// uniform directly, without calling the original factory.
function releaseCached(resource: Resource): void {
  resident.delete(resource);
  if (released.has(resource)) return;
  released.add(resource);
  resource.dispose();
}
// Blades also have a renderer-only owner in standalone previews.
export function hasMatch(): boolean { return stages > 0; }
export function forMatch<T extends Resource>(resource: T): T {
  cached.add(resource);
  released.delete(resource);
  if (stages) resident.add(resource);
  return ownedElsewhere(resource);
}

// Reference-counted caches have their own last-user dispose. Index only
// live loans, without extending the lifetime of a failed or cancelled load.
const pools = new Set<() => Iterable<Resource>>();
export function sharedPool(entries: () => Iterable<Resource>): void { pools.add(entries); }
export function* sharedResources() {
  yield* resident;
  for (const entries of pools) yield* entries();
}

// r170 shares one triangle. Keep only that geometry, never a pass's
// material, uniforms or render targets while the other match continues.
export function quadGeometry(quad: FullScreenQuad): Resource {
  return (quad as unknown as { _mesh: { geometry: Resource } })._mesh.geometry;
}
let triangle: Resource | undefined;
export function releaseQuad(quad: FullScreenQuad): void {
  if (stages) triangle ??= quadGeometry(quad);
  else quadGeometry(quad).dispose();
}

export function joinMatchResources(): () => void {
  // A cached uniform can be returned only after its stage (actors leave
  // after FX). Deduplicate returns within a cohort of overlapping matches.
  if (!stages) released = new WeakSet();
  stages++;
  let closed = false;
  return () => {
    if (closed) return;
    closed = true;
    if (--stages) return;
    // Dispose listeners may synchronously open another match.
    const closing = resident, quad = triangle;
    resident = new Set();
    triangle = undefined;
    for (const resource of closing) {
      // A new stage may already read another uniform without re-registering it.
      if (stages) resident.add(resource);
      else releaseCached(resource);
    }
    if (!stages) quad?.dispose();
    else triangle ??= quad;
  };
}

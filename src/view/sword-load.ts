/**
 * End only this stage's wait. A cached promise can serve another stage long
 * after dispose. Its reactions must not keep our awaiting frame alive.
 * Only the hand parses a private model that needs returning on late delivery.
 */
export function waitForSword<T>(source: Promise<T>, owner?: AbortSignal, discard?: (value: T) => void): Promise<T | undefined> {
  if (!owner) return source;
  let signal: AbortSignal | undefined = owner;
  return new Promise((resolve, reject) => {
    // Even an aborted signal can own the disposing stack through its reason.
    const close = () => { signal = undefined; resolve(undefined); };
    if (!signal || signal.aborted) close();
    else signal.addEventListener("abort", close, { once: true });
    source.then(value => {
      signal?.removeEventListener("abort", close);
      if (!signal) discard?.(value);
      else resolve(value);
    }, error => {
      signal?.removeEventListener("abort", close);
      reject(error);
    });
  });
}

/** Shared view-only trajectory: lift the real mechanism towards the rig's mouth socket, then ingest it.
 * The sim still owns the 0.8 s travel window and removal at contact.
 */
export const taotieMealProgress = (t: number): number => Math.max(0, Math.min(1, t)) ** 2;
export const taotieMealLift = (t: number, reduced = false): number => Math.sin(Math.max(0, Math.min(1, t)) * Math.PI) * (reduced ? 3 : 12);

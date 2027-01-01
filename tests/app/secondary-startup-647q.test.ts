import { waitForReady } from "../limits";
import { afterEach, expect, it, vi } from "vitest";
import * as sessions from "../../src/tinh-tu/sim/session";
import { startTinhTu } from "../../src/tinh-tu/ui/page";
import { TestDocument, TestNode } from "../ui/word-fx-dom";

// Minimal DOM port: precreate the trial's HTML containers; no rendering claims.
class PageNode extends TestNode {
  innerHTML = "";
  querySelector(selector: string): TestNode | null {
    return selector.startsWith(".") ? this.find(node => node.className.split(" ").includes(selector.slice(1))) ?? null : null;
  }
}

class PageDocument extends TestDocument {
  readonly body = this.createElement("body");
  constructor(search: string) {
    super();
    this.head.append(this.body);
    Object.assign(this.defaultView, { location: { search }, addEventListener() {} });
  }
  override createElement(tag: string): PageNode { return new PageNode(this, tag); }
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("boots the production Tĩnh Tu page to its home without survival arena state", async () => {
  vi.stubEnv("DEV", false);
  const doc = new PageDocument("?wpm=35&debug=1");
  const host = doc.createElement("div");
  host.id = "tt-app";
  for (const name of ["tt-main", "tt-view", "tt-keys", "tt-top-status", "tt-ime"]) {
    const node = doc.createElement("div");
    node.className = name;
    host.append(node);
  }
  doc.body.append(host);
  const start = vi.spyOn(sessions, "createTinhTuSession");
  try {
    startTinhTu(doc as unknown as Document);
    const screen = host.querySelector(".tt-view") as PageNode;
    await waitForReady(() => expect(screen.innerHTML).toContain('data-screen="home"'));
    expect(start).not.toHaveBeenCalled();
    expect(doc.defaultView).not.toHaveProperty("__tt");
    expect(doc.defaultView).not.toHaveProperty("__ic");
  } finally {
    start.mockRestore();
  }
});

it("boots the production bench entry to its case menu independently of the game app", async () => {
  vi.stubEnv("DEV", false);
  const doc = new PageDocument("");
  const host = doc.createElement("div");
  host.id = "ic-bench";
  doc.body.append(host);
  vi.stubGlobal("document", doc);
  vi.stubGlobal("location", { search: "", origin: "http://127.0.0.1:3008" });
  await import("../../src/view/bench/main");
  expect(host.all(node => node.tag === "h1").map(node => node.textContent)).toEqual(["Bench HN0 (canon §20.3)"]);
  const links = host.all(node => node.tag === "a") as unknown as { href: string }[];
  expect(links.length).toBeGreaterThan(0);
  expect(links.every(link => link.href.startsWith("http://127.0.0.1:3008/bench.html?"))).toBe(true);
});

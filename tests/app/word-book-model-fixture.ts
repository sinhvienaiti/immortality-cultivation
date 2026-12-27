const now = Date.UTC(2026, 11, 26);
const cold = { wordId: "cold", text: "cold", vi: "lạnh", due: 0, missed: false };
function memory() {
  const data = new Map<string, string>();
  return { data, readJson: (k: string) => JSON.parse(data.get(k) ?? "null"),
    writeJson(k: string, v: unknown) { data.set(k, JSON.stringify(v)); return true; } };
}

export { now, cold, memory };

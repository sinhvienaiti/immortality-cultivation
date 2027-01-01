import { bakeStones } from "./stone-data";

const { data, transfer } = bakeStones();
self.postMessage(data, { transfer });

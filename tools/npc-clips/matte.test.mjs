import test from "node:test";
import assert from "node:assert/strict";
import { screen, matte, join, difference } from "./matte.mjs";
for(const key of [[0,177,64],[255,0,180]]) {
  test("Nền, sợi mảnh và voan "+key,() => {
    const rgb=Buffer.alloc(12*12*3,Buffer.from(key));
    const hue=screen(rgb,12);
    const start=12*9*3;
    for(let i=0;i<5;i++) for(let j=0;j<3;j++)
      rgb[start+3*i+j]=Math.round(key[j]*(1-i/4)+30*i/4);
    const out=matte(rgb,12,12,hue);
    for(let i=0;i<5;i++) {
      const alpha=out[rgb.length+start+3*i];
      assert.ok(Math.abs(alpha-i*255/4)<16);
      for(let j=0;j<3;j++) assert.ok(Math.abs(out[start+3*i+j]-30*i/4)<13);
    }
    const still=Buffer.alloc(out.length);
    assert.deepEqual(difference(join(out,still,1),still),[0,0]);
    assert.deepEqual(join(out,still,0),out);
  });
}

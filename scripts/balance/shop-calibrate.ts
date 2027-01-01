import { measure, variants, waitForPerf, workers, type Trial } from "./shop-pairs";

await workers("calibrate",async (seed,wpm)=>{
  const arms:Trial[]=[measure(seed,wpm)];
  for(const v of variants){
    await waitForPerf();
    arms.push(measure(seed,wpm,v));
  }
  return {arms};
});

import {recorder} from './lib/ui-movie.mjs';
import {poll} from './lib/capture-core.mjs';

// One real-time take per scene. No virtual clock or animation override.
export async function movie({boot,deal,open,press,notify,listen,type,pick,ev,send,out,tabTo}){
  const video=await recorder({send,out,outputFile:out+'/review-hud-xu18.mp4'});
  const clip=video.clip;
  const step=async text=>poll(()=>ev('document.querySelector(".ic-lpanel__step").textContent.includes('+JSON.stringify(text)+')'),{timeoutMs:4000,label:text});
  try{
    await boot(1920,1080,100,false);
    await clip('Prep',.7);
    await open(listen,type,pick);
    await clip('Listen',1.3);
    for(const ch of 'mountain'){
      await press(ch);
      if(ch!=='n'||await ev('!document.querySelector(".ic-lpanel__result").textContent'))await clip('Type '+ch,.2);
    }
    // The final letter submits automatically, so Enter must not submit again.
    await press('Enter');await clip('Correct',.85);
    await step('Read the meaning');await clip('Read',1.2);
    for(const ch of 'rivet'){
      await press(ch);
      if(ch!=='t')await clip('Type '+ch,.24);
    }
    await press('Enter');await clip('Correction',1.9);
    await step('Choose the meaning');await clip('Choose',.85);
    await press('Tab');await clip('First row',.85);
    await press('ArrowDown');await clip('Second row',1.1);
    await press('Enter');await clip('Answer',.58);
    await press('Escape');await clip('Closed',.7);
    await notify();await clip('Notices',1.8);
    await boot(1920,1080,100,true);
    await deal();
    await clip('Owned cards',.9);
    await tabTo('[data-owned-card]:first-child');
    for(let i=0;i<4;i++){
      await clip('Card '+(i+1),1.65);
      await press('Tab');
    }
    await clip('Blur',.7);
  }finally{await video.close()}
}

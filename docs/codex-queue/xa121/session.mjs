import { createInterface } from 'node:readline';
export default async function(page) {
  console.log('XA121_READY');
  for await (const line of createInterface({input:process.stdin})) {
    if (line === 'exit') break;
    try { console.log('RESULT', JSON.stringify(await new (Object.getPrototypeOf(async()=>{}).constructor)('page', line)(page))); }
    catch(e) { console.log('ERROR', String(e)); }
  }
}

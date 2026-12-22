// Reuse Puppeteer's keyboard on capture-core's CDP session. This checkout
// has no dependency on Puppeteer. Read the cached browser bundle in memory.
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {homedir} from 'node:os';
import {runInNewContext} from 'node:vm';
const require=createRequire(import.meta.url);
async function keyboardClass(){
  try {return require('puppeteer-core').CdpKeyboard} catch {}
  const cache=require(require.resolve('cacache',{paths:['/opt/homebrew/lib/node_modules/npm/node_modules']}));
  const entry=await cache.get(homedir()+'/.npm/_cacache','make-fetch-happen:request-cache:https://registry.npmjs.org/puppeteer-core/-/puppeteer-core-24.43.1.tgz');
  const source=execFileSync('tar',['-xzOf','-','package/lib/es5-iife/puppeteer-core-browser.js'],{input:entry.data,encoding:'utf8',maxBuffer:5000000});
  return runInNewContext(source+'\nPuppeteer.CdpKeyboard',{TextEncoder,TextDecoder,URL,Symbol,setTimeout,clearTimeout,console});
}
export const Keyboard=await keyboardClass();

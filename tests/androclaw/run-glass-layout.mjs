// Actual emulator WebView layout checks. Runtime remains the isolated mock fixture.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { adb, waitDebugApp } from './android-webview.mjs';
assert.equal(adb('shell','getprop','ro.kernel.qemu'),'1');
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const results=[];
let page;
const previousRotation=adb('shell','settings','get','system','user_rotation');
const previousAutoRotation=adb('shell','settings','get','system','accelerometer_rotation');
try {
 adb('shell','settings','put','system','accelerometer_rotation','0');
 adb('shell','settings','put','system','user_rotation','0');
 page=await waitDebugApp();
 const ratio=await page.evaluate('devicePixelRatio');
 assert.ok(Number.isFinite(ratio)&&ratio>0);
 page.close();page=null;
 for (const [name,width,height] of [['small',320,640],['large',768,1024],['landscape',900,500]]) {
  const size=`${Math.round(Math.min(width,height)*ratio)}x${Math.round(Math.max(width,height)*ratio)}`;
  adb('shell','wm','size',size);
  adb('shell','settings','put','system','user_rotation',name==='landscape'?'1':'0');
  await delay(1500);page=await waitDebugApp();
  // Android's landscape system bars can reduce the app viewport. Calibrate the
  // actual display size; keep the strict requested WebView width assertion.
  let displayWidth=width;
  for(let attempt=0;attempt<3;attempt++) {
   const actualWidth=await page.evaluate('innerWidth');
   if(actualWidth===width)break;
   assert.equal(name,'landscape','Portrait viewport must match the density-derived size');
   assert.ok(Math.abs(actualWidth-width)<=128,'Unexpected viewport/inset mismatch');
   displayWidth+=width-actualWidth;
   page.close();page=null;
   adb('shell','wm','size',`${Math.round(height*ratio)}x${Math.round(displayWidth*ratio)}`);
   await delay(1500);page=await waitDebugApp();
  }
  assert.equal(await page.evaluate('innerWidth'),width);
  for(const tab of ['Assistant','Activity','Mind','Workspace','Settings']) {
   if(tab==='Settings') await page.evaluate(`document.querySelector('[aria-label="Settings"]').click()`,true);
   else await page.evaluate(`[...document.querySelectorAll('[aria-label="Main navigation"] button')].find(b=>b.textContent==='${tab}').click()`,true);
   await delay(800);
   const metrics=await page.evaluate(`(()=>{const e=document.querySelector('.tab-surface:not([hidden])');const nav=document.querySelector('.bottom-nav').getBoundingClientRect();return {width:innerWidth,height:innerHeight,documentOverflow:document.documentElement.scrollWidth>innerWidth+1,pageOverflow:e.scrollWidth>e.clientWidth+1,navBottom:nav.bottom,navWidth:nav.width,navHeight:nav.height,minTarget:Math.min(...[...document.querySelectorAll('.bottom-nav button')].map(b=>b.getBoundingClientRect().height))}})()`);
   assert.equal(metrics.documentOverflow,false,`${name} ${tab} document`);assert.equal(metrics.pageOverflow,false,`${name} ${tab} page`);assert.ok(metrics.navBottom<=metrics.height+1);assert.ok(metrics.minTarget>=44);
   if(name==='landscape')assert.ok(metrics.navHeight>metrics.navWidth,'Landscape uses the native WebView rail');
   results.push({name,tab,...metrics});
   if(name!=='landscape'||tab==='Assistant')writeFileSync(`artifacts/qa/glass-${name}-${tab.toLowerCase()}.png`,execFileSync('adb',['exec-out','screencap','-p'],{maxBuffer:16*1024*1024}));
  }
  page.close();page=null;
 }
 writeFileSync('artifacts/qa/glass-layout-qa.json',JSON.stringify({ok:true,results},null,2));console.log(JSON.stringify({ok:true,results}));
} finally {
 page?.close();adb('shell','wm','size','reset');
 for(const [key,value] of [['user_rotation',previousRotation],['accelerometer_rotation',previousAutoRotation]])
  adb('shell','settings',value==='null'?'delete':'put','system',key,...(value==='null'?[]:[value]));
}

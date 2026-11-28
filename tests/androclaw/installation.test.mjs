import assert from 'node:assert/strict';
import { test } from 'node:test';
import { installationView } from '../../android/www/src/lib/installation.ts';
test('installation completion marker is not accepted while its installer is still running',()=>{
 const snapshot={setup:{bootstrapInstalled:true,platformInstalled:true},bootstrap:{},run:{kind:'SETUP',phase:'running',stage:7}};
 assert.equal(installationView(snapshot).ready,false);assert.equal(installationView({...snapshot,run:{kind:'SETUP',phase:'done'}}).ready,true);
});
test('bootstrap progress stays measured and an interrupted engine gives a resumable error',()=>{
 const active=installationView({setup:{},bootstrap:{running:true,progress:.37},run:{}});assert.equal(active.bootstrapProgress,.37);
 const failed=installationView({setup:{bootstrapInstalled:true},bootstrap:{},run:{kind:'SETUP',phase:'failed',reason:'NETWORK',stage:4}});assert.match(failed.error,/download/);assert.equal(failed.stage,4);assert.equal(failed.bootstrapProgress,undefined);
});
test('a historical bootstrap error does not block a later completed installation',()=>{
 const result=installationView({setup:{bootstrapInstalled:true,platformInstalled:true},bootstrap:{error:'previous attempt'},run:{kind:'SETUP',phase:'done'}});assert.equal(result.ready,true);assert.equal(result.error,'');
});

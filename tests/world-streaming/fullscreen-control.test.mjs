import {test} from 'node:test';
import assert from 'node:assert/strict';
import {toggleFullscreen} from '../../public/game-fullscreen.js';
test('enters and exits native fullscreen using document methods', async()=>{
 const doc={documentElement:{requestFullscreen(){assert.equal(this,doc.documentElement);doc.fullscreenElement=this;}},exitFullscreen(){assert.equal(this,doc);doc.fullscreenElement=null;}};
 assert.equal(await toggleFullscreen(doc),'entered');
 assert.equal(await toggleFullscreen(doc),'exited');
});
test('supports Safari prefixed methods returning no promise',async()=>{
 const doc={documentElement:{webkitRequestFullscreen(){doc.webkitFullscreenElement=this;}},webkitExitFullscreen(){doc.webkitFullscreenElement=null;}};
 assert.equal(await toggleFullscreen(doc),'entered');assert.equal(await toggleFullscreen(doc),'exited');
});
test('unsupported APIs and rejected requests produce actionable outcomes',async()=>{
 assert.equal(await toggleFullscreen({documentElement:{}}),'unsupported');
 assert.equal(await toggleFullscreen({documentElement:{requestFullscreen(){throw Error('Denied')}}}),'failed');
});

test('already installed iPhone web app does not show unsupported instructions',async()=>{
 assert.equal(await toggleFullscreen({documentElement:{},defaultView:{navigator:{standalone:true}}}),'standalone');
});

import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';import ts from 'typescript';
const source=fs.readFileSync(new URL('../../App.tsx',import.meta.url),'utf8');
const a=source.indexOf('    const handleNameChange = async () => {');const b=source.indexOf('    const handleBuyRuby',a);
const code=ts.transpileModule(source.slice(a,b)+'\nglobalThis.rename = handleNameChange;',{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
function harness({failure=false,pending=false}={}){
 const writes=[],fees=[],names=[],alerts=[];let finish;
 const context={useRef:value=>({current:value}),useCallback:fn=>fn,playerGold:1000,tempPlayerName:'Renamed',playerName:'Original',user:{uid:'stable-id'},userRef:{current:{uid:'stable-id'}},profileNameDraftStore:{getSnapshot:()=>context.tempPlayerName},nameChangeInFlightRef:{current:false},allUsers:{},db:{},OperationType:{UPDATE:'update'},
 updateDoc:async(ref,data)=>{writes.push({ref,data});if(pending)await new Promise(resolve=>finish=resolve);if(failure)throw Error('rejected');},doc:(_,collection,id)=>({collection,id}),updatePlayerResources:amount=>fees.push(amount),setPlayerName:name=>names.push(name),repairMojibakeCp1251Utf8:s=>s,addHistoryLog(){},handleFirestoreError(){},alert:s=>alerts.push(s),console};
 context.profileText = text => text;
 vm.runInNewContext(code,context);return{context,writes,fees,names,alerts,rename:()=>context.rename(),finish:()=>finish()};
}
test('failed rename keeps account, resources and displayed name; never claims success',async()=>{const h=harness({failure:true});await h.rename();assert.deepEqual(h.fees,[]);assert.deepEqual(h.names,[]);assert.ok(!h.alerts.some(s=>s.includes('успешно')));assert.equal(h.writes[0].ref.id,'stable-id');});
test('rename updates existing UID, charges500 once and never changes ownership',async()=>{const h=harness();await h.rename();assert.equal(h.writes.length,1);assert.equal(h.writes[0].ref.collection,'users');assert.equal(h.writes[0].ref.id,'stable-id');assert.deepEqual(h.fees,[-500]);assert.deepEqual(h.names,['Renamed']);});
test('rapid duplicate rename requests are coalesced',async()=>{const h=harness({pending:true});const first=h.rename();await h.rename();assert.equal(h.writes.length,1);h.finish();await first;assert.deepEqual(h.fees,[-500]);});
test('account switch during rename cannot change or charge the new account',async()=>{const h=harness({pending:true});const first=h.rename();h.context.userRef.current={uid:'another-account'};h.finish();await first;assert.deepEqual(h.fees,[]);assert.deepEqual(h.names,[]);assert.equal(h.writes[0].ref.id,'stable-id');});
test('same name is a no-op and duplicate known names are refused',async()=>{const h=harness();h.context.tempPlayerName='Original';await h.rename();h.context.tempPlayerName='Existing';h.context.allUsers={other:{name:'existing'}};await h.rename();assert.equal(h.writes.length,0);assert.deepEqual(h.fees,[]);});
test('empty name and signed-out state cannot rename or charge',async()=>{const h=harness();h.context.tempPlayerName='   ';await h.rename();h.context.tempPlayerName='Renamed';h.context.user=null;await h.rename();assert.equal(h.writes.length,0);assert.deepEqual(h.fees,[]);});

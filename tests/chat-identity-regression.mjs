import assert from 'node:assert/strict';
import { isSameChatMessage } from '../src/game/chat/chatIdentity.js';
const local = {id:'123-ЗоЛоТаЯ',senderId:'queen',sender:'ЗоЛоТаЯ',text:'привет',tab:'general',timestamp:123};
assert.equal(isSameChatMessage(local,{...local,timestamp:90000}),true);
assert.equal(isSameChatMessage(local,{...local,id:'124-ЗоЛоТаЯ',timestamp:124}),false);
assert.equal(isSameChatMessage({...local,id:123},{...local,timestamp:90000}),true);
assert.equal(isSameChatMessage({...local,id:123},{...local,senderId:'other'}),false);
assert.equal(isSameChatMessage({...local,id:123},{...local,id:'123-ЗоЛоТаЯ-loc'}),false);
console.log('Chat identity regression checks passed');

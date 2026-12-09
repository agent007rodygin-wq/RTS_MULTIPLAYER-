import fs from 'node:fs';
import crypto from 'node:crypto';
let code=fs.readFileSync('scratch/perf/chat-recovery/index-DiNI5X_D-chatfix-candidate.js','utf8');
function replaceOnce(a,b){if(code.split(a).length!==2)throw Error('Ambiguous anchor '+a.slice(0,70));code=code.replace(a,b)}
replaceOnce('privateMessageText:_,setPrivateMessageText:R,onSendPrivateMessage:D','privateMessageText:initialPrivateDraft,setPrivateMessageText:parentPrivateDraftSetter,onSendPrivateMessage:D');
replaceOnce('onToggleReaction:F})=>{const[O,J]=p.useState(!1)','onToggleReaction:F})=>{const[_,R]=p.useState(initialPrivateDraft||""),[O,J]=p.useState(!1)');
replaceOnce('ee(!1),ce(null),J(!1),D(he)}','ee(!1),ce(null),J(!1);if(await D(he,_)===true)R("")}');
const start=code.indexOf('qC=async s=>{'),end=code.indexOf(',UC=p.useCallback',start);
if(start<0||end<start)throw Error('Send handler boundary missing');
let handler=code.slice(start,end);
handler=handler.replace('qC=async s=>{','qC=async(s,draftText)=>{').replace('const l=ym.trim()','const l=(draftText??ym).trim()');
handler=handler.replaceAll('return;','return false;');
const old='If(C))}catch(j){Dt(j,jt.CREATE,`private_messages/${T}`)}}';
if(!handler.includes(old))throw Error('Send completion anchor missing');
handler=handler.replace(old,'If(C));return true}catch(j){Dt(j,jt.CREATE,`private_messages/${T}`);return false}}');
code=code.slice(0,start)+handler+code.slice(end);
const name='scratch/perf/chat-recovery/index-DiNI5X_D-typingfix-candidate.js';
fs.writeFileSync(name,code);
console.log(name,crypto.createHash('sha256').update(code).digest('hex'));

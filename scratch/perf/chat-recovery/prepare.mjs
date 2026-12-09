import fs from 'node:fs';
import crypto from 'node:crypto';
const source='/home/uro/Рабочий стол/my projects/chat4/pre-chat-frontend-2026-11-18/assets/index-DiNI5X_D.js';
const original=fs.readFileSync(source,'utf8');
let code=original;
function replaceOnce(oldText,newText){if(code.split(oldText).length!==2)throw Error('Ambiguous patch anchor: '+oldText.slice(0,80));code=code.replace(oldText,newText);}
// Retain the rolled back client, changing only the three investigated paths.
replaceOnce('})=>{if(!n||!r)return null;const[O,J]=p.useState(!1)', '})=>{const[O,J]=p.useState(!1)');
replaceOnce('ct=p.useRef(null),[,Be]=p.useState(0)', 'ct=p.useRef(null),scrollState=p.useRef({key:null,nearBottom:true}),[,Be]=p.useState(0)');
replaceOnce('p.useEffect(()=>{const re=setInterval(()=>Be(he=>he+1),3e3);return()=>clearInterval(re)},[]),p.useEffect(()=>{var re;(re=ct.current)==null||re.scrollIntoView({behavior:"smooth"})},[b.length])', `p.useEffect(()=>{if(!n)return;const re=setInterval(()=>Be(he=>he+1),3e3);return()=>clearInterval(re)},[n]),p.useEffect(()=>{if(!n||!r)return;const end=ct.current,box=end&&end.parentElement;if(!box)return;const last=K[K.length-1],key=r+":"+c+":"+P,tail=last?String(last.id)+":"+String(last.timestamp):"",state=scrollState.current;const switched=state.key!==key,changed=state.tail!==tail;if(switched||(changed&&state.nearBottom)){box.scrollTop=box.scrollHeight;state.nearBottom=true;}state.key=key;state.tail=tail;const track=()=>{state.nearBottom=box.scrollHeight-box.scrollTop-box.clientHeight<72;};box.addEventListener("scroll",track,{passive:true});return()=>box.removeEventListener("scroll",track)},[n,r,c,P,b])`);
replaceOnce('ee(!1),ce(null),J(!1),D(he)};return e.jsxs("div",{className:"absolute inset-0 bg-black/80', 'ee(!1),ce(null),J(!1),D(he)};if(!n||!r)return null;return e.jsxs("div",{className:"absolute inset-0 bg-black/80');
replaceOnce('if(T[M]!==C[M]){E=!1;break}', 'if(T[M]!==C[M]&&JSON.stringify(T[M])!==JSON.stringify(C[M])){E=!1;break}');
fs.writeFileSync('scratch/perf/chat-recovery/index-DiNI5X_D-chatfix-candidate.js',code);
fs.writeFileSync('scratch/perf/chat-recovery/manifest.json',JSON.stringify({source,originalSHA256:crypto.createHash('sha256').update(original).digest('hex'),candidateSHA256:crypto.createHash('sha256').update(code).digest('hex'),deployed:false},null,2));
console.log('Prepared isolated candidate; production and working runtime source unchanged.');

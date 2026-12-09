import { createPortal } from 'react-dom';
import { useEffect, useRef, useState } from 'react';
import { aquariumError, sendCare, type Aquarium, type CareAction } from '../../game/aquarium/aquariumApi';

const commands = new Set<CareAction>(['free-food','buy-food','buy-slot','feed','pet','release','sell-pet','rename','buy-decor']);
const page = '/aquarium-assets/index.html';

export function AquariumModal({buildingId,onClose}:{buildingId:string;onClose:()=>void}) {
    const frame = useRef<HTMLIFrameElement>(null);
    const snapshot = useRef<Aquarium|undefined>(undefined);
    const ready = useRef(false);
    const [entered,setEntered] = useState(false);
    const [message,setMessage] = useState('');
    const retry = useRef<(()=>void)|undefined>(undefined);
    useEffect(()=>{
        let alive=true;
        let inFlight=false;
        function post(data: object) {
            if(alive)frame.current?.contentWindow?.postMessage({channel:'aquarium',...data},location.origin);
        }
        function enter() {
            if (!snapshot.current || !ready.current) return;
            post({init:snapshot.current,layoutId:buildingId});
            setEntered(true);
        }
        async function sync() {
            if(inFlight)return;
            inFlight=true;
            try {
                const next=await sendCare(buildingId,'open');
                if(!alive)return;
                const first=!snapshot.current;
                snapshot.current=next;
                setMessage('');
                if(first)enter();
                else if(ready.current)post({snapshot:next});
            } catch(e) {
                if(alive)setMessage(aquariumError(e));
            } finally {inFlight=false;}
        }
        retry.current=()=>void sync();
        const onMessage=async (event:MessageEvent)=>{
            if(event.origin!==location.origin || event.source!==frame.current?.contentWindow || event.data?.channel!=='aquarium')return;
            if(event.data.close){onClose();return;}
            if(event.data.ready){ready.current=true;enter();return;}
            const command=event.data.command;
            if(!command || !commands.has(command.action) || typeof command.operationId!=='string' ||
                !/^[a-zA-Z0-9_-]{16,80}$/.test(command.operationId))return;
            const {action,operationId}=command;
            if(inFlight){post({operationId,error:'Дождитесь завершения загрузки.'});return;}
            const petId=typeof command.petId==='string'?command.petId.slice(0,100):undefined;
            const value=typeof command.value==='string'?command.value.slice(0,80):undefined;
            inFlight=true;
            try {
                const next=await sendCare(buildingId,action,operationId,petId,value);
                if(alive){post({operationId,snapshot:next});setMessage('');}
            } catch(e) {
                const status=(e as {status?:number})?.status ?? 0;
                post({operationId,error:aquariumError(e),definitive:status>=400&&status<500});
            } finally {inFlight=false;}
        };
        const previousFocus=document.activeElement;
        const key=(event:KeyboardEvent)=>{if(event.key==='Escape')onClose();};
        window.addEventListener('message',onMessage);
        window.addEventListener('keydown',key);
        void sync();
        const timer=window.setInterval(()=>{if(!document.hidden)void sync();},30000);
        return ()=>{
            alive=false;
            retry.current=undefined;
            window.clearInterval(timer);
            window.removeEventListener('message',onMessage);
            window.removeEventListener('keydown',key);
            if(previousFocus instanceof HTMLElement)previousFocus.focus();
        };
    },[buildingId,onClose]);
    return createPortal(<div role="dialog" aria-modal="true" aria-label="Океанариум" style={{position:'fixed',inset:0,zIndex:10000,isolation:'isolate',background:'#07202f'}}>
        <iframe ref={frame} style={{position:'absolute',inset:0,width:'100%',height:'100%',border:0}} title="Океанариум"
            src={page} allow="autoplay" />
        {(!entered || message) && <div className="absolute inset-0 grid place-content-center gap-3 bg-[#07202f] p-4 text-center text-white">
            <p role="status">{message || 'Загружается океанариум…'}</p>
            {message && <button type="button" onClick={()=>retry.current?.()}>Повторить</button>}
        </div>}
        {(!entered || message) && <button type="button" className="absolute bottom-3 right-3 rounded-lg border border-amber-300/60 bg-slate-950/90 px-3 py-2 text-sm font-semibold text-amber-100 shadow"
            onClick={onClose}>← В город</button>}
    </div>,document.fullscreenElement ?? document.body);
}

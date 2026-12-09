import { useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import styles from './FishingShipyardPanel.module.css';

type Position = {x:number;y:number};
const storageKey='basingse:fishing-boat-window';
const edge=8;

function readPosition():Position|null {
    try {
        const value=JSON.parse(localStorage.getItem(storageKey)??'null');
        if(Number.isFinite(value?.x)&&Number.isFinite(value?.y))return {x:value.x,y:value.y};
    }catch{
        // The current window remains usable if local storage is disabled.
    }
    return null;
}

export function FishingBoatWindow({title,label,onClose,children}:{
    title:string;label:string;onClose:()=>void;children:ReactNode;
}){
    const [position,setPosition]=useState(readPosition);
    const [chatBottom,setChatBottom]=useState(8);
    const panel=useRef<HTMLElement|null>(null);
    const live=useRef<Position|null>(position);
    const drag=useRef<{id:number; originX:number;originY:number;left:number;top:number}|null>(null);
    const [moving,setMoving]=useState(false);

    function clamp(point:Position):Position{
        const rect=panel.current?.getBoundingClientRect();
        const maxX=Math.max(edge,window.innerWidth-(rect?.width??0)-edge);
        const maxY=Math.max(edge,window.innerHeight-(rect?.height??0)-edge);
        return {x:Math.max(edge,Math.min(maxX,point.x)),y:Math.max(edge,Math.min(maxY,point.y))};
    }
    function place(point:Position|null,persist=false){
        const next=point?clamp(point):null;
        live.current=next;
        setPosition(next);
        if(persist){
            try{
                if(next)localStorage.setItem(storageKey,JSON.stringify(next));
                else localStorage.removeItem(storageKey);
            }catch{
                // Coordinates are still retained while this window is open.
            }
        }
    }

    useLayoutEffect(()=>{
        const node=panel.current;
        if(!node)return;
        const dock=document.querySelector('[data-public-chat-dock]');
        const measure=()=>{
            if(live.current){
                const fixed=clamp(live.current);
                if(live.current.x!==fixed.x||live.current.y!==fixed.y)place(fixed);
            }
            const chat=document.querySelector('[data-public-chat-dock]');
            const top=chat?.getBoundingClientRect().top;
            setChatBottom(top===undefined?8:Math.max(8,window.innerHeight-top+8));
        };
        const sizes=new ResizeObserver(measure);
        sizes.observe(node);
        if(dock)sizes.observe(dock);
        const parent=dock?.parentElement;
        const swaps=new MutationObserver(()=>{
            const current=document.querySelector('[data-public-chat-dock]');
            if(current)sizes.observe(current);
            measure();
        });
        if(parent)swaps.observe(parent,{childList:true});
        window.addEventListener('resize',measure);
        measure();
        return ()=>{
            window.removeEventListener('resize',measure);
            sizes.disconnect();
            swaps.disconnect();
        };
    },[]);

    function begin(event:PointerEvent<HTMLButtonElement>){
        if(event.button!==0||!panel.current)return;
        const rect=panel.current.getBoundingClientRect();
        drag.current={id:event.pointerId,originX:event.clientX,originY:event.clientY,left:rect.left,top:rect.top};
        event.currentTarget.setPointerCapture(event.pointerId);
    }
    function move(event:PointerEvent<HTMLButtonElement>){
        const current=drag.current;
        if(!current||event.pointerId!==current.id)return;
        const dx=event.clientX-current.originX,dy=event.clientY-current.originY;
        if(!moving&&Math.hypot(dx,dy)<4)return;
        setMoving(true);
        place({x:current.left+dx,y:current.top+dy});
    }
    function finish(event:PointerEvent<HTMLButtonElement>){
        if(drag.current?.id!==event.pointerId)return;
        drag.current=null;
        setMoving(false);
        if(live.current)place(live.current,true);
    }

    return <aside ref={panel} aria-label={label} className={styles.hud}
        data-boat-hud-docked={position?undefined:''}
        style={position?{left:position.x,top:position.y,bottom:'auto'}:{'--boat-chat-bottom':chatBottom+'px'} as React.CSSProperties}>
        <div className={styles.hudHeader}>
            <button type="button" className={styles.dragHandle} title="Перетащить окно. Двойной клик — вернуть к чату."
                data-moving={moving} onPointerDown={begin} onPointerMove={move} onPointerUp={finish}
                onPointerCancel={finish} onLostPointerCapture={finish} onDoubleClick={()=>place(null,true)}
                onKeyDown={event=>{
                    const delta:Record<string,Position>={ArrowLeft:{x:-16,y:0},ArrowRight:{x:16,y:0},ArrowUp:{x:0,y:-16},ArrowDown:{x:0,y:16}};
                    const shift=delta[event.key];
                    if(shift&&event.altKey&&panel.current){
                        event.preventDefault();event.stopPropagation();
                        const rect=panel.current.getBoundingClientRect();
                        place({x:rect.left+shift.x,y:rect.top+shift.y},true);
                    }
                }}><strong>{title}</strong><span aria-hidden="true">⠿</span></button>
            <button type="button" onClick={onClose} aria-label="Закрыть">×</button>
        </div>
        {children}
    </aside>;
}

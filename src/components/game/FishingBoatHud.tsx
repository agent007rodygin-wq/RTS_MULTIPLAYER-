import { useCallback, useEffect, useRef, useState } from 'react';
import { commandFishingBoat, sellFishingBoat, type Cell, type FishingVoyageCommand, type NavigationView } from '../../game/fishing-boats/fishingBoatApi';
import { observeBoatNavigation, removeSoldFishingBoat } from '../../game/fishing-boats/fishingBoatMap';
import { FishingBoatWindow } from './FishingBoatWindow';
import styles from './FishingShipyardPanel.module.css';

const movement:Record<string,Cell>={KeyW:{x:0,y:-1},KeyD:{x:1,y:0},KeyS:{x:0,y:1},KeyA:{x:-1,y:0},
    ArrowUp:{x:0,y:-1},ArrowRight:{x:1,y:0},ArrowDown:{x:0,y:1},ArrowLeft:{x:-1,y:0}};
const names:Record<string,string>={idle:'На воде',auto:'Авторыбалка',manual:'Ручное управление',
    returning:'Возвращается к верфи',waiting:'Ждёт воды до верфи'};

export function FishingBoatHud({boatId,onClose,onManual}:{
    boatId:string;onClose:()=>void;onManual:(active:boolean)=>void;
}) {
    const [boat,setBoat]=useState<NavigationView|null>(null);
    const [feedback,setFeedback]=useState('');
    const [clock,setClock]=useState(Date.now());
    const snapshot=useRef<NavigationView|null>(null);
    const offset=useRef(0);
    const inFlight=useRef(false);
    const alive=useRef(true);
    const [selling, setSelling] = useState(false);
    const saleRequestId = useRef<string | null>(null);
    const castOperation=useRef<string|null>(null);
    const keys=useRef(new Set<string>());

    const command=useCallback(async (action:FishingVoyageCommand,target?:Cell)=>{
        if(inFlight.current)return;
        inFlight.current=true;
        const startedAt=Date.now();
        try{
            if(action==='cast') castOperation.current ??= crypto.randomUUID();
            const result=await commandFishingBoat(boatId,action,target,action==='cast'?castOperation.current ?? undefined:undefined);
            if(action==='cast') castOperation.current=null;
            if(!alive.current)return;
            observeBoatNavigation(result,startedAt);
            snapshot.current=result;
            offset.current=result.serverNow-(startedAt+Date.now())/2;
            setBoat(result);
            if(action==='cast')setFeedback(result.fry ? result.fry.name+' в инвентаре!' : 'Сеть пришла пустой');
            else if(action!=='status')setFeedback('');
        }catch(error){
            if(!alive.current||action==='status')return;
            const response=error as {status?: number;response?:{message?:string};message?:string};
            if(action==='cast' && response.status && response.status<500) castOperation.current=null;
            const code=response.response?.message ?? response.message;
            if(code==='FISHING_MOVE_NOT_READY')return;
            setFeedback(code==='FISHING_CANNOT_MOVE'?'На соседней клетке нет прохода по воде':'Команда пока недоступна');
        }finally{
            inFlight.current=false;
        }
    },[boatId]);

    useEffect(()=>{
        alive.current=true;
        void command('status');
        const ping=window.setInterval(()=>{if(!keys.current.size)void command('status');},1800);
        const tick=window.setInterval(()=>{
            const now=Date.now()+offset.current;
            setClock(now);
            const current=snapshot.current;
            if(current?.phase!=='manual' || current.nextAt>now)return;
            const next = [...keys.current].pop();
            if(next && movement[next]){
                const p=current.voyage.to??current;
                const move=movement[next];
                void command('move',{x:p.x+move.x,y:p.y+move.y});
            }
        },160);
        return ()=>{
            alive.current=false;
            clearInterval(ping);
            clearInterval(tick);
        };
    },[command]);

    const manual=boat?.phase==='manual';
    useEffect(()=>{
        onManual(manual);
        if(!manual)return;
        const keyDown=(event:KeyboardEvent)=>{
            const target=event.target;
            if(target instanceof HTMLElement&&target.closest('input, textarea, select, [contenteditable=true]'))return;
            if(event.code==='Escape'){event.stopImmediatePropagation();onClose();return;}
            if(!movement[event.code]&&event.code!=='Space')return;
            if(event.code==='Space' && (event.target instanceof HTMLButtonElement || event.target instanceof HTMLAnchorElement))return;
            event.preventDefault();
            event.stopImmediatePropagation();
            if(movement[event.code])keys.current.add(event.code);
            if(event.code==='Space'&&!event.repeat)void command('cast');
        };
        const keyUp=(event:KeyboardEvent)=>{keys.current.delete(event.code);};
        const blur=()=>keys.current.clear();
        window.addEventListener('keydown',keyDown,true);
        window.addEventListener('keyup',keyUp,true);
        window.addEventListener('blur',blur);
        return ()=>{
            window.removeEventListener('keydown',keyDown,true);
            window.removeEventListener('keyup',keyUp,true);
            window.removeEventListener('blur',blur);
            keys.current.clear();
            onManual(false);
        };
    },[manual,command,onClose,onManual]);

    const sell = async () => {
        if (!boat?.salePrice || selling) return;
        if (!window.confirm(`Продать лодку за ${boat.salePrice.toLocaleString('ru-RU')} монет? Рыба в трюме будет потеряна.`)) return;
        if (inFlight.current) {
            setFeedback('Дождитесь ответа лодки и нажмите ещё раз.');
            return;
        }
        inFlight.current = true;
        setSelling(true);
        saleRequestId.current ??= crypto.randomUUID();
        try {
            const result = await sellFishingBoat(boatId, saleRequestId.current);
            removeSoldFishingBoat(result.soldBoatId, result.serverNow);
            if (alive.current) onClose();
        } catch {
            if (alive.current) setFeedback('Продажа не подтверждена. Можно повторить запрос.');
        } finally {
            inFlight.current = false;
            if (alive.current) setSelling(false);
        }
    };

    const remaining=boat?.lastCastAt ? Math.max(0,boat.lastCastAt+25000-clock) : 0;
    const ready=Boolean(boat && remaining===0 && boat.nextAt<=clock);
    const sonar=boat?.sonar.suggested;
    const position=boat?.voyage.to??boat;
    const arrow=sonar&&position?(sonar.x>position.x?'↘':sonar.x<position.x?'↖':sonar.y>position.y?'↙':sonar.y<position.y?'↗':'◎'):'·';

    return <FishingBoatWindow title="Рыболовная лодка" label="Управление рыболовной лодкой" onClose={onClose}>
        <p>{boat?.phase==='waiting' && boat.hasReachableShipyard===false
            ? 'Нет водного пути до вашей верфи' : boat ? names[boat.phase] : 'Загрузка лодки…'}</p>
        {boat&&<>
            <p>Трюм {boat.load}/{boat.capacity} · здоровье {boat.hp}/3 000</p>
            {manual ? <div className={styles.manual}>
                <div className={styles.sonar} aria-label="Сонар"><b>{arrow}</b><span>Клёв {Math.round(boat.sonar.strength*100)}%</span></div>
                <button key={ready?'ready':'cooling'} className={ready?styles.ready:undefined}
                    type="button" disabled={!ready} onClick={()=>void command('cast')}>
                    <kbd>Пробел</kbd> {ready?'Забросить сеть':remaining>0?`${Math.ceil(remaining/1000)} с`:'Ожидание'}
                </button>
                <progress value={25000-remaining} max={25000} aria-label="Готовность сети" />
                <p className={styles.caption}>WASD — курс · Esc — отпустить камеру</p>
            </div> : <div className={styles.actions}>
                <button type="button" onClick={()=>void command('manual')}>Взять управление</button>
            </div>}
            <div className={styles.actions}>
                <button type="button" onClick={()=>void command('auto')}>Авторыбалка</button>
                <button type="button" onClick={()=>void command('recall')}>Позвать домой</button>
                {boat.salePrice !== undefined && <button type="button" disabled={selling} onClick={() => void sell()}>
                    Продать за {boat.salePrice.toLocaleString('ru-RU')}
                </button>}
            </div>
        </>}
        <p aria-live="polite" className={styles.caption}>{feedback}</p>
    </FishingBoatWindow>;
}

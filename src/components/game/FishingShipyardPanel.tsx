import { useEffect, useRef, useState } from 'react';
import {
    commandFishingBoat, fishingCatalog, fishingFleet,
    type FishingBoat, type FishingFleet, type FishingFleetCommand, type FishingSpecies,
} from '../../game/fishing-boats/fishingBoatApi';
import styles from './FishingShipyardPanel.module.css';

const coin = new Intl.NumberFormat('ru-RU');
const boatArt = '/animation/fishing-boat/boat-card.png';
const phaseName = { idle:'У причала', auto:'На авторыбалке', manual:'Ручное управление',
    returning:'Возвращается', waiting:'Ждёт связи с верфью' };
const tiers = ['Обычная','Необычная','Редкая','Эпическая','Легендарная'];
const fishArt: Record<string,string> = {crucian:'карась',perch:'окунь',pike:'щука',salmon:'лосось',goldfish:'золотая_рыбка'};
const errors: Record<string,string> = {
    FISHING_INSUFFICIENT_COINS:'Недостаточно монет',
    FISHING_FLEET_FULL:'Флот уже заполнен',
    FISHING_BOAT_NOT_READY_TO_STORE:'Сначала позови лодку домой',
    FISHING_NO_WATER:'Рядом с верфью нужен речной тайл',
    SHIPYARD_UNAVAILABLE:'Верфь недоступна',
};
type Tab = 'fleet' | 'guide' | 'fish';

export function FishingShipyardPanel({shipyardId, artwork, balance}:{
    shipyardId:string; artwork:string; balance:number;
}) {
    const [fleet,setFleet]=useState<FishingFleet|null>(null);
    const [tab,setTab]=useState<Tab>('fleet');
    const [species,setSpecies]=useState<FishingSpecies[]>([]);
    const [tier,setTier]=useState(-1);
    const [busy,setBusy]=useState(false);
    const [message,setMessage]=useState('');
    const locked=useRef(false);
    const pending=useRef<{action:FishingFleetCommand;boatId?:string;id:string}|null>(null);

    useEffect(()=>{
        let alive=true;
        fishingFleet(shipyardId,'status').then(state=>{if(alive)setFleet(state);})
            .catch(()=>{if(alive)setMessage('Не удалось загрузить верфь');});
        return ()=>{alive=false;};
    },[shipyardId]);

    const boatReturning = fleet?.boats.some(boat=>boat.phase==='returning') ?? false;
    useEffect(()=>{
        if(!boatReturning || tab!=='fleet')return;
        let alive=true;
        let timer: ReturnType<typeof setTimeout>;
        async function refresh() {
            try {
                if(!locked.current) {
                    const state=await fishingFleet(shipyardId,'status');
                    if(alive && !locked.current)setFleet(state);
                }
            } catch {
                // Keep the last confirmed fleet while the connection recovers.
            }
            if(alive)timer=setTimeout(refresh,5000);
        }
        timer=setTimeout(refresh,5000);
        return ()=>{alive=false;clearTimeout(timer);};
    },[boatReturning,shipyardId,tab]);

    useEffect(()=>{
        if(tab!=='fish' || species.length)return;
        let alive=true;
        fishingCatalog().then(result=>{if(alive)setSpecies(result);})
            .catch(()=>{if(alive)setMessage('Не удалось загрузить каталог рыб');});
        return ()=>{alive=false;};
    },[tab,species.length]);

    async function perform(action:FishingFleetCommand,boatId?:string) {
        if(locked.current)return;
        locked.current=true;
        setBusy(true);
        setMessage('');
        const previous=pending.current;
        const id=previous?.action===action && previous.boatId===boatId ? previous.id : crypto.randomUUID();
        pending.current={action,boatId,id};
        try{
            setFleet(await fishingFleet(shipyardId,action,boatId,id));
            pending.current=null;
            if(action==='store')setMessage('Лодка в верфи. Теперь её можно спустить на воду у нового причала');
            if(action==='buy')setMessage('Куплена рыболовная лодка');
            if(action==='upgrade-boat')setMessage('В трюме стало на одно место больше');
            if(action==='upgrade-yard')setMessage('Верфь второго уровня открыла два места во флоте');
        }catch(error){
            const key=String((error as {response?: {message?: string}})?.response?.message || (error instanceof Error ? error.message : '')).replace(/\.$/, '');
            setMessage(errors[key] || 'Не удалось выполнить команду верфи');
        }finally{
            locked.current=false;
            setBusy(false);
        }
    }

    async function navigate(boat:FishingBoat,action:'auto'|'recall') {
        if(locked.current)return;
        locked.current=true;
        setBusy(true);
        setMessage('');
        try {
            const next=await commandFishingBoat(boat.id,action);
            setFleet(current=>current && {...current,boats:current.boats.map(entry=>entry.id===boat.id?{...next, canStore:next.phase==='waiting' || next.phase==='idle' && entry.canStore}:entry)});
        } catch {
            setMessage('Не удалось отправить команду лодке');
        } finally {
            locked.current=false;
            setBusy(false);
        }
    }

    return <section className={styles.panel} aria-label="Рыболовный флот" aria-busy={busy}>
        <div className={styles.tabs}>{([
            ['fleet','Флот'],['guide','Как рыбачить'],['fish','50 видов рыб'],
        ] as const).map(([id,label])=><button type="button" key={id} aria-pressed={tab===id} onClick={()=>setTab(id)}>{label}</button>)}</div>
        {tab==='fleet' && <>
            <div className={styles.art}>
                <img src={artwork} alt="Верфь" />
                <img className={styles.boatArt} src={boatArt} alt="" />
            </div>
            <div className={styles.body}>
                <h3>Рыболовная лодка</h3>
                <p className={styles.caption}>30 мест в трюме · 3 000 здоровья</p>
                {fleet && <>
                    <p className={styles.caption}>Верфь ур. {fleet.level} · флот {fleet.fleetCount}/{fleet.fleetLimit}</p>
                    {!fleet.hasWater && <p className={styles.caption}>Для спуска построй речной тайл рядом с верфью.</p>}
                    <div className={styles.actions}>
                        <button className={styles.primary} type="button" onClick={()=>void perform('buy')}
                            disabled={busy || fleet.fleetCount>=fleet.fleetLimit || balance<1000000}>Купить · 1 000 000</button>
                        {fleet.level<2 && <button type="button" onClick={()=>void perform('upgrade-yard')}
                            disabled={busy || balance<1500000}>Верфь ур. 2 · 1 500 000</button>}
                    </div>
                    {fleet.boats.map((boat,index)=><article className={styles.slot} key={boat.id}>
                        <h4>Лодка №{index+1}</h4>
                        <p>{boat.placement==='shipyard'?'В верфи':phaseName[boat.phase]}</p>
                        <progress value={boat.load} max={boat.capacity} aria-label="Трюм" />
                        <p>{boat.load}/{boat.capacity} рыбы · {coin.format(boat.hp)} здоровья</p>
                        <div className={styles.actions}>
                            {boat.placement==='shipyard' ? <button type="button" disabled={busy || !fleet.hasWater}
                                onClick={()=>void perform('launch',boat.id)}>Спустить на воду</button> :
                                <><button type="button" disabled={busy} onClick={()=>void navigate(boat,'auto')}>Авторыбалка</button>
                                    <button type="button" disabled={busy} onClick={()=>void navigate(boat,'recall')}>Позвать домой</button></>}
                            {boat.canStore && <button type="button" disabled={busy} onClick={()=>void perform('store',boat.id)}>
                                Забрать в верфь
                            </button>}
                            <button type="button" disabled={busy || balance<300000}
                                onClick={()=>void perform('upgrade-boat',boat.id)}>+1 место · 300 000</button>
                        </div>
                    </article>)}
                </>}
            </div>
        </>}
        {tab==='guide' && <div className={styles.body}>
            <h3>Авторыбалка</h3><p>Лодка идёт по связанной реке. Один заброс каждые 40 секунд, рыба стоит 35 монет. При полном трюме лодка возвращается на продажу.</p>
            <h3>Ручная рыбалка</h3><p>Управляй по четырём диагоналям на WASD. Пробел забрасывает сеть раз в 25 секунд. Сонар показывает место с лучшим клёвом. Цена зависит от пойманного вида.</p>
        </div>}
        {tab==='fish' && <div className={styles.body}>
            <label>Редкость <select value={tier} onChange={event=>setTier(Number(event.target.value))}>
                <option value={-1}>Все виды</option>{tiers.map((name,i)=><option key={name} value={i}>{name}</option>)}
            </select></label>
            <ul className={styles.fish}>{species.filter(fish=>tier<0||fish.tier===tier).map(fish=>
                <li key={fish.id}><img src={`/buildings/рыба/${fishArt[fish.art]}.svg`} alt="" />
                    <span>{fish.name}<small>{coin.format(fish.price)} монет</small></span></li>)}</ul>
        </div>}
        {message && <p className={styles.message} role="status">{message}</p>}
    </section>;
}

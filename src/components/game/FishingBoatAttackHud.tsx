import { useEffect, useRef, useState } from 'react';
import { DESTRUCTION_WEAPONS } from '../../../data/destructionWeapons';
import { attackFishingBoat } from '../../game/fishing-boats/fishingBoatApi';
import { displayedFishingBoat } from '../../game/fishing-boats/fishingBoatMap';
import { FishingBoatWindow } from './FishingBoatWindow';

export function FishingBoatAttackHud({boatId,inventory,onClose}:{
    boatId:string; inventory:Record<number,number>; onClose:()=>void;
}){
    const choices=DESTRUCTION_WEAPONS.filter(weapon=>(inventory[weapon.resourceId]||0)>0);
    const [item,setItem]=useState(choices[0]?.resourceId);
    const [quantity,setQuantity]=useState(1);
    const [now,tick]=useState(Date.now());
    const [attackAt,setAttackAt]=useState(0);
    const [message,setMessage]=useState('');
    const [busy,setBusy]=useState(false);
    const locked=useRef(false);
    const retry=useRef<{key:string;id:string}|null>(null);
    useEffect(()=>{
        const timer=window.setInterval(()=>tick(Date.now()),350);
        return ()=>clearInterval(timer);
    },[]);
    const boat=displayedFishingBoat(boatId);
    const weapon=choices.find(choice=>choice.resourceId===item);
    const count=item?(inventory[item]||0):0;
    const timer=Math.max(0,Math.ceil((Math.max(attackAt,boat?.attackAt||0)-now)/1000));
    async function charge(){
        if(locked.current||!boat||!weapon||!quantity||quantity>count)return;
        locked.current=true;
        setBusy(true);
        setMessage('');
        const key=weapon.resourceId+':'+quantity;
        const id=retry.current?.key===key?retry.current.id:crypto.randomUUID();
        retry.current={key,id};
        try{
            const result=await attackFishingBoat(boatId,weapon.resourceId,quantity,id);
            setAttackAt(result.attackAt);
            retry.current=null;
            setMessage('Заряд поставлен');
        }catch{
            setMessage('Не удалось поставить заряд. Проверь материалы, монеты и энергию.');
        }finally{
            setBusy(false);
            locked.current=false;
        }
    }
    return <FishingBoatWindow title="Чужая рыболовная лодка" label="Чужая рыболовная лодка" onClose={onClose}>
        {boat?<p>Здоровье {boat.hp}/3 000</p>:<p>Лодка покинула область обзора.</p>}
        {timer>0?<p>До взрыва {timer} с</p>:choices.length>0&&boat&&<>
            <label>Заряд <select value={item} onChange={e=>{setItem(Number(e.target.value));setQuantity(1);}}>
                {choices.map(option=><option value={option.resourceId} key={option.resourceId}>{option.weaponName}</option>)}
            </select></label>
            <label> Количество <input type="number" min={1} max={count} value={quantity}
                onChange={e=>setQuantity(Math.min(count,Math.max(1,Math.floor(Number(e.target.value)||1))))} /></label>
            {weapon&&<p>{(weapon.goldPerItem*quantity).toLocaleString('ru')} монет · {weapon.energyPerItem*quantity} энергии</p>}
            <button type="button" disabled={busy||!weapon||quantity>count} onClick={()=>void charge()}>Поставить заряд</button>
        </>}
        {!choices.length&&!timer&&<p>Нет зарядов в инвентаре.</p>}
        {message&&<p role="status">{message}</p>}
    </FishingBoatWindow>;
}

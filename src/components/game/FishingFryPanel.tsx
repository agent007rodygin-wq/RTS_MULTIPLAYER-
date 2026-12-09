import { useCallback, useEffect, useRef, useState } from 'react';
import { aquariumError, getFry, sendFry, type Fry, type FryAction } from '../../game/aquarium/aquariumApi';

export function FishingFryPanel({scope, buildingId}: {scope:'mine'|'market'; buildingId?:string}) {
    const [items,setItems] = useState<Fry[]>([]);
    const [message,setMessage] = useState('');
    const [busy,setBusy] = useState(false);
    const [prices,setPrices] = useState<Record<string,string>>({});
    const pending = useRef(new Map<string,string>());
    const load = useCallback(async (signal?:AbortSignal) => {
        const next = await getFry(scope,signal);
        if (!signal?.aborted) setItems(next.items);
    },[scope]);
    useEffect(() => {
        const controller = new AbortController();
        void load(controller.signal).catch(error=>{if(!controller.signal.aborted)setMessage(aquariumError(error));});
        return () => controller.abort();
    },[load]);

    async function submit(action:FryAction, fish:Fry, price?:number) {
        if (busy) return;
        const key=JSON.stringify([action,fish.id,price,buildingId]);
        const operationId=pending.current.get(key) ?? crypto.randomUUID();
        pending.current.set(key,operationId);
        setBusy(true);
        setMessage('');
        try {
            await sendFry(action,fish.id,operationId,{buildingId:action==='transfer'?buildingId:undefined,price});
            pending.current.delete(key);
            setItems(previous=>previous.filter(item=>item.id!==fish.id));
            await load();
            setMessage(action==='transfer'?'Малёк теперь в океанариуме.':'Готово.');
        } catch(error) {
            setMessage(aquariumError(error));
        } finally {
            setBusy(false);
        }
    }

    return <section className="mx-2 my-2 shrink-0 rounded-lg border border-cyan-500/50 bg-slate-950/90 p-3 text-white">
        <div className="flex justify-between gap-2">
            <strong>{scope==='mine'?'Мальки':'Рынок мальков'}</strong>
            <button type="button" disabled={busy} onClick={()=>void load().catch(error=>setMessage(aquariumError(error)))}>Обновить</button>
        </div>
        <div className="max-h-40 overflow-auto">
            {items.map(fish=><div key={fish.id} className="my-2 flex flex-wrap items-center gap-2 text-sm">
                <span>{fish.name}</span>
                {fish.status==='listed' ? <>
                    <span>{fish.price.toLocaleString('ru-RU')} монет</span>
                    <button type="button" disabled={busy} onClick={()=>void submit(fish.mine?'cancel':'buy',fish,fish.price)}>
                        {fish.mine?'Снять с рынка':'Купить'}
                    </button>
                </> : <>
                    <button type="button" disabled={busy} onClick={()=>void submit('sell',fish)}>Продать государству</button>
                    <input aria-label="Цена лота в монетах" inputMode="numeric" className="w-24 rounded bg-slate-800 px-1"
                        value={prices[fish.id]??''} onChange={e=>setPrices({...prices,[fish.id]:e.target.value})} placeholder="Цена лота" />
                    <button type="button" disabled={busy || !/^[1-9]\d*$/.test(prices[fish.id]??'')}
                        onClick={()=>void submit('list',fish,Number(prices[fish.id]))}>Выставить</button>
                    <button type="button" disabled={busy||!buildingId} title={buildingId?undefined:'Нужно готовое здание'}
                        onClick={()=>void submit('transfer',fish)}>В океанариум</button>
                </>}
            </div>)}
            {!items.length && <p>{scope==='mine'?'Мальков пока нет. Их можно поймать с судна вручную.':'Мальков в продаже пока нет.'}</p>}
        </div>
        {message && <p role="status">{message}</p>}
    </section>;
}

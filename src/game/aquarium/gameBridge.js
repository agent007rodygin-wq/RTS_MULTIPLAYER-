/* Runs inside the original aquarium screen. The parent owns API credentials. */
window.aquariumBridge = (() => {
    let resolveInitial;
    const ready = new Promise(resolve => { resolveInitial = resolve; });
    let layoutKey;
    let revision = -1;
    let inFlight = false;
    const retries = new Map();
    let pending;
    const layoutFields = ['plantsDecor','crystalsDecor','coralsDecor','rocksLayout','uiLayout','prefs','selFood','tut'];
    const visualFields = ['plantsDecor','crystalsDecor','coralsDecor','rocksLayout','uiLayout'];
    const sharedLayoutVersion = 1;

    function apply(snapshot) {
        if (snapshot.revision < revision) return;
        revision = snapshot.revision;
        state.coins = snapshot.coins;
        state.pearls = snapshot.crystals;
        state.level = snapshot.level;
        state.xp = snapshot.xp;
        state.slots = snapshot.capacity;
        state.purchasedSlots = snapshot.purchasedSlots;
        state.inv = {...snapshot.foodStock};
        state.economy.lastDailyFreeFoodAt = snapshot.lastFreeFoodAt;
        const oldDecor = state.decor.join('|');
        state.decor = snapshot.decor || [];
        if (oldDecor !== state.decor.join('|')) buildScenery();
        const old = new Map(state.pets.map(pet => [pet.id, pet]));
        const next = snapshot.pets.map(pet => {
            const existing = old.get(pet.id);
            const nextPet = {...pet,petCd:pet.petCd/1000};
            if (!existing) return nextPet;
            const changedVisual = existing.visualKey !== pet.visualKey;
            Object.assign(existing, nextPet);
            if (changedVisual) fishes = fishes.filter(fish => fish.pet !== existing);
            return existing;
        });
        state.pets = next;
        fishes = fishes.filter(fish => next.includes(fish.pet));
        for (const pet of next) if (!fishes.some(fish => fish.pet === pet)) bridge.spawn?.(pet);
        if (openPet && !next.includes(openPet)) {
            openPet = null;
            $('petPanel').classList.remove('open');
        }
        // Preserve the collection discovered in this installation.
        if(snapshot.discoveredGoldfish || next.length) state.coll[0] = 1;
        if (document.getElementById('baitbar').children.length) {
            updateBaitCounts();
            updateHud();
            updateWarn();
            if (openPet) { refreshPanel(); renderFoods(); }
        }
    }

    const bridge = {
        initial: () => ready,
        apply,
        spawn: null,
        loadLayout(target) {
            const shared = window.AquariumLayoutImport.parse(JSON.stringify(window.AquariumDefaultLayout),{
                plants:Object.keys(PLANT_ASSETS),crystals:Object.keys(CRYSTAL_ASSETS),corals:Object.keys(CORAL_ASSETS),
            });
            for (const key of visualFields) target[key] = shared[key];
            try {
                const stored = JSON.parse(localStorage.getItem(layoutKey) || '{}');
                if (stored.sharedLayoutVersion === sharedLayoutVersion) {
                    for (const key of visualFields) if (stored[key] !== undefined) target[key] = stored[key];
                } else if (Object.keys(stored).length) {
                    const backupKey = layoutKey + ':before-shared-layout-1';
                    if (localStorage.getItem(backupKey) === null)
                        localStorage.setItem(backupKey,JSON.stringify(stored));
                }
                for (const key of ['prefs','selFood','tut']) if (stored[key] !== undefined) target[key] = stored[key];
            } catch {}
        },
        saveLayout(target) {
            if (!target || !layoutKey) return;
            try {
                localStorage.setItem(layoutKey,JSON.stringify({sharedLayoutVersion,
                    ...Object.fromEntries(layoutFields.map(key=>[key,target[key]]))}));
            } catch {}
        },
        mountImport(editor) {
            const exportButton=document.getElementById('edExport');
            if (!exportButton || document.getElementById('edImport')) return;
            const button=document.createElement('button');
            button.type='button';button.id='edImport';button.textContent='📥 Импорт';
            button.title='Вставить JSON, скопированный кнопкой «Экспорт»';
            exportButton.after(button);
            button.addEventListener('click',()=>{
                const overlay=document.createElement('div');
                overlay.style.cssText='position:fixed;inset:0;z-index:60;background:rgba(2,14,28,.82);display:grid;place-items:center;padding:16px';
                const box=document.createElement('div');
                box.style.cssText='width:min(620px,94vw);background:#0b2c48;border:2px solid #e6b84c;border-radius:14px;padding:18px;color:#fff9ec;font:700 14px/1.4 Roboto,sans-serif';
                const title=document.createElement('div');title.textContent='Импорт расстановки из исходного океанариума';
                const textarea=document.createElement('textarea');
                textarea.placeholder='Вставьте сюда JSON после кнопки «Экспорт» (Ctrl+V)';
                textarea.style.cssText='display:block;width:100%;height:220px;margin:12px 0;padding:10px;resize:vertical;background:#061b2e;color:#fff;border:1px solid #6faad1;border-radius:8px;font:12px/1.4 monospace';
                const status=document.createElement('div');
                status.style.cssText='min-height:20px;color:#ffb5a8';
                const actions=document.createElement('div');actions.style.cssText='display:flex;justify-content:flex-end;gap:8px;margin-top:8px';
                const cancel=document.createElement('button');cancel.type='button';cancel.textContent='Отмена';
                const applyButton=document.createElement('button');applyButton.type='button';applyButton.textContent='Применить';
                for (const item of [cancel,applyButton]) item.style.cssText='border:1px solid #e6b84c;border-radius:8px;padding:7px 14px;background:#153e61;color:#fff;cursor:pointer';
                cancel.onclick=()=>overlay.remove();
                applyButton.onclick=()=>{
                    try {
                        const layout=window.AquariumLayoutImport.parse(textarea.value,{
                            plants:Object.keys(PLANT_ASSETS),crystals:Object.keys(CRYSTAL_ASSETS),corals:Object.keys(CORAL_ASSETS),
                        });
                        for (const key of ['rocksLayout','plantsDecor','crystalsDecor','coralsDecor','uiLayout'])
                            if (layout[key] !== undefined) state[key]=layout[key];
                        editor.api.syncAll();editor.applyUiLayout();bridge.saveLayout(state);
                        editor.clearSelection();overlay.remove();toast('Расстановка импортирована.');
                    } catch (error) {status.textContent=error.message || 'Не удалось импортировать расстановку.';}
                };
                actions.append(cancel,applyButton);box.append(title,textarea,status,actions);overlay.append(box);
                overlay.addEventListener('click',event=>{if(event.target===overlay)overlay.remove();});
                document.body.append(overlay);textarea.focus();
            });
        },
        command(action,petId,value,done) {
            if (inFlight) { toast('Дождитесь завершения предыдущего действия.'); return; }
            const key=JSON.stringify([action,petId,value]);
            const operationId=retries.get(key) || crypto.randomUUID();
            retries.set(key,operationId);
            pending={key,done,operationId};
            inFlight=true;
            parent.postMessage({channel:'aquarium',command:{action,petId,value,operationId}},location.origin);
        },
    };
    addEventListener('message',event=>{
        if (event.source !== parent || event.origin !== location.origin || event.data?.channel !== 'aquarium') return;
        const data=event.data;
        if (data.init) {
            layoutKey='aquarium-layout:'+data.layoutId;
            resolveInitial(data.init);
        }
        if (data.operationId && data.operationId===pending?.operationId) {
            const completed=pending;
            pending=undefined;
            inFlight=false;
            if (data.error) {
                if (data.definitive) retries.delete(completed.key);
                toast(data.error);
                if(openPet) $('ppName').value=openPet.name;
            } else {
                retries.delete(completed.key);
                apply(data.snapshot);
                completed.done?.();
            }
        } else if (data.snapshot && !data.operationId) apply(data.snapshot);
    });
    addEventListener('DOMContentLoaded',()=>{
        document.getElementById('returnToCity').addEventListener('click',()=>
            parent.postMessage({channel:'aquarium',close:true},location.origin));
        parent.postMessage({channel:'aquarium',ready:true},location.origin);
    });
    addEventListener('keydown',event=>{
        if(event.key==='Escape' && !$('modalWrap').classList.contains('open') && !openPet)
            parent.postMessage({channel:'aquarium',close:true},location.origin);
    });
    return bridge;
})();

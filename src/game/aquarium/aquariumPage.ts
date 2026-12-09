// Build the game version from the original aquarium document without editing the demo.
export function aquariumPage(source: string) {
    let page=source.replace(/\r\n/g,'\n');
    const replace=(needle:string,replacement:string)=>{
        const start=page.indexOf(needle);
        if(start<0 || page.indexOf(needle,start+needle.length)>=0) throw new Error('Aquarium integration anchor: '+needle);
        page=page.slice(0,start)+replacement+page.slice(start+needle.length);
    };
    const replaceRange=(from:string,to:string,replacement:string)=>{
        const start=page.indexOf(from);
        const end=page.indexOf(to,start+from.length);
        if(start<0 || end<0) throw new Error('Aquarium integration range: '+from);
        page=page.slice(0,start)+replacement+page.slice(end);
    };
    replace('<title>Речной Аквариум — демо тамагочи</title>',
        '<title>Океанариум</title><script src="layout-import.js"></script><script src="default-layout.js?v=shared-layout-1"></script><script src="game-bridge.js?v=shared-layout-1"></script>');
    replace('background:#07202f}', 'background:#07202f url("water-poster.webp") center/cover no-repeat}');
    replace('<video id="bgVideo" src="aquarium_background.mp4"',
        '<video id="bgVideo" src="aquarium_background.mp4" poster="water-poster.webp"');
    replace('<video id="sandVideo"',
        '<img id="sandPoster" src="sand-poster.webp" alt="" style="position:fixed;z-index:1;pointer-events:none"><video id="sandVideo"');
    replace('<div id="hint">','<button type="button" class="ed-toggle-btn" id="returnToCity" style="position:fixed;left:12px;bottom:calc(var(--bar-h, 64px) + 12px);z-index:24">← В город</button><div id="hint">');
    replace('function save(){try{state.lastSeen=Date.now();localStorage.setItem(SAVE_KEY,JSON.stringify(state));}catch(e){}}',
        'function save(){ aquariumBridge.saveLayout(state); }');
    replace('  ensurePlantsDecor(s);\n  if(window.AquariumLevelSystem)',
        '  ensurePlantsDecor(s);ensureCrystalsDecor(s);ensureCoralsDecor(s);\n  if(window.AquariumLevelSystem)');
    replace('function bootDecorPlants(){ensurePlantsDecor(state);syncDecorPlants();}',
        'function bootDecorPlants(){syncDecorPlants();}');
    replace('function bootDecorCrystals(){ensureCrystalsDecor(state);syncDecorCrystals();}',
        'function bootDecorCrystals(){syncDecorCrystals();}');
    replace('function bootDecorCorals(){ensureCoralsDecor(state);syncDecorCorals();}',
        'function bootDecorCorals(){syncDecorCorals();}');
    replaceRange('function load(){','var GROWTH_CONFIG=', '');
    replace('try{\n  state=load();', 'async function startAquarium(){\ntry{\n  const initial=await aquariumBridge.initial();\n  state=freshState();\n  aquariumBridge.loadLayout(state);\n  aquariumBridge.apply(initial);');
    replace('addEventListener("beforeunload",save);','}\nvoid startAquarium();');
    replace('  if(sandPath===2)sandApplyCssRect();else sandLayout();',
        '  if(sandPath===2)sandApplyCssRect();else sandLayout();\n  var poster=document.getElementById("sandPoster"),r=sandRectCss;\n  if(poster){poster.style.left=r[0]+"px";poster.style.top=r[1]+"px";poster.style.width=r[2]+"px";poster.style.height=r[3]+"px";}');
    replace('  sandInitGL();\n  sandTryPlay();',
        '  sandUseCssMask();\n  sandTryPlay();');
    replace('    sandInitGL();\n    sandResize(); /* реальные габариты кадра */',
        '    sandResize(); /* реальные габариты кадра */');
    replace('  sandVideo.addEventListener("playing",function(){sandPlaying=true;});',
        '  sandVideo.addEventListener("playing",function(){sandPlaying=true;document.getElementById("sandPoster").style.visibility="hidden";});');
    replace('  sandVideo.addEventListener("pause",function(){sandPlaying=false;});',
        '  sandVideo.addEventListener("pause",function(){sandPlaying=false;document.getElementById("sandPoster").style.visibility="visible";});\n  sandVideo.addEventListener("error",function(){document.getElementById("sandPoster").style.visibility="visible";});');
    replaceRange('    window.AquariumIntegration={','    var FISH_VISUAL_SPECS=',
        '    aquariumBridge.spawn=spawnSpriteFishForPet;\n');
    replace('    ed.mount();\n    var bEd=', '    ed.mount();aquariumBridge.mountImport(ed);\n    var bEd=');
    replaceRange('  var db=decorBonus();\n  state.pets.forEach','  coinSndT-=dtReal;','');
    replaceRange('  var sp=SPECIES[fish.pet.sp],fd=FOODS[food.type],fav=(sp.fav===food.type);','\n}\n',
        '  aquariumBridge.command("feed",fish.pet.id,food.type);\n  fish.pop=1; SFX.blip();');
    replace('  var type=state.selFood;\n  if((state.inv[type]||0)<=0){',
        '  var type=state.selFood;\n  if(!state.pets.length){toast("Сначала посели малька из инвентаря.");return;}\n  if((state.inv[type]||0)<=0){');
    replace('if(openPet){openPet.name=e.target.value||openPet.name;save();}',
        'if(openPet){aquariumBridge.command("rename",openPet.id,e.target.value);}');
    replaceRange('  p.mood=clamp(p.mood+8,0,100);p.petCd=Date.now()/1000+PET_CD;','\n};',
        '  aquariumBridge.command("pet",p.id);');
    replace('  state.coins+=price;SFX.coin();addTrauma(.12);removePet(p);toast("Продано за "+price+"🪙");',
        '  aquariumBridge.command("sell-pet",p.id);');
    replaceRange('  if(relCrystals>0){state.pearls+=relCrystals;','\n};',
        '  aquariumBridge.command("release",p.id);');
    replaceRange('          var res=AquariumEconomySystem.claimDailyFreeFood(state);','\n        };',
        '          aquariumBridge.command("free-food",null,null,()=>openModal("shop"));');
    replaceRange('          if(state.coins>=f.price*5){','\n        };',
        '          aquariumBridge.command("buy-food",null,id,()=>openModal("shop"));');
    replaceRange('          if(owned)return;\n          var bal=','\n        };',
        '          if(!owned)aquariumBridge.command("buy-decor",null,d.id,()=>openModal("shop"));');
    replaceRange('        if(state.coins>=nextCost){','\n      };',
        '        aquariumBridge.command("buy-slot",null,null,()=>openModal("shop"));');
    replace('    body.append(info);','    info.textContent="Состояние рыб и прогресс хранятся на сервере игры.";\n    body.append(info);');
    replace('    body.append(b);\n  }\n  if(kind==="help"){','  }\n  if(kind==="help"){');
    replace('if($("bFish"))$("bFish").onclick=function(){','if($("bFish"))$("bFish").hidden=true;\nfunction demoFishingStart(){');
    return page;
}

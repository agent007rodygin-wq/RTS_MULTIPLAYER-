const domain=require('./fishing_boat_domain.cjs');
const voyage=require('./fishing_boat_voyage.cjs');
const world=require('./fishing_boat_world.cjs');

function riverTiles(tx,profile) {
    const startedAt=Date.now();
    const canUseStore=(typeof $app !== 'undefined' && $app && typeof $app.store === 'function');
    if (canUseStore) {
        const cachedAt=Number($app.store().get('fishing_river_tiles_at'))||0;
        const cachedStr=$app.store().get('fishing_river_tiles_str');
        if (typeof cachedStr === 'string' && cachedAt > 0 && (startedAt - cachedAt) < 30000) {
            const cachedResult=[];
            if (cachedStr.length > 0) {
                const parts=cachedStr.split(';');
                for (let i=0;i<parts.length;i++) {
                    const sep=parts[i].indexOf(',');
                    if (sep>0) cachedResult.push({x:Number(parts[i].slice(0,sep)),y:Number(parts[i].slice(sep+1))});
                }
            }
            if(profile) { profile.riverReadMs=Date.now()-startedAt; profile.riverTiles=cachedResult.length; }
            return cachedResult;
        }
    }
    const result=[];
    const saveCache=()=>{
        if (!canUseStore) return;
        const encoded=result.map(t=>t.x+','+t.y).join(';');
        $app.store().set('fishing_river_tiles_str',encoded);
        $app.store().set('fishing_river_tiles_at',Date.now());
    };
    // Read only navigation fields in the same transaction snapshot. Hydrating thousands
    // of full PocketBase Records (including unrelated JSON) held the writer for >1s.
    if (typeof arrayOf === 'function' && typeof DynamicModel === 'function' && typeof tx.db === 'function') {
        const fields=tx.findCollectionByNameOrId('buildings').fields;
        const column=(name)=>fields.getByName(name) ? 'COALESCE("'+name+'",0)' : '0';
        const rows=arrayOf(new DynamicModel({x:0,y:0,dataJson:'',hpValue:0,maxHpValue:0,constructing:false,destroying:false}));
        tx.db().newQuery("SELECT x,y,COALESCE(CAST(data AS TEXT),'{}') AS dataJson,"+
            column('hp')+' AS hpValue,'+column('maxHp')+' AS maxHpValue,'+
            column('isConstructing')+' AS constructing,'+column('isDestroying')+' AS destroying '+
            'FROM buildings WHERE buildingId IN ("50004","500040") '+
            "AND (NOT json_valid(data) OR ("+
            "COALESCE(json_extract(data,'$.isConstructing'),0) = 0 "+
            "AND COALESCE(json_extract(data,'$.isUpgrading'),0) = 0 "+
            "AND COALESCE(json_extract(data,'$.isDestroying'),0) = 0 "+
            "AND COALESCE(json_extract(data,'$.isDestroyed'),0) = 0 "+
            "AND COALESCE(json_extract(data,'$.isDead'),0) = 0 "+
            "AND (json_extract(data,'$.hp') IS NULL OR json_extract(data,'$.hp') > 0))) "+
            'ORDER BY id').all(rows);
        for (const row of rows) {
            if (row.constructing || row.destroying) continue;
            const raw=row.dataJson || '';
            const needsParse=raw.length>2 && (
                raw.indexOf('isConstructing')!==-1 || raw.indexOf('isUpgrading')!==-1 ||
                raw.indexOf('isDestroying')!==-1 || raw.indexOf('isDestroyed')!==-1 ||
                raw.indexOf('isDead')!==-1 || raw.indexOf('"hp"')!==-1
            );
            const data=needsParse ? (JSON.parse(raw) || {}) : {};
            const hp=Number(row.maxHpValue)>0 ? Number(row.hpValue) : data.hp;
            if (!data.isConstructing && !data.isUpgrading &&
                !data.isDestroying && !data.isDestroyed && !data.isDead && (hp==null || hp>0)) {
                result.push({x:Number(row.x),y:Number(row.y)});
            }
        }
        saveCache();
        if(profile) { profile.riverReadMs=Date.now()-startedAt; profile.riverTiles=result.length; }
        return result;
    }
    let cursor='';
    for(;;) {
        const page=tx.findRecordsByFilter('buildings',
            '(buildingId = "50004" || buildingId = "500040") && id > {:cursor}',
            '+id',500,0,{cursor:cursor});
        for(const entry of page) if(world.available(entry)) result.push(world.tile(entry));
        if(page.length<500) {
            saveCache();
            if(profile) { profile.riverReadMs=Date.now()-startedAt; profile.riverTiles=result.length; }
            return result;
        }
        cursor=page[page.length-1].id;
    }
}

function read(boat) {
    return {position:world.tile(boat),placement:boat.getString('placement'),
        phase:boat.getString('phase'),capacity:Number(boat.get('capacity')),
        lastCastAt:Number(boat.get('lastCastAt')),nextAt:Number(boat.get('nextAt')),
        cargo:world.jsonField(boat,'cargo'),voyage:world.jsonField(boat,'voyage')};
}

function write(record,state) {
    record.set('placement',state.placement);
    record.set('phase',state.phase);
    record.set('x',state.position.x);
    record.set('y',state.position.y);
    record.set('nextAt',state.nextAt);
    record.set('lastCastAt',state.lastCastAt);
    record.set('cargo',state.cargo);
    record.set('voyage',state.voyage);
}

function resolveNavigation(tx,boat,water,profile) {
    const owner=boat.getString('ownerId');
    const yardId=boat.getString('yard');
    const position=world.tile(boat);
    const posKey=position.x+','+position.y;
    const river=(water && water.tiles && typeof water.tiles.has === 'function' && water.tiles.has(posKey))
        ? {tiles:water.tiles,docks:[]}
        : domain.mapRiverFromPosition((Array.isArray(water) ? water : null) || riverTiles(tx,profile),position);
    if (!river.tiles.size || boat.getString('placement')!=='water') return {port:null,river,yardChanged:false};

    const yardRows=tx.findRecordsByFilter('fishing_yards',
        'ownerId = {:owner}','+id',0,0,{owner:owner});
    const portRows=tx.findRecordsByFilter('buildings',
        'ownerId = {:owner} && buildingId = "7980003"','+id',0,0,{owner:owner});
    const home=yardRows.find(yard=>yard.id===yardId);
    const reachable=portRows.filter(world.available).map(port=>({
        port:port,docks:domain.docksOnRiver(river,world.tile(port)),
    })).filter(candidate=>candidate.docks.length);

    let destination=reachable.find(candidate=>candidate.port.id===home?.getString('buildingId'));
    if (!destination && reachable.length) {
        const docks=reachable.flatMap(candidate=>candidate.docks);
        const path=domain.planReturn({tiles:river.tiles,docks:docks},position);
        const dock=path?.[path.length-1];
        if (dock) destination=reachable.find(candidate=>candidate.docks.some(cell=>cell.x===dock.x && cell.y===dock.y));
    }

    if (!destination) return {port:null,river,yardChanged:false};
    const port=destination.port;
    river.docks=destination.docks;
    let yard=yardRows.find(row=>row.getString('buildingId')===port.id);
    if (!yard) {
        yard=new Record(tx.findCollectionByNameOrId('fishing_yards'));
        yard.set('ownerId',owner);
        yard.set('buildingId',port.id);
        yard.set('level',1);
        tx.save(yard);
    }
    const yardChanged=yard.id!==yardId;
    if (yardChanged) boat.set('yard',yard.id);
    return {port,river,yardChanged};
}

// Spots move in server-controlled time bands and are deterministic within a band.
function spotStrength(x,y,band) {
    let hash=Math.imul(x+1,0x45d9f3b)^Math.imul(y+1,0x119de1f3)^Math.imul(band,0x27d4eb2d);
    hash=Math.imul(hash^(hash>>>16),0x45d9f3b);
    return ((hash^(hash>>>16))>>>0)/4294967295;
}

function sonar(river,position,now) {
    const band=Math.floor(now/180000);
    const origin=spotStrength(position.x,position.y,band);
    let best={...position,strength:origin};
    const start=river.tiles.get(position.x+','+position.y);
    if (!start) return {strength:0,suggested:null};
    const visited=new Set([start]);
    const queue=[{cell:start,depth:0}];
    for(let i=0;i<queue.length;i++) {
        const {cell,depth}=queue[i];
        const strength=spotStrength(cell.x,cell.y,band);
        if(strength>best.strength) best={...cell,strength};
        if(depth>=7) continue;
        for(const [dx,dy] of [[0,-1],[1,0],[0,1],[-1,0]]) {
            const next=river.tiles.get((cell.x+dx)+','+(cell.y+dy));
            if(next&&!visited.has(next)){
                visited.add(next);queue.push({cell:next,depth:depth+1});
            }
        }
    }
    return {strength:origin,suggested:best};
}

function settle(tx,record,initial,river,shipyard,now,hooks) {
    let state=initial;
    let earned=0;
    let sold=0;
    const settleStarted=Date.now();
    for(let i=0;i<15;i++){
        if(i>0 && Date.now()-settleStarted>120) break;
        const result=voyage.advanceVoyage(state,river,now,Math.random);
        if(result.boat===state) break;
        if(result.sale) {
            earned+=result.sale;
            sold+=domain.holdCount(state.cargo)+(result.caught?1:0);
        }
        state=result.boat;
        if(!state.nextAt || state.nextAt>now || state.phase==='waiting') break;
    }
    if(state!==initial)write(record,state);
    if(earned) {
        const owner=record.getString('ownerId');
        const player=tx.findRecordById('users',owner);
        const account=world.jsonField(player,'data');
        const gold=(Number(player.get('gold'))||0)+earned;
        if(!Number.isSafeInteger(gold)) throw new Error('FISHING_BALANCE_OVERFLOW');
        player.set('gold',gold);
        account.gold=gold;
        player.set('data',account);
        require(hooks+'/economy_audit.js').saveAccount(tx,player,'fishing.sale',owner);
        record.set('lastSale',{at:now,coins:earned,count:sold,port:world.tile(shipyard)});
    }
    return state;
}

module.exports={read,write,riverTiles,resolveNavigation,sonar,settle};

const hour = 3600;
const food = Object.freeze({
    worms:{price:6,sat:16,mood:3},
    brine:{price:12,sat:22,mood:5},
    algae:{price:4,sat:12,mood:2},
    fry:{price:24,sat:30,mood:7},
});
const decor = Object.freeze({
    drift:200,aero:350,castle:600,coral:450,amphora:280,crystal:15,
});
const clamp = value => Math.min(100,Math.max(0,value));

function award(state, xp) {
    if (state.level >= 50) return;
    state.xp += xp;
    while (state.level < 50) {
        const target = Math.round(10 * Math.pow(1.12,state.level-1)) * 10;
        if (state.xp < target) break;
        state.xp -= target;
        state.level++;
        state.coins += 50 + state.level*10;
    }
    if (state.level === 50) state.xp = 0;
}

// Reconcile the saved snapshot once, including the portion of a visit with
// no eligible income. Each pet starts no earlier than its server arrival.
function settle(state, now) {
    if (now <= state.lastSettledAt) return state;
    const elapsed = (now-state.lastSettledAt)/1000;
    for (const pet of state.pets) {
        const offset = Math.max(0,(pet.arrivedAt-state.lastSettledAt)/1000);
        const seconds = Math.min(Math.max(0,elapsed-offset),24*hour);
        const eligible = Math.max(0,Math.min(seconds,(pet.sat-50)*hour/4,(pet.mood-40)*hour/2));
        const untilAdult = pet.lifeStage==='adult' ? 0 : (100-pet.growth)*72;
        if (untilAdult > 0) {
            pet.growth = clamp(pet.growth + eligible/72);
            if (eligible >= untilAdult) {
                pet.lifeStage = 'adult';
                pet.visualKey = 'goldfish';
                pet.tintProfile = null;
                pet.growth = 100;
                award(state,50);
            }
        }
        const incomeSeconds = Math.max(0,Math.min(eligible,8*hour)-untilAdult);
        const coins = pet.coinAcc + incomeSeconds*5/hour;
        const whole = Math.floor(coins+1e-9);
        state.coins += whole;
        pet.coinAcc = Math.max(0,coins-whole);
        pet.sat = clamp(pet.sat - seconds*4/hour);
        pet.mood = clamp(pet.mood - seconds*2/hour);
        pet.lastUpdated = now;
    }
    state.lastSettledAt = now;
    return state;
}

function salePrice(pet, now) {
    return pet.lifeStage==='adult' ? 15 + Math.min(15,Math.floor(Math.max(0,now-pet.arrivedAt)/86400000)*2) : 6;
}

function slotPrice(state) {
    return state.purchasedSlots<6 ? Math.round(300*Math.pow(1.6,state.purchasedSlots)) : 0;
}

function act(state, input, now) {
    const action = input.action;
    const ration = Object.prototype.hasOwnProperty.call(food,input.foodId) ? food[input.foodId] : null;
    if (action==='free-food') {
        if (state.lastFreeFoodAt && now-state.lastFreeFoodAt<86400000) return 'AQUARIUM_FOOD_COOLDOWN';
        state.lastFreeFoodAt=now;
        state.foodStock.worms+=4;
        return;
    }
    if (action==='buy-food') {
        if (!ration) return 'AQUARIUM_UNKNOWN_FOOD';
        if (state.coins<ration.price*5) return 'AQUARIUM_COINS_UNAVAILABLE';
        state.coins-=ration.price*5;
        state.foodStock[input.foodId]+=5;
        return;
    }
    if (action==='buy-slot') {
        const cost=slotPrice(state);
        if (!cost) return 'AQUARIUM_SLOTS_MAX';
        if (state.coins<cost) return 'AQUARIUM_COINS_UNAVAILABLE';
        state.coins-=cost;
        state.purchasedSlots++;
        return;
    }
    if (action==='buy-decor') {
        const key=input.foodId;
        if (!Object.prototype.hasOwnProperty.call(decor,key)) return 'AQUARIUM_COMMAND';
        state.decor ??= [];
        if (state.decor.includes(key)) return 'AQUARIUM_DECOR_OWNED';
        const currency=key==='crystal'?'crystals':'coins';
        if (state[currency]<decor[key]) return 'AQUARIUM_COINS_UNAVAILABLE';
        state[currency]-=decor[key];
        state.decor.push(key);
        award(state,15);
        return;
    }
    const pet = state.pets.find(candidate=>candidate.id===input.petId);
    if(!pet) return 'AQUARIUM_PET_UNAVAILABLE';
    switch(action) {
        case 'rename': {
            const name=typeof input.foodId==='string'?input.foodId.trim():'';
            if (!name || name.length>40 || /[<>\u0000-\u001f]/.test(name)) return 'AQUARIUM_NAME';
            pet.name=name;
            break;
        }
        case 'feed':
            if(!ration || !state.foodStock[input.foodId]) return 'AQUARIUM_FOOD_UNAVAILABLE';
            state.foodStock[input.foodId]--;
            pet.sat=clamp(pet.sat+ration.sat*(input.foodId==='worms'?1.8:1));
            pet.mood=clamp(pet.mood+ration.mood*(input.foodId==='worms'?2.5:1));
            award(state,2);
            break;
        case 'pet':
            if (now < pet.petCd) return 'AQUARIUM_PET_COOLDOWN';
            pet.petCd=now+20000;
            pet.mood=clamp(pet.mood+8);
            award(state,1);
            break;
        case 'sell-pet':
        case 'release':
            if(action==='sell-pet') state.coins+=salePrice(pet,now);
            else if(pet.lifeStage==='adult') state.crystals+=2;
            state.pets=state.pets.filter(candidate=>candidate.id!==pet.id);
            break;
        default: return 'AQUARIUM_COMMAND';
    }
}

module.exports = {settle,act,salePrice,slotPrice};

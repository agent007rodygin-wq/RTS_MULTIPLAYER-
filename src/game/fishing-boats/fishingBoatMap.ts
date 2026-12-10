import { pb } from '../../pocketbase';
import type { Cell, NavigationView } from './fishingBoatApi';
import { clearFishingSaleEffects, drawFishingSale } from './fishingBoatSale';
import { boatFrames, rearFrames } from './fishingBoatFrames';
import { approachBoatMotion, fishingBoatRefreshDelay, rememberBoatSegment, sampleBoatMotion } from './fishingBoatMotion.js';

export type BoatMapView = Cell & {
    id:string;
    owner:boolean;
    hp:number;
    attackAt?:number;
    phase:string;
    heading?:1|3|5|7;
    from?:Cell;
    to?:Cell;
    departedAt?:number;
    arrivesAt?:number;
    castStartedAt?:number;
    castEndsAt?:number;
    forecast?:{from:Cell;to:Cell;start:number;end:number;heading:1|3|5|7}[];
    load?:number;
    capacity?:number;
    lastSale?:{at:number;count:number;coins:number;port:Cell};
};
type Bounds={minX:number;maxX:number;minY:number;maxY:number};
let boats:BoatMapView[]=[];
let bounds:Bounds|undefined;
let clockOffset:number|undefined;
let lastVisualTime=0;
const playbackDelay=1800;
type BoatMotion=ReturnType<typeof rememberBoatSegment>;
const motionById=new Map<string,BoatMotion>();
const observedAt=new Map<string,number>();
const visualById=new Map<string,{position:ReturnType<typeof sampleBoatMotion>;time:number}>();

function observe(boat:BoatMapView,serverNow:number) {
    if((observedAt.get(boat.id)??0)>serverNow)return;
    observedAt.set(boat.id,serverNow);
    motionById.set(boat.id,rememberBoatSegment(motionById.get(boat.id)??[],boat));
}

function correctClock(serverNow:number,startedAt:number) {
    const receivedAt=Date.now();
    const sample=serverNow-(startedAt+receivedAt)/2;
    clockOffset=clockOffset===undefined?sample:clockOffset+Math.max(-14,Math.min(14,(sample-clockOffset)*.22));
}

export function removeSoldFishingBoat(id: string, serverNow: number) {
    boats = boats.filter(boat => boat.id !== id);
    motionById.delete(id);
    visualById.delete(id);
    observedAt.set(id, serverNow);
    const hit = hits.findIndex(entry => entry.boat.id === id);
    if (hit >= 0) hits.splice(hit, 1);
}

export function observeBoatNavigation(result:NavigationView,startedAt:number) {
    if((observedAt.get(result.id)??0)>result.serverNow)return;
    if(result.placement!=='water'){
        boats=boats.filter(boat=>boat.id!==result.id);
        motionById.delete(result.id);
        observedAt.set(result.id,result.serverNow);
        return;
    }
    correctClock(result.serverNow,startedAt);
    const boat:BoatMapView={...displayedFishingBoat(result.id),id:result.id,owner:true,
        x:result.x,y:result.y,hp:result.hp,phase:result.phase,
        ...result.voyage,forecast:[],load:result.load,capacity:result.capacity,
        lastSale:result.lastSale.at&&result.lastSale.port&&result.lastSale.count&&result.lastSale.coins ?
            {at:result.lastSale.at,port:result.lastSale.port,count:result.lastSale.count,coins:result.lastSale.coins}:undefined,
    };
    observe(boat,result.serverNow);
    boats=[...boats.filter(entry=>entry.id!==boat.id),boat];
}
let images: {forward:HTMLImageElement;rear:HTMLImageElement}|undefined;
const hits: {boat:BoatMapView;left:number;right:number;top:number;bottom:number}[]=[];

export function displayedFishingBoat(id:string) {
    return boats.find(boat=>boat.id===id);
}
export function findFishingBoatAt(x:number,y:number) {
    for(let i=hits.length-1;i>=0;i--){
        const {boat,left,right,top,bottom}=hits[i];
        if(x>=left&&x<=right&&y>=top&&y<=bottom)return boat;
    }
}

export function startBoatMap() {
    const owner=new AbortController();
    let timer:ReturnType<typeof setTimeout>;
    async function refresh(){
        try{
            if(!bounds||document.hidden)return;
            const startedAt=Date.now();
            const packet=await pb.send<{now:number;boats:BoatMapView[]}>('/api/basingse/fishing-boats/map',
                {method:'POST',body:{bounds},signal:owner.signal,requestKey:null});
            if(owner.signal.aborted)return;
            correctClock(packet.now,startedAt);
            const previous=new Map(boats.map(boat=>[boat.id,boat]));
            const next:BoatMapView[]=[];
            for(const boat of packet.boats){
                const newer=previous.get(boat.id);
                previous.delete(boat.id);
                if(newer&&(observedAt.get(boat.id)??0)>packet.now){
                    next.push(newer);
                }else if((observedAt.get(boat.id)??0)<=packet.now){
                    observe(boat,packet.now);
                    next.push(boat);
                }
            }
            for(const boat of previous.values()){
                if((observedAt.get(boat.id)??0)>packet.now)next.push(boat);
                else{motionById.delete(boat.id);observedAt.delete(boat.id);visualById.delete(boat.id);}
            }
            for(const [id,time] of observedAt)if(time<packet.now-15000)observedAt.delete(id);
            boats=next;
        }catch{
            // Retry without clearing the last known positions during a brief disconnect.
        }finally{
            if(!owner.signal.aborted){
                const hasMovingBoat = boats.some(boat => ['auto', 'manual', 'returning'].includes(boat.phase));
                const delay = document.hidden
                    ? 18000
                    : (hasMovingBoat ? fishingBoatRefreshDelay(boats, Date.now() + (clockOffset ?? 0), playbackDelay) : 15000);
                timer=setTimeout(refresh,delay);
            }
        }
    }
    void refresh();
    return ()=>{owner.abort();clearTimeout(timer);boats=[];hits.length=0;clockOffset=undefined;lastVisualTime=0;motionById.clear();observedAt.clear();visualById.clear();clearFishingSaleEffects();};
}

export function fishingBoatPosition(boat:BoatMapView,time=Date.now()) {
    lastVisualTime=Math.max(lastVisualTime,time+(clockOffset??0)-playbackDelay);
    const target=sampleBoatMotion(motionById.get(boat.id)??[],boat,lastVisualTime);
    const previous=visualById.get(boat.id);
    const position=previous?approachBoatMotion(previous.position,target,time-previous.time):target;
    visualById.set(boat.id,{position,time});
    return position;
}

function imageSet(){
    if(!images){
        const make=(file:string)=>{const img=new Image();img.src='/animation/fishing-boat/'+file;return img;};
        images={forward:make('heading-atlas.png'),rear:make('rear-atlas.png')};
    }
    return images;
}

function flag(ctx:CanvasRenderingContext2D,x:number,y:number,sign:number,time:number) {
    const edge=(t:number)=>y+(sign<0?-4:2)*t+Math.sin(t*7-time*13)*4.3*t;
    ctx.beginPath();
    for(const signY of [-1,1]){
        for(let i=0;i<=14;i++){
            const t=signY<0?i/14:1-i/14;
            const px=x+sign*40*t;
            const py=edge(t)+signY*(4.4-3.3*t);
            if(signY<0&&i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);
        }
    }
    ctx.closePath();
    ctx.fillStyle='#dc402a';ctx.fill();
    ctx.strokeStyle='#a63024';ctx.lineWidth=.72;ctx.stroke();
}

function castNet(ctx:CanvasRenderingContext2D,heading:number,age:number) {
    if(age<0||age>2.38)return;
    const sine=(t:number)=>Math.sin(Math.PI*Math.max(0,Math.min(1,t)));
    const spread=Math.min(1,Math.max(0,(age-.13)/.45))*(1-Math.min(1,Math.max(0,(age-1.37)/.68)));
    const swing=Math.min(1,age/.50)*(1-Math.min(1,Math.max(0,(age-1.45)/.88)));
    const angle=(heading-2)*Math.PI/4+.83;
    const dx=Math.cos(angle),dy=Math.sin(angle);
    const ox=dx*33,oy=-19+dy*17;
    const point=(column:number,depth:number)=>{
        const delta=(column*2-1)*(.24+.98*spread);
        const r=(15+111*swing)*(.22+.78*depth);
        return [ox+(dx*Math.cos(delta)-dy*Math.sin(delta)*.63)*r,
            oy+(dy*Math.cos(delta)+dx*Math.sin(delta)*.63)*r*.73+depth*(12-48*sine(age/.61)-23*sine((age-1.4)/.95))];
    };
    ctx.save();
    ctx.globalAlpha=Math.min(1,age/.12,Math.max(0,(2.38-age)/.17));
    ctx.beginPath();
    for(let c=0;c<=10;c++){
        const [x,y]=point(c/10,1);
        ctx.moveTo(ox,oy);ctx.lineTo(x,y);
    }
    for(let r=1;r<=6;r++){
        for(let c=0;c<=12;c++){
            const [x,y]=point(c/12,r/6);
            if(c===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
        }
    }
    ctx.strokeStyle='#6d462e';ctx.lineWidth=2.2;ctx.stroke();
    ctx.strokeStyle='#f1c392';ctx.lineWidth=.95;ctx.stroke();
    for(let i=0;i<9;i++){
        const [x,y]=point(i/8,1);
        ctx.beginPath();ctx.arc(x,y,2.15,0,Math.PI*2);ctx.fillStyle='#eea94f';ctx.fill();
    }
    const splash=age-.57;
    if(splash>0&&splash<.6){
        const [x,y]=point(.5,.76);
        ctx.beginPath();ctx.ellipse(x,y,14+splash*55,5+splash*15,0,0,Math.PI*2);
        ctx.strokeStyle=`rgba(230,255,248,${.6-splash})`;ctx.lineWidth=1.8;ctx.stroke();
    }
    ctx.restore();
}

export function createFishingBoatDrawQueue(ctx:CanvasRenderingContext2D,halfW:number,halfH:number,now:number,
    minSX:number,maxSX:number,minSY:number,maxSY:number,camera:Cell,animated=true,
    bridgeAt?: (x:number,y:number)=>boolean){
    if(halfW<=0||halfH<=0)return {drawUntil:(_depth:number)=>{}};
    const u1=minSX/halfW,u2=maxSX/halfW,v1=minSY/halfH,v2=maxSY/halfH;
    bounds={minX:Math.floor((u1+v1)/2)-2,maxX:Math.ceil((u2+v2)/2)+2,
        minY:Math.floor((v1-u2)/2)-2,maxY:Math.ceil((v2-u1)/2)+2};
    hits.length=0;
    if(!boats.length)return {drawUntil:(_depth:number)=>{}};
    const art=imageSet();
    const time=now+(clockOffset??0);
    const positioned: {boat:BoatMapView;p:ReturnType<typeof fishingBoatPosition>;sx:number;sy:number}[]=[];
    for(const boat of boats){
        const p=fishingBoatPosition(boat,now);
        const sx=(p.x-p.y)*halfW,sy=(p.x+p.y)*halfH;
        if(sx>=minSX&&sx<=maxSX&&sy>=minSY&&sy<=maxSY+halfH*2)positioned.push({boat,p,sx,sy});
    }
    positioned.sort((a,b)=>a.sy-b.sy);
    const size=halfW/95*.78;
    let next=0;
    const drawUntil=(depth:number)=>{
    while(next<positioned.length && positioned[next].p.x+positioned[next].p.y<=depth){
        const {boat,p,sx,sy}=positioned[next++];
        const heading=p.heading;
        const moving=animated&&p.moving;
        const rear=heading===1||heading===7;
        const rearIndex=heading===1?0:1;
        const index=moving?Math.floor(time/140)%4:0;
        const frame=rear?rearFrames[rearIndex]:boatFrames[heading===5?5:3][index];
        const [u,v,w,h,ax,ay,scale]=frame;
        const img=rear?art.rear:art.forward;
        if(!img.complete||!img.naturalWidth)continue;
        // Atlas anchors sit at the bottom of the hull. Move the waterline
        // midpoint onto the projected river center, including during turns.
        const drawY=sy+(21+(animated?Math.sin(time*.0044)*2.3:0))*size;
        ctx.save();
        ctx.translate(sx,drawY);
        ctx.scale(size,size);
        // A bridge deck hides the mast and flag while the hull passes below it.
        // Clipping is limited to the bridge's river cell, so the sail returns
        // immediately after the boat clears the crossing.
        if(bridgeAt?.(Math.round(p.x),Math.round(p.y))){
            ctx.beginPath();ctx.rect(-200,-55,400,260);ctx.clip();
        }
        if(rear&&moving)ctx.rotate(Math.sin(time*.009)*.032);
        if(animated && (rear || heading===3)){
            const [fx,fy]=rear?[[319,72],[145,73]][rearIndex]:[[52,13],[63,15],[72,13],[64,21]][index];
            flag(ctx,(fx-ax)*scale,(fy-ay)*scale,heading===7?1:-1,time/1000);
        }
        ctx.drawImage(img,u,v,w,h,-ax*scale,-ay*scale,w*scale,h*scale);
        if(boat.castStartedAt){
            const castAge=(lastVisualTime-boat.castStartedAt)/1000;
            // A still net explains the fishing pause when distant animation is off.
            if(castAge>=0&&castAge<=2.38)castNet(ctx,heading,animated?castAge:1.1);
        }
        if(boat.attackAt&&boat.attackAt>time){
            ctx.fillStyle= Math.floor(time/260)%2?'#f9b153':'#d76d47';
            ctx.beginPath();ctx.arc(0,-137,4,0,Math.PI*2);ctx.fill();
        }
        if(boat.hp<3000){
            ctx.fillStyle='#272422';ctx.fillRect(-32,-128,64,5);
            ctx.fillStyle='#d77864';ctx.fillRect(-32,-128,64*Math.max(0,boat.hp)/3000,5);
        }
        ctx.restore();
        const frameScale=scale*size;
        hits.push({boat,left:sx-ax*frameScale,right:sx+(w-ax)*frameScale,
            top:drawY-ay*frameScale,bottom:drawY+(h-ay)*frameScale});
        if(boat.owner)drawFishingSale(ctx,boat.id,p,boat.lastSale,now,time,halfW,halfH,camera);
    }
    };
    return {drawUntil};
}

export function drawFishingBoats(ctx:CanvasRenderingContext2D,halfW:number,halfH:number,now:number,
    minSX:number,maxSX:number,minSY:number,maxSY:number,camera:Cell,animated=true){
    createFishingBoatDrawQueue(ctx,halfW,halfH,now,minSX,maxSX,minSY,maxSY,camera,animated).drawUntil(Infinity);
}

import type { Cell } from './fishingBoatApi';

type Sale = {at:number;count:number;coins:number;port:Cell};
type Flight = {from:Cell;to:Cell;at:number;count:number};
const seen=new Map<string,number>();
const flights=new Map<string,Flight>();
let art:{fish:HTMLImageElement;coin:HTMLImageElement}|undefined;

let cachedCoinTarget: { canvasX: number; canvasY: number; canvasW: number; canvasH: number; expiresAt: number } | undefined;

export function clearFishingSaleEffects(){
    seen.clear();
    flights.clear();
    cachedCoinTarget = undefined;
}

function resolveCoinTargetCanvasPos(canvas: HTMLCanvasElement, now: number): { x: number; y: number } | undefined {
    if (
        cachedCoinTarget &&
        now < cachedCoinTarget.expiresAt &&
        cachedCoinTarget.canvasW === canvas.width &&
        cachedCoinTarget.canvasH === canvas.height
    ) {
        return { x: cachedCoinTarget.canvasX, y: cachedCoinTarget.canvasY };
    }
    const balance = document.querySelector('[data-coin-balance-target]');
    if (!balance) return undefined;
    const balanceRect = balance.getBoundingClientRect();
    const canvasRect = canvas.getBoundingClientRect();
    if (!canvasRect.width || !canvasRect.height) return undefined;
    const canvasX = (balanceRect.left + balanceRect.width / 2 - canvasRect.left);
    const canvasY = (balanceRect.top + balanceRect.height / 2 - canvasRect.top);
    cachedCoinTarget = { canvasX, canvasY, canvasW: canvas.width, canvasH: canvas.height, expiresAt: now + 350 };
    return { x: canvasX, y: canvasY };
}

export function drawFishingSale(ctx:CanvasRenderingContext2D,id:string,from:Cell,sale:Sale|undefined,now:number,serverNow:number,
    halfW:number,halfH:number,camera:Cell){
    if(!sale?.at)return;
    const transformScale=ctx.getTransform().a||1;
    const viewW=ctx.canvas.width/transformScale;
    const viewH=ctx.canvas.height/transformScale;
    const project=(point:Cell)=>({x:(point.x-point.y)*halfW,y:(point.x+point.y)*halfH});
    const port=project(sale.port);
    const portScreen={x:port.x+camera.x,y:port.y+camera.y};
    const visible=portScreen.x>0&&portScreen.y>0&&portScreen.x<viewW&&portScreen.y<viewH;
    const previous=seen.get(id)||0;
    if(sale.at>previous){
        seen.set(id,sale.at);
        if(visible&&serverNow-sale.at>=0&&serverNow-sale.at<2300&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
            flights.set(id,{from,to:sale.port,at:now,count:Math.min(sale.count,5)});
        }
    }
    const current=flights.get(id);
    if(!current)return;
    const elapsed=now-current.at;
    if(!visible||elapsed>1240){flights.delete(id);return;}
    if(!art){
        const img=(src:string)=>{const value=new Image();value.src=src;return value;};
        art={fish:img('/buildings/рыба/окунь.svg'),coin:img('/Gui/Front/значек монет/Image-2.webp')};
    }
    const draw=(src:HTMLImageElement,x:number,y:number,size:number)=>{
        if(src.complete&&src.naturalWidth)ctx.drawImage(src,x-size/2,y-size/2,size,size);
    };
    if(elapsed<=590){
        const start=project(current.from);
        for(let i=0;i<current.count;i++){
            const t=Math.max(0,Math.min(1,(elapsed-i*37)/430));
            const ease=t*(2-t);
            if(!t||t===1)continue;
            const x=start.x+(port.x-start.x)*ease;
            const lift=Math.sin(Math.PI*t)*(29+i*4);
            const y=start.y+(port.y-start.y)*ease-lift-15;
            draw(art.fish,x,y,26);
        }
        return;
    }
    const resolvedTarget = resolveCoinTargetCanvasPos(ctx.canvas, now);
    if (!resolvedTarget) return;
    const targetX = resolvedTarget.x - camera.x;
    const targetY = resolvedTarget.y - camera.y;
    const t=Math.min(1,(elapsed-590)/650);
    const curve=t*t*(3-2*t);
    const x=port.x+(targetX-port.x)*curve;
    const y=port.y-33+(targetY-port.y+33)*curve-Math.sin(t*Math.PI)*26;
    draw(art.coin,x,y,20+8*Math.sin(t*Math.PI));
}

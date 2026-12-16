import { pb } from '../../pocketbase';
import { drawRailwaySprite } from './railwaySprites';
import { drawRailwayVehicle, type RailwayLoad } from './railwayVehicle';

type Cell = { x: number; y: number };
type View = { minU: number; maxU: number; minV: number; maxV: number };
type VisibleTrain = {
    id: string;
    phase: 'travelling' | 'processing';
    startAt: number;
    nextAt: number;
    start: number;
    end: number;
    offset: number;
    path: Cell[];
    loads: RailwayLoad[];
};

let activeTrains: VisibleTrain[] = [];
let viewport: View | undefined;
let clockOffset = 0;
let refreshRailwayMap: (() => void) | undefined;
const trainHits: {id:string;x:number;y:number;radius:number}[] = [];

export function railwayTrainAt(x:number,y:number):string|null {
    return trainHits.find(hit=>Math.hypot(x-hit.x,y-hit.y)<=hit.radius)?.id ?? null;
}

export function railwayTrainPosition(id:string,now:number):Cell|undefined {
    const trip=activeTrains.find(train=>train.id===id);
    if(!trip?.path.length)return undefined;
    const progress=trip.phase==='processing'?1:Math.max(0,Math.min(1,
        (now+clockOffset-trip.startAt)/Math.max(1,trip.nextAt-trip.startAt)));
    return sampleTrack(trip.path,Math.max(0,Math.min(trip.path.length-1,
        trip.start+(trip.end-trip.start)*progress-trip.offset)));
}

export function refreshRailwayMapSoon() {
    refreshRailwayMap?.();
}

export function startRailwayMapTracking() {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let inFlight = false;

    const refresh = async () => {
        if (controller.signal.aborted || inFlight) return;
        if (timer !== undefined) clearTimeout(timer);
        inFlight = true;
        try {
            if (!viewport || document.visibilityState === 'hidden') return;
            if (activeTrains.length) await pb.send('/api/basingse/railway/tick', {
                method:'POST',body:{},requestKey:null,signal:controller.signal,
            }).catch(() => undefined);
            const { trains, now } = await pb.send<{ trains: VisibleTrain[]; now: number }>('/api/basingse/railway/map', {
                method: 'POST', body: { bounds: viewport }, requestKey: null, signal: controller.signal,
            });
            if (controller.signal.aborted) return;
            activeTrains = trains.map(train=>{
                const path:Cell[]=[];
                for(const cell of train.path){
                    const previous=path[path.length-1];
                    path.push(previous?{x:cell.x+Math.round((previous.x-cell.x)/1000)*1000,
                        y:cell.y+Math.round((previous.y-cell.y)/1000)*1000}:cell);
                }
                return {...train,path};
            });
            clockOffset = now - Date.now();
        } catch {
            // Keep the last view during connection interruptions and retry on the next tick.
        } finally {
            inFlight = false;
            if (!controller.signal.aborted) {
                const nextDelay = document.visibilityState === 'hidden'
                    ? 18000
                    : (activeTrains.length > 0 ? 3000 : 18000);
                timer = setTimeout(refresh, nextDelay);
            }
        }
    };
    refreshRailwayMap = () => void refresh();
    document.addEventListener('visibilitychange', refreshRailwayMap);
    void refresh();
    return () => {
        controller.abort();
        if (timer !== undefined) clearTimeout(timer);
        if (refreshRailwayMap) document.removeEventListener('visibilitychange', refreshRailwayMap);
        refreshRailwayMap = undefined;
        activeTrains = [];
        clockOffset = 0;
    };
}

function sampleTrack(path: Cell[], cursor: number): Cell {
    if (path.length === 1) return path[0];
    const corner = Math.round(cursor);
    const before = path[corner - 1];
    const center = path[corner];
    const after = path[corner + 1];
    const distance = cursor - corner;
    const radius = .48;
    if (before && after && Math.abs(distance) < radius &&
        (before.x !== after.x && before.y !== after.y)) {
        const t = (distance + radius) / (radius * 2);
        const a = radius * (1 - t) ** 2;
        const b = radius * t ** 2;
        return { x: center.x + (before.x - center.x) * a + (after.x - center.x) * b,
            y: center.y + (before.y - center.y) * a + (after.y - center.y) * b };
    }
    const index = Math.min(path.length - 2, Math.max(0, Math.floor(cursor)));
    const a = path[index];
    const b = path[index + 1];
    const t = Math.max(0, Math.min(1, cursor - index));
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function carPosition(path: Cell[], cursor: number) {
    if (path.length === 1) return { ...path[0], dx: 1, dy: 0 };
    const center = sampleTrack(path, cursor);
    const rear = sampleTrack(path, cursor - .16);
    const front = sampleTrack(path, cursor + .16);
    const dx = front.x - rear.x;
    const dy = front.y - rear.y;
    const length = Math.hypot(dx, dy);
    if (length > 0) return { ...center, dx: dx / length, dy: dy / length };
    const i = Math.min(path.length - 2, Math.max(0, Math.floor(cursor)));
    return { ...center, dx: path[i + 1].x - path[i].x, dy: path[i + 1].y - path[i].y };
}

export function collectRailwayTrainOverlays(ctx: CanvasRenderingContext2D, halfW: number, halfH: number, now: number,
    minSX: number, maxSX: number, minSY: number, maxSY: number): { depth: number; draw: () => void }[] {
    const overlays: { depth: number; draw: () => void }[] = [];
    if (halfW <= 0 || halfH <= 0) return overlays;
    trainHits.length=0;
    viewport = {
        minU: Math.floor(minSX / halfW) - 3, maxU: Math.ceil(maxSX / halfW) + 3,
        minV: Math.floor(minSY / halfH) - 3, maxV: Math.ceil(maxSY / halfH) + 3,
    };
    const serverNow = now + clockOffset;
    const viewCenterX=((minSX+maxSX)/2/halfW+(minSY+maxSY)/2/halfH)/2;
    const viewCenterY=((minSY+maxSY)/2/halfH-(minSX+maxSX)/2/halfW)/2;
    for (const trip of activeTrains) {
        const { path, start, end, offset, startAt } = trip;
        if (!path.length) continue;
        const progress = trip.phase === 'processing' ? 1 :
            Math.max(0, Math.min(1, (serverNow - startAt) / Math.max(1, trip.nextAt - startAt)));
        const head = Math.max(0, Math.min(path.length - 1, start + (end - start) * progress - offset));
        const headPosition=sampleTrack(path,head);
        const shiftX=Math.round((viewCenterX-headPosition.x)/1000)*1000;
        const shiftY=Math.round((viewCenterY-headPosition.y)/1000)*1000;
        const wagons = trip.loads.length;
        const cars = [];
        for (let i = 0; i <= wagons; i++) {
            const cursor = i === 0 ? head : head - .73 - (i - 1) * .61;
            if (cursor < 0) break;
            cars.push({ ...carPosition(path, cursor), i });
        }
        const modelScale = halfW / 52;
        const aspect = halfH / halfW;
        const wheelAngle = (offset + head) * 11.1;
        for (const { x, y, dx, dy, i } of cars) {
            const sx = (x + shiftX - y - shiftY) * halfW, sy = (x + shiftX + y + shiftY) * halfH;
            if (sx < minSX - halfW || sx > maxSX + halfW || sy < minSY - halfH || sy > maxSY + halfH * 3) continue;
            trainHits.push({id:trip.id,x:sx,y:sy-15*modelScale,radius:25*modelScale});
            const load = trip.loads[i - 1] ?? null;
            const depth = (x + shiftX) + (y + shiftY);
            overlays.push({
                depth,
                draw: () => {
                    ctx.save();
                    ctx.translate(sx, sy);
                    ctx.scale(modelScale, modelScale);
                    if (!drawRailwaySprite(ctx, dx, dy, i === 0, load, wheelAngle)) {
                        drawRailwayVehicle(ctx, aspect, dx, dy, i, load, wheelAngle);
                    }
                    ctx.restore();
                },
            });
        }
        const headDepth = (headPosition.x + shiftX) + (headPosition.y + shiftY);
        const actionAge=serverNow-startAt;
        const showWork=trip.phase==='processing' || (start > 0 && actionAge >= 0 && actionAge < 2200);
        if (showWork) {
            const ratio=trip.phase==='processing'
                ? Math.max(0,Math.min(1,actionAge/Math.max(1,trip.nextAt-startAt)))
                : Math.min(1,actionAge/2200);
            const sx=(headPosition.x+shiftX-headPosition.y-shiftY)*halfW;
            const sy=(headPosition.x+shiftX+headPosition.y+shiftY)*halfH-70*modelScale;
            const width=72*modelScale, height=Math.max(4,6*modelScale);
            overlays.push({
                depth: headDepth + 0.15,
                draw: () => {
                    ctx.fillStyle='rgba(12,18,27,.84)';
                    ctx.fillRect(sx-width/2-2,sy-2,width+4,height+4);
                    ctx.fillStyle='#202936';
                    ctx.fillRect(sx-width/2,sy,width,height);
                    ctx.fillStyle='#38d67b';
                    ctx.fillRect(sx-width/2,sy,width*ratio,height);
                },
            });
        }
        const smokePuffs: { sx: number; sy: number; r: number; alpha: number }[] = [];
        for (let i = 8; i >= 0; i--) {
            const age = (now * .0038 + i) % 9 / 9;
            const exhaust = sampleTrack(path, head + .24 - age * .95);
            const sx = (exhaust.x + shiftX - exhaust.y - shiftY) * halfW;
            const sy = (exhaust.x + shiftX + exhaust.y + shiftY) * halfH;
            smokePuffs.push({
                sx: sx - age * 17 * modelScale,
                sy: sy - (35 + age * 43) * modelScale,
                r: (2 + age * 7) * modelScale,
                alpha: .39 * (1 - age),
            });
        }
        overlays.push({
            depth: headDepth + 0.05,
            draw: () => {
                for (const p of smokePuffs) {
                    ctx.beginPath();
                    ctx.arc(p.sx, p.sy, p.r, 0, Math.PI * 2);
                    ctx.fillStyle = `rgba(239,236,213,${p.alpha})`;
                    ctx.fill();
                }
            },
        });
    }
    return overlays;
}

export function drawRailwayTrains(ctx: CanvasRenderingContext2D, halfW: number, halfH: number, now: number,
    minSX: number, maxSX: number, minSY: number, maxSY: number) {
    const overlays = collectRailwayTrainOverlays(ctx, halfW, halfH, now, minSX, maxSX, minSY, maxSY);
    overlays.sort((a, b) => a.depth - b.depth);
    for (const overlay of overlays) overlay.draw();
}

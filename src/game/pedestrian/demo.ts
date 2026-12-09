type Point = { x: number; y: number };
export type ResidentGoal = { point: Point; name: string; task: string };
export type ResidentDetails = { from: string; to: string; task: string; status: string };
export type ResidentTier = 'poor' | 'worker' | 'bourgeois' | 'noble' | 'mayor';
export type ResidentHomeSpec = {
    id: string;
    buildingId: number | string;
    x: number;
    y: number;
    name: string;
    tier: ResidentTier;
};
type Mode = 'auto' | 'idle' | 'walk';

const DIRECTIONS = [
    { label: 'ЮЗ', x: 0, y: 1 },
    { label: 'СЗ', x: -1, y: 0 },
    { label: 'СВ', x: 0, y: -1 },
    { label: 'ЮВ', x: 1, y: 0 },
] as const;

const CELL_WIDTH = 64;
const CELL_HEIGHT = 96;
const COLUMNS = 24;
const CELL_HEIGHT_AT_BASE_ZOOM = 67;
const ANCHOR_Y = 78.35;
const TILE_SPEED = 0.45;
const FRAMES = { idle: 180, walk: 60 } as const;

export function resolveResidentTier(buildingId: number | string, name?: string): ResidentTier {
    const id = Number(buildingId);
    const low = (name || '').toLowerCase();
    if (low.includes('лягуша') || low.includes('землянк') || low.includes('хижин') || low.includes('шалаш') || id === 1 || id === 26 || id === 53 || id === 54 || (id >= 98881 && id <= 98884)) {
        return 'poor';
    }
    if (low.includes('дворец') || low.includes('вилла') || low.includes('особняк') || low.includes('замок') || id === 146 || id === 205 || id === 1002) {
        return 'noble';
    }
    if (low.includes('каменный') || low.includes('двухэтаж') || low.includes('гаражом') || id === 1000 || id === 1001 || id === 28 || id === 219 || id === 220 || id === 98002 || id === 98003) {
        return 'bourgeois';
    }
    return 'worker';
}

const TIER_FILTER: Record<ResidentTier, { filter: string; scale: number; label: string; accent?: string }> = {
    poor: { filter: 'saturate(0.32) brightness(0.76) sepia(0.32)', scale: 0.94, label: 'Бедняк (оборванная одежда)' },
    worker: { filter: 'saturate(0.85) hue-rotate(25deg) brightness(0.95)', scale: 0.98, label: 'Горожанин (простая одежда)' },
    bourgeois: { filter: 'saturate(1.15) hue-rotate(-35deg) brightness(1.03)', scale: 1.01, label: 'Зажиточный житель' },
    noble: { filter: 'saturate(1.45) contrast(1.08) hue-rotate(-140deg) brightness(1.06)', scale: 1.06, label: 'Знать (роскошный наряд)', accent: '#fbbf24' },
    mayor: { filter: 'none', scale: 1.03, label: 'Житель ратуши', accent: '#60a5fa' },
};

const tierSpriteCache = new Map<string, HTMLCanvasElement | HTMLImageElement>();
function getTierSprite(base: HTMLImageElement, clip: 'idle' | 'walk', tier: ResidentTier): HTMLCanvasElement | HTMLImageElement {
    if (!base.naturalWidth || tier === 'mayor') return base;
    const key = `${clip}:${tier}`;
    const existing = tierSpriteCache.get(key);
    if (existing) return existing;
    if (typeof document === 'undefined') return base;
    const cfg = TIER_FILTER[tier];
    if (!cfg || cfg.filter === 'none') return base;
    const off = document.createElement('canvas');
    off.width = base.naturalWidth;
    off.height = base.naturalHeight;
    const octx = off.getContext('2d');
    if (!octx) return base;
    octx.filter = cfg.filter;
    octx.drawImage(base, 0, 0);
    octx.filter = 'none';
    tierSpriteCache.set(key, off);
    return off;
}

type Frame = {
    now: number;
    center: Point;
    halfW: number;
    halfH: number;
    canStep?: (a: Point, b: Point) => boolean;
    nodeWorld?: (point: Point) => Point;
    goals?: ResidentGoal[];
    projectPoint?: (point: Point) => Point;
    walkable: (x: number, y: number) => boolean;
};

type Render = {
    depth: number;
    draw: () => void;
    drawRoute: () => void;
};

// Bounded breadth-first search runs at destinations, not on every frame.
export function planWalk(start: Point, walkable: Frame['walkable'], home?: Point,
    recent: readonly string[] = [], random = Math.random,
    options: Pick<Frame, 'canStep' | 'goals'> = {}): Point[] {
    const key = (p: Point) => `${p.x},${p.y}`;
    if (!walkable(start.x, start.y)) return [];
    const points = [start];
    const parents = [-1];
    const depths = [0];
    const seen = new Set([key(start)]);
    let homeIndex = -1;
    for (let i = 0; i < points.length && points.length < 4096; i++) {
        for (const d of DIRECTIONS) {
            const p = { x: points[i].x + d.x, y: points[i].y + d.y };
            const k = key(p);
            if (seen.has(k) || !walkable(p.x, p.y) || (options.canStep && !options.canStep(points[i], p))) continue;
            seen.add(k);
            points.push(p); parents.push(i); depths.push(depths[i] + 1);
            if (home && p.x === home.x && p.y === home.y) homeIndex = points.length - 1;
            if (points.length >= 4096) break;
        }
    }
    if (points.length === 1) return [start];
    let target = homeIndex;
    if (target < 0) {
        const goals = new Set(options.goals?.map(g => key(g.point)));
        const goalCandidates = points.map((_, i) => i).filter(i => depths[i] >= 4 && goals.has(key(points[i])) && !recent.includes(key(points[i])));
        const farthest = Math.max(...depths);
        const minimum = Math.min(6, Math.max(1, Math.floor(farthest / 2)));
        let candidates = points.map((_, i) => i).filter(i => depths[i] >= minimum && !recent.includes(key(points[i])));
        if (!candidates.length) candidates = points.map((_, i) => i).filter(i => depths[i] >= minimum);
        if (goalCandidates.length) candidates = goalCandidates;
        target = candidates[Math.min(candidates.length - 1, Math.floor(random() * candidates.length))];
    }
    const path: Point[] = [];
    for (let i = target; i >= 0; i = parents[i]) path.push(points[i]);
    return path.reverse();
}

export function findDemoRoute(center: Point, walkable: Frame['walkable'], options: Pick<Frame, 'canStep' | 'goals'> = {}): Point[] {
    for (let radius = 0; radius <= (options.canStep ? 16 : 8); radius++) {
        // Search front-facing (+x, +y) isometric tiles first so residents spawn in front of buildings, not hidden behind roofs
        for (let dy = radius; dy >= -radius; dy--) {
            for (let dx = radius; dx >= -radius; dx--) {
                if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue;
                const start = { x: center.x + dx, y: center.y + dy };
                if (!walkable(start.x, start.y)) continue;
                if (DIRECTIONS.some(d => walkable(start.x + d.x, start.y + d.y) && (!options.canStep || options.canStep(start, {x:start.x+d.x,y:start.y+d.y})))) {
                    return planWalk(start, walkable, undefined, [], Math.random, options);
                }
            }
        }
    }
    return [];
}

let sharedSprites: { idle: HTMLImageElement; walk: HTMLImageElement } | null = null;
function getSharedSprites() {
    if (!sharedSprites) {
        sharedSprites = { idle: new Image(), walk: new Image() };
        sharedSprites.idle.src = '/pedestrian-demo/idle.webp';
        sharedSprites.walk.src = '/pedestrian-demo/walk.webp';
    }
    return sharedSprites;
}

export function createPedestrianDemo(debug = false, initialTier: ResidentTier = 'mayor', homeLabel = 'Главное здание') {
    let position: Point | undefined;
    let hitBox: { x: number; y: number; width: number; height: number } | undefined;
    let homeKey = "";
    let tier: ResidentTier = initialTier;
    let originName = homeLabel;
    let details: ResidentDetails = { from: originName, to: 'Выбор маршрута', task: 'Прогулка', status: 'Ожидает' };
    let origin = originName;
    const describe = (f: Frame) => {
        const end = route.at(-1);
        const goal = f.goals?.find(g => end && g.point.x === end.x && g.point.y === end.y);
        const returning = end && home && end.x === home.x && end.y === home.y;
        details = { from: `${origin} · ${TIER_FILTER[tier].label}`, to: returning ? originName : goal?.name ?? 'Прогулка по кварталу',
            task: returning ? 'Вернуться домой' : goal?.task ?? 'Прогуляться', status: 'Идёт' };
    };
    const sprites = getSharedSprites();
    let enabled = true;
    let scale = 1;
    let speed = 1;
    let mode: Mode = 'auto';
    let override = -1;
    let showRoute = false;
    let showAnchor = false;
    let route: Point[] = [];
    let home: Point | undefined;
    let trips = 0;
    const recent: string[] = [];
    let segment = 0;
    let distance = 0;
    let waitUntil = 0;
    let nextSearch = 0;
    let lastFrame = 0;
    let phase = 0;
    let direction = 3;
    let lastClip: 'idle' | 'walk' = 'idle';

    const panel = document.createElement('details');
    panel.id = 'pedestrian-demo';
    panel.open = true;
    panel.style.cssText = 'position:fixed;z-index:9000;bottom:48px;right:12px;padding:10px 12px;background:#152338f2;color:#fff;border:1px solid #6788a3;border-radius:8px;font:13px system-ui;max-width:255px';
    const heading = document.createElement('summary');
    heading.textContent = 'Пешеход · демо';
    panel.append(heading);
    const checkbox = (caption: string, checked: boolean, change: (value: boolean) => void) => {
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = checked;
        input.onchange = () => change(input.checked);
        const label = document.createElement('label');
        label.style.display = 'block';
        label.append(input, ' ', caption);
        panel.append(label);
    };
    const range = (caption: string, change: (value: number) => void) => {
        const input = document.createElement('input');
        input.type = 'range';
        input.min = '0.5';
        input.max = '2';
        input.step = '0.05';
        input.value = '1';
        input.oninput = () => change(Number(input.value));
        const label = document.createElement('label');
        label.style.display = 'block';
        label.append(caption, ' ', input);
        panel.append(label);
    };
    const select = (caption: string, choices: string[], change: (index: number) => void) => {
        const input = document.createElement('select');
        input.style.cssText = 'background:#233958;color:white;margin:3px';
        for (const choice of choices) input.add(new Option(choice));
        input.onchange = () => change(input.selectedIndex);
        const label = document.createElement('label');
        label.style.display = 'block';
        label.append(caption, ' ', input);
        panel.append(label);
    };
    checkbox('Показать жителя', true, value => { enabled = value; lastFrame = 0; });
    range('Масштаб', value => { scale = value; });
    range('Скорость', value => { speed = value; });
    select('Направление', ['По маршруту', ...DIRECTIONS.map(d => d.label)], i => { override = i - 1; });
    select('Анимация', ['По маршруту', 'IDLE', 'WALK'], i => { mode = (['auto', 'idle', 'walk'] as const)[i]; });
    checkbox('Маршрут', false, value => { showRoute = value; });
    checkbox('Точка привязки', false, value => { showAnchor = value; });
    const status = document.createElement('div');
    status.setAttribute('role', 'status');
    panel.append(status);
    if (debug) document.body.append(panel);
    let previousStatus = '';

    return {
        dispose: () => panel.remove(),
        position: () => position,
        details: () => details,
        hitTest: (x: number, y: number) => Boolean(hitBox && x >= hitBox.x &&
            x <= hitBox.x + hitBox.width && y >= hitBox.y && y <= hitBox.y + hitBox.height),
        suspend: () => { position = undefined; hitBox = undefined; lastFrame = 0; },
        frame(ctx: CanvasRenderingContext2D, f: Frame): Render | undefined {
            position = undefined;
            hitBox = undefined;
            if (!enabled) { lastFrame = 0; return; }
            const key = `${f.center.x},${f.center.y}`;
            if (homeKey !== key) {
                route = []; nextSearch = 0; homeKey = key;
                home = undefined; trips = 0; recent.length = 0; origin = originName;
            }
            if (!route.length && f.now >= nextSearch) {
                route = findDemoRoute(f.center, f.walkable, f);
                home = route[0];
                describe(f);
                segment = 0;
                distance = 0;
                nextSearch = f.now + 1000;
                waitUntil = f.now + Math.random() * 600;
            }
            const message = route.length ? '' : 'Нужны соседние свободные тротуары';
            if (message !== previousStatus) {
                status.textContent = message;
                previousStatus = message;
            }
            const dt = lastFrame ? Math.min(0.05, Math.max(0, (f.now - lastFrame) / 1000)) : 0;
            lastFrame = f.now;
            if (!route.length) return;
            let a = route[segment];
            let b = route[segment + 1];
            const replan = () => {
                route = planWalk(a, f.walkable, trips % 4 === 3 ? home : undefined, recent, Math.random, { ...f, goals: f.goals?.filter(g => g.name !== origin) });
                if (!route.length) route = [a];
                segment = 0;
                distance = 0;
                b = route[1];
                describe(f);
                nextSearch = f.now + 2000;
            };
            // Only the current edge can affect movement. A distant edit must not teleport the actor.
            if (b && (!f.walkable(b.x, b.y) || (f.canStep && !f.canStep(a, b)))) {
                distance = 0;
                replan();
            }
            if (!b && f.now >= waitUntil && f.now >= nextSearch) replan();
            let moving = mode === 'auto' && override < 0 && f.now >= waitUntil && Boolean(b);
            let paceFactor = 1;
            if (moving && b) {
                direction = DIRECTIONS.findIndex(d => d.x === b!.x - a.x && d.y === b!.y - a.y);
                const wa = f.nodeWorld?.(a) ?? a, wb = f.nodeWorld?.(b) ?? b;
                const length = Math.hypot(wb.x - wa.x, wb.y - wa.y);
                // Natural ease-in on start and ease-out on arrival so movement feels human
                const atStart = segment === 0 && distance < 0.4;
                const atEnd = segment === route.length - 2 && distance > 0.6;
                if (atStart) paceFactor = 0.55 + 0.45 * (distance / 0.4);
                else if (atEnd) paceFactor = 0.55 + 0.45 * ((1 - distance) / 0.4);
                distance += dt * TILE_SPEED * speed * paceFactor / Math.max(.01, length);
                if (distance >= 1) {
                    const leftover = (distance - 1) * length;
                    segment++;
                    a = route[segment];
                    b = route[segment + 1];
                    const nextA = f.nodeWorld?.(a) ?? a;
                    const nextB = b ? (f.nodeWorld?.(b) ?? b) : nextA;
                    distance = b ? leftover / Math.max(.01, Math.hypot(nextB.x-nextA.x,nextB.y-nextA.y)) : 0;
                    if (!b) {
                        trips++;
                        origin = details.to;
                        recent.push(`${a.x},${a.y}`);
                        if (recent.length > 8) recent.shift();
                        distance = 0;
                        waitUntil = f.now + 1400 + Math.random() * 1800;
                        moving = false;
                    }
                }
            }
            details.status = moving ? 'Идёт' : b ? 'Отдыхает' : 'На месте';
            const clip = mode === 'walk' || moving ? 'walk' : 'idle';
            if (clip !== lastClip) phase = 0;
            lastClip = clip;
            phase = (phase + dt * 28 * (clip === 'walk' ? speed * paceFactor : 1)) % FRAMES[clip];
            const row = override >= 0 ? override : Math.max(0, direction);
            const index = row * FRAMES[clip] + Math.floor(phase);
            const wa = f.nodeWorld?.(a) ?? a, wb = b ? (f.nodeWorld?.(b) ?? b) : wa;
            let x = wa.x + (wb.x - wa.x) * distance;
            let y = wa.y + (wb.y - wa.y) * distance;
            // Subtle corner rounding when turning 90 degrees onto the next segment
            const cNext = route[segment + 2];
            if (moving && b && cNext && distance > 0.72) {
                const wc = f.nodeWorld?.(cNext) ?? cNext;
                const d1x = wb.x - wa.x, d1y = wb.y - wa.y;
                const d2x = wc.x - wb.x, d2y = wc.y - wb.y;
                if (d1x * d2y - d1y * d2x !== 0) {
                    const blend = (distance - 0.72) / 0.28;
                    x += d2x * 0.14 * blend * blend;
                    y += d2y * 0.14 * blend * blend;
                }
            }
            position = { x, y };
            const projected = f.projectPoint?.(position) ?? position;
            const px = (projected.x - projected.y) * f.halfW;
            const py = (projected.x + projected.y) * f.halfH;
            const tierCfg = TIER_FILTER[tier];
            const unit = CELL_HEIGHT_AT_BASE_ZOOM / CELL_HEIGHT * f.halfW / 128 * scale * tierCfg.scale;
            const baseImage = sprites[clip];
            const image = getTierSprite(baseImage, clip, tier);
            if (baseImage.naturalWidth) hitBox = { x: px - 14 * unit, y: py - 60 * unit, width: 28 * unit, height: 62 * unit };
            const drawRoute = () => {
                if (!showRoute) return;
                ctx.save();
                ctx.beginPath();
                route.forEach((p, i) => {
                    const world = f.nodeWorld?.(p) ?? p;
                    const v = f.projectPoint?.(world) ?? world;
                    const sx = (v.x - v.y) * f.halfW;
                    const sy = (v.x + v.y) * f.halfH;
                    if (i) ctx.lineTo(sx, sy);
                    else ctx.moveTo(sx, sy);
                });
                ctx.strokeStyle = '#75edff';
                ctx.lineWidth = 2;
                ctx.stroke();
                ctx.restore();
            };
            return {
                depth: projected.x + projected.y,
                drawRoute,
                draw: () => {
                    if (!baseImage.naturalWidth) return;
                    ctx.save();
                    ctx.translate(px, py);
                    ctx.scale(unit, unit);
                    ctx.beginPath();
                    ctx.ellipse(0, 0, 8, 3, 0, 0, Math.PI * 2);
                    ctx.fillStyle = 'rgba(15,22,25,.23)';
                    ctx.fill();
                    ctx.drawImage(image,
                        index % COLUMNS * CELL_WIDTH, Math.floor(index / COLUMNS) * CELL_HEIGHT,
                        CELL_WIDTH, CELL_HEIGHT, -CELL_WIDTH / 2, -ANCHOR_Y, CELL_WIDTH, CELL_HEIGHT);
                    if (tierCfg.accent) {
                        ctx.fillStyle = tierCfg.accent;
                        ctx.beginPath();
                        ctx.arc(0, -56, 2.2, 0, Math.PI * 2);
                        ctx.fill();
                    }
                    if (showAnchor) {
                        ctx.fillStyle = '#ff4a77';
                        ctx.fillRect(-2, -2, 4, 4);
                    }
                    ctx.restore();
                },
            };
        },
        setTier(nextTier: ResidentTier, nextName?: string) {
            tier = nextTier;
            if (nextName) originName = nextName;
        },
    };
}

export type CrowdRenderItem = Render & { id: string };

export function createPedestrianCrowd(debug = false, maxResidents = 25) {
    const actors = new Map<string, ReturnType<typeof createPedestrianDemo>>();
    let selectedId = 'town-hall-resident';

    return {
        dispose: () => {
            actors.forEach(a => a.dispose());
            actors.clear();
        },
        suspend: () => {
            actors.forEach(a => a.suspend());
        },
        position: (id?: string) => actors.get(id || selectedId)?.position(),
        details: (id?: string) => actors.get(id || selectedId)?.details(),
        hitTest: (x: number, y: number): string | null => {
            for (const [id, actor] of actors) {
                if (actor.hitTest(x, y)) {
                    selectedId = id;
                    return id;
                }
            }
            return null;
        },
        frame(
            ctx: CanvasRenderingContext2D,
            homes: ResidentHomeSpec[],
            baseFrame: Omit<Frame, 'center'>,
        ): CrowdRenderItem[] {
            const activeIds = new Set<string>();
            const limited = homes.slice(0, maxResidents);
            for (let i = 0; i < limited.length; i++) {
                activeIds.add(limited[i].id);
            }
            for (const [id, actor] of actors) {
                if (!activeIds.has(id)) {
                    actor.dispose();
                    actors.delete(id);
                }
            }
            const renders: CrowdRenderItem[] = [];
            for (let i = 0; i < limited.length; i++) {
                const h = limited[i];
                let actor = actors.get(h.id);
                if (!actor) {
                    actor = createPedestrianDemo(i === 0 ? debug : false, h.tier, h.name);
                    actors.set(h.id, actor);
                } else {
                    actor.setTier(h.tier, h.name);
                }
                const r = actor.frame(ctx, { ...baseFrame, center: { x: h.x * 2, y: h.y * 2 } });
                if (r) renders.push({ ...r, id: h.id });
            }
            renders.sort((a, b) => a.depth - b.depth);
            return renders;
        },
    };
}

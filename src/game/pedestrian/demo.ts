type Point = { x: number; y: number };
export type ResidentGoal = { point: Point; name: string; task: string };
export type ResidentDetails = { from: string; to: string; task: string; status: string };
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
const TILE_SPEED = 0.19;
const FRAMES = { idle: 180, walk: 60 } as const;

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
        for (let dy = -radius; dy <= radius; dy++) {
            for (let dx = -radius; dx <= radius; dx++) {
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

export function createPedestrianDemo(debug = false) {
    let position: Point | undefined;
    let hitBox: { x: number; y: number; width: number; height: number } | undefined;
    let homeKey = "";
    let details: ResidentDetails = { from: 'Главное здание', to: 'Выбор маршрута', task: 'Прогулка', status: 'Ожидает' };
    let origin = 'Главное здание';
    const describe = (f: Frame) => {
        const end = route.at(-1);
        const goal = f.goals?.find(g => end && g.point.x === end.x && g.point.y === end.y);
        const returning = end && home && end.x === home.x && end.y === home.y;
        details = { from: origin, to: returning ? 'Главное здание' : goal?.name ?? 'Прогулка по кварталу',
            task: returning ? 'Вернуться домой' : goal?.task ?? 'Прогуляться', status: 'Идёт' };
    };
    const sprites = { idle: new Image(), walk: new Image() };
    sprites.idle.src = '/pedestrian-demo/idle.webp';
    sprites.walk.src = '/pedestrian-demo/walk.webp';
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
                home = undefined; trips = 0; recent.length = 0; origin = 'Главное здание';
            }
            if (!route.length && f.now >= nextSearch) {
                route = findDemoRoute(f.center, f.walkable, f);
                home = route[0];
                describe(f);
                segment = 0;
                distance = 0;
                nextSearch = f.now + 1000;
                waitUntil = f.now + 2500;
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
            if (moving && b) {
                direction = DIRECTIONS.findIndex(d => d.x === b!.x - a.x && d.y === b!.y - a.y);
                const wa = f.nodeWorld?.(a) ?? a, wb = f.nodeWorld?.(b) ?? b;
                const length = Math.hypot(wb.x - wa.x, wb.y - wa.y);
                distance += dt * TILE_SPEED * speed / Math.max(.01, length);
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
                        waitUntil = f.now + 2000 + Math.random() * 2000;
                        moving = false;
                    }
                }
            }
            details.status = moving ? 'Идёт' : b ? 'Отдыхает' : 'На месте';
            const clip = mode === 'walk' || moving ? 'walk' : 'idle';
            if (clip !== lastClip) phase = 0;
            lastClip = clip;
            phase = (phase + dt * 30 * (clip === 'walk' ? speed : 1)) % FRAMES[clip];
            const row = override >= 0 ? override : Math.max(0, direction);
            const index = row * FRAMES[clip] + Math.floor(phase);
            const wa = f.nodeWorld?.(a) ?? a, wb = b ? (f.nodeWorld?.(b) ?? b) : wa;
            const x = wa.x + (wb.x - wa.x) * distance;
            const y = wa.y + (wb.y - wa.y) * distance;
            position = { x, y };
            const projected = f.projectPoint?.(position) ?? position;
            const px = (projected.x - projected.y) * f.halfW;
            const py = (projected.x + projected.y) * f.halfH;
            const unit = CELL_HEIGHT_AT_BASE_ZOOM / CELL_HEIGHT * f.halfW / 128 * scale;
            const image = sprites[clip];
            if (image.naturalWidth) hitBox = { x: px - 14 * unit, y: py - 60 * unit, width: 28 * unit, height: 62 * unit };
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
                    if (!image.naturalWidth) return;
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
                    if (showAnchor) {
                        ctx.fillStyle = '#ff4a77';
                        ctx.fillRect(-2, -2, 4, 4);
                    }
                    ctx.restore();
                },
            };
        },
    };
}

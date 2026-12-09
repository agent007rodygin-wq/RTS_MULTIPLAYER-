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

const TIER_FILTER: Record<ResidentTier, { filter: string; scale: number; label: string }> = {
    poor: { filter: 'saturate(0.32) brightness(0.76) sepia(0.32)', scale: 0.94, label: 'Бедняк (оборванная одежда)' },
    worker: { filter: 'saturate(0.85) hue-rotate(15deg) brightness(0.95)', scale: 0.98, label: 'Горожанин (простая одежда)' },
    bourgeois: { filter: 'saturate(1.12) hue-rotate(-14deg) brightness(1.03)', scale: 1.01, label: 'Зажиточный житель' },
    noble: { filter: 'saturate(1.35) contrast(1.08) brightness(1.06)', scale: 1.06, label: 'Знать (роскошный наряд)' },
    mayor: { filter: 'none', scale: 1.03, label: 'Житель ратуши' },
};

export type ResidentDialog = {
    id: string;
    title: string;
    subtitle: string;
    lines: Array<{ speaker: string; text: string }>;
    expiresAt: number;
};

const DIALOG_SCRIPTS: Array<{
    tiers?: [ResidentTier, ResidentTier];
    preview: string;
    lines: (a: string, b: string) => Array<{ speaker: string; text: string }>;
}> = [
    {
        tiers: ['poor', 'noble'],
        preview: 'Ох и наряды нынче...',
        lines: (a, b) => [
            { speaker: a, text: 'Здравствуйте! Какой у вас шикарный кафтан, сразу видно — из богатого квартала!' },
            { speaker: b, text: 'Благодарю, сосед. Город процветает, скоро и ваш район преобразится!' },
            { speaker: a, text: 'Вашими бы словами да казну пополнить!' },
        ],
    },
    {
        preview: 'Видели новую постройку?',
        lines: (a, b) => [
            { speaker: a, text: 'Добрый день! Вы уже видели, как разросся наш квартал за последнее время?' },
            { speaker: b, text: 'Да, мостовые уложили отлично — гулять одно удовольствие.' },
            { speaker: a, text: 'Главное, чтобы полиция за порядком следила!' },
        ],
    },
    {
        preview: 'Урожай на грядках поспел!',
        lines: (a, b) => [
            { speaker: a, text: 'Слышали? На грядках опять отличный урожай — тыквы и грибы так и прут.' },
            { speaker: b, text: 'Это точно, только успевай собирать, пока соседи не пригляделись!' },
            { speaker: a, text: 'Ну, удачного дня, загляну ещё в центр!' },
        ],
    },
    {
        preview: 'Куда путь держите?',
        lines: (a, b) => [
            { speaker: a, text: 'Приветствую! Спешите по делам или просто на прогулку?' },
            { speaker: b, text: 'Прогуливаюсь по району, любуюсь архитектурой. А вы?' },
            { speaker: a, text: 'Иду домой отдохнуть, удачной дороги!' },
        ],
    },
];

type OutfitSpec = {
    coat: string;
    cloak?: string;
    trim?: string;
    hat: 'none' | 'cap' | 'tophat' | 'plume';
    patch?: boolean;
};

const OUTFITS_BY_TIER: Record<ResidentTier, OutfitSpec[]> = {
    poor: [
        { coat: 'rgba(107, 91, 75, 0.55)', hat: 'none', patch: true },
        { coat: 'rgba(88, 94, 84, 0.55)', hat: 'none', patch: true },
        { coat: 'rgba(120, 88, 66, 0.52)', hat: 'none', patch: true },
    ],
    worker: [
        { coat: 'rgba(185, 48, 48, 0.62)', trim: '#fde68a', hat: 'cap' },
        { coat: 'rgba(34, 139, 78, 0.62)', trim: '#d1fae5', hat: 'none' },
        { coat: 'rgba(42, 98, 178, 0.62)', trim: '#bfdbfe', hat: 'cap' },
        { coat: 'rgba(180, 118, 32, 0.62)', trim: '#fef3c7', hat: 'none' },
    ],
    bourgeois: [
        { coat: 'rgba(136, 28, 64, 0.68)', cloak: 'rgba(104, 20, 48, 0.85)', trim: '#fbbf24', hat: 'tophat' },
        { coat: 'rgba(20, 110, 92, 0.68)', cloak: 'rgba(15, 84, 70, 0.85)', trim: '#fcd34d', hat: 'tophat' },
        { coat: 'rgba(55, 65, 145, 0.68)', cloak: 'rgba(40, 48, 112, 0.85)', trim: '#e2e8f0', hat: 'cap' },
    ],
    noble: [
        { coat: 'rgba(168, 24, 38, 0.72)', cloak: 'rgba(138, 16, 28, 0.92)', trim: '#fbbf24', hat: 'plume' },
        { coat: 'rgba(108, 38, 158, 0.72)', cloak: 'rgba(84, 24, 128, 0.92)', trim: '#fde047', hat: 'plume' },
        { coat: 'rgba(16, 122, 82, 0.72)', cloak: 'rgba(12, 94, 62, 0.92)', trim: '#fbbf24', hat: 'tophat' },
        { coat: 'rgba(28, 72, 168, 0.72)', cloak: 'rgba(20, 52, 132, 0.92)', trim: '#fcd34d', hat: 'plume' },
    ],
    mayor: [
        { coat: 'rgba(37, 99, 235, 0.72)', cloak: 'rgba(30, 64, 175, 0.92)', trim: '#fbbf24', hat: 'tophat' },
    ],
};

function pickResidentOutfit(tier: ResidentTier, seedStr: string): OutfitSpec {
    const list = OUTFITS_BY_TIER[tier] || OUTFITS_BY_TIER.worker;
    let h = 0;
    for (let i = 0; i < seedStr.length; i++) h = (h * 31 + seedStr.charCodeAt(i)) | 0;
    return list[Math.abs(h) % list.length];
}

function drawResidentOutfit(
    ctx: CanvasRenderingContext2D,
    outfit: OutfitSpec,
    dir: number,
    phase: number,
    moving: boolean,
) {
    const sway = moving ? Math.sin(phase * 0.28) * 1.6 : 0;
    const facingBack = dir === 1 || dir === 2; // СЗ or СВ (back/side-back)

    // Cloak / cape (drawn behind if facing front, over back if facing back)
    if (outfit.cloak) {
        ctx.fillStyle = outfit.cloak;
        ctx.beginPath();
        ctx.moveTo(-6, -45);
        ctx.lineTo(6, -45);
        ctx.lineTo(8 + sway, -21);
        ctx.lineTo(-8 + sway, -21);
        ctx.closePath();
        ctx.fill();
        if (outfit.trim) {
            ctx.strokeStyle = outfit.trim;
            ctx.lineWidth = 1.1;
            ctx.stroke();
        }
    }

    // Colored coat / tunic overlay on torso
    ctx.fillStyle = outfit.coat;
    ctx.beginPath();
    ctx.roundRect(-6.5, -45, 13, 17, 3);
    ctx.fill();

    // Belt or patch detail
    if (outfit.patch) {
        ctx.fillStyle = 'rgba(163, 134, 98, 0.85)';
        ctx.fillRect(facingBack ? -3 : 1, -39, 3.5, 3.5);
    } else if (outfit.trim) {
        ctx.fillStyle = outfit.trim;
        ctx.fillRect(-6, -33, 12, 1.8);
    }

    // Hat / headwear
    if (outfit.hat === 'cap') {
        ctx.fillStyle = outfit.coat.replace(/[\d.]+\)$/, '0.95)');
        ctx.beginPath();
        ctx.arc(0, -56, 5.2, Math.PI, 0);
        ctx.fill();
        ctx.fillRect(dir === 1 || dir === 2 ? -6 : -1, -56.5, 7, 1.8);
    } else if (outfit.hat === 'tophat' || outfit.hat === 'plume') {
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(-7, -56, 14, 2);
        ctx.fillRect(-4.5, -63, 9, 7);
        if (outfit.trim) {
            ctx.fillStyle = outfit.trim;
            ctx.fillRect(-4.5, -58, 9, 1.5);
        }
        if (outfit.hat === 'plume') {
            ctx.fillStyle = '#f43f5e';
            ctx.beginPath();
            ctx.ellipse(4.5, -62, 3.2, 1.6, -0.5, 0, Math.PI * 2);
            ctx.fill();
        }
    }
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
    for (let i = 0; i < points.length && points.length < 240; i++) {
        for (const d of DIRECTIONS) {
            const p = { x: points[i].x + d.x, y: points[i].y + d.y };
            const k = key(p);
            if (seen.has(k) || !walkable(p.x, p.y) || (options.canStep && !options.canStep(points[i], p))) continue;
            seen.add(k);
            points.push(p); parents.push(i); depths.push(depths[i] + 1);
            if (home && p.x === home.x && p.y === home.y) homeIndex = points.length - 1;
            if (points.length >= 240) break;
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
    let outfit: OutfitSpec = pickResidentOutfit(initialTier, homeLabel);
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
        frame(ctx: CanvasRenderingContext2D, f: Frame & {
            others?: ReadonlyArray<{ id: string; pos: Point }>;
            selfId?: string;
            pauseTalkingUntil?: number;
            faceToward?: Point;
            planBudget?: { left: number };
        }): Render | undefined {
            position = undefined;
            hitBox = undefined;
            if (!enabled) { lastFrame = 0; return; }
            const key = `${f.center.x},${f.center.y}`;
            if (homeKey !== key) {
                route = []; nextSearch = 0; homeKey = key;
                home = undefined; trips = 0; recent.length = 0; origin = originName;
            }
            if (!route.length && f.now >= nextSearch && (!f.planBudget || f.planBudget.left > 0)) {
                if (f.planBudget) f.planBudget.left--;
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
            const isTalking = Boolean(f.pauseTalkingUntil && f.now < f.pauseTalkingUntil);
            let moving = mode === 'auto' && override < 0 && f.now >= waitUntil && !isTalking && Boolean(b);
            let paceFactor = 1;
            let sideShiftX = 0;
            let sideShiftY = 0;
            if (isTalking && f.faceToward && position) {
                const fdx = f.faceToward.x - position.x;
                const fdy = f.faceToward.y - position.y;
                if (Math.abs(fdx) >= Math.abs(fdy)) direction = fdx >= 0 ? 3 : 1;
                else direction = fdy >= 0 ? 0 : 2;
            }
            if (moving && b && f.others && f.others.length > 0) {
                const wa0 = f.nodeWorld?.(a) ?? a;
                const wb0 = f.nodeWorld?.(b) ?? b;
                const curX = wa0.x + (wb0.x - wa0.x) * distance;
                const curY = wa0.y + (wb0.y - wa0.y) * distance;
                const dirV = DIRECTIONS[Math.max(0, direction)];
                for (let oi = 0; oi < f.others.length; oi++) {
                    const o = f.others[oi];
                    if (o.id === f.selfId) continue;
                    const dx = o.pos.x - curX;
                    const dy = o.pos.y - curY;
                    const dist = Math.hypot(dx, dy);
                    if (dist > 0.001 && dist < 0.42) {
                        const aheadDot = (dx * dirV.x + dy * dirV.y) / dist;
                        if (aheadDot > 0.25 && dist < 0.32) {
                            paceFactor = 0.25;
                        }
                        // Soft lateral separation so residents step around instead of overlapping
                        const push = (0.42 - dist) * 0.42;
                        sideShiftX -= (dx / dist) * push;
                        sideShiftY -= (dy / dist) * push;
                    }
                }
            }
            if (moving && b) {
                direction = DIRECTIONS.findIndex(d => d.x === b!.x - a.x && d.y === b!.y - a.y);
                const wa = f.nodeWorld?.(a) ?? a, wb = f.nodeWorld?.(b) ?? b;
                const length = Math.hypot(wb.x - wa.x, wb.y - wa.y);
                // Natural ease-in on start and ease-out on arrival so movement feels human
                const atStart = segment === 0 && distance < 0.4;
                const atEnd = segment === route.length - 2 && distance > 0.6;
                if (atStart) paceFactor *= 0.55 + 0.45 * (distance / 0.4);
                else if (atEnd) paceFactor *= 0.55 + 0.45 * ((1 - distance) / 0.4);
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
            let x = wa.x + (wb.x - wa.x) * distance + sideShiftX;
            let y = wa.y + (wb.y - wa.y) * distance + sideShiftY;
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
            const image = baseImage;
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
                    drawResidentOutfit(ctx, outfit, row, phase, moving);
                    if (showAnchor) {
                        ctx.fillStyle = '#ff4a77';
                        ctx.fillRect(-2, -2, 4, 4);
                    }
                    ctx.restore();
                },
            };
        },
        setTier(nextTier: ResidentTier, nextName?: string, seedKey?: string) {
            if (tier !== nextTier || (nextName && nextName !== originName)) {
                tier = nextTier;
                if (nextName) originName = nextName;
                outfit = pickResidentOutfit(tier, seedKey || originName);
            }
        },
        getTier: () => tier,
        getHomeLabel: () => originName,
    };
}

export type CrowdRenderItem = Render & { id: string };

type ActiveConversation = {
    dialog: ResidentDialog;
    idA: string;
    idB: string;
    preview: string;
    hitBox?: { x: number; y: number; width: number; height: number };
};

export function createPedestrianCrowd(debug = false, maxResidents = 25) {
    const actors = new Map<string, ReturnType<typeof createPedestrianDemo>>();
    const dialogCooldownUntil = new Map<string, number>();
    const conversations = new Map<string, ActiveConversation>();
    let selectedId = 'town-hall-resident';
    let dialogSeq = 0;

    return {
        dispose: () => {
            actors.forEach(a => a.dispose());
            actors.clear();
            conversations.clear();
        },
        suspend: () => {
            actors.forEach(a => a.suspend());
            conversations.clear();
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
        hitTestDialog: (x: number, y: number): ResidentDialog | null => {
            for (const conv of conversations.values()) {
                const hb = conv.hitBox;
                if (hb && x >= hb.x && x <= hb.x + hb.width && y >= hb.y && y <= hb.y + hb.height) {
                    return conv.dialog;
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
            for (const [cid, conv] of conversations) {
                if (baseFrame.now >= conv.dialog.expiresAt || !activeIds.has(conv.idA) || !activeIds.has(conv.idB)) {
                    conversations.delete(cid);
                }
            }

            // Snapshot current positions for collision avoidance and conversation pairing
            const snapshotPositions: Array<{ id: string; pos: Point }> = [];
            for (const [id, actor] of actors) {
                const p = actor.position();
                if (p) snapshotPositions.push({ id, pos: p });
            }

            // Trigger occasional conversations when two residents meet nearby
            const talkingByActor = new Map<string, { until: number; faceToward?: Point }>();
            for (const conv of conversations.values()) {
                const pA = actors.get(conv.idA)?.position();
                const pB = actors.get(conv.idB)?.position();
                talkingByActor.set(conv.idA, { until: conv.dialog.expiresAt, faceToward: pB });
                talkingByActor.set(conv.idB, { until: conv.dialog.expiresAt, faceToward: pA });
            }
            if (conversations.size < 3 && snapshotPositions.length >= 2) {
                for (let i = 0; i < snapshotPositions.length; i++) {
                    const a = snapshotPositions[i];
                    if (talkingByActor.has(a.id) || (dialogCooldownUntil.get(a.id) || 0) > baseFrame.now) continue;
                    for (let j = i + 1; j < snapshotPositions.length; j++) {
                        const b = snapshotPositions[j];
                        if (talkingByActor.has(b.id) || (dialogCooldownUntil.get(b.id) || 0) > baseFrame.now) continue;
                        const dist = Math.hypot(a.pos.x - b.pos.x, a.pos.y - b.pos.y);
                        if (dist > 0.22 && dist < 0.85) {
                            const actorA = actors.get(a.id);
                            const actorB = actors.get(b.id);
                            if (!actorA || !actorB) break;
                            const tierA = actorA.getTier();
                            const tierB = actorB.getTier();
                            const nameA = `Житель (${actorA.getHomeLabel()})`;
                            const nameB = `Житель (${actorB.getHomeLabel()})`;
                            const matched = DIALOG_SCRIPTS.find(s =>
                                s.tiers && ((s.tiers[0] === tierA && s.tiers[1] === tierB) || (s.tiers[0] === tierB && s.tiers[1] === tierA))
                            ) || DIALOG_SCRIPTS[Math.floor(Math.random() * DIALOG_SCRIPTS.length)];
                            const cid = `dlg-${++dialogSeq}`;
                            const expiresAt = baseFrame.now + 5500;
                            const conv: ActiveConversation = {
                                idA: a.id,
                                idB: b.id,
                                preview: matched.preview,
                                dialog: {
                                    id: cid,
                                    title: 'Разговор жителей',
                                    subtitle: `${actorA.getHomeLabel()} ↔ ${actorB.getHomeLabel()}`,
                                    lines: matched.lines(nameA, nameB),
                                    expiresAt,
                                },
                            };
                            conversations.set(cid, conv);
                            dialogCooldownUntil.set(a.id, baseFrame.now + 22000);
                            dialogCooldownUntil.set(b.id, baseFrame.now + 22000);
                            talkingByActor.set(a.id, { until: expiresAt, faceToward: b.pos });
                            talkingByActor.set(b.id, { until: expiresAt, faceToward: a.pos });
                            break;
                        }
                    }
                }
            }

            const renders: CrowdRenderItem[] = [];
            const planBudget = { left: 1 };
            for (let i = 0; i < limited.length; i++) {
                const h = limited[i];
                let actor = actors.get(h.id);
                if (!actor) {
                    actor = createPedestrianDemo(i === 0 ? debug : false, h.tier, h.name);
                    actor.setTier(h.tier, h.name, h.id);
                    actors.set(h.id, actor);
                } else {
                    actor.setTier(h.tier, h.name, h.id);
                }
                const talk = talkingByActor.get(h.id);
                const r = actor.frame(ctx, {
                    ...baseFrame,
                    center: { x: h.x * 2, y: h.y * 2 },
                    others: snapshotPositions,
                    selfId: h.id,
                    pauseTalkingUntil: talk?.until,
                    faceToward: talk?.faceToward,
                    planBudget,
                });
                if (r) renders.push({ ...r, id: h.id });
            }

            // Append clickable micro speech-bubble overlays for active conversations
            for (const conv of conversations.values()) {
                const pA = actors.get(conv.idA)?.position();
                const pB = actors.get(conv.idB)?.position();
                if (!pA || !pB) continue;
                const mid = { x: (pA.x + pB.x) * 0.5, y: (pA.y + pB.y) * 0.5 };
                const projected = baseFrame.projectPoint?.(mid) ?? mid;
                const sx = (projected.x - projected.y) * baseFrame.halfW;
                const sy = (projected.x + projected.y) * baseFrame.halfH - 52 * (baseFrame.halfW / 120);
                renders.push({
                    id: `bubble:${conv.dialog.id}`,
                    depth: projected.x + projected.y + 0.05,
                    drawRoute: () => {},
                    draw: () => {
                        ctx.save();
                        const text = `💬 ${conv.preview}`;
                        ctx.font = '700 11px Nunito, system-ui, sans-serif';
                        const w = Math.ceil(ctx.measureText(text).width) + 14;
                        const h = 22;
                        const bx = sx - w / 2;
                        const by = sy - h;
                        conv.hitBox = { x: bx, y: by, width: w, height: h };
                        ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
                        ctx.strokeStyle = 'rgba(30, 41, 59, 0.7)';
                        ctx.lineWidth = 1.25;
                        ctx.beginPath();
                        ctx.roundRect(bx, by, w, h, 8);
                        ctx.fill();
                        ctx.stroke();
                        ctx.fillStyle = '#0f172a';
                        ctx.textAlign = 'center';
                        ctx.textBaseline = 'middle';
                        ctx.fillText(text, sx, by + h / 2);
                        ctx.restore();
                    },
                });
            }

            renders.sort((a, b) => a.depth - b.depth);
            return renders;
        },
    };
}

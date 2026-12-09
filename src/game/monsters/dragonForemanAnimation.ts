import atlas from './dragonForemanSprites.json';

const base = '/animation/monsters/дракон-бригадир';
export const dragonForemanPortrait = `${base}/portrait.webp`;
export const dragonForemanAtlasUrls = Object.values(atlas.views).flatMap(view =>
    Object.values(view.clips).map(clip => `${base}/${clip.file}`)
);
const stewardBase = '/animation/monsters/bone-steward';
// Foot contact points measured on the packed atlas cells, in idle/walk/collect order.
const stewardPivots = {
    'down-left': [[135, 273], [163, 270], [159, 266]],
    'down-right': [[173, 269], [157, 270], [161, 266]],
    'up-left': [[160, 276], [160, 276], [154, 276]],
    'up-right': [[159, 276], [159, 276], [166, 276]],
};
export const boneStewardPortraitPivot = [133, 225];

const stewardViews = Object.fromEntries(Object.keys(atlas.views).map(view => {
    const pivots = stewardPivots[view as keyof typeof stewardPivots];
    const count = view.startsWith('up-') ? 4 : 16;
    const clip = (action: string, frameMs: number, pivot: number[]) => ({
        file: `${view}-${action}-atlas.webp`, count, columns: 4, frameMs, pivot,
    });
    return [view, { clips: { idle: clip('idle', count === 4 ? 240 : 95, pivots[0]),
        walk: clip('walk', atlas.stepMs / count, pivots[1]), shout: clip('steal', count === 4 ? 190 : 110, pivots[2]) } }];
})) as Record<keyof typeof atlas.views, { clips: Record<'idle' | 'walk' | 'shout', { file: string; count: number; columns: number; frameMs: number; pivot?: number[] }> }>;
export const boneStewardAtlasUrls = Object.values(stewardViews).flatMap(view =>
    Object.values(view.clips).map(clip => `${stewardBase}/${clip.file}`)
);

export const DRAGON_FOREMAN_RENDER_SCALE = 2 / 3;
export const DRAGON_FOREMAN_STEP_MS = atlas.stepMs;
export const dragonForemanFrameSize = atlas.frameSize;
export const dragonForemanPivot = atlas.pivot;

type Direction = { dx: number; dy: number };
type Motion = { startedAt: number; direction: Direction | null };

function viewFor(direction?: Direction | null, views = atlas.views as typeof stewardViews) {
    if (!direction || (!direction.dx && !direction.dy)) return views['down-left'];
    if (Math.abs(direction.dx) >= Math.abs(direction.dy)) {
        return direction.dx > 0 ? views['down-right'] : views['up-left'];
    }
    return direction.dy > 0 ? views['down-left'] : views['up-right'];
}

export function resolveDragonForemanFrame(
    now: number, motion?: Motion | null, attackAt = 0, attackDirection?: Direction, facing?: Direction, steward = false, idleOnly = false,
) {
    const views: typeof stewardViews = steward ? stewardViews : atlas.views;
    const attack = viewFor(attackDirection || facing, views).clips.shout;
    const attackElapsed = now - attackAt;
    const moveElapsed = now - (motion?.startedAt || 0);
    const walking = !!motion?.direction && motion.startedAt > 0 && moveElapsed >= 0 && moveElapsed < atlas.stepMs;
    const shouting = attackAt > 0 && attackElapsed >= 0 && attackElapsed < attack.count * attack.frameMs;
    const idle = viewFor(facing || motion?.direction, views).clips.idle;
    const clip: (typeof stewardViews)['down-left']['clips']['idle'] = idleOnly ? idle : walking ? viewFor(motion.direction, views).clips.walk : shouting ? attack : idle;
    const elapsed = idleOnly ? now : walking ? moveElapsed : shouting ? attackElapsed : now;
    const index = Math.floor(elapsed / clip.frameMs) % clip.count;
    const remaining = walking ? 1 - moveElapsed / atlas.stepMs : 0;
    return {
        url: `${steward ? stewardBase : base}/${clip.file}`,
        sourceX: (index % clip.columns) * atlas.frameSize[0],
        sourceY: Math.floor(index / clip.columns) * atlas.frameSize[1],
        pivot: clip.pivot,
        offsetX: -(motion?.direction?.dx || 0) * remaining,
        offsetY: -(motion?.direction?.dy || 0) * remaining,
    };
}

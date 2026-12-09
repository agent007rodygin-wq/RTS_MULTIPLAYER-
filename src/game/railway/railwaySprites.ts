import type { RailwayLoad } from './railwayVehicle';

const frameSize = 512;
const columns = 8;
const engineFrame = { x: 112, y: 164, width: 288, height: 248, sheetTop: 0 };
const wagonFrame = { x: 140, y: 236, width: 232, height: 168, sheetTop: 1984 };
const directionCount = 16;
const wheelFrames = 4;
const displayedSize = 117;
const groundAnchor = 372;
const rows = { oil: 5, ore: 6, wood: 7, fuel: 8 };

let atlas: HTMLImageElement | undefined;

export function drawRailwaySprite(
    ctx: CanvasRenderingContext2D,
    dx: number,
    dy: number,
    engine: boolean,
    load: RailwayLoad,
    wheelAngle: number,
) {
    if (!atlas) {
        atlas = new Image();
        atlas.src = '/animation/railway/prototype-3d-weathered-v3.webp';
    }
    if (!atlas.complete || !atlas.naturalWidth) return false;

    const direction = Math.round(Math.atan2(dy, dx) / (2 * Math.PI) * directionCount);
    const column = (direction + directionCount) % directionCount;
    const wheelFrame = Math.floor(wheelAngle / (2 * Math.PI) * wheelFrames);
    const row = engine ? (wheelFrame % wheelFrames + wheelFrames) % wheelFrames : load ? rows[load] - 4 : 0;
    const frame = engine ? engineFrame : wagonFrame;
    const cropScale = displayedSize / frameSize;
    const strip = row * 2 + Math.floor(column / columns);
    ctx.fillStyle = 'rgba(18,22,15,.28)';
    ctx.beginPath();
    ctx.ellipse(0, 1, engine ? 28 : 23, 7, 0, 0, 2 * Math.PI);
    ctx.fill();
    ctx.drawImage(atlas, column % columns * frame.width, frame.sheetTop + strip * frame.height, frame.width, frame.height,
        (frame.x - frameSize / 2) * cropScale, (frame.y - groundAnchor) * cropScale,
        frame.width * cropScale, frame.height * cropScale);
    return true;
}

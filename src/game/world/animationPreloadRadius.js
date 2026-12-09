export function animationPreloadRadius(viewWidth, viewHeight, zoom, tileWidth, tileHeight) {
    const scaledWidth = tileWidth * zoom;
    const scaledHeight = tileHeight * zoom;
    if (scaledWidth <= 0 || scaledHeight <= 0) return 0;

    // Match the sprite-culling safety margins in App.draw, then leave room
    // for camera movement before the next 750 ms preload check.
    const marginX = Math.max(scaledWidth * 2, 500 * zoom);
    const marginTop = Math.max(scaledHeight * 6, 800 * zoom);
    const marginBottom = Math.max(scaledHeight * 2, 250 * zoom);
    const halfX = viewWidth / 2 + marginX;
    const halfY = viewHeight / 2 + Math.max(marginTop, marginBottom);
    return Math.ceil(halfX / scaledWidth + halfY / scaledHeight + 12);
}

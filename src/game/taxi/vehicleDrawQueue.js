// Vehicle simulation is updated once per frame before the scenery pass.
// Delay only painting, so cars share the same depth order as buildings.
export function createVehicleDrawQueue() {
    const entries = [];
    let next = 0;
    let sorted = false;
    return {
        add(depth, paint) {
            entries.push({ depth, paint });
            sorted = false;
        },
        drawUntil(depth) {
            if (!sorted) {
                entries.sort((a, b) => a.depth - b.depth);
                sorted = true;
            }
            while (next < entries.length && entries[next].depth <= depth) {
                entries[next++].paint();
            }
        },
    };
}

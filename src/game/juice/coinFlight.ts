type CoinOrigin = { x: number; y: number; size: number };
const maxFlights = 64;
const activeFlights = new Set<() => void>();

export function flyCollectedCoins(origin: CoinOrigin, amount: number, imageUrl: string) {
    if (!Number.isFinite(amount) || amount <= 0 || typeof document === 'undefined' ||
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    const iconTarget = document.querySelector('[data-coin-balance-target]')?.getBoundingClientRect();
    const amountTarget = document.querySelector('[data-coin-amount-target]')?.getBoundingClientRect();
    if (!iconTarget?.width || !amountTarget?.width) return;
    const size = Math.max(32, origin.size);
    if (origin.x < -size || origin.y < -size ||
        origin.x > window.innerWidth + size || origin.y > window.innerHeight + size) return;
    const startX = Math.max(size / 2, Math.min(window.innerWidth - size / 2, origin.x));
    const startY = Math.max(size / 2, Math.min(window.innerHeight - size / 2, origin.y));

    const layer = document.createElement('div');
    layer.setAttribute('aria-hidden', 'true');
    layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:60;';
    if (typeof layer.animate !== 'function') return;

    const coin = document.createElement('img');
    coin.src = imageUrl;
    coin.alt = '';
    coin.style.cssText = `width:${size}px;height:${size}px;object-fit:contain;`;
    const label = document.createElement('span');
    label.textContent = String(amount);
    label.style.cssText = `font:800 ${Math.max(20, Math.round(size * .55))}px Nunito,sans-serif;color:#ffe58a;white-space:nowrap;text-shadow:0 1px 2px #171007,1px 0 #171007,-1px 0 #171007;`;
    layer.append(coin, label);
    document.body.append(layer);

    const remove = () => {
        layer.remove();
        activeFlights.delete(remove);
    };
    if (activeFlights.size >= maxFlights) activeFlights.values().next().value?.();
    activeFlights.add(remove);

    const animate = (element: HTMLElement, x: number, target: DOMRect, spins: boolean) => {
        element.style.position = 'absolute';
        element.style.left = `${x}px`;
        element.style.top = `${startY}px`;
        const dx = target.left + target.width / 2 - x;
        const dy = target.top + target.height / 2 - startY;
        return element.animate([
            { transform: 'translate(-50%,-50%)' },
            { transform: `translate(-50%,-50%) translate(${dx * .4}px,${dy * .4 - 22}px) ${spins ? 'rotateY(360deg)' : ''}`, offset: .4 },
            { transform: `translate(-50%,-50%) translate(${dx}px,${dy}px) ${spins ? 'rotateY(720deg)' : ''}`, opacity: .9 },
        ], { duration: 1500, easing: 'ease-in-out', fill: 'forwards' });
    };

    animate(coin, startX, iconTarget, true);
    const labelX = startX + size / 2 + 3 + label.getBoundingClientRect().width / 2;
    const labelFlight = animate(label, labelX, amountTarget, false);
    labelFlight.finished.then(remove, remove);
}

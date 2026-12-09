// Shared browser compatibility controller, loaded independently of the game bundle.
export async function toggleFullscreen(doc = document) {
    try {
        if (doc.fullscreenElement || doc.webkitFullscreenElement) {
            const exit = doc.exitFullscreen || doc.webkitExitFullscreen;
            if (!exit) return 'unsupported';
            await exit.call(doc);
            return 'exited';
        }
        const win = doc.defaultView;
        if (win && (win.navigator?.standalone || win.matchMedia?.('(display-mode: standalone)')?.matches || win.matchMedia?.('(display-mode: fullscreen)')?.matches)) return 'standalone';
        const root = doc.documentElement;
        const request = root.requestFullscreen || root.webkitRequestFullscreen || root.webkitRequestFullScreen;
        if (!request) return 'unsupported';
        await request.call(root);
        return 'entered';
    } catch (_) {
        return 'failed';
    }
}

function showFullscreenHelp(doc, failed) {
    if (doc.getElementById('game-fullscreen-help')) return;
    const previousFocus = doc.activeElement;
    const overlay = doc.createElement('div');
    overlay.id = 'game-fullscreen-help';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;padding:20px;background:rgba(0,0,0,.7);font-family:system-ui,sans-serif';
    overlay.innerHTML = '<section role="dialog" aria-modal="true" aria-labelledby="fullscreen-help-title" style="width:min(380px,100%);max-height:85dvh;overflow:auto;padding:20px;border:1px solid #54789c;border-radius:16px;background:#11283e;color:#eef6ff;font-size:14px;line-height:1.5"><h2 id="fullscreen-help-title" style="margin:0 0 12px;font-size:18px">Игра на весь экран</h2><p style="margin:0 0 12px">' +
        (failed ? 'Браузер отклонил переход в полный экран.' : 'Этот браузер не поддерживает полноэкранный режим для игры в обычной вкладке.') +
        '</p><p style="margin:0 0 16px">На iPhone откройте меню Safari <b>«Поделиться» → «На экран «Домой»»</b>, добавьте игру и запускайте её с нового значка. Если доступен переключатель «Открывать как веб-приложение», включите его.</p><button type="button" style="width:100%;min-height:44px;border:0;border-radius:8px;background:#2563eb;color:white;font-size:15px">Понятно</button></section>';
    const close = () => {
        overlay.remove();
        doc.removeEventListener('keydown', onKey);
        previousFocus?.focus?.();
    };
    const onKey = (event) => { if (event.key === 'Escape') close(); };
    overlay.addEventListener('click', event => { if (event.target === overlay) close(); });
    overlay.querySelector('button').addEventListener('click', close);
    doc.addEventListener('keydown', onKey);
    doc.body.appendChild(overlay);
    overlay.querySelector('button').focus();
}

export function installFullscreenControl(doc = document) {
    // Capture before React so older bundles cannot call a missing API.
    const handler = async (event) => {
        const button = event.target?.closest?.('button[aria-label="Toggle fullscreen"]');
        if (!button || button.disabled) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        const result = await toggleFullscreen(doc);
        if (result === 'unsupported' || result === 'failed') showFullscreenHelp(doc, result === 'failed');
    };
    doc.addEventListener('click', handler, true);
    return () => doc.removeEventListener('click', handler, true);
}

if (typeof document !== 'undefined') installFullscreenControl(document);

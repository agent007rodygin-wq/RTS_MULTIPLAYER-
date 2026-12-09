export function normalizeAppearance(value) {
    return {opacity:Number.isFinite(value?.opacity)?Math.max(0,Math.min(1,value.opacity)):.94,
        blur:Number.isFinite(value?.blur)?Math.max(0,Math.min(16,value.blur)):0};
}
export function readAppearance(key) {
    try { return normalizeAppearance(JSON.parse(localStorage.getItem('private-chat-appearance:'+key)||'null')); }
    catch { return normalizeAppearance(null); }
}
export function saveAppearance(key, value) {
    try { localStorage.setItem('private-chat-appearance:'+key,JSON.stringify(normalizeAppearance(value))); } catch {}
}
export function chatSurfaceStyle(value, collapsed) {
    const {opacity,blur}=normalizeAppearance(value);
    return {background:`linear-gradient(to bottom,rgba(17,24,39,${opacity}),rgba(3,7,18,${opacity}),rgba(0,0,0,${opacity}))`,
        borderColor:`rgba(168,85,247,${.5*opacity})`,backdropFilter:!collapsed&&blur?`blur(${blur}px)`:'none',
        WebkitBackdropFilter:!collapsed&&blur?`blur(${blur}px)`:'none'};
}

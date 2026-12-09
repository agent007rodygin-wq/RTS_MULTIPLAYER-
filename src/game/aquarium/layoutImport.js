/* Only visual placement data from the original editor export may enter local state. */
window.AquariumLayoutImport = (() => {
    const uiIds = new Set(['title_cluster','pill_coins','pill_crystals','pill_fish','pill_coll',
        'pill_satiety','btn_help','btn_settings','btn_shop','btn_collection','baitbar']);
    const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
    function number(source, key, target, low, high) {
        if (source[key] === undefined) return;
        if (typeof source[key] !== 'number' || !Number.isFinite(source[key]) || source[key] < low || source[key] > high)
            throw new Error('Некорректное значение '+key+'.');
        target[key] = source[key];
    }
    function flag(source, key, target) {
        if (source[key] === undefined) return;
        if (typeof source[key] !== 'boolean') throw new Error('Некорректное значение '+key+'.');
        target[key] = source[key];
    }
    function rock(value) {
        if (!isObject(value)) throw new Error('Некорректные настройки скалы.');
        const result = {};
        number(value,'anchorX',result,-.5,1.5);
        number(value,'baseFrac',result,0,1.5);
        number(value,'scale',result,.35,2.4);
        number(value,'z',result,1,6);
        flag(value,'flip',result);
        flag(value,'hidden',result);
        return result;
    }
    function objects(value, allowed) {
        if (!Array.isArray(value) || value.length > 80) throw new Error('Некорректный список объектов.');
        const seen = new Set();
        return value.map(item => {
            if (!isObject(item) || typeof item.uid !== 'string' || !/^[\w-]{1,80}$/.test(item.uid) ||
                seen.has(item.uid) || typeof item.type !== 'string' || !allowed.includes(item.type))
                throw new Error('Неизвестный объект или повторяющийся идентификатор.');
            seen.add(item.uid);
            const result = {uid:item.uid,type:item.type};
            for (const key of ['anchorX','anchorY','anchorU','anchorV','baseFrac','hFrac','hRock','depth'])
                number(item,key,result,-1,2);
            number(item,'scale',result,.35,2.4);
            number(item,'z',result,1,6);
            flag(item,'flip',result);
            if (item.kind !== undefined) {
                if (!['free','rock','sand'].includes(item.kind)) throw new Error('Неизвестный тип размещения.');
                result.kind = item.kind;
            }
            if (item.rock !== undefined) {
                if (!['left','right'].includes(item.rock)) throw new Error('Неизвестная скала.');
                result.rock = item.rock;
            }
            if (item.fx !== undefined) {
                if (!isObject(item.fx)) throw new Error('Некорректный световой эффект.');
                const fx = {};
                number(item.fx,'sd',fx,-100,100);
                number(item.fx,'sdel',fx,-100,100);
                if (item.fx.glints !== undefined) {
                    if (!Array.isArray(item.fx.glints) || item.fx.glints.length > 20)
                        throw new Error('Некорректные блики.');
                    fx.glints = item.fx.glints.map(glint => {
                        if (!isObject(glint)) throw new Error('Некорректный блик.');
                        const safe = {};
                        for (const key of ['l','t','w','h','rot','d','del','o'])
                            number(glint,key,safe,-1000,1000);
                        return safe;
                    });
                }
                result.fx = fx;
            }
            return result;
        });
    }
    function parse(text, types) {
        if (typeof text !== 'string' || text.length > 250000) throw new Error('Файл расстановки слишком большой.');
        let data;
        try { data = JSON.parse(text); } catch { throw new Error('Вставьте JSON из кнопки «Экспорт».'); }
        if (!isObject(data)) throw new Error('Некорректный формат расстановки.');
        const result = {};
        if (data.rocksLayout !== undefined) {
            const rocks = data.rocksLayout;
            if (!Array.isArray(rocks) && !isObject(rocks)) throw new Error('Некорректные настройки скал.');
            result.rocksLayout = {left:rock(Array.isArray(rocks) ? rocks[0] : rocks.left),
                right:rock(Array.isArray(rocks) ? rocks[1] : rocks.right)};
        }
        for (const [field,allowed] of [['plantsDecor',types.plants],['crystalsDecor',types.crystals],['coralsDecor',types.corals]])
            if (data[field] !== undefined) result[field] = objects(data[field],allowed);
        if (data.uiLayout !== undefined) {
            if (!isObject(data.uiLayout)) throw new Error('Некорректная расстановка интерфейса.');
            const ui = {};
            for (const [id,item] of Object.entries(data.uiLayout)) {
                if (!uiIds.has(id) || !isObject(item)) throw new Error('Неизвестный элемент интерфейса.');
                const config = {};
                number(item,'xPct',config,-.1,.95);
                number(item,'yPct',config,-.05,.95);
                number(item,'scale',config,.35,2.4);
                ui[id] = config;
            }
            result.uiLayout = ui;
        }
        if (!Object.keys(result).length) throw new Error('В экспорте нет расстановки объектов.');
        return result;
    }
    return {parse};
})();

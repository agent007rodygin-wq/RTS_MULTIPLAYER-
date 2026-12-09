import { useEffect, useId, useRef } from 'react';
import type { Building, ResourceInfo } from '../../../types';
import { BuildingType } from '../../../types';
import { constructionBuildingName, constructionItemName } from './buildMenuLanguage';
import { useBuildingDetailLanguage } from './buildingDetailLanguage';

const comparedStats = [
    ['durability', 'Максимальное здоровье', 'Maximum health'],
    ['givesCoins', 'Даёт монет', 'Coins provided'],
    ['workYieldGold', 'Монет за цикл', 'Coins per cycle'],
    ['workTimeSeconds', 'Время производства', 'Production time'],
    ['workTime', 'Время работы', 'Work time'],
    ['workTimeWithStatue', 'Время работы со статуей', 'Work time with statue'],
    ['populationBonus', 'Лимит населения', 'Population capacity'],
    ['takesPopulation', 'Занимает населения', 'Population used'],
    ['increasesGoldCapacity', 'Лимит монет', 'Coin capacity'],
    ['increasesEnergyCapacity', 'Лимит энергии', 'Energy capacity'],
    ['capacity', 'Вместимость', 'Capacity'],
    ['permits', 'Разрешения', 'Permits'],
    ['bandCapacity', 'Размер отряда', 'Squad capacity'],
    ['damage', 'Урон', 'Damage'],
    ['damageWithStatue', 'Урон со статуей', 'Damage with statue'],
    ['monsterDamage', 'Урон по монстрам', 'Damage to monsters'],
    ['monsterDamageWithStatue', 'Урон по монстрам со статуей', 'Damage to monsters with statue'],
    ['repair', 'Лечение', 'Healing'],
    ['repairWithStatue', 'Лечение со статуей', 'Healing with statue'],
    ['hates', 'Предпочтительная цель', 'Preferred target'],
    ['loves', 'Предпочтительная цель лечения', 'Preferred healing target'],
    ['moveIntervalSeconds', 'Интервал движения', 'Movement interval'],
    ['chanceToCatchThief', 'Шанс поймать вора', 'Chance to catch a thief'],
    ['chanceForSuperResource', 'Шанс получить суперресурс', 'Super resource chance'],
] as const satisfies readonly (readonly [keyof Building['stats'], string, string])[];

type Props = {
    current: Building;
    next: Building;
    cost: number;
    onCancel: () => void;
    onConfirm: () => void;
};

export function BuildingUpgradePreview({ current, next, cost, onCancel, onConfirm }: Props) {
    const { language } = useBuildingDetailLanguage();
    const english = language === 'en';
    const dialogRef = useRef<HTMLDialogElement>(null);
    const cancelRef = useRef<HTMLButtonElement>(null);
    const titleId = useId();
    const number = (value: number) => value.toLocaleString(english ? 'en-US' : 'ru-RU');
    const duration = (seconds: number) => [
        [Math.floor(seconds / 3600), english ? 'h' : 'ч'],
        [Math.floor(seconds / 60) % 60, english ? 'min' : 'мин'],
        [seconds % 60, english ? 's' : 'с'],
    ].filter(([value]) => value).map(([value, unit]) => `${value} ${unit}`).join(' ') || (english ? 'Instant' : 'Мгновенно');
    const format = (value: string | number | undefined, asDuration: boolean) =>
        typeof value === 'number' ? (asDuration ? duration(value) : number(value)) : value || '—';
    const resources = (entries?: ResourceInfo[]) => (entries || []).map(item =>
        `${constructionItemName(language, item.id, item.name)}${item.amount === undefined ? '' : ` × ${number(item.amount)}`}${item.chance === undefined ? '' : ` (${number(item.chance)}%)`}`
    ).join(', ') || '—';
    const changes: { key: string; label: string; before: string; after: string }[] = comparedStats.flatMap(([key, ru, en]) => {
        const before = current.stats[key];
        const after = next.stats[key];
        if (before === after) return [];
        return [{
            key, label: english ? en : ru,
            before: format(before, key.endsWith('Seconds')),
            after: format(after, key.endsWith('Seconds')),
        }];
    });
    for (const [key, ru, en] of [
        ['produces', 'Производит', 'Produces'],
        ['sometimesProduces', 'Дополнительная продукция', 'Possible extra output'],
        ['consumes', 'Расходует', 'Consumes'],
    ] as const) {
        const before = resources(current.stats[key]);
        const after = resources(next.stats[key]);
        if (before !== after) changes.push({ key, label: english ? en : ru, before, after });
    }

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        dialog.showModal();
        cancelRef.current?.focus();
        return () => dialog.close();
    }, []);

    return (
        <dialog ref={dialogRef} aria-labelledby={titleId}
            onCancel={event => { event.preventDefault(); event.stopPropagation(); onCancel(); }}
            onKeyDown={event => event.stopPropagation()}
            className="m-auto w-[min(92vw,38rem)] max-h-[90dvh] overflow-y-auto rounded-2xl border border-purple-500/60 bg-slate-950 p-4 text-slate-100 shadow-2xl backdrop:bg-black/65 sm:p-6">
            <h2 id={titleId} className="text-xl font-extrabold text-amber-100">{english ? 'Building upgrade' : 'Улучшение постройки'}</h2>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:gap-3">
                {([current, next] as const).map((building, index) => (
                    <figure key={building.id} className={`min-w-0 rounded-xl border p-2 text-center sm:p-3 ${index ? 'border-emerald-500/50 bg-emerald-950/30' : 'border-slate-700 bg-slate-900'}`}>
                        <p className="text-xs font-bold text-slate-300">{index ? (english ? 'After upgrade' : 'После улучшения') : (english ? 'Current' : 'Сейчас')}</p>
                        <img src={building.imageUrl} alt="" className="mx-auto my-2 h-24 w-full object-contain sm:h-36" />
                        <figcaption className="break-words text-sm font-bold">{constructionBuildingName(language, building)}</figcaption>
                    </figure>
                ))}
            </div>
            <section className="mt-4">
                <h3 className="font-bold text-amber-100">{english ? 'What changes' : 'Что даёт улучшение'}</h3>
                {changes.length ? (
                    <dl className="mt-2 divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-900/70 px-3 text-sm">
                        {changes.map(change => (
                            <div key={change.key} className="py-2 sm:grid sm:grid-cols-[1fr_1.25fr] sm:gap-3">
                                <dt className="text-slate-300">{change.label}</dt>
                                <dd className="break-words font-semibold">{change.before} <span className="text-slate-400">→</span> <span className="text-slate-50">{change.after}</span></dd>
                            </div>
                        ))}
                    </dl>
                ) : <p className="mt-2 text-sm text-slate-300">{english ? 'The displayed stats stay the same.' : 'Числовые характеристики и параметры производства остаются прежними.'}</p>}
                {(english ? next.englishDescription : next.description) &&
                    (english ? current.englishDescription !== next.englishDescription : current.description !== next.description) && (
                    <p className="mt-2 text-sm text-slate-300">{english ? next.englishDescription : next.description}</p>
                )}
            </section>
            <div className="mt-4 space-y-1 text-sm text-slate-300">
                <p>{english ? 'Upgrade time' : 'Время улучшения'} · {duration(next.stats.constructionTimeSeconds ?? 0)}</p>
                {!!next.constructionRequirements.resources?.length && <p>{english ? 'Materials' : 'Материалы'} · {resources(next.constructionRequirements.resources)}</p>}
                {next.type !== BuildingType.TownHall && !!next.constructionRequirements.population &&
                    <p>{english ? 'Free workers required' : 'Нужно свободных гномов'} · {number(next.constructionRequirements.population)}</p>}
            </div>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
                <button ref={cancelRef} type="button" onClick={onCancel} className="min-h-11 rounded-lg bg-slate-800 px-4 text-sm font-bold hover:bg-slate-700">{english ? 'Cancel' : 'Отмена'}</button>
                <button type="button" onClick={event => { event.currentTarget.disabled = true; onConfirm(); }} className="min-h-11 rounded-lg bg-emerald-700 px-4 text-sm font-bold text-white hover:bg-emerald-600">
                    {english ? 'Upgrade for' : 'Улучшить за'} {number(cost)} 💰
                </button>
            </div>
        </dialog>
    );
}

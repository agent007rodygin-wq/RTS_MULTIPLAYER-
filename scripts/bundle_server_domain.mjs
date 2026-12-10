import esbuild from 'esbuild';
import path from 'node:path';
import vm from 'node:vm';

function stripUndefined(obj) {
    const out = {};
    for (const [key, value] of Object.entries(obj)) {
        if (value !== undefined) out[key] = value;
    }
    return out;
}

function slimItemEntries(entries) {
    if (!Array.isArray(entries)) return undefined;
    return entries.map(entry => stripUndefined({
        id: entry.id,
        name: entry.name,
        amount: entry.amount,
        chance: entry.chance,
    }));
}

function projectSlimBuildings(buildings, filterFn) {
    const source = filterFn ? buildings.filter(filterFn) : buildings;
    return source.map(building => ({
        id: building.id,
        name: building.name,
        category: building.category,
        type: building.type,
        stats: stripUndefined({
            workTimeSeconds: building.stats?.workTimeSeconds,
            takesPopulation: building.stats?.takesPopulation,
            populationBonus: building.stats?.populationBonus,
            workYieldGold: building.stats?.workYieldGold,
            givesCoins: building.stats?.givesCoins,
            produces: slimItemEntries(building.stats?.produces),
            sometimesProduces: slimItemEntries(building.stats?.sometimesProduces),
            consumes: slimItemEntries(building.stats?.consumes),
            durability: building.stats?.durability,
            chanceToCatchThief: building.stats?.chanceToCatchThief,
        }),
        constructionRequirements: stripUndefined({
            population: building.constructionRequirements?.population,
        }),
    }));
}

async function loadAllBuildings(rootDir) {
    const result = await esbuild.build({
        entryPoints: [path.join(rootDir, 'data/buildings.ts')],
        bundle: true,
        write: false,
        format: 'cjs',
        platform: 'node',
        define: { 'import.meta.env.DEV': 'false' },
    });
    const code = result.outputFiles[0].text;
    const mod = { exports: {} };
    vm.runInNewContext(code, { module: mod, exports: mod.exports });
    return mod.exports.buildings;
}

async function main() {
    const [, , mode, outfile] = process.argv;
    if (!mode || !outfile) {
        console.error('Usage: node scripts/bundle_server_domain.mjs <garden|railway> <outfile>');
        process.exit(1);
    }

    const rootDir = process.cwd();
    const entryMap = {
        garden: path.join(rootDir, 'src/game/farming/gardenTheftServerDomain.ts'),
        railway: path.join(rootDir, 'src/game/railway/railServerDomain.ts'),
    };
    const entry = entryMap[mode];
    if (!entry) {
        console.error(`Unknown mode: ${mode}`);
        process.exit(1);
    }

    const buildings = await loadAllBuildings(rootDir);
    const filterFn = mode === 'railway'
        ? (b) => b.category === 'Заводы' && b.stats?.workTimeSeconds && b.stats?.produces?.length
        : null;
    const slimJson = JSON.stringify(projectSlimBuildings(buildings, filterFn));
    const buildingsDataPath = path.resolve(rootDir, 'data/buildings.ts');

    const slimPlugin = {
        name: 'slim-server-buildings',
        setup(build) {
            build.onResolve({ filter: /data\/buildings(\.ts)?$/ }, (args) => {
                const resolved = path.resolve(path.dirname(args.importer), args.path);
                if (resolved === buildingsDataPath || resolved + '.ts' === buildingsDataPath) {
                    return { path: buildingsDataPath, namespace: 'slim-buildings' };
                }
                return null;
            });
            build.onLoad({ filter: /.*/, namespace: 'slim-buildings' }, () => ({
                contents: `export const buildings = ${slimJson};`,
                loader: 'js',
            }));
        },
    };

    await esbuild.build({
        entryPoints: [entry],
        bundle: true,
        platform: 'neutral',
        format: 'cjs',
        target: 'es2019',
        charset: 'utf8',
        minifyWhitespace: true,
        define: { 'import.meta.env.DEV': 'false' },
        plugins: [slimPlugin],
        outfile: path.resolve(rootDir, outfile),
    });
}

await main();

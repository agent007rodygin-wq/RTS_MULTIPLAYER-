import fs from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';
import { aquariumPage } from './aquariumPage';

export function aquariumAssets(root: string): Plugin {
    const source = path.join(root,'aquarium_source/game');
    const files = new Map<string,string>();
    function register(name: string) {
        files.set('/aquarium-assets/'+name,path.join(source,name));
    }
    for (const name of fs.readdirSync(source)) {
        if (/^(aquarium_(background|sand)\.mp4|aquarium_(level|economy|transfer)_system\.js|aquarium_rock_(left|right)\.png|(crystal|coral)_[a-z_]+\.png|plant_natural_v2\.webp|vallisneria(_02)?_60fps\.webp)$/.test(name)) register(name);
    }
    function assets(folder: string) {
        for (const entry of fs.readdirSync(path.join(source,folder),{withFileTypes:true})) {
            const relative=folder+'/'+entry.name;
            if (entry.isDirectory()) assets(relative);
            else if (entry.isFile() && /\.(png|webp|svg|json|js|woff2?)$/.test(entry.name)) register(relative);
        }
    }
    assets('assets');
    files.set('/aquarium-assets/game-bridge.js',path.join(root,'src/game/aquarium/gameBridge.js'));
    files.set('/aquarium-assets/default-layout.js',path.join(root,'src/game/aquarium/defaultLayout.js'));
    files.set('/aquarium-assets/layout-import.js',path.join(root,'src/game/aquarium/layoutImport.js'));
    files.set('/aquarium-assets/water-poster.webp',path.join(root,'src/game/aquarium/water-poster.webp'));
    files.set('/aquarium-assets/sand-poster.webp',path.join(root,'src/game/aquarium/sand-poster.webp'));
    const html='/aquarium-assets/index.html';
    const buildPage=()=>aquariumPage(fs.readFileSync(path.join(source,'index.html'),'utf8'));
    const types:Record<string,string>={'.json':'application/json','.js':'text/javascript','.mp4':'video/mp4','.png':'image/png',
        '.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2','.woff':'font/woff'};
    return {
        name:'aquarium-assets',
        configureServer(server) {
            server.middlewares.use((req,res,next)=>{
                let url;
                try { url=decodeURIComponent((req.url??'').split('?')[0]); } catch { return next(); }
                if(url===html) {
                    res.setHeader('Content-Type','text/html; charset=utf-8');
                    res.end(buildPage());
                    return;
                }
                const file=files.get(url);
                if(!file) return next();
                res.setHeader('Content-Type',types[path.extname(file)]);
                fs.createReadStream(file).on('error',()=>res.destroy()).pipe(res);
            });
        },
        generateBundle() {
            this.emitFile({type:'asset',fileName:html.slice(1),source:buildPage()});
            for(const [url,file] of files) this.emitFile({type:'asset',fileName:url.slice(1),source:fs.readFileSync(file)});
        },
    };
}

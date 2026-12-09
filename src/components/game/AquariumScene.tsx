import { useEffect, useRef, useState } from 'react';
import type { Pet } from '../../game/aquarium/aquariumApi';

const root='/aquarium-assets';
type Bounds={minX:number;minY:number;maxX:number;maxY:number;width:number;height:number};
type FeedEffect={petId:string;id:string};
type Pellet={id:string;x:number;y:number;state:'reserved'|'consumed';owner?:Sprite};
type Sprite={
    id:string;
    x:number;
    y:number;
    facing:'left'|'right';
    target:Pellet|null;
    isBusyAnimation():boolean;
    attachAssets(bundle:unknown):void;
    update(dt:number,time:number):void;
    draw(ctx:CanvasRenderingContext2D,bounds:Bounds):void;
};
type Engine={
    FishAssetRegistry:{loadSpecies(species:string,url:string):Promise<unknown>};
    FishInteractionSystem:{prepareFrame(sprites:Sprite[]):void};
    SpriteFish:new (options:{speciesId:string;pet:Pet;getBounds:()=>Bounds;getGrowthScaleRatio:()=>number;onConsumeFood:(_sprite:Sprite,pellet:Pellet)=>void})=>Sprite;
};

let engineLoading:Promise<Engine>|undefined;
function loadEngine() {
    if (!engineLoading) engineLoading=new Promise<Engine>((resolve,reject)=>{
        const script=document.createElement('script');
        script.src=root+'/assets/fish/fish_engine.js';
        script.onload=()=>{
            const engine=(window as Window & {FishEngine?:Engine}).FishEngine;
            if (engine) resolve(engine);
            else reject(new Error('FishEngine unavailable'));
        };
        script.onerror=()=>reject(new Error('FishEngine unavailable'));
        document.head.append(script);
    }).catch(error=>{engineLoading=undefined;throw error;});
    return engineLoading;
}

export function AquariumScene({pets,feed}:{pets:Pet[];feed?:FeedEffect}) {
    const canvas=useRef<HTMLCanvasElement>(null);
    const livePets=useRef(pets);
    const [assetError,setAssetError]=useState(false);
    livePets.current=pets;
    const feeding=useRef(feed);
    const animatedFeed=useRef<string|undefined>(undefined);
    feeding.current=feed;
    const visualKeys=pets.map(pet=>pet.id+':'+pet.visualKey).join('|');
    useEffect(()=>{
        const surface=canvas.current;
        const context=surface?.getContext('2d');
        if(!surface || !context || !visualKeys) return;
        let stopped=false;
        let handle=0;
        const bounds=()=>({minX:0,minY:0,maxX:surface.width,maxY:surface.height,width:surface.width,height:surface.height});
        function resize() {
            if (!surface) return;
            surface.width=Math.max(1,Math.round(surface.clientWidth));
            surface.height=Math.max(1,Math.round(surface.clientHeight));
        }
        const observer=new ResizeObserver(resize);
        observer.observe(surface);
        resize();
        const displayed=livePets.current;
        void loadEngine().then(async engine=>{
            const sprites=await Promise.all(displayed.map(async pet=>{
                const id=pet.visualKey;
                const bundle=await engine.FishAssetRegistry.loadSpecies(id,root+'/assets/fish/'+id+'/'+id+'.json');
                if (stopped) return null;
                const sprite=new engine.SpriteFish({speciesId:id,pet:{...pet},getBounds:bounds,
                    onConsumeFood:(_sprite,pellet)=>{pellet.state='consumed';},getGrowthScaleRatio:()=>{
                    const current=livePets.current.find(item=>item.id===pet.id);
                    return id==='baby_fish'?.3+.4*(current?.growth??0)/100:1;
                }});
                sprite.attachAssets(bundle);
                return sprite;
            }));
            if(stopped) return;
            const active=sprites.filter((sprite):sprite is Sprite=>sprite!==null);
            let previous=0;
            let pellet:Pellet|undefined;
            const frame=(time:number)=>{
                const dt=previous?Math.min(.05,(time-previous)/1000):0;
                previous=time;
                context.clearRect(0,0,surface.width,surface.height);
                const event=feeding.current;
                if(event && event.id!==animatedFeed.current) {
                    const sprite=active.find(item=>item.id===event.petId);
                    if(sprite && !sprite.isBusyAnimation() && !sprite.target) {
                        const dx=sprite.facing==='left'?-42:42;
                        pellet={id:event.id,x:Math.max(15,Math.min(surface.width-15,sprite.x+dx)),
                            y:Math.max(15,sprite.y-20),state:'reserved',owner:sprite};
                        sprite.target=pellet;
                        animatedFeed.current=event.id;
                    }
                }
                engine.FishInteractionSystem.prepareFrame(active);
                for(const sprite of active) {
                    sprite.update(dt,time/1000);
                    sprite.draw(context,bounds());
                }
                if(pellet?.state==='reserved' && pellet.owner?.target===pellet) {
                    context.beginPath();
                    context.fillStyle='#dd9f58';
                    context.arc(pellet.x,pellet.y,3.5,0,Math.PI*2);
                    context.fill();
                }
                handle=requestAnimationFrame(frame);
            };
            handle=requestAnimationFrame(frame);
        }).catch(()=>{if(!stopped)setAssetError(true);});
        return ()=>{
            stopped=true;
            observer.disconnect();
            cancelAnimationFrame(handle);
            context.clearRect(0,0,surface.width,surface.height);
        };
    },[visualKeys]);
    return <div className="relative h-52 overflow-hidden rounded-xl bg-cyan-950 sm:h-72">
        <video className="absolute inset-0 h-full w-full object-cover" src={root+'/aquarium_background.mp4'} autoPlay muted loop playsInline />
        <canvas className="absolute inset-0 h-full w-full" ref={canvas} aria-label="Рыбки в океанариуме" />
        {(!pets.length || assetError) && <p className="absolute left-3 top-3 rounded bg-black/70 p-2">
            {assetError?'Не удалось загрузить анимацию рыбок.':'Посели малька из инвентаря.'}
        </p>}
    </div>;
}

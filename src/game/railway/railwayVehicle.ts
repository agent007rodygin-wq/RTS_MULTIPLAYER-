type Point = [number, number];
export type RailwayLoad = 'wood' | 'ore' | 'oil' | 'fuel' | null;

// Vehicle geometry from the approved train preview, in tile-relative coordinates.
export function drawRailwayVehicle(
    ctx: CanvasRenderingContext2D,
    aspect: number,
    dx: number,
    dy: number,
    index: number,
    load: RailwayLoad,
    phase: number,
) {
    function polygon(points: Point[], color: string) {
      ctx.beginPath();
      points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
      ctx.closePath();ctx.fillStyle=color;ctx.fill();
    }
    function line(a: Point, b: Point, color: string, size: number) {
      ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.strokeStyle=color;ctx.lineWidth=size;ctx.stroke();
    }
    const p = (x: number, y: number, z: number): Point => {
        const wx = x * dx - y * dy;
        const wy = x * dy + y * dx;
        return [(wx - wy) * 52, (wx + wy) * 52 * aspect - z];
      };
      function box(x: number, y: number, z: number, l: number, w: number, h: number, colors: string[]) {
        const a=p(x,y,z),b=p(x+l,y,z),c=p(x+l,y+w,z),d=p(x,y+w,z);
        const A=p(x,y,z+h),B=p(x+l,y,z+h),C=p(x+l,y+w,z+h),D=p(x,y+w,z+h);
        polygon(dx+dy>0?[b,c,C,B]:[a,d,D,A],colors[2]);
        polygon(dx-dy>0?[d,c,C,D]:[a,b,B,A],colors[1]);
        polygon([A,B,C,D],colors[0]);
      }
      function cylinder(x: number, l: number, z: number, r: number, color: string, dark: string) {
        const rings=[x,x+l].map(end=>Array.from({length:20},(_,i)=>{
          const a=i*Math.PI/10;
          return p(end,Math.cos(a)*r/46,z+Math.sin(a)*r);
        }));
        const faces=rings[0].map((a,i)=>{
          const j=(i+1)%20;
          return {points:[a,rings[0][j],rings[1][j],rings[1][i]],light:Math.sin((i+.5)*Math.PI/10)};
        });
        for(const face of faces.sort((a,b)=>a.light-b.light)) polygon(face.points,face.light>.45?color:dark);
        polygon(rings[dx+dy>0?1:0],dark);
      }
      const engine=index===0;
      const [sx,sy]=p(0,0,0);
      ctx.fillStyle='#13170d59';ctx.beginPath();ctx.ellipse(sx,sy,26,8,0,0,Math.PI*2);ctx.fill();
      const side=dx-dy>0?1:-1;
      for(const x of [-.25,.02,.26]){
        const z=engine?7:5, r=engine?6:4;
        const [wx,wy]=p(x,side*.158,z);
        ctx.beginPath();ctx.ellipse(wx,wy,r*.9,r,dx*dy,0,Math.PI*2);
        ctx.fillStyle=engine?'#742522':'#272a23';ctx.fill();ctx.strokeStyle='#1d2019';ctx.lineWidth=2;ctx.stroke();
        line([wx,wy],[wx+Math.cos(phase)*r*.7,wy+Math.sin(phase)*r*.7],engine?'#d6a46a':'#8c8c79',1.3);
      }
      box(-.39,-.05,4,.78,.10,3,['#8c8574','#4b463c','#302e26']);
      box(-.33,-.17,9,.66,.34,4,['#5f6050','#32382e','#252923']);
      if(engine){
        box(-.35,-.17,12,.70,.34,4,['#ac4934','#74312a','#571c19']);
        cylinder(-.15,.44,27,10,'#609075','#315348');
        cylinder(.27,.065,27,10,'#435447','#263730');
        box(-.34,-.16,15,.23,.32,28,['#a5a56c','#326054','#22433a']);
        box(-.36,-.19,42,.29,.38,4,['#4a5345','#2c372f','#202b24']);
        box(-.30,side>0?.154:-.166,30,.12,.012,9,['#d5c08d','#223f40','#514839']);
        box(.19,-.057,34,.10,.114,14,['#677364','#263931','#1e2d26']);
        box(.17,-.076,47,.14,.152,3,['#7d8970','#38463a','#29372e']);
        if(dx+dy>0){
          const [x,y]=p(.345,0,28);
          ctx.fillStyle='#ffdb88';ctx.beginPath();ctx.arc(x,y,3.5,0,2*Math.PI);ctx.fill();
        }
      }else{
        const painted=index===2?['#b8945d','#8c663c','#5e4227']:['#b06a43','#834932','#5d3527'];
        box(-.31,-.15,13,.62,.30,2,['#634530','#503521','#36271e']);
        const far=side>0?-.17:.139, near=side>0?.139:-.17;
        const front=dx+dy>0?.28:-.32, back=front>0?-.32:.28;
        box(-.32,far,15,.64,.031,11,painted);
        box(back,-.139,15,.04,.278,11,painted);
        if(load==='wood'){
          for(const y of [-.086,0,.086]) cylinder(-.255,.51,23,3.5,'#ca9453','#916033');
          for(const y of [-.047,.047]) cylinder(-.23,.46,29,3.3,'#e0a863','#a2713d');
        }
        if (load === 'oil' || load === 'fuel') {
          const [top, sideColor, end] = load === 'oil'
            ? ['#777e6d', '#414740', '#313734'] : ['#ce8749', '#ae643b', '#80452d'];
          for (const x of [-.21, -.045, .12]) {
            for (const y of [-.101, .025]) {
              box(x, y, 15, .112, .086, 15, [top, sideColor, end]);
              box(x + .028, y + .022, 30, .046, .042, 2, ['#d8b887', end, end]);
            }
          }
        }
        if(load==='ore'){
          for(let i=0;i<16;i++){
            const x=-.24+(i%6)*.087, y=-.092+Math.floor(i/6)*.091, z=22+(i*7%5);
            polygon([p(x-.043,y,z),p(x,y-.060,z+6),p(x+.055,y,z+2),p(x,y+.056,z-1)],['#757d7c','#a1a8a0','#565f5e'][i%3]);
          }
        }
        box(-.32,near,15,.64,.031,11,painted);
        box(front,-.139,15,.04,.278,11,painted);
        for(const x of [-.24,-.08,.08,.24]){
          const y=side>0?.174:-.173;
          line(p(x,y,15),p(x,y,26),'#51392c',2);
        }
      }
}

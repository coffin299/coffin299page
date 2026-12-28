// The circular reading room is assembled in local coordinates at each window.
// The arches, shelves, instruments and book spines share two draw calls at both tiers.
import * as THREE from "three";
import { seeded } from "./common.js";

const TAU = Math.PI * 2;
const RADIUS = 8.8;
const BAYS = 14;
const INK = 0x153848, BRONZE = 0x436367, VERDIGRIS = 0x588986, LIGHT = 0x87cebb;
const BOOKS = [0x42656b, 0x305661, 0x608283, 0x3d7074, 0x536a68, 0x786f5d];

export function createReadingRoom(density) {
    const room = new THREE.Group();
    room.name = "Submerged reading room";
    const { rr, rnd } = seeded(1829);
    const stone = [], inlay = [];
    const placement = new THREE.Object3D();
    const frame = new THREE.Matrix4();
    const station = new THREE.Object3D();
    const bayWidth = 2 * RADIUS * Math.tan(Math.PI / BAYS);
    function box(list, tint, x, y, z, width, height, deep, roll = 0) {
        placement.position.set(x, y, z);
        placement.rotation.set(0, 0, roll);
        placement.scale.set(width, height, deep);
        placement.updateMatrix();
        list.push([frame.clone().multiply(placement.matrix), tint]);
    }
    function stroke(list, tint, x1, y1, x2, y2, z, thick, deep) {
        const dx = x2 - x1, dy = y2 - y1;
        box(list, tint, (x1+x2)/2, (y1+y2)/2, z, Math.hypot(dx,dy)+thick*0.15, thick, deep, Math.atan2(dy,dx));
    }
    // The chamfered structural rib is solid. Its narrow inner lip catches the light.
    function archivolt(rx, rise, spring, z, thick, deep, list, tint) {
        const count = 22;
        for (let j=0; j<count; j++) {
            const a=j*Math.PI/count, b=(j+1)*Math.PI/count;
            stroke(list,tint,rx*Math.cos(a),spring+rise*Math.sin(a),rx*Math.cos(b),spring+rise*Math.sin(b),z,thick,deep);
        }
    }
    for (let i=0; i<BAYS; i++) {
        const angle = (i+0.77)*TAU/BAYS;
        station.position.set(RADIUS*Math.sin(angle),0,RADIUS*Math.cos(angle));
        station.rotation.y = angle;
        station.updateMatrix();
        frame.copy(station.matrix); // local -Z points into the tank
        const half = bayWidth/2;
        const spring = 1.46;
        const rx = half-0.19, rise=1.18;
        box(stone,INK,0,0.065,0,bayWidth,0.28,0.46);
        box(stone,BRONZE,0,0.22,-0.03,bayWidth,0.09,0.54);
        box(inlay,VERDIGRIS,0,0.274,-0.19,bayWidth,0.023,0.12);
        box(stone,INK,half-0.075,1.82,0.09,0.25,3.6,0.33);
        box(stone,BRONZE,half-0.075,1.22,-0.10,0.115,2.22,0.18);
        box(stone,VERDIGRIS,half-0.073,0.52,-0.18,0.24,0.48,0.16);
        for (const s of [-1,1]) {
            box(stone,INK,s*rx,(spring+0.24)/2,0,0.135,spring-0.24,0.26);
            box(inlay,VERDIGRIS,s*(rx-0.072),(spring+0.24)/2,-0.10,0.022,spring-0.24,0.050);
        }
        archivolt(rx,rise,spring,0,0.135,0.32,stone,INK);
        archivolt(rx-0.074,rise-0.063,spring,-0.10,0.022,0.055,inlay,VERDIGRIS);
        archivolt(rx+0.092,rise+0.083,spring,0.12,0.037,0.09,stone,BRONZE);
        box(stone,BRONZE,0,spring+rise+0.04,-0.05,0.17,0.19,0.24);
        box(inlay, i%3===0?0xe7b678:LIGHT,0,spring+rise+0.042,-0.18,0.055,0.065,0.018);
        // Lower gauges in the sill (not an overlay): they recede with the glass.
        for (let tick=0; tick<13; tick++) {
            box(inlay,tick===6?0xb59f76:VERDIGRIS,(tick-6)*0.115,0.21,-0.311,0.018,tick%3===0?0.055:0.029,0.008);
        }
        // Beyond alternate windows: recesses of the sunken library. Open lights
        // between the stacks leave space for silhouettes passing behind the ribs.
        if (i%3!==1) {
            const sign = i%2===0?1:-1, bx=sign*(half*0.67), wid=i%3===0?1.58:1.21, bz=1.24;
            box(stone,0x214552,bx,1.10,bz+0.14,wid,1.86,0.09);
            for (const s of [-1,1]) box(stone,0x315963,bx+s*wid/2,1.12,bz,0.06,2.0,0.25);
            for(let shelf=0;shelf<3;shelf++){
                const sy=0.25+shelf*0.56;
                box(stone,0x42676b,bx,sy,bz,wid,0.065,0.38);
                for(let x=-wid/2+0.10;x<wid/2-0.09;){
                    const w=rr(0.041,0.11),h=rr(0.19,0.44);
                    if(rnd()<0.85) box(stone,BOOKS[Math.floor(rnd()*BOOKS.length)],bx+x+w*0.5,sy+0.036+h/2,bz-0.03,w,h,0.19,rr(-0.045,0.045));
                    x+=w+rr(0.012,0.047);
                }
            }
        }
    }
    function batch(list, material) {
        const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),material,list.length);
        const tint=new THREE.Color();
        list.forEach(([m,color],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,tint.setHex(color));});
        mesh.computeBoundingSphere();
        room.add(mesh);
    }
    batch(stone,new THREE.MeshLambertMaterial({color:0xffffff}));
    batch(inlay,new THREE.MeshBasicMaterial({color:0xffffff}));
    room.add(createSeaFans(density));
    const glazing = createGlazing(bayWidth);
    room.add(glazing);
    return { mesh: room, update(t, p) {
        glazing.material.uniforms.uTime.value=t;
        glazing.material.uniforms.uShallow.value=p.caustic;
    } };
}

// A skin just behind the ribs. Only grazing reflections, faint wavelets and
// a handful of etched graduations are drawn; clear glass stays optically quiet.
function createGlazing(bayWidth) {
    const p=[], uv=[], ids=[], idx=[];
    for(let i=0;i<BAYS;i++){
        const angle=(i+0.77)*TAU/BAYS, sn=Math.sin(angle),cs=Math.cos(angle);
        const first=p.length/3, half=bayWidth/2-0.19, spring=1.46, rise=1.18;
        function point(x,y) {
            p.push((RADIUS+0.12)*sn+x*cs,y,(RADIUS+0.12)*cs-x*sn);
            uv.push(x/(2*half)+0.5,(y-0.24)/(spring+rise-0.24));
            ids.push(i);
        }
        point(0,1.0); point(-half,0.24); point(half,0.24);
        for(let j=0;j<=22;j++){const a=j*Math.PI/22;point(half*Math.cos(a),spring+rise*Math.sin(a));}
        const m=p.length/3-first-1;
        for(let j=0;j<m;j++) idx.push(first,first+1+j,first+1+(j+1)%m);
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(p,3));g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
    g.setAttribute("bay",new THREE.Float32BufferAttribute(ids,1));g.setIndex(idx);
    const mat=new THREE.ShaderMaterial({
        transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,
        uniforms:{uTime:{value:0},uShallow:{value:1}},
        vertexShader:`attribute float bay; varying float vBay; varying vec2 vUv; varying vec3 vW;
        void main(){vBay=bay;vUv=uv;vec4 w=modelMatrix*vec4(position,1.0);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
        fragmentShader:`varying float vBay; varying vec2 vUv; varying vec3 vW; uniform float uTime,uShallow;
        void main(){
            vec2 q=vUv;
            vec2 ray=normalize(cameraPosition.xz-vW.xz), normalXZ=normalize(vW.xz);
            float fres=pow(1.0-clamp(abs(dot(ray,normalXZ)),0.0,1.0),1.4);
            float upper=smoothstep(0.46,0.94,q.y);
            float smear=pow(0.5+0.5*cos(q.x*14.0-q.y*3.3+vBay*0.74+0.13*sin(q.y*8.0+uTime*0.13)),6.0);
            float glaze=0.014+0.09*fres+0.075*smear*upper;
            // Each fifth graduation is longer. The scale stays on the actual pane.
            float mark=fract((q.y-0.17)*20.0);
            float hair=1.0-smoothstep(0.025,0.035+fwidth(q.y)*14.0,abs(mark-0.5));
            float major=1.0-step(0.5,mod(floor((q.y-0.17)*20.0),5.0));
            float tick=step(0.174,q.y)*step(q.y,0.68)*hair*step(0.036,q.x)*(1.0-smoothstep(0.059+major*0.034,0.063+major*0.034,q.x));
            float alpha=glaze*(0.42+0.58*uShallow) + 0.38*tick;
            gl_FragColor=vec4(mix(vec3(0.20,0.54,0.57), vec3(0.52,0.79,0.72),tick),alpha);
            #include <colorspace_fragment>
        }`
    });
    const mesh=new THREE.Mesh(g,mat); mesh.renderOrder=-1; return mesh;
}

// Flat, porous gorgonian fans with small connecting branches, not solid bushes.
// Batched vertex colours keep the colder stems and the pale tips in one draw.
function createSeaFans(density) {
    const { rnd,rr }=seeded(610);
    const p=[],c=[];
    const n=density<0.8?11:22;
    for(let i=0;i<n;i++){
        const angle=(i+0.14+rr(-0.2,0.2))*TAU/n;
        const radius=rr(6.7,8.5), ox=Math.sin(angle)*radius, oz=Math.cos(angle)*radius;
        const face=angle+rr(-0.47,0.47), ux=Math.cos(face), uz=-Math.sin(face);
        const warm=i%6===1, h=rr(0.42,1.00), breadth=rr(0.84,1.45), bend=rr(-0.24,0.24);
        const stem=new THREE.Color(warm?0x604f50:0x164955), tip=new THREE.Color(warm?0xc7947b:0x68a69a);
        const colorAt=(y)=>stem.clone().lerp(tip,Math.min(1.0,Math.max(0,y/h)));
        function segment(a,b,w,w2){
            const dx=b.x-a.x, dy=b.y-a.y, len=Math.hypot(dx,dy);
            if(len<0.0001)return;
            const nx=dy/len,ny=-dx/len, low=colorAt(a.y),high=colorAt(b.y);
            for(const [v,width,col] of [[a,-w,low],[a,w,low],[b,w2,high],[a,-w,low],[b,w2,high],[b,-w2,high]]){
                const x=v.x+nx*width;
                p.push(ox+ux*x,v.y+ny*width,oz+uz*x);c.push(col.r,col.g,col.b);
            }
        }
        const ribs=density<0.8?10:15, levels=6;
        const grid=[];
        for(let r=0;r<ribs;r++){
            const theta=(r/(ribs-1)-0.5)*2.35+rr(-0.046,0.046), scale=rr(0.87,1.05), spine=[];
            let parent={x:0,y:0};
            for(let k=1;k<=levels;k++){
                const t=k/levels;
                const next={x:h*(Math.sin(theta)*breadth*t**1.45+bend*t*t+0.028*Math.sin(k*1.7+r)*t),
                    y:h*((0.10+0.90*Math.cos(theta))*t*scale+rr(-0.029,0.029)*t)};
                segment(parent,next,h*(0.022-0.015*t),h*(0.018-0.015*t));
                if(k>3 && r%2===k%2) segment(parent,{x:(parent.x+next.x)/2+h*Math.sin(theta+0.59)*0.087,y:next.y+h*0.022},h*0.008,h*0.002);
                if(k>2 && k<levels && r>0 && (r+k)%3!==1) {
                    const neighbor=grid[r-1][k-2];
                    segment(neighbor,next,h*0.006,h*0.0035);
                }
                spine.push(next); parent=next;
            }
            grid.push(spine);
        }
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(p,3));
    g.setAttribute("color",new THREE.Float32BufferAttribute(c,3));
    return new THREE.Mesh(g,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}));
}

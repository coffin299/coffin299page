// 水の色、フォグ、光の柱、海底、岩と海藻。

import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { WATER_GLSL, injectWorld } from "../shaders.js";
import { createReadingRoom } from "./reading-room.js";
import { FLOOR, S, phaseAttribute } from "./common.js";

function createSky() {
    const uniforms = {
        uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uBot: { value: new THREE.Color() },
        uTime: { value: 0 }, uSun: { value: 1 }
    };
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(60, 32, 20), new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms,
        vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
        fragmentShader: `${WATER_GLSL}
            uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uBot; uniform float uTime; uniform float uSun; varying vec3 vP;
            void main(){
              vec3 d = normalize(vP);
              float h = d.y;
              vec3 c = mix(uBot, uMid, smoothstep(-0.34, 0.075, h));
              c = mix(c, uTop, smoothstep(-0.035, 0.46, h));
              // The skylight has a fixed direction in the room. The column and
              // its broad penumbra are separate so even the openings in shadow read as water.
              vec2 ring = normalize(d.xz + vec2(0.00001));
              vec2 key = normalize(vec2(0.38, -0.93));
              float facing = dot(ring, key);
              float rim = smoothstep(0.45, 0.995, facing);
              float dust = wFbm(ring*3.6+vec2(h*1.8 + uTime*0.024,h*0.7));
              float shaft = smoothstep(0.30, 0.68, dust) * (0.30+0.70*rim);
              float reach = smoothstep(-0.16, 0.45, h);
              c += uTop * ((0.07 + rim*0.26) + reach*shaft*0.85) * (0.20+0.80*uSun);
              // Sun catches the high water, then scatters in slanting bands in the far bays.
              float az = atan(ring.x, -ring.y);
              float wake = sin(az*22.0 - h*15.0 + 0.43*sin(az*7.0+uTime*0.07));
              float veil = pow(max(0.0, 0.5+0.5*wake), 2.3) * (0.36+0.64*dust);
              vec3 sunTint = mix(uTop, vec3(0.43,0.80,0.78), 0.44);
              c += sunTint * veil * (0.14+0.62*rim) * smoothstep(-0.11,0.28,h) * uSun;
              float ceiling = smoothstep(0.12, 0.54, h);
              vec2 surface = d.xz / max(h,0.15);
              c += uTop*wCaustic(surface*0.18, uTime*0.38)*ceiling*0.70*uSun;
              // Two far silhouettes meet the sill, rather than a flat horizon stripe.
              float farCrest = -0.058 + wFbm(ring*5.2+2.0)*0.22;
              float nearCrest = -0.090 + wFbm(ring*7.6+7.0)*0.23;
              float farLand = 1.0-smoothstep(farCrest-0.009,farCrest+0.009,h);
              float nearLand=1.0-smoothstep(nearCrest-0.006,nearCrest+0.006,h);
              c=mix(c, mix(uMid,uBot,0.30), farLand*0.48);
              c=mix(c, mix(uMid,uBot,0.66), nearLand*0.63);
              gl_FragColor = vec4(c, 1.0);
              #include <colorspace_fragment>
            }`
    }));
    mesh.renderOrder = -10;
    mesh.frustumCulled = false;
    return { mesh, uniforms };
}

function createFloor() {
    const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
        uTime: { value: 0 }, uStrength: { value: 0.5 },
        uBase: { value: new THREE.Color() }, uGlow: { value: new THREE.Color(0xbdf0ff) }, uFogC: { value: new THREE.Color() }, uEdge: { value: new THREE.Color() }
    }]);
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(85 * S, 48), new THREE.ShaderMaterial({
        uniforms,
        fog: true,
        vertexShader: `#include <fog_pars_vertex>
            varying vec3 vW;
            void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vW = wp.xyz;
            vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
            #include <fog_vertex>
            }`,
        fragmentShader: `#include <fog_pars_fragment>
            ${WATER_GLSL}
            uniform float uTime; uniform float uStrength; uniform vec3 uBase; uniform vec3 uGlow; uniform vec3 uFogC; uniform vec3 uEdge; varying vec3 vW;
            float ripple(vec2 p){
              float warp = wNoise(p * 0.35) * 3.0;
              return sin(p.x * 3.2 + p.y * 1.1 + warp) * 0.5 + 0.5;
            }
            void main(){
              vec2 p = vW.xz;
              float r = length(p);
              float near = 1.0-smoothstep(3.0,17.0,r);
              float detail = near * (1.0-smoothstep(0.035,0.11,length(fwidth(p))));
              float wave = ripple(p*2.0);
              float reef = wFbm(p*0.52);
              float grain=(wNoise(p*27.0)-0.5)*detail;
              float dune = sin(p.x*7.7 + p.y*3.5 + 1.2*sin(p.y*1.4) + reef*6.0);
              float crest = smoothstep(0.24, 1.0, dune) * near;
              float shoal = smoothstep(0.24,0.73,wFbm(p*0.38+11.8));
              vec3 sand = uBase * (0.62 + 0.34*reef + 0.11*wave*near + 0.17*crest + 0.13*grain);
              sand += mix(vec3(0.01,0.025,0.034),vec3(0.06,0.095,0.08),shoal) * shoal * near * uStrength;
              // A changing caustic network, projected from the skylight. Sub-pixel
              // filaments fade into the silt instead of crawling at the horizon.
              vec2 q=p*1.42 + vec2(0.24*sin(p.y*1.9+uTime*0.33),0.31*cos(p.x*1.53-uTime*0.21));
              float field = sin(q.x*2.6+q.y*0.74 + uTime*0.16)
                          + 0.72*sin(q.y*3.28-q.x*0.66 - uTime*0.23)
                          + 0.51*cos(q.x*1.18-q.y*2.67 + uTime*0.10);
              float fw=clamp(fwidth(field),0.013,0.25);
              float line=1.0-smoothstep(0.045,0.14+fw,abs(field));
              float penumbra=exp(-abs(field)*2.8);
              float pool=0.24+0.76*smoothstep(-0.9,0.92,sin(p.x*0.80+p.y*0.56+reef*1.3));
              vec3 col=sand + uGlow*(0.115*line+0.052*penumbra)*uStrength*pool*detail;
              // Inlaid circles mark the guide's station. They are fixed to the
              // floor, visible especially in the high-angle About composition.
              float edge=clamp(fwidth(r),0.002,0.07);
              float ring=1.0-smoothstep(0.003,0.009+edge,min(abs(r-0.96),abs(r-1.025)));
              float angle=atan(p.y,p.x);
              float angDist=abs(sin(angle*32.0));
              float ticks=(1.0-smoothstep(0.055,0.12+fwidth(angDist),angDist))*step(0.995,r)*step(r,1.045);
              float arcs = smoothstep(0.11,0.18,abs(sin(angle*3.0+0.31)));
              vec3 brass = mix(uGlow*0.11, vec3(0.20,0.15,0.07), step(0.88,sin(angle*3.0)));
              col=mix(col,col*0.75+brass,clamp(ring*arcs+ticks,0.0,1.0)*detail);
              col += vec3(0.0,0.014,0.027)*reef*(1.0-uStrength)*near;
              col=mix(col, uFogC, smoothstep(6.0,25.0,r));
              gl_FragColor=vec4(col,1.0);
              #include <fog_fragment>
              gl_FragColor.rgb=mix(gl_FragColor.rgb,uEdge,smoothstep(18.0,27.0,r));
              #include <colorspace_fragment>
            }`
    }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = FLOOR;
    return { mesh, uniforms };
}

function createContactShadow() {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 1.55), new THREE.ShaderMaterial({
        uniforms:{uRight:{value:new THREE.Vector2(1,0)},uIllustration:{value:0}},
        transparent: true, depthWrite: false,
        vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
        fragmentShader: `varying vec2 vUv; uniform vec2 uRight; uniform float uIllustration;
            void main(){
              vec2 p=(vUv-0.5)*1.55;
              float d=length(p);
              float live=(1.0-smoothstep(0.0,0.55,d))*0.38+(1.0-smoothstep(0.0,0.20,d))*0.20;
              // Contact belongs under the two shoe soles, not in the gap between them.
              float along=dot(p,uRight), across=dot(p,vec2(-uRight.y,uRight.x));
              vec2 a=vec2((along-0.21)/0.135,across/0.075);
              vec2 b=vec2((along+0.21)/0.110,across/0.080);
              float drawn=(1.0-smoothstep(0.0,0.56,d))*0.19
                         +exp(-dot(a,a))*0.45+exp(-dot(b,b))*0.32;
              gl_FragColor=vec4(0.005,0.021,0.035,mix(live,drawn,uIllustration));
              #include <colorspace_fragment>
            }`
    }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = FLOOR + 0.005;
    return mesh;
}

function createRays(random, count) {
    const { rnd, rr } = random;
    const uniforms={ uTime:{value:0},uAlpha:{value:0.3},uColor:{value:new THREE.Color(0x8be1de)} };
    const geom=new THREE.PlaneGeometry(1,1,1,1);
    phaseAttribute(geom,count,rnd);
    const mesh=new THREE.InstancedMesh(geom,new THREE.ShaderMaterial({
        uniforms, transparent:true, depthWrite:false, side:THREE.DoubleSide, forceSinglePass:true,
        blending:THREE.AdditiveBlending,
        vertexShader:`attribute float aPhase; varying vec2 vUv; varying float vPhase;
            void main(){ vUv=uv; vPhase=aPhase; vec3 p=position;
            p.x*=mix(1.30,0.64,uv.y); p.x+=uv.y*0.62;
            gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.0); }`,
        fragmentShader:`varying vec2 vUv; varying float vPhase; uniform float uTime,uAlpha; uniform vec3 uColor;
            void main(){float x=vUv.x + 0.023*sin(uTime*0.23+vPhase+vUv.y*1.9);
            float envelope=pow(max(sin(clamp(x,0.0,1.0)*3.14159),0.0),2.5);
            float bands=0.62+0.20*sin(x*12.0+vPhase)+0.14*sin(x*25.0-vPhase);
            float fade=smoothstep(0.02,0.64,vUv.y)*(1.0-smoothstep(0.89,1.0,vUv.y));
            gl_FragColor=vec4(uColor,envelope*bands*fade*uAlpha*0.65);
            #include <colorspace_fragment>
            }`
    }),count);
    const dummy=new THREE.Object3D();
    for(let i=0;i<count;i++){
        const angle=(i+0.32)*Math.PI*2/count+rr(-0.13,0.13);
        const dist=rr(5.3,8.2);
        dummy.position.set(Math.sin(angle)*dist,2.20,Math.cos(angle)*dist);
        dummy.rotation.y=angle;
        dummy.scale.set(rr(1.5,3.3),rr(4.4,5.3),1);
        dummy.updateMatrix(); mesh.setMatrixAt(i,dummy.matrix);
    }
    mesh.frustumCulled=false; mesh.renderOrder=1;
    return { mesh, uniforms };
}

function createRocks(random, count) {
    const { rnd, rr } = random;
    const parts = [];
    const v = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
        const angle = rnd() * Math.PI * 2;
        const far = rnd() < 0.45;
        const dist = (far ? rr(42, 56) : rr(29, 36)) * S;
        const radius = rr(1.2, 4.2) * S * (far ? 1.7 : 1);
        const source = new THREE.IcosahedronGeometry(radius, 2);
        source.deleteAttribute("uv");
        source.deleteAttribute("normal");
        const geometry = mergeVertices(source);
        source.dispose();
        const pos = geometry.attributes.position;
        const seed = rnd() * 10;
        for (let k = 0; k < pos.count; k++) {
            v.fromBufferAttribute(pos, k);
            const q = v.clone().normalize();
            // 滑らかな起伏で岩の形を作る
            const bump = Math.sin(q.x * 3 + seed) * Math.sin(q.y * 4 + seed * 1.3) * Math.sin(q.z * 3.5 + seed * 0.7);
            const fine = Math.sin(q.x * 9 + seed) * Math.sin(q.z * 8 - seed);
            v.multiplyScalar(1 + bump * 0.3 + fine * 0.05);
            v.y *= 0.62;
            pos.setXYZ(k, v.x, v.y, v.z);
        }
        geometry.rotateY(rnd() * Math.PI * 2);
        geometry.translate(Math.cos(angle) * dist, FLOOR + rr(-0.1, 0.2), Math.sin(angle) * dist);
        parts.push(geometry);
    }
    const merged = mergeGeometries(parts);
    parts.forEach((g) => g.dispose());
    merged.computeVertexNormals();
    const uniforms = { uTime: { value: 0 }, uCaustic: { value: 0.5 } };
    const material = new THREE.MeshStandardMaterial({ color: 0x1e4658, roughness: 1 });
    material.onBeforeCompile = (shader) => {
        injectWorld(shader);
        Object.assign(shader.uniforms, uniforms);
        shader.fragmentShader = "uniform float uTime;\nuniform float uCaustic;\n" + shader.fragmentShader.replace("#include <opaque_fragment>", `
            vec3 wn = inverseTransformDirection(normalize(normal), viewMatrix);
            float n = wFbm(vWorldP.xz * 6.0 + vWorldP.y * 4.0);
            // 上面に苔を乗せ、根元を暗くする
            float moss = smoothstep(0.3, 0.8, wn.y + (n - 0.5) * 0.8);
            outgoingLight *= mix(vec3(0.8, 0.85, 1.0), vec3(0.7, 1.25, 0.9), moss) * (0.7 + n * 0.6);
            outgoingLight *= mix(0.45, 1.0, smoothstep(0.0, 0.5, vWorldP.y));
            outgoingLight += vec3(0.5, 0.85, 1.0) * wCaustic(vWorldP.xz * 0.625, uTime * 0.45) * smoothstep(0.2, 0.9, wn.y) * uCaustic * 0.25;
            // 深海では岩を沈め、苔の一部を発光させる
            float deep = 1.0 - uCaustic;
            outgoingLight *= mix(1.0, 0.35, deep);
            vec2 gp = vec2(vWorldP.x + vWorldP.z * 0.7, vWorldP.y + vWorldP.z * 0.4) * 30.0;
            float glow = smoothstep(0.86, 0.95, wNoise(gp)) * (0.6 + 0.4 * sin(uTime + vWorldP.x));
            outgoingLight += vec3(0.1, 0.7, 1.0) * glow * smoothstep(0.5, 0.9, deep) * 0.35;
            #include <opaque_fragment>`);
    };
    material.customProgramCacheKey = () => "rock-water";
    return { mesh: new THREE.Mesh(merged, material), uniforms };
}

function createKelp(random, count) {
    const { rnd, rr } = random;
    const uniforms = { uTime: { value: 0 }, uFogC: { value: new THREE.Color() }, uSun: { value: 1 } };
    const geometry = new THREE.PlaneGeometry(0.9 * S, 1, 2, 12);
    geometry.translate(0, 0.5, 0);
    phaseAttribute(geometry, count, rnd);
    const mesh = new THREE.InstancedMesh(geometry, new THREE.ShaderMaterial({
        uniforms,
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: false,
        vertexShader: `attribute float aPhase; uniform float uTime; varying vec2 vUv; varying float vPhase; varying float vDist;
            void main(){ vUv = uv; vPhase = aPhase; vec3 p = position;
            // 葉の形に合わせて幅を変える
            float blade = 0.045 + 0.95 * pow(sin(clamp(uv.y,0.0,1.0)*3.14159),0.75);
             p.x *= blade * (0.83+0.17*sin(uv.y*17.0+aPhase));
             p.x += (0.08*sin(uv.y*5.5+aPhase) + 0.17*sin(aPhase))*uv.y;
             p.z += 0.065*sin(uv.y*6.3+aPhase)*uv.y;
            float bend = pow(uv.y, 2.0);
            vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0);
            w.x += sin(uTime*0.8 + aPhase + uv.y*2.4) * bend * ${(1.1 * S).toFixed(3)};
            w.z += cos(uTime*0.63 + aPhase*1.7 + uv.y*2.0) * bend * ${(0.7 * S).toFixed(3)};
            vec4 mv = viewMatrix * w;
            vDist = -mv.z;
            gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform vec3 uFogC; uniform float uSun; uniform float uTime; varying vec2 vUv; varying float vPhase; varying float vDist;
            void main(){ float x = abs(vUv.x - 0.5) * 2.0;
            float edge = 1.0 - smoothstep(0.80, 1.0, x);
            float tip = 1.0 - smoothstep(0.90, 1.0, vUv.y);
            float tone = 0.8 + 0.4 * sin(vPhase);
            vec3 c = mix(vec3(0.005, 0.024, 0.035), vec3(0.025, 0.135, 0.125) * tone, vUv.y);
            // 葉脈と縁の透け
            c += vec3(0.02, 0.06, 0.04) * (1.0-smoothstep(0.0,0.12,x)) * vUv.y;
            c += vec3(0.02, 0.07, 0.06) * smoothstep(0.5, 0.9, x) * vUv.y * uSun;
            c *= 0.35 + 0.65 * uSun;
            // 遠いほど水の色に溶かす
            c = mix(c, uFogC, smoothstep(6.0, 22.0, vDist) * 0.6);
            gl_FragColor = vec4(c, 0.94 * edge * tip);
             #include <colorspace_fragment>
             }`
    }), count);
    const dummy = new THREE.Object3D();
    const clusters = Math.max(6, Math.ceil(count/7));
    for (let cl=0,i=0;cl<clusters;cl++) {
        const angle=(cl+rr(-0.18,0.18))*Math.PI*2/clusters;
        const dist=rr(6.4,8.8), cx=Math.sin(angle)*dist,cz=Math.cos(angle)*dist;
        // Keep the usual front views clear around the guide’s face and hands.
        const height=rr(0.53,1.07)*(Math.cos(angle)<-0.64 ? 0.58 : 1.0);
        for(let j=0;j<7 && i<count;j++,i++){
            const yaw=rr(0,Math.PI*2), tilt=rr(-0.48,0.48);
            dummy.position.set(cx+rr(-0.18,0.18), FLOOR-0.035, cz+rr(-0.18,0.18));
            dummy.rotation.set(0,yaw,tilt);
            dummy.scale.set(rr(0.42,0.84),height*rr(0.40,1.0),1);
            dummy.updateMatrix(); mesh.setMatrixAt(i,dummy.matrix);
        }
    }
    mesh.frustumCulled = false;
    return { mesh, uniforms };
}

export function createEnvironment(scene, random, density) {
    const sky = createSky();
    const floor = createFloor();
    const shadow = createContactShadow();
    const rays = createRays(random, Math.max(6, Math.round(10 * density)));
    const rocks = createRocks(random, Math.round(30 * density));
    const kelp = createKelp(random, Math.round(140 * density));
    const group = new THREE.Group();
    const room=createReadingRoom(density);
    group.add(room.mesh, sky.mesh, floor.mesh, shadow, rays.mesh, rocks.mesh, kelp.mesh);
    scene.add(group);
    scene.fog = new THREE.FogExp2(0x0b4266, 0.016 / S);

    return {
        update(time, palette, camera, illustrated) {
            room.update(time,palette);
            const m=camera.matrixWorld.elements;
            shadow.material.uniforms.uIllustration.value = illustrated ? 1 : 0;
            shadow.material.uniforms.uRight.value.set(m[0],-m[2]).normalize();
            sky.mesh.position.copy(camera.position);
            sky.uniforms.uTop.value.copy(palette.top);
            sky.uniforms.uMid.value.copy(palette.mid);
            sky.uniforms.uBot.value.copy(palette.bot);
            sky.uniforms.uTime.value = time;
            sky.uniforms.uSun.value = palette.caustic;
            scene.fog.color.copy(palette.fog);
            scene.fog.density = palette.fogD / S;
            floor.uniforms.uTime.value = time;
            floor.uniforms.uStrength.value = palette.caustic;
            floor.uniforms.uBase.value.copy(palette.bot).lerp(palette.mid, 0.6);
            floor.uniforms.uFogC.value.copy(palette.fog);
            floor.uniforms.uEdge.value.copy(palette.mid);
            rays.uniforms.uTime.value = time;
            rays.uniforms.uAlpha.value = palette.ray;
            rays.mesh.rotation.y = Math.sin(time * 0.02) * 0.05;
            rocks.uniforms.uTime.value = time;
            rocks.uniforms.uCaustic.value = palette.caustic;
            kelp.uniforms.uTime.value = time;
            kelp.uniforms.uFogC.value.copy(palette.fog);
            kelp.uniforms.uSun.value = palette.caustic;
        }
    };
}

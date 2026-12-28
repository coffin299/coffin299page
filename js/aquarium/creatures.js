// 魚群、クラゲ、遠景を横切る大物の影。

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { S, phaseAttribute } from "./common.js";

function fishGeometry() {
    const body = new THREE.SphereGeometry(1, 10, 7);
    body.scale(0.3, 0.52, 1.45);
    const fin = (pts) => {
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(pts.flat(), 3));
        g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array(pts.length * 2).fill(0), 2));
        g.computeVertexNormals();
        return g;
    };
    const parts = [
        body.toNonIndexed(),
        fin([[0, 0, -1.25], [0, 0.62, -2.05], [0, 0, -1.78], [0, 0, -1.25], [0, 0, -1.78], [0, -0.62, -2.05]]),
        fin([[0, 0.42, 0.25], [0, 0.85, -0.45], [0, 0.4, -0.7]]),
        fin([[0.16, -0.2, 0.55], [0.72, -0.5, 0.05], [0.2, -0.32, 0.1]]),
        fin([[-0.16, -0.2, 0.55], [-0.2, -0.32, 0.1], [-0.72, -0.5, 0.05]])
    ];
    const merged = mergeGeometries(parts, false);
    parts.forEach((g) => g.dispose());
    body.dispose();
    return merged;
}

function createFish(scene, random, density) {
    const { rnd, rr } = random;
    const time = { value: 0 };
    const material = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.3, flatShading: true, emissive: 0x0a2e42, emissiveIntensity: 0.5, side: THREE.DoubleSide });
    material.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = time;
        // 尾びれ側ほど大きく揺らす
        shader.vertexShader = "attribute float aPhase;\nuniform float uTime;\nvarying vec3 vFish;\n" + shader.vertexShader.replace("#include <begin_vertex>",
            "#include <begin_vertex>\nvFish = position;\nfloat wag = 1.0 - smoothstep(-2.05, 0.9, position.z);\ntransformed.x += sin(uTime * 6.5 + aPhase + position.z * 1.15) * 0.22 * wag;");
        // 背を暗く腹を明るくし、見る角度で虹色に光らせる
        shader.fragmentShader = "varying vec3 vFish;\n" + shader.fragmentShader.replace("#include <opaque_fragment>", `
            float belly = smoothstep(0.4, -0.4, vFish.y);
            outgoingLight *= mix(0.6, 1.35, belly);
            float fr = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)));
            vec3 sheen = 0.5 + 0.5 * cos(6.28318 * (fr + vFish.z * 0.2 + vec3(0.0, 0.33, 0.67)));
            outgoingLight += mix(vec3(0.4, 0.8, 1.0), sheen, 0.5) * pow(fr, 2.0) * 0.5;
            #include <opaque_fragment>`);
    };
    material.customProgramCacheKey = () => "fish-wag";
    const schools = [
        { n: 44, radius: 8, height: 2.4, speed: 0.05, dir: 1, size: 0.1, spread: [0.9, 0.5, 1.6], phase: 0.4 },
        { n: 32, radius: 7, height: 1.1, speed: 0.06, dir: -1, size: 0.11, spread: [0.7, 0.4, 1.3], phase: 2.6 },
        { n: 20, radius: 9.5, height: 1.4, speed: 0.04, dir: 1, size: 0.14, spread: [0.7, 0.4, 1.2], phase: 4.4 },
        { n: 10, radius: 1.8, height: 2.1, speed: 0.16, dir: 1, size: 0.045, spread: [0.3, 0.15, 0.5], phase: 1.2 }
    ];
    const fish = [];
    for (const s of schools) {
        const n = Math.max(3, Math.round(s.n * density));
        for (let i = 0; i < n; i++) {
            fish.push({ s, ox: rr(-1, 1) * s.spread[0], oy: rr(-1, 1) * s.spread[1], oz: rr(-1, 1) * s.spread[2], scale: s.size * rr(0.75, 1.3), bob: rr(0.5, 1.1), ph: rr(0, 6.28) });
        }
    }
    const geometry = fishGeometry();
    phaseAttribute(geometry, fish.length, rnd);
    const mesh = new THREE.InstancedMesh(geometry, material, fish.length);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    const color = new THREE.Color();
    fish.forEach((_, i) => mesh.setColorAt(i, color.setHSL(rr(0.52, 0.6), rr(0.35, 0.6), rr(0.42, 0.7))));
    scene.add(mesh);
    const dummy = new THREE.Object3D();
    return (t) => {
        time.value = t;
        fish.forEach((f, i) => {
            const s = f.s;
            const a = s.phase + t * s.speed * s.dir;
            const nx = Math.cos(a), nz = Math.sin(a);
            const tx = -nz * s.dir, tz = nx * s.dir;
            dummy.position.set(nx * (s.radius + f.ox) + tx * f.oz, s.height + f.oy + Math.sin(t * f.bob + f.ph) * 0.08, nz * (s.radius + f.ox) + tz * f.oz);
            dummy.lookAt(dummy.position.x + tx, dummy.position.y + Math.cos(t * f.bob + f.ph) * 0.05, dummy.position.z + tz);
            dummy.scale.setScalar(f.scale);
            dummy.updateMatrix();
            mesh.setMatrixAt(i, dummy.matrix);
        });
        mesh.instanceMatrix.needsUpdate = true;
    };
}

function createJellies(scene, random, density) {
    const { rnd, rr } = random;
    const hues = [0xffaacd, 0x96e1ff, 0xbeafff, 0xffc3aa, 0x8cffe1];
    const count = Math.max(3, Math.round(7 * density));
    const uniforms = { uTime: { value: 0 }, uGlow: { value: 0.5 } };
    const bellGeo = new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.58);
    const bell = new THREE.InstancedMesh(bellGeo, new THREE.ShaderMaterial({
        uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vC; varying vec3 vL;
            void main(){ mat4 m = modelViewMatrix * instanceMatrix; vec4 mv = m * vec4(position,1.0); vL = position;
            vN = normalize(mat3(m) * normal); vV = normalize(-mv.xyz); vC = instanceColor; gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform float uGlow; uniform float uTime; varying vec3 vN; varying vec3 vV; varying vec3 vC; varying vec3 vL;
            void main(){ float fr = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0);
            // 傘の放射状の筋と、内側から脈打つ光
            float rib = pow(0.5 + 0.5 * cos(atan(vL.z, vL.x) * 12.0), 6.0);
            float pulse = 0.5 + 0.5 * sin(vL.y * 8.0 - uTime * 2.0);
            float core = smoothstep(0.0, 1.0, vL.y) * (0.6 + 0.4 * pulse);
            vec3 col = vC * (0.55 + fr * 1.5 + rib * 0.5) + mix(vC, vec3(1.0), 0.5) * core * 0.4;
            gl_FragColor = vec4(col, uGlow * (0.14 + fr * 0.62 + rib * 0.15 + core * 0.12)); }`
    }), count);
    const strands = [];
    for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const g = new THREE.PlaneGeometry(0.16, 3, 1, 12);
        g.rotateY(-a + Math.PI / 2);
        g.translate(Math.cos(a) * 0.62, -1.4, Math.sin(a) * 0.62);
        strands.push(g);
    }
    const tentGeo = mergeGeometries(strands);
    strands.forEach((g) => g.dispose());
    phaseAttribute(tentGeo, count, rnd);
    const tentacles = new THREE.InstancedMesh(tentGeo, new THREE.ShaderMaterial({
        uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        vertexShader: `attribute float aPhase; uniform float uTime; varying vec2 vUv; varying vec3 vC;
            void main(){ vUv = uv; vC = instanceColor; vec3 p = position; float bend = pow(1.0 - uv.y, 1.6);
            p.x += sin(uTime*1.4 + aPhase + (1.0-uv.y)*4.2) * bend * 0.3;
            p.z += cos(uTime*1.1 + aPhase*1.3 + (1.0-uv.y)*3.6) * bend * 0.22;
            gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p,1.0); }`,
        fragmentShader: `uniform float uGlow; uniform float uTime; varying vec2 vUv; varying vec3 vC;
            void main(){ float edge = smoothstep(0.0,0.3,vUv.x)*smoothstep(1.0,0.7,vUv.x);
            // 触手を伝う光の粒
            float spark = pow(0.5 + 0.5 * sin(vUv.y * 18.0 + uTime * 3.0), 8.0);
            gl_FragColor = vec4(vC * (1.25 + spark), uGlow * edge * mix(0.06, 0.75, vUv.y) * (0.8 + spark * 0.6)); }`
    }), count);
    const data = [];
    for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + rr(-0.3, 0.3);
        const d = rr(6.5, 10);
        data.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, y: rr(1.2, 4), r: rr(0.25, 0.45), rise: rr(0.05, 0.1), ph: rr(0, 6.28), pulse: rr(0.5, 0.85) });
        const c = new THREE.Color(hues[i % hues.length]);
        bell.setColorAt(i, c);
        tentacles.setColorAt(i, c);
    }
    for (const mesh of [bell, tentacles]) {
        mesh.frustumCulled = false;
        mesh.renderOrder = 6;
        scene.add(mesh);
    }
    const dummy = new THREE.Object3D();
    return (t, dt, depth) => {
        uniforms.uTime.value = t;
        uniforms.uGlow.value = THREE.MathUtils.lerp(0.25, 0.95, depth);
        data.forEach((j, i) => {
            j.y += j.rise * dt;
            if (j.y > 5) {
                j.y = 1.2;
            }
            const pulse = Math.sin(t * j.pulse * Math.PI * 2 + j.ph);
            dummy.position.set(j.x + Math.sin(t * 0.16 + j.ph) * 0.4, j.y + pulse * 0.08, j.z + Math.cos(t * 0.13 + j.ph * 1.4) * 0.4);
            dummy.scale.set(j.r * (1 + pulse * 0.09), j.r * (1 - pulse * 0.12), j.r * (1 + pulse * 0.09));
            dummy.updateMatrix();
            bell.setMatrixAt(i, dummy.matrix);
            tentacles.setMatrixAt(i, dummy.matrix);
        });
        bell.instanceMatrix.needsUpdate = true;
        tentacles.instanceMatrix.needsUpdate = true;
    };
}

function createGiant(scene) {
    const whaleShape = new THREE.Shape();
    whaleShape.moveTo(9, 0);
    whaleShape.bezierCurveTo(6, 1.7, 0.5, 2.1, -5.4, 1.05);
    whaleShape.bezierCurveTo(-7.6, 0.68, -8.6, 0.4, -9.4, 0);
    whaleShape.lineTo(-11.9, 1.35);
    whaleShape.quadraticCurveTo(-10.4, 0, -11.6, -1.1);
    whaleShape.lineTo(-9, -0.6);
    whaleShape.bezierCurveTo(-5.4, -1.55, 1.8, -2.0, 6.5, -1.15);
    whaleShape.quadraticCurveTo(8.6, -0.6, 9, 0);
    const mantaShape = new THREE.Shape();
    mantaShape.moveTo(4.6, 0);
    mantaShape.bezierCurveTo(1.6, 4.6, -2.2, 7.4, -5.2, 4.4);
    mantaShape.bezierCurveTo(-2.6, 1.5, -3.6, 0.3, -4.6, 0);
    mantaShape.bezierCurveTo(-3.6, -0.3, -2.6, -1.5, -5.2, -4.4);
    mantaShape.bezierCurveTo(-2.2, -7.4, 1.6, -4.6, 4.6, 0);
    const make = (shape, depth) => {
        const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }),
            new THREE.MeshBasicMaterial({ color: 0x03203a, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
        mesh.scale.setScalar(S);
        scene.add(mesh);
        return mesh;
    };
    const whale = make(whaleShape, 1.6);
    const manta = make(mantaShape, 0.5);
    manta.rotation.x = -Math.PI / 2;
    return (t, depth) => {
        const cycle = 56;
        const tt = (t + 9) % cycle;
        const isWhale = Math.floor((t + 9) / cycle) % 2 === 0;
        const active = isWhale ? whale : manta;
        (isWhale ? manta : whale).visible = false;
        // 周期の後半は姿を消す
        if (tt > 26) {
            active.visible = false;
            return;
        }
        const k = tt / 26;
        const a = THREE.MathUtils.lerp(-2.5, -0.65, k);
        const r = 46 * S;
        active.visible = true;
        active.position.set(Math.sin(a) * r, (isWhale ? 5.5 : 3.5) * S + 0.5, -Math.cos(a) * r);
        active.rotation.y = -a;
        active.rotation.z = Math.sin(t * (isWhale ? 0.5 : 1.1)) * (isWhale ? 0.03 : 0.08);
        active.material.opacity = 0.34 * Math.sin(k * Math.PI) * THREE.MathUtils.lerp(1, 0.6, depth);
    };
}

export function createCreatures(scene, random, density) {
    const fish = createFish(scene, random, density);
    const jellies = createJellies(scene, random, density);
    const giant = createGiant(scene);
    return {
        update(t, dt, depth) {
            fish(t);
            jellies(t, dt, depth);
            giant(t, depth);
        }
    };
}

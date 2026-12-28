// 魚群、クラゲ、遠景を横切る大物の影。

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { S, phaseAttribute } from "./common.js";

import { createArchiveFish } from "./archive-fish.js";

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
            gl_FragColor = vec4(col, uGlow * (0.14 + fr * 0.62 + rib * 0.15 + core * 0.12));
            #include <colorspace_fragment>
            }`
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
            void main(){ float edge = smoothstep(0.0,0.3,vUv.x)*(1.0-smoothstep(0.7,1.0,vUv.x));
            // 触手を伝う光の粒
            float spark = pow(0.5 + 0.5 * sin(vUv.y * 18.0 + uTime * 3.0), 8.0);
            gl_FragColor = vec4(vC * (1.25 + spark), uGlow * edge * mix(0.06, 0.75, vUv.y) * (0.8 + spark * 0.6));
            #include <colorspace_fragment>
            }`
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
    const fish = createArchiveFish(scene, density);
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

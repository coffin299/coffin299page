// 水の色、フォグ、光の柱、海底、岩と海藻。

import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { WATER_GLSL, injectWorld } from "../shaders.js";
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
              float h = d.y * 0.5 + 0.5;
              vec3 c = h > 0.5 ? mix(uMid, uTop, smoothstep(0.5, 0.88, h)) : mix(uBot, uMid, smoothstep(0.05, 0.5, h));
              float az = atan(d.z, d.x);
              // 継ぎ目が出ないよう円周上の座標でノイズを取る
              vec2 ring = vec2(cos(az), sin(az));
              // 上から差し込む光の筋
              float streak = wFbm(ring * 5.0 + vec2(uTime * 0.03, d.y * 0.4));
              float shaft = smoothstep(0.45, 0.75, streak) * smoothstep(-0.05, 0.35, d.y);
              c += uTop * shaft * 0.9 * uSun;
              // 水面の揺らぎ
              float surface = smoothstep(0.08, 0.4, d.y);
              vec2 sp = d.xz / max(d.y, 0.05);
              c += uTop * wCaustic(sp * 0.35, uTime * 0.4) * surface * 1.4 * uSun;
              // 太陽のにじみ
              float sun = max(dot(d, normalize(vec3(0.3, 1.0, -0.4))), 0.0);
              c += uTop * pow(sun, 6.0) * 1.2 * uSun;
              // 遠くの岩礁の影を水平線で水の色へ戻す
              float fade = smoothstep(-0.04, 0.03, d.y);
              float ridge = 0.04 + wFbm(ring * 3.0 + 4.0) * 0.2;
              float far = smoothstep(ridge, ridge - 0.012, d.y) * fade;
              c = mix(c, mix(c, uBot, 0.5), far * 0.7);
              float ridge2 = 0.02 + wFbm(ring * 6.0 + 11.0) * 0.12;
              float near = smoothstep(ridge2, ridge2 - 0.01, d.y) * fade;
              c = mix(c, mix(c, uBot, 0.7), near * 0.6);
              // 水平線付近のもや
              c += uMid * exp(-abs(d.y - 0.02) * 20.0) * 0.2;
              gl_FragColor = vec4(c, 1.0);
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
              vec2 p = vW.xz / ${S.toFixed(3)};
              float r = length(p);
              // 遠くでは細かい模様を弱めてちらつきを抑える
              float detail = 1.0 - smoothstep(10.0, 40.0, r);
              // 砂紋の起伏を陰影で表す
              float h0 = ripple(p);
              float h1 = ripple(p + vec2(0.08, 0.05));
              float relief = clamp((h0 - h1) * 4.0, -1.0, 1.0) * detail;
              float patches = wFbm(p * 0.18);
              float grain = (wNoise(p * 12.0) - 0.5) * 0.08 * detail;
              vec3 sand = mix(uBase * vec3(0.85, 0.95, 1.05), uBase * vec3(1.15, 1.08, 0.95), patches);
              sand *= 0.9 + relief * 0.18 + grain;
              // 色ずれを付けた光の網目
              vec2 cuv = p * 0.2;
              float t = uTime * 0.45;
              vec3 c = vec3(wCaustic(cuv, t), wCaustic(cuv + 0.003, t), wCaustic(cuv + 0.006, t));
              c = pow(c, vec3(0.8)) + wCaustic(cuv * 1.6 + 3.1, t * 1.2) * 0.5;
              float falloff = smoothstep(60.0, 4.0, r);
              vec3 col = sand * (0.6 + 0.5*smoothstep(80.0, 6.0, r)) + uGlow * c * uStrength * 0.35 * falloff;
              // 深海では海底に淡い発光を散らす
              float bio = smoothstep(0.62, 0.8, wFbm(p * 0.4 + uTime * 0.02)) * smoothstep(0.45, 0.1, uStrength);
              col += vec3(0.02, 0.12, 0.2) * bio * falloff;
              col = mix(col, uFogC, smoothstep(12.0, 60.0, r));
              gl_FragColor = vec4(col, 1.0);
              #include <fog_fragment>
              // 海底の端を背景の色へつなげる
              gl_FragColor.rgb = mix(gl_FragColor.rgb, uEdge, smoothstep(40.0, 80.0, r));
            }`
    }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = FLOOR;
    return { mesh, uniforms };
}

function createContactShadow() {
    // 足元に柔らかい影を落として接地感を出す
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
        fragmentShader: `varying vec2 vUv;
            void main(){ float d = length(vUv - 0.5);
            float a = smoothstep(0.5, 0.0, d) * 0.45 + smoothstep(0.22, 0.0, d) * 0.25;
            gl_FragColor = vec4(0.0, 0.02, 0.05, a); }`
    }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = FLOOR + 0.005;
    return mesh;
}

function createRays(random, count) {
    const { rnd, rr } = random;
    const uniforms = { uTime: { value: 0 }, uAlpha: { value: 0.3 }, uColor: { value: new THREE.Color(0xcdf2ff) } };
    const geometry = new THREE.CylinderGeometry(1.1 * S, 3.6 * S, 46 * S, 12, 1, true);
    phaseAttribute(geometry, count, rnd);
    const mesh = new THREE.InstancedMesh(geometry, new THREE.ShaderMaterial({
        uniforms,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        vertexShader: `attribute float aPhase; varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vPhase;
            void main(){ vUv = uv; vPhase = aPhase; mat4 m = modelViewMatrix * instanceMatrix; vec4 mv = m * vec4(position,1.0);
            vN = normalize(mat3(m) * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `${WATER_GLSL}
            uniform float uTime; uniform float uAlpha; uniform vec3 uColor; varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vPhase;
            void main(){ float vertical = pow(vUv.y, 1.4);
            float flicker = 0.72 + 0.28 * sin(uTime*0.5 + vPhase*3.0);
            float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
            // 柱の中に細い光の筋を流す
            float a = vUv.x * 6.28318;
            float lines = 0.55 + 0.9 * wNoise(vec2(cos(a), sin(a)) * 3.0 + vPhase + uTime * 0.15);
            float dust = 0.8 + 0.4 * wNoise(vec2(vUv.y * 8.0 - uTime * 0.2, vPhase));
            gl_FragColor = vec4(uColor, uAlpha * vertical * flicker * edge * lines * dust * 1.3); }`
    }), count);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + rr(-0.3, 0.3);
        // キャラの真上は避けて周囲に立てる
        const dist = rr(10, 30) * S;
        dummy.position.set(Math.cos(angle) * dist, 14 * S, Math.sin(angle) * dist);
        dummy.rotation.set(-0.06, 0, 0.22);
        dummy.scale.set(rr(0.7, 1.3), 1, rr(0.7, 1.3));
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    return { mesh, uniforms };
}

function createRocks(random, count) {
    const { rnd, rr } = random;
    const parts = [];
    const v = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
        const angle = rnd() * Math.PI * 2;
        const far = rnd() < 0.45;
        const dist = (far ? rr(40, 52) : rr(26, 36)) * S;
        const radius = rr(1.2, 4.2) * S * (far ? 1.7 : 1);
        const source = new THREE.IcosahedronGeometry(radius, 3);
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
    const geometry = new THREE.PlaneGeometry(0.7 * S, 1, 2, 16);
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
            p.x *= 0.35 + 0.65 * sin(uv.y * 3.14159) + 0.15 * sin(uv.y * 30.0 + aPhase);
            float bend = pow(uv.y, 2.0);
            vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0);
            w.x += sin(uTime*0.8 + aPhase + uv.y*2.4) * bend * ${(1.1 * S).toFixed(3)};
            w.z += cos(uTime*0.63 + aPhase*1.7 + uv.y*2.0) * bend * ${(0.7 * S).toFixed(3)};
            vec4 mv = viewMatrix * w;
            vDist = -mv.z;
            gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform vec3 uFogC; uniform float uSun; uniform float uTime; varying vec2 vUv; varying float vPhase; varying float vDist;
            void main(){ float x = abs(vUv.x - 0.5) * 2.0;
            float edge = smoothstep(1.0, 0.8, x);
            float tip = smoothstep(1.0, 0.9, vUv.y);
            float tone = 0.8 + 0.4 * sin(vPhase);
            vec3 c = mix(vec3(0.004, 0.016, 0.014), vec3(0.03, 0.11, 0.07) * tone, vUv.y);
            // 葉脈と縁の透け
            c += vec3(0.02, 0.06, 0.04) * smoothstep(0.12, 0.0, x) * vUv.y;
            c += vec3(0.02, 0.07, 0.06) * smoothstep(0.5, 0.9, x) * vUv.y * uSun;
            c *= 0.35 + 0.65 * uSun;
            // 遠いほど水の色に溶かす
            c = mix(c, uFogC, smoothstep(6.0, 22.0, vDist) * 0.6);
            gl_FragColor = vec4(c, 0.92 * edge * tip); }`
    }), count);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
        const angle = rnd() * Math.PI * 2;
        const dist = rr(26, 38) * S;
        dummy.position.set(Math.cos(angle) * dist, FLOOR - 0.05, Math.sin(angle) * dist);
        dummy.rotation.y = rnd() * Math.PI;
        dummy.scale.set(rr(0.7, 1.2), rr(4, 9) * S, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.frustumCulled = false;
    return { mesh, uniforms };
}

export function createEnvironment(scene, random, density) {
    const sky = createSky();
    const floor = createFloor();
    const rays = createRays(random, Math.round(12 * density));
    const rocks = createRocks(random, Math.round(30 * density));
    const kelp = createKelp(random, Math.round(50 * density));
    const group = new THREE.Group();
    group.add(sky.mesh, floor.mesh, createContactShadow(), rays.mesh, rocks.mesh, kelp.mesh);
    scene.add(group);
    scene.fog = new THREE.FogExp2(0x0b4266, 0.016 / S);

    return {
        update(time, palette, camera) {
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

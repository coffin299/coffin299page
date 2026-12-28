// アバターのデータを読み込み、トゥーン調のマテリアルへ差し替える。

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { KTX2Loader } from "three/addons/loaders/KTX2Loader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { applyShading } from "./shading.js";

const BASIS_PATH = "https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/libs/basis/";

function unpack(rig, onProgress) {
    return new Promise((resolve, reject) => {
        const worker = new Worker(new URL("./unpack.worker.js", import.meta.url));
        worker.onmessage = (event) => {
            const message = event.data;
            // 進捗通知だけなら待ち続ける
            if (message.progress !== undefined) {
                onProgress(Math.min(message.progress, 1));
                return;
            }
            worker.terminate();
            if (message.error) {
                reject(new Error(message.error));
            } else {
                resolve(message.data);
            }
        };
        worker.onerror = (event) => {
            worker.terminate();
            reject(new Error(event.message || "worker"));
        };
        worker.postMessage({
            base: new URL(rig.dir, document.baseURI).href,
            parts: rig.parts,
            a: rig.a,
            b: rig.b
        });
    });
}

function gradientMap(low = 150, mid = 205) {
    // 影を柔らかく2段に分けるグラデーション
    const data = new Uint8Array([low, low, low, 255, mid, mid, mid, 255, 255, 255, 255, 255]);
    const texture = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    return texture;
}

function restoreGeometry(material, entry, outline, face = false) {
    const matrix = new THREE.Matrix4().fromArray(entry.m);
    const normal = new THREE.Matrix3().fromArray(entry.n);
    material.onBeforeCompile = (shader) => {
        shader.uniforms.uRestore = { value: matrix };
        shader.uniforms.uRestoreN = { value: normal };
        // モーフ適用後、スキニング前に座標を戻す
        let vertex = "uniform mat4 uRestore;\nuniform mat3 uRestoreN;\n" + shader.vertexShader;
        vertex = vertex.replace("#include <morphnormal_vertex>", "#include <morphnormal_vertex>\nobjectNormal = normalize(uRestoreN * objectNormal);");
        vertex = vertex.replace("#include <morphtarget_vertex>", "#include <morphtarget_vertex>\ntransformed = (uRestore * vec4(transformed, 1.0)).xyz;");
        // 輪郭はスキニング後の法線方向へ膨らませ、目の周りは描かない
        if (outline) {
            vertex = "attribute float _outline;\nvarying float vOutline;\n" + vertex.replace("#include <skinning_vertex>",
                "#include <skinning_vertex>\nvOutline = _outline;\ntransformed += normalize(objectNormal) * 0.0005 * _outline;");
            shader.fragmentShader = "varying float vOutline;\n" + shader.fragmentShader.replace("#include <clipping_planes_fragment>",
                "#include <clipping_planes_fragment>\nif (vOutline < 0.5) discard;");
        }
        shader.vertexShader = vertex;
        // 輪郭以外は質感ごとの陰影を付ける
        if (!outline) {
            applyShading(shader, entry.k || 0, face);
        }
    };
    material.customProgramCacheKey = () => (outline ? "restore-outline" : "restore");
}

function toonMaterial(source, entry, gradient, face) {
    const material = new THREE.MeshToonMaterial({
        color: source.color,
        map: source.map,
        gradientMap: gradient,
        side: source.side,
        alphaTest: source.alphaTest,
        transparent: source.transparent,
        opacity: source.opacity,
        fog: false
    });
    // 透過部分は奥の描画を隠さない
    if (source.transparent) {
        material.depthWrite = false;
        material.alphaTest = 0.02;
    }
    if (source.emissiveMap) {
        material.emissiveMap = source.emissiveMap;
        material.emissive.copy(source.emissive);
    }
    // 目以外の顔は陰影を控えめにする
    if (entry.m && entry.n) {
        restoreGeometry(material, entry, false, face && entry.k !== 4);
    } else {
        material.onBeforeCompile = (shader) => applyShading(shader, entry.k || 0, face && entry.k !== 4);
        material.customProgramCacheKey = () => "direct-toon";
    }
    return material;
}

function outlineFor(mesh, entry) {
    const material = new THREE.MeshToonMaterial({ color: 0x000000, emissive: 0x4a3a48, side: THREE.BackSide, fog: false });
    restoreGeometry(material, entry, true);
    const shell = new THREE.SkinnedMesh(mesh.geometry, material);
    shell.bind(mesh.skeleton, mesh.bindMatrix);
    shell.frustumCulled = false;
    shell.renderOrder = 1;
    // 表情の変形も輪郭に反映する
    if (mesh.morphTargetInfluences) {
        shell.morphTargetInfluences = mesh.morphTargetInfluences;
        shell.morphTargetDictionary = mesh.morphTargetDictionary;
    }
    return shell;
}

function surfaceKind(name) {
    if (/eye|iris|pupil|lash|eyebrow/i.test(name)) return 4;
    if (/fur|tail|fluff/i.test(name)) return 5;
    if (/hair|bang/i.test(name)) return 1;
    if (/skin|face|body/i.test(name)) return 2;
    if (/metal|buckle|jewel/i.test(name)) return 3;
    return 0;
}

async function loadDirect(renderer, onProgress) {
    const ktx2 = new KTX2Loader().setTranscoderPath(BASIS_PATH).detectSupport(renderer);
    const loader = new GLTFLoader().setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);
    let gltf;
    try {
        for (const name of ["avatar.glb", "ash-avatar.glb"]) {
            try {
                gltf = await loader.loadAsync(new URL("../../private-assets/" + name, import.meta.url).href,
                    (event) => { if (event.total) onProgress(event.loaded / event.total * 0.9); });
                break;
            } catch (error) {
                if (name === "ash-avatar.glb") throw error;
            }
        }
    } finally {
        ktx2.dispose();
    }
    const gradient = gradientMap();
    const faceGradient = gradientMap(215, 238);
    const originals = new Set();
    const retained = new Set();
    gltf.scene.traverse((mesh) => {
        if (!mesh.isMesh) return;
        const convert = (source) => {
            originals.add(source);
            const name = source.name + " " + mesh.name;
            const kind = surfaceKind(name);
            const face = kind === 2 && /face/i.test(name);
            const material = toonMaterial(source, { k: kind }, face ? faceGradient : gradient, face);
            material.alphaTest = source.alphaTest;
            material.depthWrite = source.depthWrite;
            for (const value of Object.values(material)) if (value?.isTexture) retained.add(value);
            return material;
        };
        mesh.material = Array.isArray(mesh.material) ? mesh.material.map(convert) : convert(mesh.material);
        mesh.frustumCulled = false;
    });
    const unused = new Set();
    for (const material of originals) {
        for (const value of Object.values(material)) if (value?.isTexture && !retained.has(value)) unused.add(value);
        material.dispose();
    }
    unused.forEach((texture) => texture.dispose());
    onProgress(1);
    return { root: gltf.scene, animations: gltf.animations, gradients: [gradient, faceGradient], direct: true };
}

export async function loadAvatar(renderer, onProgress) {
    try {
        return await loadDirect(renderer, onProgress);
    } catch (error) {
        console.info("Direct GLB unavailable; trying packed avatar", error);
    }

    const rig = (await import("./rig.gen.js")).default;
    const data = await unpack(rig, (value) => onProgress(value * 0.9));
    const ktx2 = new KTX2Loader().setTranscoderPath(BASIS_PATH).detectSupport(renderer);
    const loader = new GLTFLoader().setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);
    let gltf;
    try {
        gltf = await loader.parseAsync(data, "");
    } finally {
        ktx2.dispose();
    }
    const gradient = gradientMap();
    const faceGradient = gradientMap(215, 238);
    const groups = {};
    for (const [group, entries] of Object.entries(rig.meshes)) {
        groups[group] = [];
        for (const entry of entries) {
            const mesh = gltf.scene.getObjectByName(entry.id);
            // 対応表と合わないメッシュは無視する
            if (!mesh || !mesh.isSkinnedMesh) {
                continue;
            }
            const source = mesh.material;
            mesh.material = toonMaterial(source, entry, group === "face" ? faceGradient : gradient, group === "face");
            // 青白く見えやすい顔の肌に血色を足す
            if (entry.o) {
                mesh.material.color = source.color.clone().multiply(new THREE.Color(1.0, 0.88, 0.84));
            }
            source.dispose();
            mesh.frustumCulled = false;
            mesh.renderOrder = source.transparent ? 2 : 1;
            groups[group].push(mesh);
            // 輪郭は顔の肌だけに付ける
            if (entry.o && mesh.geometry.getAttribute("_outline")) {
                mesh.add(outlineFor(mesh, entry));
            }
        }
    }
    onProgress(1);
    return { rig, root: gltf.scene, groups, gradients: [gradient, faceGradient] };
}

export function disposeAvatar(avatar) {
    const textures = new Set(avatar.gradients);
    avatar.root.traverse((object) => {
        if (!object.isMesh) {
            return;
        }
        object.geometry.dispose();
        for (const material of [object.material].flat()) {
            for (const value of Object.values(material)) {
                if (value?.isTexture) textures.add(value);
            }
            material.dispose();
        }
        if (object.skeleton) {
            object.skeleton.dispose();
        }
    });
    textures.forEach((texture) => texture.dispose());
}

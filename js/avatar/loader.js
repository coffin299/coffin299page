// アバターのデータを読み込み、トゥーン調のマテリアルへ差し替える。

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { KTX2Loader } from "three/addons/loaders/KTX2Loader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { applyShading } from "./shading.js";

const BASIS_PATH = "https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/libs/basis/";
const DATA_DIR = new URL("../../assets/q/", import.meta.url).href;

function gradientMap(low = 150, mid = 205) {
    // 影を柔らかく2段に分けるグラデーション
    const data = new Uint8Array([low, low, low, 255, mid, mid, mid, 255, 255, 255, 255, 255]);
    const texture = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    return texture;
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
    // 斜めから見た模様のちらつきを抑える
    if (source.map) {
        source.map.anisotropy = 4;
    }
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
    material.onBeforeCompile = (shader) => applyShading(shader, entry.k || 0, face && entry.k !== 4);
    material.customProgramCacheKey = () => "direct-toon";
    // 変換済みモデルでは、読み込み側が材質へ処理を足す
    if (entry.attach) {
        entry.attach(material);
    }
    return material;
}

function outlineFor(mesh, entry) {
    const material = new THREE.MeshToonMaterial({ color: 0x000000, emissive: 0x4a3a48, side: THREE.BackSide, fog: false });
    material.onBeforeCompile = (shader) => {
        // 輪郭はスキニング後の法線方向へ膨らませ、目の周りは描かない
        shader.vertexShader = "attribute float _a0;\nvarying float vOutline;\n" + shader.vertexShader.replace("#include <skinning_vertex>",
            "#include <skinning_vertex>\nvOutline = _a0;\ntransformed += normalize(objectNormal) * 0.0005 * _a0;");
        // 輪郭メッシュの上には深度差の線を重ねない
        shader.fragmentShader = "varying float vOutline;\nlayout(location = 1) out highp vec4 gEdge;\n" + shader.fragmentShader.replace("#include <clipping_planes_fragment>",
            "#include <clipping_planes_fragment>\nif (vOutline < 0.5) discard;\ngEdge = vec4(0.0, 0.0, 0.0, 1.0);");
    };
    material.customProgramCacheKey = () => "outline";
    entry.attach(material);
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

async function withLoader(renderer, run) {
    const ktx2 = new KTX2Loader().setTranscoderPath(BASIS_PATH).detectSupport(renderer);
    const loader = new GLTFLoader().setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);
    try {
        return await run(loader);
    } finally {
        ktx2.dispose();
    }
}

async function loadDirect(renderer, onProgress) {
    // 変換元のマスターはモーションを持たないため、確認用に置いたGLBだけを読む
    const gltf = await withLoader(renderer, (loader) => loader.loadAsync(new URL("../../private-assets/avatar.glb", import.meta.url).href,
        (event) => { if (event.total) onProgress(event.loaded / event.total * 0.9); }));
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
    // 配信が有効なときだけ印が付く。無効な間は取得を試みない
    const release = document.documentElement.dataset.avatar;
    if (!release) {
        throw new Error("avatar disabled");
    }
    // モーションと表情を使える変換済みモデルを優先する
    let boot;
    try {
        boot = (await import(DATA_DIR + "boot.js?v=" + encodeURIComponent(release))).default;
    } catch (error) {
        // ローカルで変換済みモデルがないときだけ、確認用のGLBを直接読む
        if (release !== "local") {
            throw error;
        }
        console.info("変換済みアバターがないため確認用GLBを探します", error);
        return loadDirect(renderer, onProgress);
    }
    const data = await boot({
        THREE,
        base: DATA_DIR,
        parse: (buffer) => withLoader(renderer, (loader) => loader.parseAsync(buffer, "")),
        onProgress: (value) => onProgress(value * 0.9)
    });
    const gradient = gradientMap();
    const faceGradient = gradientMap(215, 238);
    const groups = {};
    for (const [group, entries] of Object.entries(data.groups)) {
        groups[group] = [];
        for (const entry of entries) {
            const mesh = entry.mesh;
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
            if (entry.o && mesh.geometry.getAttribute("_a0")) {
                mesh.add(outlineFor(mesh, entry));
            }
        }
    }
    onProgress(1);
    return { rig: data.rig, root: data.root, groups, gradients: [gradient, faceGradient] };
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

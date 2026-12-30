// トップページの3Dステージ。アバターと水族館を同じシーンで描く。

import * as THREE from "three";
import { createAquarium } from "./aquarium/index.js";
import { createAvatar } from "./avatar/avatar.js";
import { createCameraRig } from "./avatar/camera.js";
import { disposeAvatar, loadAvatar } from "./avatar/loader.js?v=2";
import { REACTIONS, sectionFor } from "./avatar/sections.js";
import { updateShading } from "./avatar/shading.js";
import { createUI } from "./avatar/ui.js";
import { createPost } from "./post.js";
import { isMobile, motionAllowed, resolveTier } from "./scene/quality.js";

const canvas = document.getElementById("world-canvas");
let renderer = null;
let scene = null;
let camera = null;
let rig = null;
let aquarium = null;
let loaded = null;
let avatar = null;
let illustratedGuide = null;
let loading = false;
let frameId = 0;
let last = 0;
let tier = "";
let section = sectionFor(window.stageSection || "hero");
let reaction = 0;
let hudClock = 0;
let previousQuality = "auto";
const pointer = new THREE.Vector2();
const headPos = new THREE.Vector3();
const keyOffset = new THREE.Vector3(0.8, 1.5, 0);
let lights = null;
let post = null;
// カードより手前にアバターを重ねるためのキャンバス
const front = document.createElement("canvas");
front.className = "stage-front";
front.setAttribute("aria-hidden", "true");
front.hidden = true;
document.querySelector("main").after(front);
const frontContext = front.getContext("2d");
const subject = {
    backdrop(draw) {
        // 背景だけを描く
        avatar.object.visible = false;
        draw();
        avatar.object.visible = true;
    },
    isolate(draw) {
        // 水族館を隠してアバターだけを描く
        aquarium.group.visible = false;
        draw();
        aquarium.group.visible = true;
    },
    overlay(draw) {
        // つついたときの泡はアバターより手前に出す
        camera.layers.set(1);
        draw();
        camera.layers.set(0);
    },
    capture: null
};

function captureFront() {
    if (front.width !== canvas.width || front.height !== canvas.height) {
        front.width = canvas.width;
        front.height = canvas.height;
    }
    frontContext.clearRect(0, 0, front.width, front.height);
    frontContext.drawImage(canvas, 0, 0);
}

const ui = createUI({
    avatar: () => avatar,
    spin: (dir) => rig && rig.spin(dir),
    zoom: (factor) => rig && rig.zoomBy(factor),
    toggleMotion: () => {
        const current = document.documentElement.dataset.quality;
        if (current === "still") {
            window.applyQuality(previousQuality, true);
        } else {
            previousQuality = current || "auto";
            window.applyQuality("still", true);
        }
    }
});

function closeLoader() {
    if (typeof window.finishDiveLoader === "function") {
        window.finishDiveLoader();
    }
}

function fail(error) {
    console.warn("3D表示を使えないため静止画を表示します", error);
    document.body.classList.add("stage-failed");
    ui.failed();
    closeLoader();
}

function build() {
    // 切り抜きを透過で書き出せるようアルファ付きにする
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(30, 1, 0.05, 120);
    rig = createCameraRig(camera);
    const hemi = new THREE.HemisphereLight(0xffffff, 0x8a96a8, 1.6);
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    const rim = new THREE.DirectionalLight(0x7fd4ff, 0.8);
    rim.position.set(-3, 2, -4);
    scene.add(hemi, key, key.target, rim);
    lights = { hemi, key };
    post = createPost(renderer);
    resize();
    rig.go(section, true);
    buildAquarium();
    bindInput();
    window.addEventListener("resize", () => {
        if (motionAllowed() && tier !== resolveTier()) buildAquarium();
        else resize();
    });
    canvas.addEventListener("webglcontextlost", (event) => {
        event.preventDefault();
        stop();
        fail(new Error("context lost"));
    });
}

function buildAquarium() {
    const next = resolveTier();
    if (aquarium && next === tier) {
        return;
    }
    if (aquarium) {
        aquarium.dispose();
    }
    tier = next;
    // モバイルとLowでは個数を半分にする
    aquarium = createAquarium(scene, tier === "low" ? 0.45 : 1);
    aquarium.setDepth(section.depth, true);
    resize();
}

function resize() {
    if (!renderer) {
        return;
    }
    const width = window.innerWidth;
    const height = Math.max(window.innerHeight, 1);
    const cap = document.documentElement.dataset.quality === "low" ? 1 : isMobile() ? 1.5 : 2;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
    renderer.setSize(width, height, false);
    rig.resize(width, height);
}

// The release checkout may intentionally omit the private rig and generated
// portrait. Use the site's own illustration in that case, never a substitute rig.
// Anchoring the cutout at the guide's feet preserves the section cameras and zoom.
async function showIllustratedGuide() {
    const art = document.getElementById("stage-figure");
    // If the optional portrait was not shipped, its HTML error handler switches
    // to a bundled illustration. decode() can reject during that source switch.
    let source = art;
    try {
        await source.decode();
    } catch {
        source = new Image();
        source.src = new URL("assets/loading1.png", document.baseURI).href;
        try { await source.decode(); } catch { return; }
    }
    if (!scene || !source.naturalHeight || illustratedGuide) return;
    const map = new THREE.Texture(source);
    map.colorSpace = THREE.SRGBColorSpace;
    map.needsUpdate = true;
    const material = new THREE.SpriteMaterial({ map, transparent: true, alphaTest: 0.025, depthWrite: true, fog: false });
    illustratedGuide = new THREE.Sprite(material);
    illustratedGuide.userData.walkingArt = source !== art || art.classList.contains("is-shipped-illustration");
    illustratedGuide.name = "Guide illustration (model unavailable)";
    illustratedGuide.renderOrder = 2; // draw after distant glass and kelp, before the closest bubbles
    // The bundled 1024 × 1536 PNG has 48 transparent rows below its shoe.
    illustratedGuide.center.set(0.5, illustratedGuide.userData.walkingArt ? 48 / 1536 : 0);
    const height = 1.30;
    illustratedGuide.scale.set(height * source.naturalWidth / source.naturalHeight, height, 1);
    illustratedGuide.position.y = 0.004;
    scene.add(illustratedGuide);
    document.body.classList.add("has-illustration");
}

async function loadModel() {
    if (loaded || loading) {
        return;
    }
    loading = true;
    try {
        loaded = await loadAvatar(renderer, ui.progress);
        avatar = createAvatar(loaded);
        scene.add(avatar.object);
        applyAvatar(true);
        ui.loaded();
    } catch (error) {
        console.warn("アバターを読み込めなかったため画像を表示します", error);
        // 途中まで組み上がったアバターを残さない
        if (avatar) {
            scene.remove(avatar.object);
            avatar = null;
        }
        if (loaded) {
            disposeAvatar(loaded);
            loaded = null;
        }
        ui.failed();
        await showIllustratedGuide();
    }
}

function applyAvatar(immediate) {
    if (!avatar) {
        return;
    }
    // セクション移動で手動の上書きを解除する
    avatar.stop();
    avatar.setLoop(section.motion.loop);
    avatar.setFace(section.expression);
    if (immediate) {
        avatar.snap();
    }
    if (section.motion.enter) {
        avatar.play(section.motion.enter);
    }
}

function onSection(event) {
    section = sectionFor(event.detail.id);
    ui.section(section);
    if (!rig) {
        return;
    }
    rig.go(section, event.detail.immediate);
    aquarium.setDepth(section.depth, event.detail.immediate);
    applyAvatar(event.detail.immediate);
}

function isStage(target) {
    // 本文パネルや操作UIの上ではカメラを動かさない
    if (target instanceof Element && target.closest(".is-float")) {
        return !target.closest(".float-item");
    }
    return !(target instanceof Element && target.closest(".stage-panel, .nav-float, .stage-hud, .stage-dock, .stage-dots, a, button"));
}

function hitAvatar(x, y) {
    if (!avatar) {
        return false;
    }
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1), camera);
    // 体を包む箱で当たりを取る
    const box = new THREE.Box3(new THREE.Vector3(-0.3, 0, -0.25), new THREE.Vector3(0.3, 1.3, 0.25));
    return ray.ray.intersectsBox(box);
}

function react() {
    const r = REACTIONS[reaction % REACTIONS.length];
    reaction += 1;
    // 再生中の体のモーションは止めず、表情だけ一時的に変える
    avatar.flashFace(r.face, 2.2);
    ui.bubble(r.line);
    avatar.head.getWorldPosition(headPos);
    aquarium.burst(headPos);
}

function bindInput() {
    const touches = new Map();
    let drag = null;
    let pinch = 0;

    window.addEventListener("pointerdown", (event) => {
        if (!frameId || !isStage(event.target) || event.button > 0) {
            return;
        }
        touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (touches.size === 2) {
            const [a, b] = [...touches.values()];
            pinch = Math.hypot(a.x - b.x, a.y - b.y);
            if (drag && drag.active) {
                rig.end();
            }
            drag = null;
            return;
        }
        drag = { id: event.pointerId, x: event.clientX, y: event.clientY, sx: event.clientX, sy: event.clientY, t: performance.now(), start: performance.now(), touch: event.pointerType === "touch", active: false };
        if (!drag.touch) {
            drag.active = true;
            rig.begin();
            document.body.classList.add("is-dragging");
        }
    });

    window.addEventListener("pointermove", (event) => {
        pointer.set(event.clientX, event.clientY);
        const point = touches.get(event.pointerId);
        if (!point) {
            return;
        }
        point.x = event.clientX;
        point.y = event.clientY;
        if (touches.size === 2 && pinch) {
            const [a, b] = [...touches.values()];
            const distance = Math.hypot(a.x - b.x, a.y - b.y);
            if (distance > 0) {
                rig.zoomBy(pinch / distance);
            }
            pinch = distance;
            return;
        }
        if (!drag || drag.id !== event.pointerId) {
            return;
        }
        if (!drag.active) {
            const dx = Math.abs(event.clientX - drag.sx);
            const dy = Math.abs(event.clientY - drag.sy);
            if (dx + dy < 10) {
                return;
            }
            // タッチの縦移動はセクション移動に任せる
            if (dy > dx) {
                drag = null;
                return;
            }
            drag.active = true;
            rig.begin();
        }
        const now = performance.now();
        rig.drag(event.clientX - drag.x, drag.touch ? 0 : event.clientY - drag.y, (now - drag.t) / 1000);
        drag.x = event.clientX;
        drag.y = event.clientY;
        drag.t = now;
    }, { passive: true });

    const release = (event) => {
        touches.delete(event.pointerId);
        if (touches.size < 2) {
            pinch = 0;
        }
        if (!drag || drag.id !== event.pointerId) {
            return;
        }
        const moved = Math.hypot(event.clientX - drag.sx, event.clientY - drag.sy);
        if (drag.active) {
            rig.end();
        }
        document.body.classList.remove("is-dragging");
        if (event.type === "pointerup" && moved < 8 && performance.now() - drag.start < 500 && hitAvatar(event.clientX, event.clientY)) {
            react();
        }
        drag = null;
    };
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    window.addEventListener("stage-zoom", (event) => rig.zoomBy(event.detail));
    window.addEventListener("stage-spin", (event) => rig.spin(event.detail));
}

function updateLook() {
    avatar.head.getWorldPosition(headPos);
    headPos.y += 0.22;
    headPos.project(camera);
    const x = (headPos.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-headPos.y * 0.5 + 0.5) * window.innerHeight;
    ui.placeBubble(x, y - 10);
    // 背面を向いているときやドラッグ中は追従を弱める
    const facing = Math.max(0, Math.cos(THREE.MathUtils.degToRad(rig.yaw)));
    const weight = rig.dragging ? 0.2 : facing;
    avatar.lookAt(((pointer.x - x) / window.innerWidth) * 2 * weight, (-(pointer.y - y) / window.innerHeight) * 2 * weight);
}

function tick(now) {
    frameId = requestAnimationFrame(tick);
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    try {
        rig.update(dt);
        aquarium.update(dt, camera, illustratedGuide?.userData.walkingArt);
        // キーライトはカメラに追従させ、深海でも顔を見える明るさに保つ
        const p = aquarium.palette;
        lights.key.position.copy(camera.position).add(keyOffset);
        lights.key.intensity = 0.8 + p.sun * 0.15;
        lights.hemi.intensity = 1.0 + p.hemi * 0.25;
        lights.hemi.color.setRGB(1, 0.98, 0.98);
        // アバターの陰影をカメラと水深に合わせる
        camera.updateMatrixWorld();
        updateShading(dt, camera, p);
        if (avatar) {
            avatar.gazeAt(camera.position);
            avatar.update(dt);
            updateLook();
        }
        // カードを浮かせている間だけアバターを手前にも描く
        const layered = document.documentElement.dataset.float === "on" && Boolean(section.float) && Boolean(avatar || illustratedGuide);
        front.hidden = !layered;
        if (avatar) {
            // アバターの線画とアンチエイリアスはどの画質でも掛け、ブルームは高品質だけ
            subject.capture = layered ? captureFront : null;
            post.render(scene, camera, subject, tier === "high");
        } else if (tier === "high" && !layered) {
            post.render(scene, camera);
        } else {
            if (layered) {
                // イラストの切り抜きは背景を透明にして描く
                renderer.setClearAlpha(0);
                subject.isolate(() => renderer.render(scene, camera));
                captureFront();
            }
            if (tier === "high") {
                post.render(scene, camera);
            } else {
                // 通常の画面は従来どおり不透明にする
                renderer.setClearAlpha(1);
                renderer.render(scene, camera);
                renderer.setClearAlpha(0);
            }
        }
        canvas.style.filter = rig.progress < 1 ? `blur(${(Math.sin(rig.progress * Math.PI) * 2.5).toFixed(2)}px)` : "";
        if (layered) {
            front.style.filter = canvas.style.filter;
        }
        hudClock += dt;
        if (hudClock > 0.1) {
            hudClock = 0;
            ui.camera(rig.yaw, rig.pitch, aquarium.meters);
        }
        document.body.classList.add("has-scene");
    } catch (error) {
        stop();
        fail(error);
    }
}

function start() {
    if (frameId || document.hidden || !renderer) {
        return;
    }
    last = performance.now();
    frameId = requestAnimationFrame(tick);
}

function stop() {
    cancelAnimationFrame(frameId);
    frameId = 0;
    front.hidden = true;
}

function sync() {
    const on = motionAllowed();
    ui.motion(on);
    if (!on) {
        stop();
        ui.hideSpeech();
        document.body.classList.remove("has-scene");
        closeLoader();
        return;
    }
    if (document.body.classList.contains("stage-failed")) {
        return;
    }
    try {
        if (!renderer) {
            build();
        } else {
            buildAquarium();
        }
    } catch (error) {
        fail(error);
        return;
    }
    start();
    closeLoader();
    loadModel();
}

function dispose() {
    stop();
    if (aquarium) {
        aquarium.dispose();
    }
    if (loaded) {
        disposeAvatar(loaded);
    }
    if (illustratedGuide) {
        illustratedGuide.material.map.dispose();
        illustratedGuide.material.dispose();
        scene.remove(illustratedGuide);
        illustratedGuide = null;
    }
    if (post) {
        post.dispose();
    }
    if (renderer) {
        renderer.dispose();
    }
}

window.addEventListener("stage-section", onSection);
window.addEventListener("archive-quality", sync);
window.matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", sync);
document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
        stop();
    } else if (motionAllowed() && !document.body.classList.contains("stage-failed")) {
        start();
    }
});
window.addEventListener("pagehide", (event) => {
    // bfcache に入る場合は保持する
    if (!event.persisted) {
        dispose();
    }
});

ui.section(section);
sync();

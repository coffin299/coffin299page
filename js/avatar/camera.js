// アバターと水族館を共有するオービットカメラ。

import * as THREE from "three";
import { TARGETS } from "./sections.js";

const DEG = Math.PI / 180;
// 海底の下へ潜り込まないよう下限を浅くする
const PITCH_MIN = -8;
const PITCH_MAX = 45;
const ZOOM_MIN = 0.55;
// 寄りの構図からでも全身まで引けるようにする
const ZOOM_MAX = 2;
// これより縦長のデスクトップ画面では、本文に重ならないよう少し引く
const FIT_ASPECT = 1.6;
// アバターの頭頂の高さ
const HEAD_TOP = 1.27;

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const wrap = (angle) => ((((angle + 180) % 360) + 360) % 360) - 180;

export function createCameraRig(camera) {
    const state = { yaw: 0, pitch: 5, distance: 3.4, height: 0.66, x: 0, y: 0 };
    let from = { ...state };
    let to = { ...state };
    let progress = 1;
    let duration = 1.2;
    let idle = "drift";
    let idleTime = 0;
    const user = { yaw: 0, pitch: 0, vy: 0, vp: 0, dragging: false, hold: 0 };
    let zoom = 1;
    let zoomGoal = 1;
    let spin = null;
    let width = 1;
    let height = 1;
    let mobile = false;
    let preset = null;

    function resolve(section) {
        const c = section.camera;
        const base = {
            yaw: c.yaw,
            pitch: c.pitch,
            distance: c.distance,
            // 数値なら注視点の高さとしてそのまま使う
            height: typeof c.target === "number" ? c.target : TARGETS[c.target] ?? TARGETS.body,
            x: c.x,
            y: 0
        };
        if (!mobile) {
            base.distance *= Math.max(1, FIT_ASPECT / (width / height));
        }
        // モバイルは画面上部にキャラを収める
        if (mobile) {
            const m = section.mobile || {};
            base.x = 0;
            if (typeof c.target === "number") {
                // 寄りの構図では下半身を本文パネルの裏に隠す
                base.distance = m.distance ?? c.distance * 1.35;
                base.height = m.height ?? c.target;
                // 頭のてっぺんがナビの下に来るよう上下位置を決める
                const view = 2 * base.distance * Math.tan(20 * DEG);
                base.y = m.y ?? 1 - 2 * (0.13 + (HEAD_TOP - base.height) / view);
            } else {
                base.y = m.y ?? 0.42;
                base.distance = m.distance ?? Math.max(c.distance, 2.6) * 1.6;
                base.height = m.height ?? (c.target === "body" ? 0.68 : 0.85);
            }
        }
        return base;
    }

    function go(section, immediate = false) {
        preset = section;
        from = { ...state };
        to = resolve(section);
        // 近い回り方で次の角度へ向かう
        to.yaw = from.yaw + wrap(to.yaw - from.yaw);
        duration = section.cameraWork.duration;
        idle = section.cameraWork.idle;
        idleTime = 0;
        progress = immediate ? 1 : 0;
        zoomGoal = 1;
        spin = null;
        user.hold = 0;
        if (immediate) {
            Object.assign(state, to);
        }
    }

    function resize(w, h) {
        width = w;
        height = h;
        const next = w <= 800;
        camera.aspect = w / h;
        camera.fov = next ? 40 : 30;
        if (next !== mobile) {
            mobile = next;
            if (preset) {
                go(preset, true);
            }
        } else if (preset && !mobile) {
            // 画面比率が変わったら距離だけ合わせ直す
            to.distance = resolve(preset).distance;
        }
        camera.updateProjectionMatrix();
    }

    function update(dt) {
        if (progress < 1) {
            progress = Math.min(1, progress + dt / duration);
            const k = ease(progress);
            for (const key of Object.keys(state)) {
                state[key] = from[key] + (to[key] - from[key]) * k;
            }
            // 遷移の途中で少し引いて飛ぶような動きにする
            state.distance += Math.sin(progress * Math.PI) * 0.5;
        } else {
            Object.assign(state, to);
        }
        idleTime += dt;

        if (!user.dragging) {
            // 慣性で回り続けたあと、プリセット角度へ戻る
            user.yaw += user.vy * dt;
            user.pitch += user.vp * dt;
            const damp = Math.exp(-dt * 4);
            user.vy *= damp;
            user.vp *= damp;
            user.hold -= dt;
            if (user.hold <= 0) {
                const back = 1 - Math.exp(-dt * 3.2);
                user.yaw = wrap(user.yaw);
                user.yaw -= user.yaw * back;
                user.pitch -= user.pitch * back;
            }
        }
        zoom += (zoomGoal - zoom) * (1 - Math.exp(-dt * 8));

        let extraYaw = 0;
        let extraPitch = 0;
        let extraDistance = 1;
        const fade = Math.min(1, idleTime / 2);
        if (idle === "drift") {
            extraYaw = Math.sin(idleTime * 0.35) * 4 * fade;
            extraPitch = Math.sin(idleTime * 0.27) * 1.5 * fade;
        } else if (idle === "orbit") {
            extraYaw = Math.sin(idleTime * 0.25) * 12 * fade;
        } else if (idle === "push") {
            extraDistance = 1 - (0.5 - 0.5 * Math.cos(idleTime * 0.4)) * 0.08;
        }

        let spinYaw = 0;
        if (spin) {
            spin.t += dt;
            const k = Math.min(1, spin.t / 2.4);
            spinYaw = ease(k) * 360 * spin.dir;
            if (k >= 1) {
                spin = null;
                spinYaw = 0;
            }
        }

        const yaw = state.yaw + user.yaw + extraYaw + spinYaw;
        const pitch = THREE.MathUtils.clamp(state.pitch + user.pitch + extraPitch, PITCH_MIN, PITCH_MAX);
        const distance = THREE.MathUtils.clamp(state.distance * zoom * extraDistance, 1.1, mobile ? 9 : 5.5);
        const cy = Math.cos(pitch * DEG);
        camera.position.set(
            Math.sin(yaw * DEG) * cy * distance,
            Math.max(0.12, state.height + Math.sin(pitch * DEG) * distance),
            Math.cos(yaw * DEG) * cy * distance
        );
        camera.lookAt(0, state.height, 0);
        // 投影をずらしてキャラを画面の左右・上下へ寄せる
        camera.setViewOffset(width, height, -state.x * width * 0.5, state.y * height * 0.5, width, height);
        rig.yaw = wrap(yaw);
        rig.pitch = pitch;
        rig.progress = progress;
        rig.x = state.x;
        rig.y = state.y;
    }

    const rig = {
        yaw: 0,
        pitch: 0,
        progress: 1,
        x: 0,
        y: 0,
        go,
        resize,
        update,
        get dragging() {
            return user.dragging;
        },
        begin() {
            user.dragging = true;
            user.vy = 0;
            user.vp = 0;
            spin = null;
        },
        drag(dx, dy, dt) {
            const dyaw = -dx * 0.35;
            const dpitch = dy * 0.25;
            user.yaw += dyaw;
            user.pitch = THREE.MathUtils.clamp(user.pitch + dpitch, PITCH_MIN - state.pitch, PITCH_MAX - state.pitch);
            const step = Math.max(dt, 1 / 120);
            user.vy = THREE.MathUtils.clamp(dyaw / step, -500, 500) * 0.6;
            user.vp = THREE.MathUtils.clamp(dpitch / step, -200, 200) * 0.4;
        },
        end() {
            user.dragging = false;
            user.hold = 0.7;
        },
        zoomBy(factor) {
            zoomGoal = THREE.MathUtils.clamp(zoomGoal * factor, ZOOM_MIN, ZOOM_MAX);
        },
        spin(dir = 1) {
            spin = { t: 0, dir };
        }
    };
    return rig;
}

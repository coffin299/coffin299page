// アバターの姿勢、表情、アイドル動作をまとめて制御する。

import * as THREE from "three";
import { LOOPS, ONESHOTS, ROLES, clipDuration, createFrame, sampleClip } from "./motions.js";
import { createSprings } from "./springs.js";

// モーション切り替えの補間秒数
const FADE = 0.35;

export function createAvatar(loaded) {
    if (loaded.direct) return createDirectAvatar(loaded);
    const { rig, root, groups } = loaded;
    const holder = new THREE.Group();
    const body = new THREE.Group();
    // モデルは -Z 向きなのでカメラ側へ回す
    body.rotation.y = Math.PI;
    body.add(root);
    holder.add(body);

    const node = (id) => root.getObjectByName(id);
    const bones = {};
    for (const [role, id] of Object.entries(rig.bones)) {
        bones[role] = node(id);
    }
    const hipsRest = bones.hips.position.clone();

    const animated = ROLES.map((role) => bones[role]);

    const followers = rig.followers.map((f) => ({
        ...f,
        arm: node(f.arm), fore: node(f.fore), c1: node(f.c1), c2: node(f.c2), c4: node(f.c4), back: node(f.back)
    })).map((f) => ({ ...f, c2Rest: f.c2.position.clone(), backRest: f.back.position.clone() }));

    const faceMeshes = groups.face || [];
    const face = {};
    for (const name of Object.keys(rig.faces)) {
        face[name] = 0;
    }

    const springs = createSprings(root, rig.springs, bones);

    let loop = LOOPS.idle;
    let loopTime = 0;
    let baseFace = "neutral";
    let tempFace = null;
    let tempUntil = 0;
    let shot = null;
    let time = 0;
    let blinkAt = 2;
    let blinkT = -1;
    const look = new THREE.Vector2();
    const lookTarget = new THREE.Vector2();
    const gazePoint = new THREE.Vector3();
    const gaze = new THREE.Vector2();
    const gazeTarget = new THREE.Vector2();
    let gazeOn = false;
    const frame = createFrame();
    const shown = createFrame();
    const from = createFrame();
    let fade = 1;
    let fadeTime = FADE;
    let lift = 0;
    let liftFrom = 0;
    let liftShown = 0;

    const v = new THREE.Vector3();
    const identity = new THREE.Quaternion();

    function copyFrame(dst, src) {
        dst.rotations.forEach((q, i) => q.copy(src.rotations[i]));
        dst.hips.copy(src.hips);
    }

    function crossfade(seconds = FADE) {
        // 今見えている姿勢から次のモーションへつなぐ
        copyFrame(from, shown);
        liftFrom = liftShown;
        fade = 0;
        fadeTime = seconds;
    }

    function sampleMotion(dt) {
        loopTime += dt;
        if (shot) {
            shot.t += dt * (shot.def.speed || 1);
            if (shot.t >= shot.length) {
                shot = null;
                crossfade();
            }
        }
        if (shot) {
            sampleClip(shot.def.clip, shot.t, shot.repeat > 1, frame);
            // 跳躍は踏み切りから着地の間だけ体を持ち上げる
            const k = THREE.MathUtils.clamp((shot.t - 0.35) / 1.0, 0, 1);
            lift = shot.def.air ? Math.sin(k * Math.PI) * shot.def.air : 0;
        } else {
            sampleClip(loop.clip, loopTime, true, frame);
            // 待機中だけ姿勢を整え、単発モーションと同じ補間処理に渡す
            loop.pose?.(frame, loopTime);
            lift = 0;
        }
        fade = Math.min(1, fade + dt / fadeTime);
        const w = fade * fade * (3 - 2 * fade);
        shown.rotations.forEach((q, i) => {
            q.slerpQuaternions(from.rotations[i], frame.rotations[i], w);
            animated[i].quaternion.copy(q);
        });
        shown.hips.lerpVectors(from.hips, frame.hips, w);
        liftShown = liftFrom + (lift - liftFrom) * w;
        bones.hips.position.copy(hipsRest).add(shown.hips);
        holder.position.y = liftShown;
    }

    function updateFace(dt) {
        const active = tempFace && time < tempUntil ? tempFace : baseFace;
        const k = 1 - Math.exp(-dt * 10);
        // 2〜5秒間隔で瞬きする
        if (blinkT < 0 && time > blinkAt) {
            blinkT = 0;
        }
        let blink = 0;
        if (blinkT >= 0) {
            blinkT += dt;
            blink = Math.sin(Math.min(blinkT / 0.16, 1) * Math.PI);
            if (blinkT >= 0.16) {
                blinkT = -1;
                blinkAt = time + 2 + Math.random() * 3;
            }
        }
        for (const name of Object.keys(face)) {
            if (name === "blink") {
                // 目を閉じる表情の間は瞬きを弱める
                face.blink = blink * (1 - Math.max(face.smile || 0, face.wink || 0, face.huhun || 0));
            } else {
                face[name] += ((name === active ? 1 : 0) - face[name]) * k;
            }
            for (const mesh of faceMeshes) {
                if (mesh.morphTargetInfluences) {
                    mesh.morphTargetInfluences[rig.faces[name]] = face[name];
                }
            }
        }
    }

    function updateFollowers() {
        for (const f of followers) {
            // 腕の下がり具合に合わせて上着の肩を少し下ろす
            v.set(f.side, 0, 0).applyQuaternion(f.arm.quaternion);
            const down = THREE.MathUtils.clamp(-v.y, 0, 1);
            f.c1.quaternion.copy(identity).slerp(f.arm.quaternion, 0.12);
            f.c2.position.copy(f.c2Rest);
            f.c2.position.y -= down * 0.02;
            f.back.position.copy(f.backRest);
            f.back.position.y -= down * 0.02;
        }
    }

    const zero = new THREE.Vector2();

    function updateGaze(dt, on) {
        gazeTarget.set(0, 0);
        if (on) {
            holder.updateMatrixWorld(true);
            // 頭のローカル空間でカメラの方向を求める
            bones.head.worldToLocal(v.copy(gazePoint));
            v.y -= 0.06;
            const yaw = Math.atan2(-v.x, -v.z);
            const pitch = Math.atan2(v.y, Math.hypot(v.x, v.z));
            // 背面へ回ったときは追従をやめる
            const weight = 1 - THREE.MathUtils.smoothstep(Math.abs(yaw), 0.8, 1.6);
            // ピースの手から顔が離れすぎないよう範囲を抑える
            gazeTarget.set(THREE.MathUtils.clamp(yaw, -0.12, 0.12) * weight, THREE.MathUtils.clamp(pitch, -0.12, 0.12) * weight);
        }
        gaze.lerp(gazeTarget, 1 - Math.exp(-dt * 6));
        bones.head.rotateY(gaze.x);
        bones.head.rotateX(gaze.y);
    }

    function update(dt) {
        time += dt;
        sampleMotion(dt);

        // ポインタ方向への視線追従
        const gazing = gazeOn && loop.gaze && !shot;
        const steady = gazing || (loop.still && !shot);
        look.lerp(steady ? zero : lookTarget, 1 - Math.exp(-dt * 5));
        bones.head.rotateY(look.x * 0.35);
        bones.head.rotateX(look.y * 0.2);
        // カメラ目線のポーズでは顔をカメラへ向け直す
        updateGaze(dt, gazing);
        for (const eye of [bones.leftEye, bones.rightEye]) {
            eye.rotation.set(look.y * 0.08 + gaze.y * 0.3, look.x * 0.12 + gaze.x * 0.3, 0, "YXZ");
        }

        updateFollowers();
        updateFace(dt);
        holder.updateMatrixWorld(true);
        springs.update(dt);
    }

    return {
        object: holder,
        head: bones.head,
        update,
        setLoop(name) {
            const next = LOOPS[name] || LOOPS.idle;
            if (next !== loop) {
                loop = next;
                loopTime = 0;
                crossfade();
            }
        },
        setFace(name) {
            baseFace = name;
            tempFace = null;
        },
        flashFace(name, seconds = 3) {
            tempFace = name;
            tempUntil = time + seconds;
        },
        play(name) {
            const def = ONESHOTS[name];
            if (def) {
                const repeat = def.repeat || 1;
                shot = { def, t: 0, repeat, length: clipDuration(def.clip) * repeat };
                crossfade(0.15);
            }
        },
        stop() {
            if (shot) {
                shot = null;
                crossfade();
            }
        },
        lookAt(x, y) {
            lookTarget.set(THREE.MathUtils.clamp(x, -1, 1), THREE.MathUtils.clamp(y, -1, 1));
        },
        gazeAt(point) {
            gazePoint.copy(point);
            gazeOn = true;
        },
        snap() {
            // 初回表示ではTポーズを見せずに姿勢を確定する
            fade = 1;
            sampleMotion(0);
            // 上着に付いた紐も正しい位置から垂らす
            updateFollowers();
            holder.updateMatrixWorld(true);
            springs.reset();
        }
    };
}

// Raw GLB uses its own bind pose and embedded clips, not packed-rig coordinates.
function createDirectAvatar({ root, animations }) {
    const holder = new THREE.Group();
    holder.add(root);
    root.rotation.y += Math.PI;
    holder.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(root);
    const center = bounds.getCenter(new THREE.Vector3());
    root.position.x -= center.x;
    root.position.y -= bounds.min.y;
    root.position.z -= center.z;
    let head;
    root.traverse((node) => {
        if (!head && node.isBone && /(?:^|[:_.])head$/i.test(node.name)) head = node;
    });
    if (!head) {
        head = new THREE.Object3D();
        head.position.y = (bounds.max.y - bounds.min.y) * 0.88;
        holder.add(head);
    }
    const mixer = new THREE.AnimationMixer(root);
    let current;
    let loop = "idle";
    const find = (name) => animations.find((clip) => clip.name.toLowerCase() === name.toLowerCase());
    function play(name, once = false) {
        const clip = find(name);
        if (!clip) return;
        const next = mixer.clipAction(clip);
        if (next === current && !once) return;
        if (current && current !== next) current.fadeOut(0.25);
        next.reset().setEffectiveWeight(1).setEffectiveTimeScale(1);
        next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
        next.clampWhenFinished = once;
        next.fadeIn(0.25).play();
        current = next;
    }
    mixer.addEventListener("finished", () => play(loop));
    const activeMorphs = new Map();
    function face(name) {
        for (const [mesh, index] of activeMorphs) mesh.morphTargetInfluences[index] = 0;
        activeMorphs.clear();
        root.traverse((mesh) => {
            if (!mesh.morphTargetDictionary) return;
            for (const [key, index] of Object.entries(mesh.morphTargetDictionary)) {
                if (key.toLowerCase() === name.toLowerCase()) {
                    mesh.morphTargetInfluences[index] = 1;
                    activeMorphs.set(mesh, index);
                }
            }
        });
    }
    return {
        object: holder, head,
        update: (dt) => mixer.update(dt),
        setLoop(name) { loop = find(name) ? name : "idle"; play(loop); },
        play(name) { play(name, true); },
        stop() { mixer.stopAllAction(); current = null; play(loop); },
        setFace: face, flashFace: face,
        lookAt() {}, gazeAt() {},
        snap() { mixer.update(0); holder.updateMatrixWorld(true); }
    };
}

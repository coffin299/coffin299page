// 変換済みモーションの読み出しと再生設定。

import * as THREE from "three";
import packed from "./clips.gen.js";

// 1回再生する動作。repeat は繰り返し回数、speed は再生速度、air は跳躍の高さ
export const ONESHOTS = {
    dance: { clip: "dance", repeat: 4 },
    interact: { clip: "interact" },
    pick: { clip: "pick", speed: 0.7 },
    jump: { clip: "jump", air: 0.3 },
    walk: { clip: "walk", repeat: 2 },
    flinch: { clip: "flinch", speed: 0.6 },
    startle: { clip: "startle", speed: 0.5 }
};

// 滞在中に繰り返す動作。gaze はカメラ目線、still は視線追従なし
export const LOOPS = {
    idle: { clip: "idle", gaze: true, pose: greet },
    peace: { clip: "peace", gaze: true },
    showcase: { clip: "showcase" },
    present: { clip: "present" },
    think: { clip: "think", still: true },
    welcome: { clip: "welcome" }
};

export const ROLES = packed.roles;

function decode() {
    const raw = atob(packed.data);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) {
        bytes[i] = raw.charCodeAt(i);
    }
    return new Int16Array(bytes.buffer);
}

const data = decode();
const stride = ROLES.length * 4 + 3;

export function clipDuration(name) {
    return (packed.clips[name].frames - 1) / packed.fps;
}

export function createFrame() {
    return {
        rotations: ROLES.map(() => new THREE.Quaternion()),
        hips: new THREE.Vector3()
    };
}

const next = new THREE.Quaternion();
const hipNext = new THREE.Vector3();

function readQuat(at, out) {
    return out.set(data[at] / 32767, data[at + 1] / 32767, data[at + 2] / 32767, data[at + 3] / 32767).normalize();
}

function readHips(at, out) {
    const o = at + ROLES.length * 4;
    return out.set(data[o] / 10000, data[o + 1] / 10000, data[o + 2] / 10000);
}

export function sampleClip(name, time, loop, out) {
    const clip = packed.clips[name];
    const duration = clipDuration(name);
    // ループは先頭へ戻し、単発は末尾で止める
    const t = loop ? ((time % duration) + duration) % duration : THREE.MathUtils.clamp(time, 0, duration);
    const f = t * packed.fps;
    const i = Math.min(Math.floor(f), clip.frames - 1);
    const j = Math.min(i + 1, clip.frames - 1);
    const k = f - i;
    const a = clip.offset + i * stride;
    const b = clip.offset + j * stride;
    out.rotations.forEach((q, r) => {
        readQuat(a + r * 4, q).slerp(readQuat(b + r * 4, next), k);
    });
    readHips(a, out.hips).lerp(readHips(b, hipNext), k);
    return out;
}

// 腰に添える右手はピースのポーズから指先まで借り、足元は待機ループに任せる
const hipPose = sampleClip("peace", 0, false, createFrame());
// 毎フレームのボーン名検索を避ける
const joint = Object.fromEntries(ROLES.map((role, index) => [role, index]));
// 脚やつま先を含めず、右肩から先の関節だけを選ぶ
const hipArm = ROLES.filter((role) => /^right(Shoulder|UpperArm|LowerArm|Hand|Thumb|Index|Middle|Ring|Little)/.test(role)).map((role) => joint[role]);
// 手を振る間隔は待機クリップの長さに合わせる
const idleDuration = clipDuration(LOOPS.idle.clip);
// 指の開きと曲げ具合は人差し指から小指へ少しずつ変える
const fingers = ["Index", "Middle", "Ring", "Little"].map((name, i) => ({
    base: joint[`left${name}1`],
    tip: joint[`left${name}2`],
    spread: -10 + i * 6,
    curl: 4 + i * 3
}));
// 回転計算用の領域はフレーム間で使い回す
const angles = new THREE.Euler();
const degree = Math.PI / 180;

function rotate(rotation, x, y, z) {
    // 胴体に対して左右、上下、傾きの順でローカル回転を指定する
    rotation.setFromEuler(angles.set(x * degree, y * degree, z * degree, "YXZ"));
}

function greet(frame, time) {
    // 補間前の姿勢だけを編集し、モーション切り替え時の滑らかさを保つ
    const q = frame.rotations;
    // 呼吸と重心移動の周期を待機クリップに合わせる
    const phase = time * Math.PI * 2 / idleDuration;
    // 肩は呼吸に合わせて小さく上下させる
    const breath = Math.sin(phase * 2);
    // 冒頭に二度だけ手を振り、次の周期まで自然に止める
    const progress = Math.min(1, (time % idleDuration) / 1.8);
    // 両端で振幅を落として、手の動きが急に切り替わらないようにする
    const wave = Math.sin(progress * Math.PI) ** 2 * Math.sin(progress * Math.PI * 4);
    // 右肘を外へ張り、手を腰の位置に固定する
    for (const index of hipArm) {
        // 元のクリップの回転は変更しない
        q[index].copy(hipPose.rotations[index]);
    }
    // 首を少し上げて正面のカメラに向きやすくする
    rotate(q[joint.neck], 1, 6, 3);
    // 顔は上げた手のほうに軽く傾ける
    rotate(q[joint.head], 1 + breath, 8, 5 + Math.sin(phase));
    // 左肩を脱力させ、袖と顔の間に余白を確保する
    rotate(q[joint.leftShoulder], 0, 0, -2 + breath);
    // 肘を脇から離し、手を顔の横に構える
    rotate(q[joint.leftUpperArm], 36, 18, 47 + breath);
    // 手首に合わせて前腕もわずかに動かす
    rotate(q[joint.leftLowerArm], 0, -121 + wave * 4, 0);
    // 手のひらをカメラ側へ開いたまま小さく左右に振る
    rotate(q[joint.leftHand], -20, 17 + wave * 16, -36);
    // 親指を掌から離して挨拶のシルエットを作る
    rotate(q[joint.leftThumb1], 0, -25, 8);
    // 親指の先だけ内側へ戻す
    rotate(q[joint.leftThumb2], 0, -8, 5);
    // 指先を伸ばし切らず、少しずつ角度を変える
    for (const finger of fingers) {
        // 指の付け根で扇状に開く
        rotate(q[finger.base], 0, finger.spread, finger.curl);
        // 第二関節を緩く曲げる
        rotate(q[finger.tip], 0, 0, finger.curl);
    }
}

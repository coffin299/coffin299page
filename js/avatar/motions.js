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
    idle: { clip: "idle" },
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

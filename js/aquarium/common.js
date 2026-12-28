// 水族館で共有する乱数と水深パレット。

import * as THREE from "three";

// 試作の縮尺をアバターの大きさへ合わせる係数
export const S = 0.32;
// アバターの足元が海底になる
export const FLOOR = 0;

export function seeded(seed = 299) {
    let value = seed;
    const rnd = () => {
        value = (value * 16807) % 2147483647;
        return (value - 1) / 2147483646;
    };
    return { rnd, rr: (a, b) => a + rnd() * (b - a) };
}

const STOPS = [
    { top: 0x56b2cd, mid: 0x1a7696, bot: 0x083e5c, fog: 0x14607f, fogD: 0.011, sun: 2.5, hemi: 1.15, ray: 0.34, caustic: 1.0 },
    { top: 0x1b698e, mid: 0x0b4266, bot: 0x04223c, fog: 0x0b4266, fogD: 0.016, sun: 1.7, hemi: 0.85, ray: 0.19, caustic: 0.55 },
    { top: 0x0b3a5e, mid: 0x072444, bot: 0x020c1e, fog: 0x051c34, fogD: 0.023, sun: 0.55, hemi: 0.4, ray: 0.04, caustic: 0.1 }
].map((stop) => {
    for (const key of ["top", "mid", "bot", "fog"]) {
        stop[key] = new THREE.Color(stop[key]);
    }
    return stop;
});

export function createPalette() {
    return { top: new THREE.Color(), mid: new THREE.Color(), bot: new THREE.Color(), fog: new THREE.Color() };
}

export function updatePalette(palette, depth) {
    const index = depth < 0.5 ? 0 : 1;
    const raw = THREE.MathUtils.clamp((depth - index * 0.5) * 2, 0, 1);
    const t = raw * raw * (3 - 2 * raw);
    const a = STOPS[index];
    const b = STOPS[index + 1];
    for (const key of ["top", "mid", "bot", "fog"]) {
        palette[key].copy(a[key]).lerp(b[key], t);
    }
    for (const key of ["fogD", "sun", "hemi", "ray", "caustic"]) {
        palette[key] = THREE.MathUtils.lerp(a[key], b[key], t);
    }
    return palette;
}

export function depthMeters(depth) {
    return Math.round(3 * Math.pow(200 / 3, depth));
}

// インスタンスごとの位相を持たせる
export function phaseAttribute(geometry, count, rnd) {
    const values = new Float32Array(count);
    for (let i = 0; i < count; i++) {
        values[i] = rnd() * Math.PI * 2;
    }
    geometry.setAttribute("aPhase", new THREE.InstancedBufferAttribute(values, 1));
}

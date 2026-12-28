// アバターの質感ごとのトゥーンシェーディング。

import * as THREE from "three";
import { injectWorld } from "../shaders.js";

// 全マテリアルで共有する光源と水の状態
const shared = {
    uKey: { value: new THREE.Vector3(0.4, 0.8, 0.5).normalize() },
    uWater: { value: new THREE.Color(0x7fd4ff) },
    uTime: { value: 0 },
    uCaustic: { value: 0.5 },
    uLight: { value: 1 }
};

// 0 布、1 髪、2 肌、3 光沢、4 目、5 毛皮
// shade: 影の色と濃さ / rim: 輪郭光 / spec: 光沢の強さと鋭さ
const SURFACES = [
    { shade: [0.55, 0.58, 0.8], rim: 0.7, spec: [0.1, 18] },
    { shade: [0.58, 0.6, 0.84], rim: 0.9, spec: [0.45, 40] },
    { shade: [0.9, 0.72, 0.74], rim: 0.4, spec: [0.04, 12] },
    { shade: [0.52, 0.56, 0.76], rim: 0.7, spec: [0.7, 60] },
    { shade: [0.9, 0.9, 0.95], rim: 0.0, spec: [0.0, 1] },
    { shade: [0.6, 0.63, 0.84], rim: 1.0, spec: [0.0, 1] }
];
const FACE = { shade: [0.97, 0.88, 0.88], rim: 0.18, spec: [0.0, 1] };

const FRAGMENT = `
uniform vec3 uKey;
uniform vec3 uWater;
uniform float uTime;
uniform float uCaustic;
uniform float uLight;
uniform vec3 uShade;
uniform float uRim;
uniform vec2 uSpec;
uniform float uKind;
`;

const LIGHTING = `
{
    vec3 n = normalize(normal);
    vec3 v = normalize(vViewPosition);
    vec3 wn = inverseTransformDirection(n, viewMatrix);
    vec3 wv = inverseTransformDirection(v, viewMatrix);
    vec3 base = diffuseColor.rgb;
    float ndl = dot(wn, uKey);
    // 柔らかい境界で明暗を分ける
    float lit = smoothstep(-0.05, 0.35, ndl);
    vec3 shade = mix(uShade, vec3(1.0), lit);
    // 明暗の境目に少し色を乗せる
    float edge = 1.0 - abs(lit * 2.0 - 1.0);
    shade += uShade * edge * 0.06;
    // 下を向く面は水底からの反射光で青みを帯びる
    float down = clamp(-wn.y, 0.0, 1.0);
    shade = mix(shade, shade * mix(vec3(1.0), uWater * 1.4, 0.5), down * 0.6);
    vec3 col = base * shade * uLight;

    // 輪郭に水の色のリムライトを乗せる
    float fres = 1.0 - clamp(dot(n, v), 0.0, 1.0);
    float rim = smoothstep(0.55, 0.85, fres) * (0.45 + 0.55 * clamp(wn.y * 0.5 + 0.5, 0.0, 1.0));
    col += uWater * rim * uRim * (0.12 + 0.3 * base);

    // 光沢
    vec3 h = normalize(uKey + wv);
    float spec = pow(max(dot(wn, h), 0.0), uSpec.y);
    if (uKind > 0.5 && uKind < 1.5) {
        // 髪は天使の輪のような帯状のハイライト
        float band = smoothstep(0.12, 0.0, abs(wn.y - 0.35 + (wNoise(vWorldP.xz * 60.0) - 0.5) * 0.25));
        spec = band * lit;
    } else {
        spec = smoothstep(0.3, 0.7, spec);
    }
    col += mix(vec3(1.0), base, 0.4) * spec * uSpec.x * 0.6;

    // 上を向く面に水面の光を揺らす
    float up = smoothstep(0.2, 0.9, wn.y);
    float caustic = wCaustic(vWorldP.xz * 0.9, uTime * 0.6);
    col += uWater * caustic * up * uCaustic * 0.22 * base;

    // 目は陰影を抑えて明るく見せる
    if (uKind > 3.5 && uKind < 4.5) {
        col = base * 0.85;
    }
    outgoingLight = col + totalEmissiveRadiance;
}
`;

export function applyShading(shader, kind, face) {
    const surface = face ? FACE : SURFACES[kind] || SURFACES[0];
    injectWorld(shader);
    Object.assign(shader.uniforms, shared, {
        uShade: { value: new THREE.Vector3(...surface.shade) },
        uRim: { value: surface.rim },
        uSpec: { value: new THREE.Vector2(...surface.spec) },
        uKind: { value: face ? 2 : kind }
    });
    shader.fragmentShader = FRAGMENT + shader.fragmentShader.replace("#include <opaque_fragment>", LIGHTING + "#include <opaque_fragment>");
}

export function updateShading(dt, camera, palette) {
    shared.uTime.value += dt;
    // キーライトはカメラの右上から当てる
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const back = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 2);
    shared.uKey.value.copy(back).multiplyScalar(0.6).addScaledVector(right, 0.8).add(new THREE.Vector3(0, 0.7, 0)).normalize();
    // 深海ではリムライトを青紫へ寄せる
    const deep = 1 - palette.caustic;
    shared.uWater.value.setRGB(0.45 - deep * 0.1, 0.85 - deep * 0.3, 1.0);
    shared.uCaustic.value = palette.caustic;
    shared.uLight.value = 0.66 + palette.caustic * 0.1;
}

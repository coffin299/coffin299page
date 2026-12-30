// アバターのテクスチャを下塗りとして、明るく平坦なアニメ塗りの陰影を重ねる。

import * as THREE from "three";

const shared = {
    uKey: { value: new THREE.Vector3(0.55, 0.75, 0.82).normalize() },
    uShallows: { value: 1 }
};
const cameraRight = new THREE.Vector3();
const up = new THREE.Vector3(0, 1, 0);

// 色はリニア空間で下塗りに掛ける係数。bands は [明部の境界, 深い影の境界, 境界の柔らかさ]。
// ink は法線から作る補助の線。edge は layer.js が深度差から描く線の濃さ。
const SURFACES = [
    // 布: 白い布は白く、影は淡い青灰色にする
    { shade: [0.68, 0.72, 0.86], deep: [0.56, 0.60, 0.76], bands: [0.18, -0.45, 0.03], ink: 0.35, bounce: 0.12, edge: 1 },
    // 髪: 白髪を明るく保ち、影だけ淡い藤色にする
    { shade: [0.76, 0.76, 0.88], deep: [0.66, 0.66, 0.82], bands: [0.05, -0.55, 0.04], ink: 0.3, bounce: 0.1, edge: 0.5 },
    // 肌: 暖かい桃色の影
    { shade: [0.93, 0.74, 0.72], deep: [0.86, 0.62, 0.62], bands: [0.05, -0.55, 0.05], ink: 0.15, bounce: 0, edge: 0.7 },
    // 留め具などの硬い素材
    { shade: [0.62, 0.67, 0.80], deep: [0.46, 0.50, 0.64], bands: [0.22, -0.4, 0.025], ink: 0.35, bounce: 0.25, edge: 0.8 },
    // 目: 明暗、まつげ、キャッチライトは元のテクスチャに任せる
    { shade: [1, 1, 1], deep: [1, 1, 1], bands: [0, 0, 0.02], ink: 0, bounce: 0, edge: 0 },
    // 毛皮: 尖った房ごとに明暗や線が割れないよう、浅く柔らかくする
    { shade: [0.84, 0.85, 0.93], deep: [0.78, 0.79, 0.90], bands: [0.05, -0.6, 0.12], ink: 0, bounce: 0, edge: 0.15 }
];
const FACE_KIND = 6;
const FACE = { shade: [0.98, 0.87, 0.85], deep: [0.93, 0.78, 0.77], bands: [-0.1, -0.6, 0.08], ink: 0, bounce: 0, edge: 0.3 };

const FRAGMENT = `
uniform vec3 uKey;
uniform float uShallows;
uniform vec3 uShade;
uniform vec3 uDeep;
uniform vec3 uBands;
uniform float uInk;
uniform float uBounce;
uniform int uKind;
uniform float uEdge;
// 線の濃さを2枚目の出力へ渡す。アバターの材質はすべてこの出力を持つ必要がある
layout(location = 1) out highp vec4 gEdge;

// 平坦な色面はそのままに、境界が1画素より細くなるところだけぼかす。
float paintStep(float edge, float x, float feather) {
    float w = max(feather, fwidth(x) * 1.0);
    return smoothstep(edge - w, edge + w, x);
}
`;

const LIGHTING = `
{
    vec3 base = diffuseColor.rgb;
    // くすんだ白を持ち上げ、イラストらしい明るい下地にする
    float tone = dot(base, vec3(0.333));
    if (uKind == 1) base = mix(base, pow(base, vec3(0.55)), smoothstep(0.08, 0.3, tone));
    else if (uKind == 0 || uKind == 5) base = mix(base, pow(base, vec3(0.7)), smoothstep(0.3, 0.7, tone));
    vec3 col = base;
    gEdge = vec4(vec3(uEdge), diffuseColor.a);
    if (uKind != 4) {
        vec3 n = normalize(normal);
        vec3 v = isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(vViewPosition);
        vec3 l = (viewMatrix * vec4(uKey, 0.0)).xyz;
        vec3 sky = viewMatrix[1].xyz;
        float nv = dot(n, v);
        float facing = abs(nv);
        float ndl = dot(n, l);
        // 正面の頬や鼻の小さな起伏で、描き込まれた表情を分断しない。
        float light = ndl + (uKind == 6 ? 0.23 * facing : 0.0);
        // 毛皮は視線側からの光を足して、房ごとのまだらを抑える
        if (uKind == 5) light = mix(light, facing, 0.6);
        float day = paintStep(uBands.x, light, uBands.z);
        float penumbra = paintStep(uBands.y, light, uBands.z * 1.5);
        vec3 paper = uKind == 1 ? vec3(0.96, 0.96, 0.99)
                   : uKind == 3 ? vec3(0.92, 0.94, 0.98) : vec3(1.0);
        col = base * mix(mix(uDeep, uShade, penumbra), paper, day);

        // 髪の帯は毛流れの近似接線に対する反射。模様をワールド座標に貼らないので
        // 頭が移動しても帯が泳がず、ハーフベクトルから外れた房では細く途切れる。
        vec3 h = normalize(l + v);
        float nh = max(dot(n, h), 0.0);
        if (uKind == 1) {
            float ny = dot(n, sky);
            float strandH = (dot(sky, h) - ny * nh) * inversesqrt(max(1.0 - ny * ny, 0.06));
            float forward = smoothstep(0.79, 0.98, nh);
            float width = mix(0.026, 0.095, forward);
            float ribbon = (1.0 - paintStep(width, abs(strandH), 0.025)) * forward * day;
            ribbon *= 1.0 - smoothstep(0.89, 0.97, abs(ny));
            col += mix(base, sqrt(base), 0.42) * vec3(0.10, 0.10, 0.12) * ribbon;
        } else if (uKind == 3) {
            float spot = paintStep(0.976, nh, 0.008) + 1.2 * paintStep(0.994, nh, 0.004);
            col += sqrt(base) * vec3(0.30, 0.33, 0.38) * spot;
        }

        // 影側の折り返しにだけ、ごく弱い反射光を入れる
        float arc = (1.0 - paintStep(0.27, facing, 0.05))
                  * (1.0 - paintStep(-0.18, ndl, 0.06)) * smoothstep(-0.63, 0.08, dot(n, sky));
        vec3 water = mix(vec3(0.70, 0.74, 0.92), vec3(0.80, 0.88, 0.96), uShallows);
        vec3 reflected = mix(base, sqrt(base), 0.30) * water;
        col = mix(col, max(col, reflected), arc * uBounce);

        // 法線の傾きから縁までの距離を画素単位で近似。広い側面を一面ベタ線にしない。
        float slope = fwidth(nv);
        float dw = clamp(slope, 0.0001, 0.19);
        float line = (1.0 - smoothstep(0.4 * dw, 2.8 * dw, facing)) * (1.0 - 0.25 * day);
        line *= smoothstep(0.0001, 0.001, slope);
        col *= mix(vec3(1.0), vec3(0.16, 0.18, 0.27), line * uInk);
        // 深海でもアニメ塗りの明るさをほぼ保つ
        col *= mix(uKind == 6 ? 0.98 : 0.96, 1.0, uShallows);
    }
    // アルファ・カットアウト、元の発光、スキニング・モーフは標準の経路のまま。
    outgoingLight = col + totalEmissiveRadiance;
}
`;

export function applyShading(shader, kind, face) {
    const surface = face ? FACE : SURFACES[kind] || SURFACES[0];
    Object.assign(shader.uniforms, shared, {
        uShade: { value: new THREE.Vector3(...surface.shade) },
        uDeep: { value: new THREE.Vector3(...surface.deep) },
        uBands: { value: new THREE.Vector3(...surface.bands) },
        uInk: { value: surface.ink },
        uBounce: { value: surface.bounce },
        uEdge: { value: surface.edge },
        uKind: { value: face ? FACE_KIND : SURFACES[kind] ? kind : 0 }
    });
    // どの材質にも同じプログラムを使い、表情などの差はuniformで渡す。
    shader.fragmentShader = FRAGMENT + shader.fragmentShader.replace("#include <opaque_fragment>", LIGHTING + "#include <opaque_fragment>");
}

export function updateShading(_dt, camera, palette) {
    // シルエットの見やすさを維持しながら、光源をカメラの右上に回す。
    cameraRight.setFromMatrixColumn(camera.matrixWorld, 0);
    shared.uKey.value.setFromMatrixColumn(camera.matrixWorld, 2).multiplyScalar(0.87)
        .addScaledVector(cameraRight, 0.63).addScaledVector(up, 0.76).normalize();
    shared.uShallows.value = THREE.MathUtils.clamp(palette.caustic, 0, 1);
}

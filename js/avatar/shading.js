// アバターのテクスチャを下塗りとして、その上に少数の色面を重ねる。

import * as THREE from "three";

const shared = {
    uKey: { value: new THREE.Vector3(0.55, 0.75, 0.82).normalize() },
    uShallows: { value: 1 }
};
const cameraRight = new THREE.Vector3();
const up = new THREE.Vector3(0, 1, 0);

// 色はリニア空間で下塗りに掛ける係数。bands は [明部の境界, 深い影の境界, 境界の柔らかさ]。
// ink は既存の輪郭メッシュとは別の、ごく細い内側の縁。顔と目には重ねない。
const SURFACES = [
    // 布: 襞の山に艶を付けず、面の向きで白い布と紺の布の両方を読ませる。
    { shade: [0.60, 0.69, 0.82], deep: [0.29, 0.37, 0.51], bands: [0.27, -0.28, 0.023], ink: 0.83, bounce: 0.44 },
    // 髪: 明部を少しだけ白から離し、白髪にもハイライトの余白を残す。
    { shade: [0.64, 0.64, 0.77], deep: [0.35, 0.37, 0.54], bands: [0.22, -0.35, 0.021], ink: 0.80, bounce: 0.54 },
    // 肌: 青い反射で灰色にせず、明部から耳や指の暖かい影へつなぐ。
    { shade: [0.90, 0.68, 0.65], deep: [0.72, 0.46, 0.46], bands: [0.11, -0.43, 0.044], ink: 0.32, bounce: 0 },
    // 留め具などの硬い素材: 深い影と小さな反射を対にする。
    { shade: [0.47, 0.57, 0.73], deep: [0.22, 0.29, 0.43], bands: [0.31, -0.22, 0.019], ink: 0.78, bounce: 0.74 },
    // 目: 明暗、まつげ、キャッチライトは元のテクスチャに任せる。
    { shade: [1, 1, 1], deep: [1, 1, 1], bands: [0, 0, 0.02], ink: 0, bounce: 0 },
    // 毛皮: 白い毛先の透けを残しつつ、房の内側を淡い藤色にする。
    { shade: [0.70, 0.70, 0.82], deep: [0.43, 0.46, 0.62], bands: [0.19, -0.39, 0.054], ink: 0.38, bounce: 0.43 }
];
const FACE_KIND = 6;
const FACE = { shade: [0.97, 0.84, 0.81], deep: [0.87, 0.68, 0.66], bands: [-0.05, -0.54, 0.08], ink: 0, bounce: 0 };

const FRAGMENT = `
uniform vec3 uKey;
uniform float uShallows;
uniform vec3 uShade;
uniform vec3 uDeep;
uniform vec3 uBands;
uniform float uInk;
uniform float uBounce;
uniform int uKind;

// 平坦な色面はそのままに、境界が1画素より細くなるところだけぼかす。
float paintStep(float edge, float x, float feather) {
    float w = max(feather, fwidth(x) * 0.75);
    return smoothstep(edge - w, edge + w, x);
}
`;

const LIGHTING = `
{
    vec3 base = diffuseColor.rgb;
    vec3 col = base;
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
        float day = paintStep(uBands.x, light, uBands.z);
        float penumbra = paintStep(uBands.y, light, uBands.z * 1.25);
        vec3 paper = uKind == 1 ? vec3(0.918, 0.917, 0.953)
                   : uKind == 3 ? vec3(0.84, 0.88, 0.94) : vec3(1.0);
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
            float ribbon = (1.0 - paintStep(width, abs(strandH), 0.018)) * forward * day;
            ribbon *= 1.0 - smoothstep(0.89, 0.97, abs(ny));
            col += mix(base, sqrt(base), 0.42) * vec3(0.15, 0.14, 0.17) * ribbon;
        } else if (uKind == 3) {
            float spot = paintStep(0.976, nh, 0.005) + 1.65 * paintStep(0.994, nh, 0.002);
            col += sqrt(base) * vec3(0.35, 0.39, 0.45) * spot;
        }

        // 青い反射は影側の折り返しにだけ。黒い服の輪郭を白いリングにしない。
        float arc = (1.0 - paintStep(0.27, facing, 0.035))
                  * (1.0 - paintStep(-0.18, ndl, 0.05)) * smoothstep(-0.63, 0.08, dot(n, sky));
        vec3 water = mix(vec3(0.62, 0.70, 0.90), vec3(0.75, 0.88, 0.96), uShallows);
        vec3 reflected = mix(base, sqrt(base), 0.30) * water;
        col = mix(col, max(col, reflected), arc * uBounce);

        // 法線の傾きから縁までの距離を画素単位で近似。広い側面を一面ベタ線にしない。
        float slope = fwidth(nv);
        float dw = clamp(slope, 0.0001, 0.19);
        float line = (1.0 - smoothstep(0.50 * dw, 2.60 * dw, facing)) * (1.0 - 0.25 * day);
        line *= smoothstep(0.0001, 0.001, slope);
        col *= mix(vec3(1.0), vec3(0.16, 0.18, 0.27), line * uInk);
        col *= mix(uKind == 6 ? 0.97 : 0.90, 0.99, uShallows);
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

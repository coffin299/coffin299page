// アバターの下塗りに二段のセル影、髪の光沢、水面からの逆光を重ねる。

import * as THREE from "three";

const shared = {
    uKey: { value: new THREE.Vector3(0.8, 0.85, 0.58).normalize() },
    uShallows: { value: 1 }
};
const cameraRight = new THREE.Vector3();
const up = new THREE.Vector3(0, 1, 0);

// 色はリニア空間で下塗りに掛ける係数。bands は [明部の境界, 深い影の境界, 境界の柔らかさ]。
// ink は法線の補助線、rim は水色の逆光、edge は layer.js が深度差から描く線の濃さ。
const SURFACES = [
    // 布: 明るい地色と青みの強い折り目を分ける
    { shade: [0.47, 0.59, 0.86], deep: [0.26, 0.33, 0.60], bands: [0.24, -0.28, 0.018], ink: 0.42, rim: 0.8, edge: 1 },
    // 髪: 白い衣装と重なる箇所でも房が読める藤色の影
    { shade: [0.57, 0.56, 0.84], deep: [0.32, 0.32, 0.61], bands: [0.17, -0.29, 0.024], ink: 0.34, rim: 0.95, edge: 0.68 },
    // 肌: 手や首には暖かい桃色の影を残す
    { shade: [0.98, 0.62, 0.62], deep: [0.81, 0.40, 0.48], bands: [0.08, -0.42, 0.035], ink: 0.18, rim: 0.18, edge: 0.7 },
    // 留め具などの硬い素材
    { shade: [0.43, 0.53, 0.76], deep: [0.22, 0.27, 0.45], bands: [0.26, -0.26, 0.018], ink: 0.4, rim: 1, edge: 0.85 },
    // 目: 明暗、まつげ、キャッチライトは元のテクスチャに任せる
    { shade: [1, 1, 1], deep: [1, 1, 1], bands: [0, 0, 0.02], ink: 0, rim: 0, edge: 0 },
    // 毛皮: 尖った房ごとに明暗や線が割れないよう、浅く柔らかくする
    { shade: [0.71, 0.78, 0.97], deep: [0.55, 0.62, 0.86], bands: [0.16, -0.4, 0.10], ink: 0, rim: 0.42, edge: 0.2 }
];
const FACE_KIND = 6;
const FACE = { shade: [1.0, 0.76, 0.76], deep: [0.93, 0.57, 0.62], bands: [0.02, -0.5, 0.06], ink: 0, rim: 0, edge: 0.3 };

const FRAGMENT = `
uniform vec3 uKey;
uniform float uShallows;
uniform vec3 uShade;
uniform vec3 uDeep;
uniform vec3 uBands;
uniform float uInk;
uniform float uRim;
uniform int uKind;
uniform float uEdge;
// 線の濃さを2枚目の出力へ渡す。アバターの材質はすべてこの出力を持つ必要がある
layout(location = 1) out highp vec4 gEdge;

// 平坦な色面はそのままに、境界が1画素より細くなるところだけぼかす。
float paintStep(float edge, float x, float feather) {
    // 画素の半幅を下限にして、動く細い房でも境界のちらつきを抑える
    float w = max(feather, fwidth(x) * 0.55);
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
        float light = ndl + (uKind == 6 ? 0.38 * facing : 0.0);
        // 毛皮は視線側からの光を足して、房ごとのまだらを抑える
        if (uKind == 5) light = mix(light, facing, 0.6);
        float day = paintStep(uBands.x, light, uBands.z);
        float penumbra = paintStep(uBands.y, light, uBands.z * 1.5);
        // 銀髪の明部には光沢用の余裕を残して白飛びを避ける
        vec3 paper = uKind == 1 ? vec3(0.86, 0.90, 1.0)
                   : uKind == 3 ? vec3(0.92, 0.94, 0.98) : vec3(1.0);
        col = base * mix(mix(uDeep, uShade, penumbra), paper, day);

        // 髪の帯は毛流れの近似接線に対する反射。模様をワールド座標に貼らないので
        // 頭が移動しても帯が泳がず、ハーフベクトルから外れた房では細く途切れる。
        vec3 h = normalize(l + v);
        float nh = max(dot(n, h), 0.0);
        if (uKind == 1) {
            float ny = dot(n, sky);
            float strandH = (dot(sky, h) - ny * nh) * inversesqrt(max(1.0 - ny * ny, 0.06));
            // 正面を向いた房ほど長く、横の房では細く光らせる
            float forward = smoothstep(0.55, 0.91, nh);
            // 房の向きに合わせてハイライトの幅を変える
            float width = mix(0.035, 0.13, forward);
            // 光の当たる側にだけ、輪郭のはっきりした白い帯を置く
            float ribbon = (1.0 - paintStep(width, abs(strandH), 0.016)) * forward * day;
            // 頭頂で接線が不安定になる箇所は光沢を消す
            ribbon *= 1.0 - smoothstep(0.89, 0.97, abs(ny));
            // 元の髪色を残しながら光沢の明度をそろえる
            col = mix(col, vec3(0.98, 1.0, 1.0), ribbon * 0.88);
        } else if (uKind == 3) {
            float spot = paintStep(0.976, nh, 0.008) + 1.2 * paintStep(0.994, nh, 0.004);
            col += sqrt(base) * vec3(0.30, 0.33, 0.38) * spot;
        }

        // 主光とは反対の左上から差す水色の逆光を、輪郭の内側だけに描く
        float rim = 1.0 - paintStep(0.38, facing, 0.045);
        // 上向きの面と左向きの面を選んで、全周が均一に光るのを防ぐ
        rim *= paintStep(0.25, dot(n, sky) * 0.55 - n.x * 0.85, 0.12);
        // 深海では青、浅瀬ではシアンに寄せる
        vec3 water = mix(vec3(0.20, 0.52, 1.0), vec3(0.32, 0.91, 1.0), uShallows);
        // 黒い装飾の色を潰さず、白い布の影を水色で縁取る
        col = mix(col, water * (0.32 + 0.68 * sqrt(base)), rim * uRim);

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
        uRim: { value: surface.rim },
        uEdge: { value: surface.edge },
        uKind: { value: face ? FACE_KIND : SURFACES[kind] ? kind : 0 }
    });
    // どの材質にも同じプログラムを使い、表情などの差はuniformで渡す。
    shader.fragmentShader = FRAGMENT + shader.fragmentShader.replace("#include <opaque_fragment>", LIGHTING + "#include <opaque_fragment>");
}

export function updateShading(_dt, camera, palette) {
    // カメラを回しても右上の主光と左上の逆光の関係を保つ
    cameraRight.setFromMatrixColumn(camera.matrixWorld, 0);
    // 正面光を弱め、衣装の折り目に明暗の境界を作る
    shared.uKey.value.setFromMatrixColumn(camera.matrixWorld, 2).multiplyScalar(0.58)
        .addScaledVector(cameraRight, 0.8).addScaledVector(up, 0.85).normalize();
    shared.uShallows.value = THREE.MathUtils.clamp(palette.caustic, 0, 1);
}

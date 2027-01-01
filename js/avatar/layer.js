// アバターだけを別の層に描き、線画とアンチエイリアスを掛ける。

import * as THREE from "three";

// 色面から浮かない濃紺の線で、明るい髪と水槽の境界を引き締める
const INK = "vec3(0.09, 0.12, 0.24)";

function pass(vertexShader, fragmentShader, uniforms) {
    return new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
}

// 合成側で使う関数。tAvatar は乗算済みアルファのsRGB
export const LAYER_GLSL = `
uniform sampler2D tAvatar;
uniform vec2 uTexel;

float layerLuma(vec4 c) { return dot(c.rgb, vec3(0.299, 0.587, 0.114)) + (1.0 - c.a) * 0.5; }

// FXAA で線や陰影のギザギザをならす
vec4 smoothAvatar(vec2 uv) {
    vec4 m = texture2D(tAvatar, uv);
    float nw = layerLuma(texture2D(tAvatar, uv + vec2(-1.0, -1.0) * uTexel));
    float ne = layerLuma(texture2D(tAvatar, uv + vec2(1.0, -1.0) * uTexel));
    float sw = layerLuma(texture2D(tAvatar, uv + vec2(-1.0, 1.0) * uTexel));
    float se = layerLuma(texture2D(tAvatar, uv + vec2(1.0, 1.0) * uTexel));
    float lm = layerLuma(m);
    float lo = min(lm, min(min(nw, ne), min(sw, se)));
    float hi = max(lm, max(max(nw, ne), max(sw, se)));
    if (hi - lo < max(0.04, hi * 0.12)) return m;
    vec2 dir = vec2(-((nw + ne) - (sw + se)), (nw + sw) - (ne + se));
    float reduce = max((nw + ne + sw + se) * 0.03125, 1.0 / 128.0);
    dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + reduce), -6.0, 6.0) * uTexel;
    vec4 a = 0.5 * (texture2D(tAvatar, uv - dir / 6.0) + texture2D(tAvatar, uv + dir / 6.0));
    vec4 b = a * 0.5 + 0.25 * (texture2D(tAvatar, uv - dir * 0.5) + texture2D(tAvatar, uv + dir * 0.5));
    float lb = layerLuma(b);
    return (lb < lo || lb > hi) ? a : b;
}
`;

export function createAvatarLayer(renderer, vertexShader, draw) {
    const samples = Math.min(4, renderer.capabilities.maxSamples);
    // 1枚目が色、2枚目が材質ごとの線の濃さ
    const layer = new THREE.WebGLRenderTarget(1, 1, {
        count: 2, colorSpace: THREE.SRGBColorSpace, samples,
        depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType)
    });
    const inked = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });

    // 深度の段差から内側の線を、シルエットのすぐ外に細い輪郭線を描く
    const ink = pass(vertexShader, `uniform sampler2D tMap; uniform sampler2D tEdge; uniform sampler2D tDepth;
        uniform vec2 uTexel; uniform vec2 uClip; uniform float uWidth; varying vec2 vUv;
        // 逆深度は平面上で線形に変わるので、傾いた面を線と誤認しない
        float inv(vec2 uv) { float z = texture2D(tDepth, uv).x; return (uClip.y - z * (uClip.y - uClip.x)) / (uClip.x * uClip.y); }
        float edge(vec2 o, float c) {
            float a = inv(vUv + o), b = inv(vUv - o);
            // 背景側は外周の線に任せる
            float far = 1.0 / uClip.y * 1.01;
            if (a < far || b < far) return 0.0;
            float jump = (2.0 * c - a - b) / c;
            return smoothstep(0.008, 0.02, jump);
        }
        void main() {
            vec4 s = texture2D(tMap, vUv);
            vec2 o = uTexel * uWidth;
            float halo = 0.0;
            if (s.a < 0.999) {
                for (int i = 0; i < 8; i++) {
                    float t = float(i) * 0.785398;
                    halo += texture2D(tMap, vUv + vec2(cos(t), sin(t)) * o).a;
                }
                // 周囲の被覆率から求め、輪郭線の縁をなめらかにする
                halo = smoothstep(0.0, 0.4, halo / 8.0);
            }
            if (s.a + halo <= 0.0) { gl_FragColor = vec4(0.0); return; }
            vec3 c = s.a > 0.0 ? sRGBTransferOETF(vec4(s.rgb / s.a, 1.0)).rgb : vec3(0.0);
            float z = inv(vUv);
            if (s.a > 0.5 && z > 1.0 / uClip.y * 1.01) {
                float e = max(max(edge(vec2(o.x, 0.0), z), edge(vec2(0.0, o.y), z)),
                              max(edge(o * 0.7, z), edge(vec2(o.x, -o.y) * 0.7, z)));
                // 下の色を少し残して、線をなじませる
                float weight = clamp(texture2D(tEdge, vUv).r / s.a, 0.0, 1.0);
                c = mix(c, mix(${INK}, c * 0.4, 0.4), e * weight * 0.85);
            }
            gl_FragColor = vec4(c * s.a, s.a) + vec4(${INK}, 1.0) * halo * (1.0 - s.a);
        }`, {
        tMap: { value: layer.textures[0] }, tEdge: { value: layer.textures[1] }, tDepth: { value: layer.depthTexture },
        uTexel: { value: new THREE.Vector2() }, uClip: { value: new THREE.Vector2() }, uWidth: { value: 1 }
    });

    const uniforms = { tAvatar: { value: inked.texture }, uTexel: { value: new THREE.Vector2() } };

    return {
        uniforms,
        resize(width, height) {
            layer.setSize(width, height);
            inked.setSize(width, height);
            ink.uniforms.uTexel.value.set(1 / width, 1 / height);
            uniforms.uTexel.value.set(1 / width, 1 / height);
            // 高解像度でも輪郭を保ち、低解像度では細部を潰さない
            ink.uniforms.uWidth.value = Math.max(1, height / 670);
        },
        render(scene, camera, isolate) {
            renderer.setRenderTarget(layer);
            // キャンバスの設定にかかわらず透明な背景に描く
            const clearAlpha = renderer.getClearAlpha();
            renderer.setClearAlpha(0);
            isolate(() => renderer.render(scene, camera));
            renderer.setClearAlpha(clearAlpha);
            ink.uniforms.uClip.value.set(camera.near, camera.far);
            draw(ink, inked);
        },
        dispose() {
            layer.depthTexture.dispose();
            for (const item of [layer, inked, ink]) {
                item.dispose();
            }
        }
    };
}

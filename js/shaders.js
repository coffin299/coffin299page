// アバターと水族館で共有するGLSLの部品。

// 値ノイズと、水底に揺れる光の網目
export const WATER_GLSL = `
float wHash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
}
float wNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(wHash(i), wHash(i + vec2(1.0, 0.0)), f.x), mix(wHash(i + vec2(0.0, 1.0)), wHash(i + 1.0), f.x), f.y);
}
float wFbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 3; i++) {
        v += a * wNoise(p);
        p = p * 2.03 + 17.1;
        a *= 0.5;
    }
    return v;
}
float wCaustic(vec2 uv, float t) {
    vec2 p = mod(uv * 6.28318, 6.28318) - 250.0;
    vec2 i = p;
    float c = 1.0;
    for (int n = 0; n < 4; n++) {
        float s = t * (1.0 - 3.5 / float(n + 1));
        i = p + vec2(cos(s - i.x) + sin(s + i.y), sin(s - i.y) + cos(s + i.x));
        c += 1.0 / length(vec2(p.x / (sin(i.x + s) / 0.005), p.y / (cos(i.y + s) / 0.005)));
    }
    c = 1.17 - pow(c / 4.0, 1.4);
    return clamp(pow(abs(c), 8.0), 0.0, 1.0);
}
`;

// 組み込みマテリアルへワールド座標を渡す
export function injectWorld(shader) {
    shader.vertexShader = "varying vec3 vWorldP;\n" + shader.vertexShader.replace("#include <project_vertex>",
        "#include <project_vertex>\nvWorldP = (inverse(viewMatrix) * mvPosition).xyz;");
    shader.fragmentShader = "varying vec3 vWorldP;\n" + WATER_GLSL + shader.fragmentShader;
}

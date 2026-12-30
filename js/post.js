// 描画済みの画面にブルーム、周辺減光、色調整を重ねる。

import * as THREE from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { LAYER_GLSL, createAvatarLayer } from "./avatar/layer.js";

const VERTEX = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";

function pass(fragmentShader, uniforms) {
    return new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false });
}

export function createPost(renderer) {
    const size = new THREE.Vector2();
    // The browser owns the default framebuffer. Keep the scene in our own sRGB
    // colour target until the final composite; this avoids copying a transient
    // drawing buffer and preserves fine gradations in the dark glass.
    const frame = new THREE.WebGLRenderTarget(1, 1, {
        colorSpace: THREE.SRGBColorSpace, samples: Math.min(2, renderer.capabilities.maxSamples)
    });
    const bright = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
    const blurA = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
    const blurB = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });

    // 明るい部分だけを取り出す
    const extract = pass(`uniform sampler2D tMap; varying vec2 vUv;
        void main(){ vec3 c = sRGBTransferOETF(texture2D(tMap, vUv)).rgb;
        float l = dot(c, vec3(0.299, 0.587, 0.114));
        gl_FragColor = vec4(c * smoothstep(0.7, 1.0, l), 1.0); }`, { tMap: { value: null } });
    const blur = pass(`uniform sampler2D tMap; uniform vec2 uDir; varying vec2 vUv;
        void main(){ vec3 c = texture2D(tMap, vUv).rgb * 0.227;
        c += (texture2D(tMap, vUv + uDir * 1.385).rgb + texture2D(tMap, vUv - uDir * 1.385).rgb) * 0.316;
        c += (texture2D(tMap, vUv + uDir * 3.231).rgb + texture2D(tMap, vUv - uDir * 3.231).rgb) * 0.07;
        gl_FragColor = vec4(c, 1.0); }`, { tMap: { value: null }, uDir: { value: new THREE.Vector2() } });
    const quad = new FullScreenQuad(extract);
    function draw(material, target) {
        quad.material = material;
        renderer.setRenderTarget(target);
        quad.render(renderer);
    }
    // アバターは専用の層で仕上げてから背景に重ねる
    const avatarLayer = createAvatarLayer(renderer, VERTEX, draw);
    const compose = pass(`uniform sampler2D tMap; uniform sampler2D tBloom; uniform float uCut; uniform float uLayer; uniform float uGrade; uniform float uAspect; varying vec2 vUv;
        ${LAYER_GLSL}
        void main(){
        vec4 av = uLayer > 0.5 ? smoothAvatar(vUv) : vec4(0.0);
        // カードより手前に重ねる分はアバターだけを書き出す
        if (uCut > 0.5) { gl_FragColor = av; return; }
        vec3 c = sRGBTransferOETF(texture2D(tMap, vUv)).rgb;
        if (uGrade > 0.5) {
        vec3 b = texture2D(tBloom, vUv).rgb;
        // Give water highlights a halo, not another coat of white over the guide.
        float headroom = 1.0 - smoothstep(0.48, 0.96, max(c.r, max(c.g, c.b)));
        c += b * vec3(0.85, 0.95, 1.0) * (0.16 * headroom);
        // 彩度を少し上げる
        float l = dot(c, vec3(0.299, 0.587, 0.114));
        c = mix(vec3(l), c, 1.08);
        // 画面の四隅を沈める
        vec2 q = (vUv - 0.5) * vec2(min(uAspect, 1.6), 1.0);
        c *= mix(0.72, 1.0, (1.0 - smoothstep(0.35, 0.95, length(q))));
        }
        c = av.rgb + clamp(c, 0.0, 1.0) * (1.0 - av.a);
        gl_FragColor = vec4(c, 1.0); }`,
        { tMap: { value: null }, tBloom: { value: blurB.texture }, uCut: { value: 0 }, uLayer: { value: 0 }, uGrade: { value: 1 }, uAspect: { value: 1 }, ...avatarLayer.uniforms });
    compose.blending = THREE.NoBlending;

    function resize() {
        renderer.getDrawingBufferSize(size);
        if (frame.width === size.x && frame.height === size.y && compose.uniforms.tMap.value) return;
        frame.setSize(size.x, size.y);
        avatarLayer.resize(size.x, size.y);
        const w = Math.max(1, Math.floor(size.x / 4));
        const h = Math.max(1, Math.floor(size.y / 4));
        for (const target of [bright, blurA, blurB]) {
            target.setSize(w, h);
        }
        extract.uniforms.tMap.value = frame.texture;
        compose.uniforms.tMap.value = frame.texture;
        compose.uniforms.uAspect.value = size.x / size.y;
    }

    function blurPass(from, to, x, y) {
        blur.uniforms.tMap.value = from.texture;
        blur.uniforms.uDir.value.set(x / from.width, y / from.height);
        draw(blur, to);
    }

    return {
        // subject を渡すとアバターを別層で描く。grade=false はブルームと色調整を省く
        render(scene, camera, subject = null, grade = true) {
            resize();
            const drawScene = () => renderer.render(scene, camera);
            // アバターの層を先に描いてから背景を描く
            if (subject) {
                avatarLayer.render(scene, camera, subject.isolate);
            }
            renderer.setRenderTarget(frame);
            if (subject) {
                subject.backdrop(drawScene);
            } else {
                drawScene();
            }
            if (grade) {
                draw(extract, bright);
                blurPass(bright, blurA, 1, 0);
                blurPass(blurA, blurB, 0, 1);
                blurPass(blurB, blurA, 2, 0);
                blurPass(blurA, blurB, 0, 2);
            }
            compose.uniforms.uGrade.value = grade ? 1 : 0;
            compose.uniforms.uLayer.value = subject ? 1 : 0;
            if (subject && subject.capture) {
                compose.uniforms.uCut.value = 1;
                draw(compose, null);
                subject.capture();
                compose.uniforms.uCut.value = 0;
            }
            draw(compose, null);
            // つついたときの泡などはアバターの上にも描く
            if (subject && subject.overlay) {
                renderer.autoClear = false;
                subject.overlay(drawScene);
                renderer.autoClear = true;
            }
        },
        dispose() {
            for (const item of [frame, avatarLayer, bright, blurA, blurB, extract, blur, compose, quad]) {
                item.dispose();
            }
        }
    };
}

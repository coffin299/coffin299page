// 描画済みの画面にブルーム、周辺減光、色調整を重ねる。

import * as THREE from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";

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
    const compose = pass(`uniform sampler2D tMap; uniform sampler2D tBloom; uniform float uAspect; varying vec2 vUv;
        void main(){ vec3 c = sRGBTransferOETF(texture2D(tMap, vUv)).rgb;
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
        gl_FragColor = vec4(c, 1.0); }`, { tMap: { value: null }, tBloom: { value: blurB.texture }, uAspect: { value: 1 } });
    const quad = new FullScreenQuad(extract);

    function resize() {
        renderer.getDrawingBufferSize(size);
        if (frame.width === size.x && frame.height === size.y && compose.uniforms.tMap.value) return;
        frame.setSize(size.x, size.y);
        const w = Math.max(1, Math.floor(size.x / 4));
        const h = Math.max(1, Math.floor(size.y / 4));
        for (const target of [bright, blurA, blurB]) {
            target.setSize(w, h);
        }
        extract.uniforms.tMap.value = frame.texture;
        compose.uniforms.tMap.value = frame.texture;
        compose.uniforms.uAspect.value = size.x / size.y;
    }

    function draw(material, target) {
        quad.material = material;
        renderer.setRenderTarget(target);
        quad.render(renderer);
    }

    function blurPass(from, to, x, y) {
        blur.uniforms.tMap.value = from.texture;
        blur.uniforms.uDir.value.set(x / from.width, y / from.height);
        draw(blur, to);
    }

    return {
        render(scene, camera) {
            resize();
            renderer.setRenderTarget(frame);
            renderer.render(scene, camera);
            draw(extract, bright);
            blurPass(bright, blurA, 1, 0);
            blurPass(blurA, blurB, 0, 1);
            blurPass(blurB, blurA, 2, 0);
            blurPass(blurA, blurB, 0, 2);
            draw(compose, null);
        },
        dispose() {
            for (const item of [frame, bright, blurA, blurB, extract, blur, compose, quad]) {
                item.dispose();
            }
        }
    };
}

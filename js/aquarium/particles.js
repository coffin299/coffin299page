// 泡、マリンスノー、発光プランクトン。

import * as THREE from "three";
import { FLOOR } from "./common.js";

function sprite(kind) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const g = canvas.getContext("2d");
    if (kind === "bubble") {
        const grad = g.createRadialGradient(24, 22, 2, 32, 32, 30);
        grad.addColorStop(0, "rgba(255,255,255,0.55)");
        grad.addColorStop(0.55, "rgba(200,238,255,0.10)");
        grad.addColorStop(0.88, "rgba(220,246,255,0.28)");
        grad.addColorStop(1, "rgba(220,246,255,0)");
        g.fillStyle = grad;
        g.beginPath(); g.arc(32, 32, 30, 0, Math.PI * 2); g.fill();
        g.strokeStyle = "rgba(255,255,255,0.9)";
        g.lineWidth = 3.4;
        g.lineCap = "round";
        g.beginPath(); g.arc(32, 32, 21, Math.PI * 1.05, Math.PI * 1.45); g.stroke();
    } else {
        const grad = g.createRadialGradient(32, 32, 0, 32, 32, 30);
        grad.addColorStop(0, "rgba(255,255,255,1)");
        grad.addColorStop(0.4, "rgba(235,248,255,0.55)");
        grad.addColorStop(1, "rgba(235,248,255,0)");
        g.fillStyle = grad;
        g.beginPath(); g.arc(32, 32, 30, 0, Math.PI * 2); g.fill();
    }
    return new THREE.CanvasTexture(canvas);
}

function points(scene, count, options, time, rnd) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    geometry.setAttribute("aSeed", new THREE.BufferAttribute(Float32Array.from({ length: count }, rnd), 1));
    const material = new THREE.PointsMaterial({ transparent: true, depthWrite: false, sizeAttenuation: true, ...options });
    material.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = time;
        // 粒ごとに大きさと明滅をばらつかせ、カメラ直前の粒は消す
        shader.vertexShader = "attribute float aSeed;\nuniform float uTime;\nvarying float vFade;\n" + shader.vertexShader
            .replace("gl_PointSize = size;", "gl_PointSize = size * (0.5 + aSeed);")
            .replace("#include <fog_vertex>", `#include <fog_vertex>
                float depth = -mvPosition.z;
                vFade = (0.55 + 0.45 * sin(uTime * (0.8 + aSeed * 2.0) + aSeed * 40.0)) * smoothstep(0.3, 1.2, depth) * (1.0 - smoothstep(8.0, 14.0, depth));`);
        shader.fragmentShader = "varying float vFade;\n" + shader.fragmentShader.replace("#include <color_fragment>",
            "#include <color_fragment>\ndiffuseColor.a *= vFade;");
    };
    material.customProgramCacheKey = () => "particle-fade";
    const object = new THREE.Points(geometry, material);
    object.frustumCulled = false;
    scene.add(object);
    return object;
}

export function createParticles(scene, random, density) {
    const { rnd, rr } = random;
    const clock = { value: 0 };
    const bubble = sprite("bubble");
    const dot = sprite("dot");
    const span = 7;
    const top = 5;

    const nBubbles = Math.round(260 * density);
    const bubbles = points(scene, nBubbles, { map: bubble, size: 0.07, opacity: 0.9 }, clock, rnd);
    bubbles.renderOrder = 7;
    // A few recessed diffusers send up loose columns. Most bubbles stay sparse
    // so a close-up of the guide is not covered in sparkling dots.
    const jets = Array.from({length: 7}, (_, i) => {
        const angle=(i+0.35)*Math.PI*2/7, r=rr(5,6.2);
        return {x:Math.sin(angle)*r,z:Math.cos(angle)*r};
    });
    function placeBubble(d) {
        const jet=d.jet;
        d.x = jet ? jet.x+rr(-0.19,0.19) : rr(-span,span);
        d.z = jet ? jet.z+rr(-0.19,0.19) : rr(-span,span);
    }
    const bubbleData = Array.from({length:nBubbles}, (_, i) => {
        const d={jet:i%5<2?jets[i%jets.length]:null,y:rr(FLOOR,top),sp:rr(0.15,0.45),wob:rr(1,2.6),ph:rr(0,6.28)};
        placeBubble(d); return d;
    });

    const nSnow = Math.round(700 * density);
    const snow = points(scene, nSnow, { map: dot, size: 0.03, opacity: 0.8, color: 0xe4f5fc, blending: THREE.AdditiveBlending }, clock, rnd);
    snow.renderOrder = 3;
    const snowData = Array.from({ length: nSnow }, () => ({ x: rr(-span, span), y: rr(FLOOR, top), z: rr(-span, span), fall: rr(0.03, 0.1), sway: rr(0.2, 0.7), ph: rr(0, 6.28) }));

    const nPlankton = Math.round(260 * density);
    const plankton = points(scene, nPlankton, { map: dot, size: 0.07, opacity: 0, color: 0x8cefff, blending: THREE.AdditiveBlending }, clock, rnd);
    plankton.renderOrder = 3;
    const pa = plankton.geometry.attributes.position.array;
    for (let i = 0; i < nPlankton; i++) {
        pa[i * 3] = rr(-span, span);
        pa[i * 3 + 1] = rr(FLOOR, top);
        pa[i * 3 + 2] = rr(-span, span);
    }

    const nBurst = 160;
    const burst = points(scene, nBurst, { map: bubble, size: 0.06, opacity: 0.9 }, clock, rnd);
    burst.renderOrder = 8;
    // アバターを別層で描くとき、泡だけを上に重ねられるようにする
    burst.layers.enable(1);
    const burstData = Array.from({ length: nBurst }, () => ({ x: 0, y: -100, z: 0, vx: 0, vy: 0, vz: 0, life: 0 }));
    let cursor = 0;

    return {
        burst(origin) {
            for (let i = 0; i < 24; i++) {
                const b = burstData[cursor];
                cursor = (cursor + 1) % nBurst;
                b.x = origin.x; b.y = origin.y; b.z = origin.z;
                b.vx = rr(-0.5, 0.5); b.vy = rr(0.1, 0.6); b.vz = rr(-0.5, 0.5);
                b.life = rr(1.5, 3);
            }
        },
        update(time, dt, depth) {
            clock.value = time;
            let a = bubbles.geometry.attributes.position.array;
            bubbleData.forEach((d, i) => {
                d.y += d.sp * dt;
                // 上まで昇った泡は底から出し直す
                if (d.y > top) {
                    d.y = FLOOR; placeBubble(d);
                }
                a[i * 3] = d.x + Math.sin(time * d.wob + d.ph) * 0.05;
                a[i * 3 + 1] = d.y;
                a[i * 3 + 2] = d.z + Math.cos(time * d.wob * 0.8 + d.ph) * 0.04;
            });
            bubbles.geometry.attributes.position.needsUpdate = true;
            a = snow.geometry.attributes.position.array;
            snowData.forEach((d, i) => {
                d.y -= d.fall * dt;
                if (d.y < FLOOR) {
                    d.y = top;
                }
                a[i * 3] = d.x + Math.sin(time * d.sway + d.ph) * 0.15;
                a[i * 3 + 1] = d.y;
                a[i * 3 + 2] = d.z + Math.cos(time * d.sway * 0.7 + d.ph) * 0.1;
            });
            snow.geometry.attributes.position.needsUpdate = true;
            // 深海ほどプランクトンが光る
            plankton.material.opacity = THREE.MathUtils.clamp((depth - 0.45) / 0.5, 0, 1) * (0.55 + 0.3 * Math.sin(time * 1.7));
            plankton.rotation.y = time * 0.01;
            a = burst.geometry.attributes.position.array;
            burstData.forEach((b, i) => {
                if (b.life > 0) {
                    b.life -= dt;
                    b.vy += 0.4 * dt;
                    b.vx *= 1 - dt * 1.4;
                    b.vz *= 1 - dt * 1.4;
                    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
                    if (b.life <= 0) {
                        b.y = -100;
                    }
                }
                a[i * 3] = b.x; a[i * 3 + 1] = b.y; a[i * 3 + 2] = b.z;
            });
            burst.geometry.attributes.position.needsUpdate = true;
        }
    };
}

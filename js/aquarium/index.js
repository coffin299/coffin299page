// 3D水族館の組み立てと水深の補間。

import * as THREE from "three";
import { createPalette, depthMeters, seeded, updatePalette } from "./common.js";
import { createCreatures } from "./creatures.js";
import { createEnvironment } from "./environment.js";
import { createParticles } from "./particles.js";

export function createAquarium(scene, density) {
    const random = seeded();
    const group = new THREE.Group();
    scene.add(group);
    const environment = createEnvironment(group, random, density);
    // フォグはシーン本体に付ける
    scene.fog = group.fog;
    const particles = createParticles(group, random, density);
    const creatures = createCreatures(group, random, density);
    const palette = createPalette();
    let depth = 0.1;
    let goal = 0.1;
    let time = 0;

    return {
        palette,
        setDepth(value, immediate = false) {
            goal = value;
            if (immediate) {
                depth = value;
            }
        },
        get meters() {
            return depthMeters(depth);
        },
        burst: particles.burst,
        update(dt, camera) {
            time += dt;
            depth += (goal - depth) * (1 - Math.exp(-dt * 1.8));
            updatePalette(palette, depth);
            environment.update(time, palette, camera);
            particles.update(time, dt, depth);
            creatures.update(time, dt, depth);
        },
        dispose() {
            const textures = new Set();
            group.traverse((object) => {
                if (object.geometry) {
                    object.geometry.dispose();
                }
                if (object.material) {
                    if (object.material.map) {
                        textures.add(object.material.map);
                    }
                    object.material.dispose();
                }
                if (object.isInstancedMesh) {
                    object.dispose();
                }
            });
            textures.forEach((texture) => texture.dispose());
            scene.remove(group);
        }
    };
}

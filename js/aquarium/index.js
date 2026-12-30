// 3D水族館の組み立てと水深の補間。

import * as THREE from "three";
import { createPalette, depthMeters, seeded, updatePalette } from "./common.js";
import { createCreatures } from "./creatures.js";
import { createEnvironment } from "./environment.js";
import { createParticles } from "./particles.js";

export function createAquarium(scene, density) {
    const group = new THREE.Group();
    scene.add(group);
    const environment = createEnvironment(group, seeded(299), density);
    // フォグはシーン本体に付ける
    scene.fog = group.fog;
    const particles = createParticles(group, seeded(429), density);
    const creatures = createCreatures(group, seeded(587), density);
    const palette = createPalette();
    let depth = 0.1;
    let goal = 0.1;
    let time = 0;

    return {
        group,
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
        update(dt, camera, illustrated = false) {
            time += dt;
            depth += (goal - depth) * (1 - Math.exp(-dt * 1.8));
            updatePalette(palette, depth);
            environment.update(time, palette, camera, illustrated);
            particles.update(time, dt, depth);
            creatures.update(time, dt, depth);
        },
        dispose() {
            // The two specimen batches share their enamel material and atlas.
            // Release each GPU resource once when switching between Auto and Low.
            const geometries = new Set(), materials = new Set(), textures = new Set();
            group.traverse((object) => {
                if (object.geometry) geometries.add(object.geometry);
                if (object.material) {
                    for (const m of [].concat(object.material)) {
                        materials.add(m);
                        if (m.map) textures.add(m.map);
                    }
                }
                if (object.isInstancedMesh) object.dispose();
            });
            geometries.forEach((g) => g.dispose());
            materials.forEach((m) => m.dispose());
            textures.forEach((t) => t.dispose());
            scene.remove(group);
        }
    };
}

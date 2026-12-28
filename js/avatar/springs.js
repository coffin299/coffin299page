// 髪やしっぽを揺らす簡易Verletスプリング。

import * as THREE from "three";

// 揺れ全体の強さ。小さいほど控えめになる
const STRENGTH = 0.3;

// 種類ごとの硬さと減衰
const KINDS = {
    hair: { stiffness: 14, drag: 0.25, gravity: 0.2, limit: 14 },
    bang: { stiffness: 18, drag: 0.3, gravity: 0.1, limit: 8 },
    tuft: { stiffness: 12, drag: 0.25, gravity: 0, limit: 16 },
    tail: { stiffness: 10, drag: 0.25, gravity: 0.2, limit: 18, sway: 0.5 },
    braid: { stiffness: 10, drag: 0.25, gravity: 0.6, limit: 20 },
    belt: { stiffness: 10, drag: 0.25, gravity: 0.5, limit: 18 },
    card: { stiffness: 12, drag: 0.25, gravity: 0.5, limit: 12 }
};

export function createSprings(root, defs) {
    const joints = [];
    defs.forEach((def, chainIndex) => {
        const kind = KINDS[def.kind] || KINDS.hair;
        const chain = def.chain.map((id) => root.getObjectByName(id)).filter(Boolean);
        chain.forEach((bone, i) => {
            const next = chain[i + 1];
            // 末端は親からの向きを延長した仮想の先端を使う
            const tip = next ? next.position.clone() : bone.position.clone().setLength(0.04);
            if (tip.lengthSq() < 1e-8) {
                return;
            }
            joints.push({
                bone, kind, tip,
                length: tip.length(),
                axis: tip.clone().normalize(),
                limit: THREE.MathUtils.degToRad(Math.min(kind.limit, def.limit || 90)),
                now: new THREE.Vector3(),
                prev: new THREE.Vector3(),
                phase: chainIndex * 1.7
            });
        });
    });

    const origin = new THREE.Vector3();
    const rest = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const parentQ = new THREE.Quaternion();
    const inv = new THREE.Quaternion();
    const swing = new THREE.Quaternion();
    const identity = new THREE.Quaternion();
    let time = 0;
    let ready = false;

    function place(j) {
        j.bone.quaternion.identity();
        j.bone.updateMatrixWorld(true);
        j.bone.getWorldPosition(origin);
        j.bone.parent.getWorldQuaternion(parentQ);
        rest.copy(j.tip).applyQuaternion(parentQ).add(origin);
    }

    function reset() {
        root.updateMatrixWorld(true);
        for (const j of joints) {
            place(j);
            j.now.copy(rest);
            j.prev.copy(rest);
        }
        ready = true;
    }

    function update(dt) {
        if (!ready) {
            reset();
        }
        const step = Math.min(dt, 1 / 30);
        time += step;
        for (const j of joints) {
            place(j);
            // 瞬間移動したときは追従をリセットする
            if (j.now.distanceTo(rest) > 0.5) {
                j.now.copy(rest);
                j.prev.copy(rest);
            }
            const k = j.kind;
            dir.subVectors(j.now, j.prev).multiplyScalar(1 - k.drag);
            j.prev.copy(j.now);
            j.now.add(dir);
            j.now.lerp(rest, Math.min(1, k.stiffness * step));
            j.now.y -= k.gravity * STRENGTH * step * step * 9.8;
            if (k.sway) {
                j.now.x += Math.sin(time * 2 + j.phase) * k.sway * STRENGTH * step * 0.05;
            }
            // 水の流れでわずかに揺らす
            j.now.x += Math.sin(time * 1.3 + j.phase) * 0.0004 * STRENGTH;
            dir.subVectors(j.now, origin).normalize();
            inv.copy(parentQ).invert();
            dir.applyQuaternion(inv);
            swing.setFromUnitVectors(j.axis, dir);
            const angle = 2 * Math.acos(Math.min(1, Math.abs(swing.w)));
            if (angle > j.limit) {
                swing.slerp(identity, 1 - j.limit / angle);
            }
            swing.slerp(identity, 1 - STRENGTH);
            j.bone.quaternion.copy(swing);
            j.bone.updateMatrixWorld(true);
            j.now.copy(j.tip).applyQuaternion(swing).applyQuaternion(parentQ).add(origin);
        }
    }

    return { update, reset };
}

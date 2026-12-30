// 髪や紐を揺らす簡易Verletスプリング。ベルト類は重力で垂れ下がる。

import * as THREE from "three";

// 揺れ全体の強さ。小さいほど控えめになる
const STRENGTH = 0.3;

// 種類ごとの硬さと減衰
const KINDS = {
    hair: { stiffness: 14, drag: 0.25, gravity: 0.2, limit: 14 },
    bang: { stiffness: 18, drag: 0.3, gravity: 0.1, limit: 8 },
    tuft: { stiffness: 12, drag: 0.25, gravity: 0, limit: 16 },
    card: { stiffness: 12, drag: 0.25, gravity: 0.5, limit: 12 }
};

// 垂れ下がる種類。drag は1秒あたりの減衰、pull は元の形へ戻る力、root は付け根の曲がり上限（度）
const HANGING = {
    braid: { drag: 5, pull: 6, root: 100, limit: 70, hit: ["legs", "torso"] },
    belt: { drag: 6, pull: 3, root: 110, limit: 70, hit: ["legs", "torso", "arms"] },
    strap: { drag: 7, pull: 10, root: 80, limit: 60, hit: ["legs", "torso"] }
};

// 体の当たり判定。[グループ, 始点, 終点, 半径]
const COLLIDERS = [
    ["legs", "leftUpperLeg", "leftLowerLeg", 0.085],
    ["legs", "rightUpperLeg", "rightLowerLeg", 0.085],
    ["legs", "leftLowerLeg", "leftFoot", 0.05],
    ["legs", "rightLowerLeg", "rightFoot", 0.05],
    ["torso", "hips", "chest", 0.1],
    ["torso", "chest", "neck", 0.1],
    ["arms", "leftUpperArm", "leftLowerArm", 0.075],
    ["arms", "rightUpperArm", "rightLowerArm", 0.075],
    ["arms", "leftLowerArm", "leftHand", 0.07],
    ["arms", "rightLowerArm", "rightHand", 0.07]
];

// 垂れ下がりの計算は固定刻みで進める
const STEP = 1 / 60;
const GRAVITY = 9.8;

export function createSprings(root, defs, bones = {}) {
    const joints = [];
    const hanging = [];
    const colliders = COLLIDERS.filter(([, a, b]) => bones[a] && bones[b]).map(([group, a, b, radius]) => ({
        group, from: bones[a], to: bones[b], radius, line: new THREE.Line3()
    }));
    const near = new THREE.Vector3();
    const placeColliders = () => {
        for (const c of colliders) {
            c.from.getWorldPosition(c.line.start);
            c.to.getWorldPosition(c.line.end);
        }
    };
    root.updateMatrixWorld(true);
    placeColliders();

    defs.forEach((def, chainIndex) => {
        const hang = HANGING[def.kind];
        const kind = hang || KINDS[def.kind] || KINDS.hair;
        const chain = def.chain.map((id) => root.getObjectByName(id)).filter(Boolean);
        chain.forEach((bone, i) => {
            const next = chain[i + 1];
            // 末端は親からの向きを延長した仮想の先端を使う
            const tip = next ? next.position.clone() : bone.position.clone().setLength(def.tip || 0.04);
            if (tip.lengthSq() < 1e-8) {
                return;
            }
            const joint = {
                bone, kind, tip,
                length: tip.length(),
                axis: tip.clone().normalize(),
                now: new THREE.Vector3(),
                prev: new THREE.Vector3(),
                phase: chainIndex * 1.7
            };
            if (hang) {
                joint.limit = THREE.MathUtils.degToRad(i === 0 ? hang.root : hang.limit);
                joint.held = new THREE.Vector3();
                const end = bone.localToWorld(tip.clone());
                // 初期姿勢でめり込んでいる分は半径を縮め、勝手に押し出さない
                joint.hits = colliders.filter((c) => hang.hit.includes(c.group)).map((c) => ({
                    c, radius: Math.min(c.radius, c.line.closestPointToPoint(end, true, near).distanceTo(end) * 0.97)
                }));
                hanging.push(joint);
            } else {
                joint.limit = THREE.MathUtils.degToRad(Math.min(kind.limit, def.limit || 90));
                joints.push(joint);
            }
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
    let lag = 0;

    function place(j) {
        j.bone.quaternion.identity();
        j.bone.updateMatrixWorld(true);
        j.bone.getWorldPosition(origin);
        j.bone.parent.getWorldQuaternion(parentQ);
        rest.copy(j.tip).applyQuaternion(parentQ).add(origin);
    }

    // 先端の位置からボーンの回転を決め、長さと角度を制限する
    function aim(j, strength) {
        dir.subVectors(j.now, origin).normalize();
        inv.copy(parentQ).invert();
        dir.applyQuaternion(inv);
        swing.setFromUnitVectors(j.axis, dir);
        const angle = 2 * Math.acos(Math.min(1, Math.abs(swing.w)));
        if (angle > j.limit) {
            swing.slerp(identity, 1 - j.limit / angle);
        }
        swing.slerp(identity, 1 - strength);
        j.bone.quaternion.copy(swing);
        j.bone.updateMatrixWorld(true);
        j.now.copy(j.tip).applyQuaternion(swing).applyQuaternion(parentQ).add(origin);
    }

    function collide(j) {
        for (const { c, radius } of j.hits) {
            c.line.closestPointToPoint(j.now, true, near);
            dir.subVectors(j.now, near);
            const d = dir.length();
            // 体の中に入った先端を表面まで押し戻す
            if (d < radius && d > 1e-6) {
                j.now.copy(near).addScaledVector(dir, radius / d);
            }
        }
    }

    function hangStep(damping) {
        for (const j of hanging) {
            place(j);
            const k = j.kind;
            j.now.copy(j.held);
            // 瞬間移動したときは追従をリセットする
            if (j.now.distanceTo(rest) > 0.8) {
                j.now.copy(rest);
                j.prev.copy(rest);
            }
            dir.subVectors(j.now, j.prev).multiplyScalar(Math.exp(-k.drag * damping * STEP));
            j.prev.copy(j.now);
            j.now.add(dir);
            j.now.y -= GRAVITY * STEP * STEP;
            // 元の形へわずかに戻し、水の流れでゆっくり揺らす
            j.now.addScaledVector(dir.subVectors(rest, j.now), k.pull * STEP * STEP);
            j.now.x += Math.sin(time * 1.1 + j.phase) * 0.5 * STEP * STEP;
            j.now.z += Math.cos(time * 0.8 + j.phase) * 0.3 * STEP * STEP;
            collide(j);
            aim(j, 1);
            j.held.copy(j.now);
        }
    }

    function reset() {
        root.updateMatrixWorld(true);
        for (const j of [...joints, ...hanging]) {
            place(j);
            j.now.copy(rest);
            j.prev.copy(rest);
        }
        for (const j of hanging) {
            j.held.copy(j.now);
        }
        placeColliders();
        // 表示した瞬間から垂れ下がった状態にしておく
        for (let n = 0; n < 90; n++) {
            hangStep(4);
        }
        for (const j of hanging) {
            j.prev.copy(j.now);
        }
        lag = 0;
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
            // 水の流れでわずかに揺らす
            j.now.x += Math.sin(time * 1.3 + j.phase) * 0.0004 * STRENGTH;
            aim(j, STRENGTH);
        }
        placeColliders();
        lag = Math.min(lag + dt, STEP * 4);
        if (lag < STEP) {
            // 刻みの合間も先端が同じ場所を向くよう回転だけ合わせる
            for (const j of hanging) {
                place(j);
                j.now.copy(j.held);
                aim(j, 1);
            }
        }
        while (lag >= STEP) {
            hangStep(1);
            lag -= STEP;
        }
    }

    return { update, reset };
}

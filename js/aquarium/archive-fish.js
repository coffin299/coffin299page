// 2種類の泳ぐ記録標本。両面の転写図とヒレの無地領域は1枚のアトラスを共有する。
import * as THREE from "three";
import { seeded } from "./common.js";

const TAU = Math.PI * 2;
const ATLAS = 512;
const FACE_X = 8, FACE_W = 496, FACE_H = 208;
const FACE_Y = [8, 248];
const FIN_UV = [0.5, 0.045];

// x: 尾→吻、y: 背→腹。立体の左右で同じ図柄を使うので、反対へ泳いでも眼と鰓が読める。
function paintFlank(c, kind) {
    c.save();
    c.translate(FACE_X, FACE_Y[kind]);
    c.scale(FACE_W, FACE_H);
    const path = (points) => {
        c.beginPath();
        points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
    };
    const panel = (points, ink) => {
        path(points); c.closePath(); c.fillStyle = ink; c.fill();
    };
    const line = (points, ink, width) => {
        path(points); c.strokeStyle = ink; c.lineWidth = width; c.stroke();
    };
    const eye = (rx, ry, ink, offX = 0, offY = 0) => {
        c.beginPath();
        c.ellipse(0.812 + offX, 0.425 + offY, rx, ry, -0.02, 0, TAU);
        c.fillStyle = ink; c.fill();
    };

    // 顔料が溜まる青い背、銀の腹。下地が大きな明暗を受け持ち、遠くで細線が消えても魚形を残す。
    const field = c.createLinearGradient(0, 0, 0, 1);
    const stops = kind ? ["#193747", "#477e89", "#86b6ac", "#c2d5c5", "#8cadac"]
                       : ["#1d394f", "#447f91", "#82bdbf", "#b3d0ce", "#79a4b0"];
    [0, 0.32, 0.49, 0.80, 1].forEach((p, i) => field.addColorStop(p, stops[i]));
    c.fillStyle = field;
    c.fillRect(-0.025, -0.035, 1.05, 1.07);

    // 頭を覆う一枚の面と、その縁をなぞる鰓蓋。眼は下地の上に別のレンズとして刷る。
    panel([[0.57,-0.02],[0.91,-0.02],[1.02,0.30],[1.02,0.58],[0.84,0.66],[0.69,0.73],[0.59,0.58],[0.635,0.34]], kind ? "#66999a" : "#6aa2ab");
    panel([[0.66,0.17],[0.88,0.20],[0.99,0.39],[1.01,0.48],[0.83,0.51],[0.72,0.46],[0.64,0.34]], "#315c70");
    line([[0.618,0.18],[0.645,0.31],[0.598,0.55],[0.643,0.697],[0.699,0.72]], "#234e60", 0.024);
    line([[0.654,0.33],[0.61,0.55],[0.65,0.67]], "#cadec7", 0.012);
    line([[0.934,0.54],[0.977,0.568],[1.015,0.55]], "#345767", 0.017);

    // 反復テクスチャではなく、実寸の違う装甲目地と、一段だけ高さが切り替わる側線。
    const seams = kind ? [0.23, 0.46] : [0.18, 0.35, 0.52];
    for (const x of seams) {
        if (kind) {
            panel([[x-0.06,0],[x+0.05,0],[x+0.005,0.36],[x-0.025,0.66],[x+0.024,0.98],[x-0.02,1],[x-0.092,0.68],[x-0.07,0.34]], "#355f70");
        } else {
            panel([[x-0.035,0.07],[x+0.018,0.09],[x-0.024,0.33],[x-0.012,0.38],[x-0.048,0.37],[x-0.062,0.31]], "#345e71");
            line([[x-0.02,0.36],[x-0.038,0.54],[x+0.015,0.66],[x+0.006,0.77]], "#4f838e", 0.012);
        }
    }
    const rail = [[0.035,0.55],[0.18,0.55],[0.267,0.455],[0.46,0.455],[0.50,0.50],[0.575,0.50]];
    line(rail, "#244f63", 0.107);
    line(rail, "#66f2dc", 0.058);
    for (const [x, y] of [rail[2], rail[4], rail[5]]) {
        c.fillStyle = "#defbe7"; c.fillRect(x - 0.013, y - 0.041, 0.026, 0.082);
    }
    // 腹の検体マーク。個体が小さく映るときはミップマップで自然にひとつの濃淡へ落とす。
    panel([[0.36,0.64],[0.52,0.64],[0.55,0.69],[0.54,0.76],[0.35,0.76]], "#4d7784");
    [0.017,0.009,0.025,0.012].reduce((x, w) => {
        c.fillStyle = "#d5e5d8"; c.fillRect(x, 0.67, w, 0.055);
        return x + w + 0.014;
    }, 0.374);
    eye(0.056,0.17,"#243e50"); eye(0.043,0.144,"#9cefdc");
    eye(0.030,0.102,"#183844"); eye(0.013,0.044,"#f0ffe5",0.006,-0.022);
    c.restore();
}

function makeAtlas() {
    const surface = document.createElement("canvas");
    surface.width = surface.height = ATLAS;
    const c = surface.getContext("2d");
    c.fillStyle = "#608190"; c.fillRect(0, 0, ATLAS, ATLAS);
    [0, 1].forEach((kind) => paintFlank(c, kind));
    c.fillStyle = "white"; c.fillRect(0, 468, ATLAS, 44);
    const map = new THREE.CanvasTexture(surface);
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
}

// 断面は [z, 半幅, 背, 腹]。0は細身の群泳魚、1は体高があり背びれの伸びた個体。
const SECTIONS = [
    [[-1.28,.06,.095,-.085],[-1.03,.10,.125,-.10],[-.74,.17,.22,-.17],[-.40,.27,.36,-.28],
     [.04,.31,.44,-.38],[.46,.30,.43,-.36],[.78,.22,.34,-.26],[1.04,.125,.19,-.12],[1.26,.03,.06,-.015]],
    [[-1.06,.06,.10,-.085],[-.86,.105,.16,-.16],[-.65,.18,.34,-.34],[-.31,.265,.55,-.58],
     [.025,.31,.655,-.68],[.36,.30,.60,-.53],[.65,.235,.42,-.34],[.88,.125,.205,-.125],[1.06,.035,.07,-.015]]
];
const INK = new THREE.Color();
function specimenGeometry(kind) {
    const profile = SECTIONS[kind], pos = [], uv = [], rgb = [];
    const put = (p, tex, color) => {
        pos.push(...p); uv.push(...tex); rgb.push(color.r, color.g, color.b);
    };
    const faces = 10;
    const rings = profile.map(([z, w, top, bottom]) => {
        const u = THREE.MathUtils.inverseLerp(profile[0][0], profile[profile.length - 1][0], z);
        return Array.from({length: faces}, (_, i) => {
            const a = i * TAU / faces, n = Math.cos(a);
            return { p: [w * Math.sin(a), n >= 0 ? top * n : -bottom * n, z],
                uv: [(FACE_X + u * FACE_W) / ATLAS, 1 - (FACE_Y[kind] + (1 - n) * 0.5 * FACE_H) / ATLAS] };
        });
    });
    INK.setRGB(1,1,1);
    for (let r = 1; r < rings.length; r++) {
        for (let i = 0; i < faces; i++) {
            const j = (i + 1) % faces;
            const a = rings[r - 1][i], b = rings[r][i], c = rings[r][j], d = rings[r - 1][j];
            for (const v of [a,b,c, a,c,d]) put(v.p, v.uv, INK);
        }
    }
    // 短い尾柄と吻の先端を閉じる。
    for (const [k, reverse] of [[0, false], [rings.length - 1,true]]) {
        const ring = rings[k];
        for (let i = 1; i < faces - 1; i++) {
            const vs = [ring[0], ring[i], ring[i+1]];
            for (const v of reverse ? vs.reverse() : vs) put(v.p, v.uv, INK);
        }
    }

    // 各ひれは薄い一枚の膜。扇の骨ごとに藍・青磁・銀を変え、透明物のソートも追加パスも不要にする。
    const fin = (root, rim, paints) => {
        for (let i = 0; i < rim.length - 1; i++) {
            INK.set(paints[i % paints.length]);
            for (const p of [root,rim[i],rim[i+1]]) put(p, FIN_UV, INK);
        }
    };
    const tail = profile[0][0], tailHeight = kind ? 0.44 : 0.51;
    for (const sign of [-1,1]) {
        const p = (h,z) => [0,h*sign,z+tail];
        fin(p(.045,.10), [p(.08,.18),p(tailHeight*.76,-.24),p(tailHeight,-.60),p(tailHeight*.68,-.49),p(.05,-.265),p(0,-.22)],
            ["#4e8594","#9bcfca","#477987","#365f72","#62939e"]);
    }
    const center = (points) => points.map(([y,z]) => [0,y,z]);
    if (kind) {
        fin([0,.35,-.18], center([[.52,.42],[.79,.20],[1.07,-.19],[1.33,-.83],[1.34,-1.12],[1.16,-.81],[.79,-.42],[.52,-.61],[.32,-.71]]),
            ["#5d969a","#a6cbba","#719f9c","#dae1c6","#adc8af","#416f7c","#467c89","#365d74"]);
        fin([0,-.41,.02], center([[-.49,.34],[-.81,.13],[-1.06,-.22],[-.83,-.16],[-.56,-.42],[-.38,-.54]]),
            ["#6d9fa0","#a0bcae","#6b9290","#427285","#345a69"]);
    } else {
        fin([0,.29,-.10], center([[.40,.34],[.60,.14],[.69,-.33],[.54,-.28],[.43,-.63],[.26,-.74]]),
            ["#6698a4","#adcfcc","#749faa","#4b798d","#3d6377"]);
        fin([0,-.24,-.31], center([[-.32,.04],[-.45,-.46],[-.45,-.62],[-.20,-.78]]), ["#5a899a","#9cbfc0","#457787"]);
    }
    // 胸びれは左右に張り出す。魚が旋回して横腹が見えなくなっても平らな板にはならない。
    for (const side of [-1,1]) {
        const v = (x,y,z) => [x*side,y,z];
        fin(v(.28,-.065,.32), [v(.285,.04,.39),v(.39,-.035,.21),v(.56,-.23,-.12),v(.60,-.31,-.34),v(.43,-.28,-.26),v(.25,-.17,.05)],
            ["#416f81","#79a7b2","#a5c9c4","#568797","#3e667e"]);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3));
    geo.computeVertexNormals();
    return geo;
}

function enamel(map, time) {
    const material = new THREE.MeshStandardMaterial({map, vertexColors:true, side:THREE.DoubleSide, roughness:.68, metalness:.11});
    material.onBeforeCompile = (shader) => {
        shader.uniforms.uSwim = time;
        shader.vertexShader = "attribute float aPhase;\nuniform float uSwim;\nvarying float vTrail;\n" +
            shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
                float rear = 1.0 - smoothstep(-1.8, 0.72, position.z);
                float wave = uSwim * 5.3 + aPhase + position.z * 1.55;
                transformed.x += sin(wave) * rear * rear * 0.42;
                transformed.x += sin(wave - 0.85) * 0.12 * smoothstep(0.69,1.4,position.y);
                transformed.y += cos(wave - 0.75) * (position.x * position.x) * 0.13;
                vTrail = position.z - (-1.55 + fract(uSwim * 0.18 + aPhase * 0.16) * 4.3);`);
        shader.fragmentShader = "varying float vTrail;\n" + shader.fragmentShader.replace("#include <opaque_fragment>", `
            // 側線の白青い接点は淡く光る。明滅させず、背から腹に移る明暗は保つ。
            float trace = smoothstep(0.23,0.62,diffuseColor.g-diffuseColor.r) * smoothstep(0.38,0.71,diffuseColor.g);
            float readout = 1.0 - smoothstep(0.0,0.22,abs(vTrail));
            outgoingLight += diffuseColor.rgb * 0.21 + vec3(0.22,0.67,0.58) * trace * (0.75+0.25*readout);
            #include <opaque_fragment>`);
    };
    material.customProgramCacheKey = () => "archive-fish-enamel-v1";
    return material;
}

// angle=0 は背面ガラスの手前、正の速度が画面を右へ横切る。各群に前後の間隔とずれた泳層を持たせる。
const ROUTES = [
    {kind:0, n:9,  rx:5.15, rz:5.12, cz:.52, y:1.25, a:-.44, speed:.065, size:.106},
    {kind:0, n:14, rx:6.60, rz:6.15, y:1.51, a:1.40, speed:-.052, size:.086},
    {kind:0, n:8,  rx:5.70, rz:5.16, y:.90, a:2.96, speed:.061, size:.103},
    {kind:0, n:10, rx:6.25, rz:5.76, y:1.84, a:-1.88, speed:-.049, size:.083},
    // 近い標本はガラス沿いの小さな楕円で向きを変える。カメラの周囲を一周させると、
    // 引いた縦画面では手前を横切る瞬間に一尾だけが画面いっぱいに膨らんでしまう。
    {kind:1, n:3, rx:1.41, rz:.70, cx:-1.5, cz:-3.44, y:.98, a:-.55, speed:-.118, size:.153, spacing:1.74},
    {kind:1, n:3, rx:6.26, rz:6.06, y:1.45, a:-2.16, speed:.052, size:.144}
];
const TINTS = [0xebf3fa,0xf7faf1,0xe1eff4,0xe7f9ef,0xffffff];

export function createArchiveFish(scene, density) {
    const time = { value:0 }, material = enamel(makeAtlas(), time);
    const types = [[],[]];
    ROUTES.forEach(({kind, n, rx, rz, cx = 0, cz = 0, y, a, speed, size, spacing}, route) => {
        // 間引き時も最初の群れの位置や色を変えない。余った枠を片側へ寄せず、隊列全体から採る。
        const {rr} = seeded(11287 + route * 137);
        const shown = Math.max(2, Math.round(n * density));
        for (let i=0; i<n; i++) {
            const f = { cx, cz, rx: rx+rr(-.27,.27), rz: rz+rr(-.37,.37)*(spacing ? .36 : 1), speed,
                bob: spacing ? .60 : 1,
                a: a + (i - (n-1)*.5) * (spacing ?? (kind ? .23 : .105)) + rr(-.028,.028),
                y: y + (i % 3 - 1)*(kind ? .14 : .155) + rr(-.065,.065),
                scale: size * rr(.87,1.16), ph: rr(0,TAU), tint: TINTS[Math.floor(rr(0,TINTS.length))] };
            if (Math.floor((i+1)*shown/n) !== Math.floor(i*shown/n)) types[kind].push(f);
        }
    });
    const batches = types.map((data, kind) => {
        const geometry = specimenGeometry(kind);
        geometry.setAttribute("aPhase", new THREE.InstancedBufferAttribute(Float32Array.from(data, f => f.ph), 1));
        const mesh = new THREE.InstancedMesh(geometry, material, data.length);
        mesh.name = kind ? "Archive fish / sail" : "Archive fish / school";
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.frustumCulled = false;
        data.forEach((f,i) => mesh.setColorAt(i, INK.set(f.tint)));
        scene.add(mesh);
        return {mesh,data};
    });
    const dummy = new THREE.Object3D();
    dummy.rotation.order = "YXZ";
    return (t) => {
        time.value = t;
        for (const {mesh,data} of batches) {
            for (let i=0; i<data.length; i++) {
                const f = data[i];
                const a = f.a + t*f.speed, s = Math.sin(a), c = Math.cos(a);
                const lift = t*.54 + f.ph, drift = t*.19 + f.ph*.63;
                const dx = f.rx*c*f.speed, dz = f.rz*s*f.speed + .0209*Math.cos(drift);
                const dy = f.bob * (.0378*Math.cos(lift) + .019*Math.cos(drift));
                dummy.position.set(f.cx + f.rx*s, f.y + f.bob*(.07*Math.sin(lift) + .10*Math.sin(drift)), f.cz - f.rz*c + .11*Math.sin(drift));
                dummy.rotation.set(-Math.atan2(dy,Math.hypot(dx,dz)), Math.atan2(dx,dz), .055*Math.sin(lift-.7) - .34*f.speed);
                dummy.scale.setScalar(f.scale);
                dummy.updateMatrix();
                mesh.setMatrixAt(i,dummy.matrix);
            }
            mesh.instanceMatrix.needsUpdate = true;
        }
    };
}

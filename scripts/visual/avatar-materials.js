// デバッグ用の独立ページ。固定形状で本番のシェーダーだけを比較する。モデル素材は不要。
import * as T from "three";
import { applyShading, updateShading } from "../../js/avatar/shading.js";
import { createPost } from "../../js/post.js";

const frame = document.querySelector("main"), canvas = frame.querySelector("canvas");
const gl = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
gl.outputColorSpace = T.SRGBColorSpace;
gl.setPixelRatio(1);
const scene = new T.Scene(), camera = new T.PerspectiveCamera(31, 1, 0.05, 20);
scene.background = new T.Color(0x78949e);
scene.add(new T.HemisphereLight(0xffffff, 0x8393ac, 1.5));
const stage = new T.Group(), bust = new T.Group(), head = new T.Group();
scene.add(stage); stage.add(bust); bust.add(head);
bust.position.x = -1.12; head.position.y = 0.35;

function surface(color, kind, face = false, extra = {}) {
    const m = new T.MeshToonMaterial({ color, ...extra });
    m.onBeforeCompile = (shader) => applyShading(shader, kind, face);
    // 同じ材質プログラムを共有する点も本番と合わせる。
    m.customProgramCacheKey = () => "avatar-fixture";
    return m;
}
function part(parent, geo, mat, x, y, z, sx = 1, sy = 1, sz = 1) {
    const mesh = new T.Mesh(geo, mat);
    mesh.position.set(x, y, z); mesh.scale.set(sx, sy, sz); parent.add(mesh);
    return mesh;
}
const sphere = () => new T.SphereGeometry(1, 48, 36);
const ivory = surface(0xf8f8fb, 0), navy = surface(0x283343, 0), hair = surface(0xf4f4fa, 1);
const skin = surface(0xf4d3c6, 2), face = surface(0xf4d3c6, 2, true);
const buckle = surface(0x758998, 3), ink = surface(0x514455, 4), plume = surface(0xe4e0ee, 5);

function line(parent, points, radius, mat) {
    const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
    return part(parent, new T.TubeGeometry(curve, 16, radius, 8, false), mat, 0, 0, 0);
}

// ベジェに沿った厚みのある小さな房。法線が動く髪、縁、房の重なりを確認する。
function lock(points, width, thick, mat = hair) {
    const curve = new T.CubicBezierCurve3(...points.map((p) => new T.Vector3(...p)));
    const xyz = [], indices = [], slices = 24, sides = 12;
    for (let i = 0; i <= slices; i++) {
        const t = i / slices, c = curve.getPoint(t), dir = curve.getTangent(t);
        const side = new T.Vector3().crossVectors(dir, new T.Vector3(0, 0, 1)).normalize();
        const front = new T.Vector3().crossVectors(side, dir).normalize();
        const taper = (0.50 + 0.50 * Math.sin(Math.PI * t)) * (1 - T.MathUtils.smoothstep(t, 0.62, 1)) + 0.004;
        for (let j = 0; j < sides; j++) {
            const a = j * Math.PI * 2 / sides, p = c.clone();
            p.addScaledVector(side, Math.cos(a) * width * taper).addScaledVector(front, Math.sin(a) * thick * taper);
            xyz.push(p.x, p.y, p.z);
            if (i < slices) {
                const k = i * sides + j, l = i * sides + (j + 1) % sides;
                indices.push(k, k + sides, l + sides, k, l + sides, l);
            }
        }
    }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
    g.setIndex(indices); g.computeVertexNormals();
    return part(head, g, mat, 0, 0, 0);
}

// 既に描かれた瞳の白点・まつげをテクスチャに含める。矩形の外側は透明。
function paintedEye() {
    const c = document.createElement("canvas"); c.width = 192; c.height = 112;
    const p = c.getContext("2d");
    p.beginPath(); p.moveTo(12,66); p.bezierCurveTo(39,10,127,9,174,53); p.bezierCurveTo(129,102,51,104,12,66);
    p.closePath(); p.fillStyle = "#fbf6f4"; p.fill(); p.save(); p.clip();
    function dot(x, y, r, color) { p.fillStyle = color; p.beginPath(); p.arc(x,y,r,0,Math.PI*2); p.fill(); }
    dot(92,50,41,"#28384a"); dot(92,54,35,"#4b9caa"); dot(92,43,21,"#19354b");
    dot(77,38,10,"#f9fbff"); dot(105,68,4,"#bce7e8"); p.restore();
    p.beginPath(); p.moveTo(7,69); p.bezierCurveTo(36,7,126,0,176,49); p.lineTo(186,37);
    p.quadraticCurveTo(186,58,167,61); p.bezierCurveTo(115,16,51,27,13,70);
    p.closePath(); p.fillStyle = "#2b2230"; p.fill();
    const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace; return map;
}
const eye = surface(0xffffff, 4, false, { map: paintedEye(), transparent: true, alphaTest: 0.02, depthWrite: false });

// 前髪の根元は額の上、後頭部は耳の下まで。同じ緯度で帽子状に切れてしまわないようにする。
function crown() {
    const max = Math.PI * .64, g = new T.SphereGeometry(1,52,28,0,Math.PI*2,0,max);
    const p = g.attributes.position;
    for (let i=0; i<p.count; i++) {
        const x=p.getX(i), y=p.getY(i), z=p.getZ(i), r=Math.hypot(x,z);
        if (r < .00001) continue;
        const a=Math.acos(T.MathUtils.clamp(y,-1,1));
        const front=T.MathUtils.smoothstep(z/r,0,.90);
        const limit=T.MathUtils.lerp(max,Math.PI*(.305+.020*x/r),front), t=a*limit/max;
        p.setXYZ(i,x*Math.sin(t)/r,Math.cos(t),z*Math.sin(t)/r);
    }
    // 球面上の位置がそのまま滑らかな単位法線。
    g.setAttribute("normal", p.clone()); return g;
}

// 独立して描く小さな胸像。原画や対象サイトのアバターの形を転用しない。
part(head, sphere(), hair, 0,0.005,-0.11, .48,.52,.30);
const faceGeo=sphere(), fp=faceGeo.attributes.position;
for (let i=0; i<fp.count; i++) {
    fp.setX(i,fp.getX(i)*(1-.20*T.MathUtils.smoothstep(-fp.getY(i),.08,.98)));
}
faceGeo.computeVertexNormals();
part(head, faceGeo, face, 0,0,0, .405,.49,.335);
part(head, crown(), hair, 0,.015,0, .455,.535,.35);
for (const s of [-1,1]) {
    const e = part(head, new T.PlaneGeometry(.227,.142), eye, s*.157, .015, .314);
    e.rotation.y = s*.35;
    line(head, [[s*.062,.128,.323],[s*.142,.150,.307],[s*.235,.127,.267]], .009, ink);
    lock([[s*.12,.47,.05],[s*.47,.31,.15],[s*.48,-.19,.19],[s*.41,-.40,.27]], .11, .062);
    lock([[s*.34,.29,.13],[s*.48,.05,.14],[s*.43,-.16,.28],[s*.38,-.30,.20]], .072, .045);
}
lock([[-.02,.50,.06],[-.19,.43,.27],[-.27,.22,.30],[-.31,.015,.23]],.138,.075);
lock([[.02,.51,.05],[.16,.48,.23],[.17,.28,.30],[.29,.10,.255]],.155,.078);
lock([[.012,.49,.12],[-.15,.39,.27],[-.08,.24,.35],[.045,.128,.329]],.115,.058);
part(head, sphere(), face, 0,-.067,.322, .037,.047,.038);
line(head, [[-.012,-.088,.349],[.005,-.094,.353],[.018,-.089,.347]],.0035,surface(0xce9f98,4));
line(head, [[-.053,-.196,.300],[.004,-.207,.306],[.052,-.191,.301]],.005, ink);
part(bust, sphere(), skin, 0,-.19,0, .128,.225,.13);
part(bust, sphere(), navy, 0,-.72,-.018, .53,.52,.29);
for (const s of [-1,1]) {
    const sl = part(bust, sphere(), ivory, s*.421,-.63,-.018, .222,.425,.241);
    sl.rotation.z = s*.29;
    const la = part(bust, new T.BoxGeometry(1,1,1), ivory, s*.205,-.497,.213,.109,.414,.072);
    la.rotation.z = -s*.50; la.rotation.y=s*.30; la.rotation.x=-.22;
}
part(bust, new T.CylinderGeometry(.15,.17,.11,40), navy,0,-.246,0);
part(bust, new T.TorusGeometry(.069,.018,10,30), buckle, .20,-.65,.267);
part(bust, new T.BoxGeometry(.016,.18,.022), buckle,.20,-.65,.279);

// ひとつの布見本で、同じ材質を通したスキンとモーフを個別に動かせる。
const geo = new T.SphereGeometry(.295,48,36), pos = geo.attributes.position, idx = [], weight = [];
const target = pos.clone();
for (let i=0; i<pos.count; i++) {
    const f = T.MathUtils.smoothstep(pos.getY(i), -.21, .21);
    idx.push(0,1,0,0); weight.push(1-f,f,0,0);
    target.setX(i, pos.getX(i) + .12*f*f);
    target.setY(i, pos.getY(i) + .10*f*f);
}
geo.setAttribute("skinIndex", new T.Uint16BufferAttribute(idx,4));
geo.setAttribute("skinWeight", new T.Float32BufferAttribute(weight,4)); geo.morphAttributes.position = [target];
const cloth = new T.SkinnedMesh(geo, ivory), root = new T.Bone(), bend = new T.Bone();
root.add(bend); cloth.add(root); cloth.bind(new T.Skeleton([root,bend]));
const cells = [[.10,.51],[.83,.51],[1.56,.51],[.10,-.45],[.83,-.45],[1.56,-.45]];
const mats = [ivory,hair,skin,buckle,eye,plume], labels = ["布（変形可）","髪","肌","金具","瞳 / 透過","毛皮"];
cells.forEach(([x,y], i) => {
    if (i===0) { cloth.position.set(x,y,0); stage.add(cloth); }
    else if (i===4) part(stage,new T.PlaneGeometry(.64,.39),eye,x,y,0);
    else part(stage,sphere(),mats[i],x,y,0,.295,.295,.295);
});
const tags = labels.map((s) => { const l=document.createElement("label"); l.textContent=s; frame.append(l); return l; });
const qs = new URLSearchParams(location.search), num = (k) => Number(qs.get(k) || 0);
const state = { deep: num("deep"), yaw: num("yaw"), bend: num("bend"), morph: num("morph"), high: num("high") };
let post;
// 本番と同じく、見本を別の層に描いて線とアンチエイリアスを付ける
const background = scene.background;
const subject = {
    backdrop(draw) { stage.visible = false; draw(); stage.visible = true; },
    isolate(draw) { scene.background = null; draw(); scene.background = background; }
};
function render(overrides = {}) {
    Object.assign(state,overrides);
    const w=frame.clientWidth,h=frame.clientHeight; gl.setSize(w,h,false);
    camera.aspect=w/h; camera.position.set(0,0,4.35); camera.lookAt(0,0,0); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    bust.rotation.y=state.yaw; bend.rotation.z=state.bend; cloth.morphTargetInfluences[0]=state.morph;
    updateShading(0,camera,{caustic:state.deep ? 0.1 : 1});
    if (state.high) {
        post ||= createPost(gl);
        post.render(scene, camera, subject);
    } else {
        gl.render(scene,camera);
    }
    document.getElementById("grade").textContent = state.high ? " 本番 High のポスト処理あり。" : " ポスト処理なし。";
    cells.forEach(([x,y],i) => {
        const p=new T.Vector3(x,y-.355,0).project(camera);
        tags[i].style.left=((p.x+1)*50)+"%"; tags[i].style.top=((1-p.y)*50)+"%";
    });
}
// 2種類の透過（alphaTest と半透明）と発光を、目と同じ描画経路で数値チェック。
function verifyAlphaAndEmission() {
    const strip = new T.DataTexture(new Uint8Array([0,24,182,0, 0,24,182,31, 0,24,182,128, 0,24,182,255]),4,1);
    strip.colorSpace = T.SRGBColorSpace; strip.needsUpdate = true;
    const check = new T.Scene(), cam = new T.OrthographicCamera(-1,1,1,-1,.01,10);
    cam.position.z = 1; check.background = new T.Color(0x906a38);
    const mat = surface(0xffffff,4,false,{map:strip,transparent:true,depthWrite:false,alphaTest:0.25});
    const quad = part(check,new T.PlaneGeometry(2,2),mat,0,0,0);
    const ctx = gl.getContext();
    function row() {
        gl.render(check,cam);
        return Array.from({length:4},(_,i) => {
            const pixel = new Uint8Array(4);
            ctx.readPixels(Math.floor(canvas.width*(i + .5)/4), Math.floor(canvas.height/2), 1,1,ctx.RGBA,ctx.UNSIGNED_BYTE,pixel);
            return [...pixel.subarray(0,3)];
        });
    }
    const alpha = row(); mat.emissive.setRGB(0.08,0,0);
    const emission = row()[3]; strip.dispose(); mat.dispose(); quad.geometry.dispose(); render();
    return { alpha, emission, passed: alpha[0].every((v,i) => v === alpha[1][i])
        && alpha[0][0] > alpha[2][0] && alpha[2][0] > alpha[3][0]
        && alpha[0][2] < alpha[2][2] && alpha[2][2] < alpha[3][2]
        && emission[0] > alpha[3][0] + 30 && emission[1] === alpha[3][1] && emission[2] === alpha[3][2] };
}
window.avatarMaterials = { render, verifyAlphaAndEmission };
window.addEventListener("resize", () => render()); render();

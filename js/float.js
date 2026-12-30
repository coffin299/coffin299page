// Hero 以外のカードをアバターの左右と背面に浮かせ、スクロールなしで1画面に収める。

import { sectionFor } from "./avatar/sections.js";

const root = document.documentElement;
const wide = window.matchMedia("(min-width: 801px)");
// 縮小の下限。これ以上は読めなくなるので縮めない
const MIN_SCALE = 0.6;

const stages = [];

function column(side) {
    const element = document.createElement("div");
    element.className = "float-col";
    element.dataset.col = side;
    return element;
}

// セクション内の部品を元の並び順で集める
function collect(panel) {
    return Array.from(panel.querySelectorAll(":scope > .section-heading, :scope > .profile-block, :scope > .intro-text, article, :scope > .closing-line, :scope > .visitor-counter"));
}

function build(section) {
    const order = sectionFor(section.id).float;
    if (!order) {
        return;
    }
    const panel = section.querySelector(".stage-panel");
    const items = collect(panel);
    // 振り分けから漏れた部品は右列の末尾に足して隠さない
    const placed = new Set([...order.left, ...order.right]);
    const rest = items.map((_, i) => i).filter((i) => !placed.has(i));
    // 元の位置を覚えておき、通常表示に戻せるようにする
    const homes = items.map((item) => {
        const mark = document.createComment("");
        item.before(mark);
        return mark;
    });
    stages.push({ section, panel, items, homes, order: { left: order.left, right: [...order.right, ...rest] }, left: column("left"), right: column("right") });
}

function mount(stage) {
    for (const side of ["left", "right"]) {
        stage.order[side].forEach((index, i) => {
            const item = stage.items[index];
            if (!item) {
                return;
            }
            // カードごとに浮遊の周期と奥行きをずらす
            item.style.setProperty("--i", String(i + (side === "right" ? 0.5 : 0)));
            item.classList.add("float-item");
            stage[side].append(item);
        });
    }
    stage.panel.append(stage.left, stage.right);
    stage.section.classList.add("is-float");
}

function unmount(stage) {
    stage.items.forEach((item, i) => {
        item.classList.remove("float-item");
        item.style.removeProperty("--i");
        stage.homes[i].after(item);
    });
    stage.left.remove();
    stage.right.remove();
    stage.section.classList.remove("is-float");
}

function fit(stage) {
    const room = stage.panel.clientHeight;
    if (!room) {
        return;
    }
    // 大きな画面では少し拡大して余白を埋める
    const top = Math.round(Math.min(1.25, Math.max(1, room / 640)) * 20);
    // 折り返しで高さが不規則に変わるので、少しずつ縮めて収まる最大の倍率を探す
    for (let step = top; step >= MIN_SCALE * 20; step--) {
        const scale = step / 20;
        stage.panel.style.setProperty("--fit", String(scale));
        // offsetHeight は縮小前の高さなので倍率を掛ける
        const used = Math.max(stage.left.offsetHeight, stage.right.offsetHeight) * scale;
        if (used <= room) {
            break;
        }
    }
}

function fitAll() {
    if (root.dataset.float === "on") {
        stages.forEach(fit);
    }
}

function sync() {
    const on = root.dataset.snap === "on" && wide.matches;
    if ((root.dataset.float === "on") === on) {
        return;
    }
    root.dataset.float = on ? "on" : "off";
    stages.forEach(on ? mount : unmount);
    fitAll();
}

// ポインタに合わせてカード群をわずかに傾け、奥行きを出す
let pending = 0;
let px = 0;
let py = 0;
window.addEventListener("pointermove", (event) => {
    if (root.dataset.float !== "on") {
        return;
    }
    px = (event.clientX / window.innerWidth - 0.5) * 2;
    py = (event.clientY / window.innerHeight - 0.5) * 2;
    if (!pending) {
        pending = requestAnimationFrame(() => {
            pending = 0;
            document.body.style.setProperty("--fx", px.toFixed(3));
            document.body.style.setProperty("--fy", py.toFixed(3));
        });
    }
}, { passive: true });

document.querySelectorAll("main > .stage-section").forEach(build);
// snap.js の切り替えに追従する
new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ["data-snap"] });
wide.addEventListener("change", sync);
window.addEventListener("resize", fitAll);
// フォントや画像の読み込みで高さが変わったら合わせ直す
document.fonts.ready.then(fitAll);
document.querySelectorAll("main img").forEach((img) => img.addEventListener("load", fitAll));
sync();

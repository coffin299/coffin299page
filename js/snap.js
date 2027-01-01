// 全画面スナップ式のセクション移動。動きを止めたときは通常スクロールに戻す。

import { ALIASES, PROFILE, sectionFor } from "./avatar/sections.js";

const sections = Array.from(document.querySelectorAll("main > .stage-section"));
const ids = sections.map((section) => section.id);
const root = document.documentElement;
let index = 0;
let enabled = false;
let wheelLock = 0;
let lastWheel = 0;
let wheelSum = 0;

function resolveId(hash) {
    const raw = decodeURIComponent((hash || "").replace(/^#/, ""));
    return ALIASES[raw] || raw;
}

function motionOn() {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    return !reduced && root.dataset.quality !== "still";
}

function panelOf(section) {
    return section.querySelector(".stage-panel");
}

function renderProfile() {
    const plate = document.getElementById("nameplate");
    if (!plate) {
        return;
    }
    plate.innerHTML = "";
    const head = document.createElement("div");
    head.className = "nameplate-head";
    // About 内のプロフィール名をカードの見出しとして残す
    const name = document.createElement("h3");
    // 静的な見出しと同じ書体を適用する
    name.className = "profile-name";
    name.textContent = PROFILE.name;
    const level = document.createElement("span");
    level.className = "nameplate-level";
    level.textContent = PROFILE.level;
    head.append(name, level);
    const meta = document.createElement("p");
    meta.className = "nameplate-meta";
    meta.textContent = "★".repeat(PROFILE.stars) + "  " + PROFILE.title;
    const stats = document.createElement("div");
    stats.className = "nameplate-stats";
    for (const stat of PROFILE.stats) {
        const row = document.createElement("div");
        const label = document.createElement("span");
        label.textContent = stat.label;
        const bar = document.createElement("i");
        bar.style.setProperty("--value", String(stat.value));
        row.append(label, bar);
        stats.append(row);
    }
    plate.append(head, meta, stats);
}

function layoutSides() {
    sections.forEach((section) => {
        const x = sectionFor(section.id).camera.x;
        // キャラと反対側に本文を置く
        section.dataset.side = x > 0.1 ? "left" : x < -0.1 ? "right" : "split";
    });
}

function buildDots() {
    const dots = document.getElementById("stage-dots");
    if (!dots) {
        return;
    }
    ids.forEach((id, i) => {
        const button = document.createElement("button");
        button.type = "button";
        button.setAttribute("aria-label", sectionFor(id).label);
        button.addEventListener("click", () => go(i));
        dots.append(button);
    });
}

function announce(immediate) {
    const id = ids[index];
    document.querySelectorAll(".nav-link").forEach((link) => {
        link.classList.toggle("active", link.getAttribute("href") === "#" + id);
    });
    document.querySelectorAll("#stage-dots button").forEach((dot, i) => {
        if (i === index) {
            dot.setAttribute("aria-current", "true");
        } else {
            dot.removeAttribute("aria-current");
        }
    });
    document.body.dataset.section = id;
    document.body.dataset.side = sections[index].dataset.side;
    window.stageSection = id;
    window.dispatchEvent(new CustomEvent("stage-section", { detail: { id, immediate } }));
}

function go(next, options = {}) {
    // 先頭と末尾で止める
    const target = Math.max(0, Math.min(sections.length - 1, next));
    if (!enabled) {
        sections[target].scrollIntoView();
        return;
    }
    if (target === index && !options.force) {
        return;
    }
    const direction = target >= index ? 1 : -1;
    index = target;
    sections.forEach((section, i) => {
        const active = i === index;
        section.classList.toggle("is-active", active);
        section.style.setProperty("--enter", direction);
        section.inert = !active;
        section.setAttribute("aria-hidden", active ? "false" : "true");
        if (active) {
            const panel = panelOf(section);
            // 下から戻ったときはパネルの末尾を見せる
            panel.scrollTop = options.fromBelow ? panel.scrollHeight : 0;
        }
    });
    const hash = "#" + ids[index];
    if (location.hash !== hash) {
        history.replaceState(null, "", hash);
    }
    announce(Boolean(options.immediate));
}

function step(direction) {
    go(index + direction, { fromBelow: direction < 0 });
}

function canScroll(panel, direction) {
    // カードを浮かせている間はパネル内をスクロールしない
    if (panel && panel.closest(".is-float")) {
        return false;
    }
    if (!panel || panel.scrollHeight <= panel.clientHeight + 2) {
        return false;
    }
    return direction > 0 ? panel.scrollTop + panel.clientHeight < panel.scrollHeight - 2 : panel.scrollTop > 1;
}

function scrollableAt(target) {
    return target instanceof Element ? target.closest(".stage-panel, .dock-panel") : null;
}

function onWheel(event) {
    if (!enabled) {
        return;
    }
    // Ctrl+ホイールはズームに使う
    if (event.ctrlKey) {
        event.preventDefault();
        window.dispatchEvent(new CustomEvent("stage-zoom", { detail: event.deltaY > 0 ? 1.1 : 0.9 }));
        return;
    }
    const direction = Math.sign(event.deltaY);
    if (!direction) {
        return;
    }
    const now = performance.now();
    const gap = now - lastWheel;
    lastWheel = now;
    const panel = scrollableAt(event.target);
    if (canScroll(panel, direction)) {
        // パネル内スクロールの勢いでそのまま次へ飛ばない
        wheelLock = now + 350;
        return;
    }
    event.preventDefault();
    if (now < wheelLock) {
        // 慣性スクロールが続いている間はロックを延ばす
        if (gap < 120) {
            wheelLock = Math.max(wheelLock, now + 150);
        }
        return;
    }
    if (gap > 200) {
        wheelSum = 0;
    }
    wheelSum += Math.abs(event.deltaY);
    if (wheelSum < 30) {
        return;
    }
    wheelSum = 0;
    wheelLock = now + 900;
    step(direction);
}

function onKey(event) {
    if (!enabled || event.altKey || event.ctrlKey || event.metaKey) {
        return;
    }
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select")) {
        return;
    }
    const panel = panelOf(sections[index]);
    const moves = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 };
    if (event.key in moves) {
        const direction = moves[event.key];
        event.preventDefault();
        // パネルに続きがあれば先にパネルを動かす
        if (canScroll(panel, direction)) {
            panel.scrollBy({ top: direction * panel.clientHeight * (event.key.startsWith("Page") ? 0.85 : 0.25), behavior: "smooth" });
            return;
        }
        step(direction);
    } else if (event.key === "Home" || event.key === "End") {
        event.preventDefault();
        go(event.key === "Home" ? 0 : sections.length - 1);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        window.dispatchEvent(new CustomEvent("stage-spin", { detail: event.key === "ArrowLeft" ? -1 : 1 }));
    }
}

// タッチ操作。縦はセクション移動、横はカメラ回転
let touch = null;
function onTouchStart(event) {
    if (!enabled || event.touches.length !== 1) {
        touch = null;
        return;
    }
    const t = event.touches[0];
    const panel = scrollableAt(event.target);
    touch = { x: t.clientX, y: t.clientY, panel, top: canScroll(panel, -1), bottom: canScroll(panel, 1) };
}

function onTouchEnd(event) {
    if (!touch || !enabled) {
        return;
    }
    const t = event.changedTouches[0];
    const dx = t.clientX - touch.x;
    const dy = t.clientY - touch.y;
    const start = touch;
    touch = null;
    if (Math.abs(dy) < 50 || Math.abs(dy) < Math.abs(dx) * 1.3) {
        return;
    }
    const direction = dy < 0 ? 1 : -1;
    // 開始時にパネルがまだスクロールできたなら遷移しない
    if ((direction > 0 && start.bottom) || (direction < 0 && start.top)) {
        return;
    }
    step(direction);
}

function onClick(event) {
    const link = event.target instanceof Element ? event.target.closest('a[href^="#"]') : null;
    if (!link) {
        return;
    }
    const next = ids.indexOf(resolveId(link.getAttribute("href")));
    if (next < 0) {
        return;
    }
    event.preventDefault();
    go(next);
    if (!enabled) {
        history.replaceState(null, "", "#" + ids[next]);
    }
}

function sync() {
    const next = motionOn();
    if (next === enabled && root.dataset.snap) {
        return;
    }
    enabled = next;
    root.dataset.snap = enabled ? "on" : "off";
    if (enabled) {
        window.scrollTo(0, 0);
        go(index, { force: true, immediate: true });
    } else {
        sections.forEach((section) => {
            section.classList.remove("is-active");
            section.inert = false;
            section.removeAttribute("aria-hidden");
        });
        sections[index].scrollIntoView({ behavior: "instant" });
    }
}

function init() {
    if (!sections.length) {
        return;
    }
    renderProfile();
    layoutSides();
    buildDots();
    const start = ids.indexOf(resolveId(location.hash));
    index = start >= 0 ? start : 0;
    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("keydown", onKey);
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    document.addEventListener("click", onClick);
    window.addEventListener("hashchange", () => {
        const next = ids.indexOf(resolveId(location.hash));
        if (next >= 0) {
            go(next);
        }
    });
    window.addEventListener("archive-quality", sync);
    window.matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", sync);
    // 通常スクロール中も現在位置を覚えておく
    const observer = new IntersectionObserver((entries) => {
        if (enabled) {
            return;
        }
        for (const entry of entries) {
            if (entry.isIntersecting) {
                index = sections.indexOf(entry.target);
            }
        }
    }, { rootMargin: "-45% 0px -45% 0px" });
    sections.forEach((section) => observer.observe(section));
    sync();
}

init();

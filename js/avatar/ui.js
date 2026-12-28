// HUD、操作パネル、吹き出し、会話ウィンドウ。

import { EXPRESSIONS, MOTIONS } from "./sections.js";

const $ = (id) => document.getElementById(id);

export function createUI(actions) {
    const loading = $("stage-loading");
    const fill = $("stage-loading-fill");
    const loadingText = $("stage-loading-text");
    const panel = $("dock-panel");
    const dockButtons = Array.from(document.querySelectorAll("[data-dock]"));
    const bubble = $("stage-bubble");
    const dialog = $("stage-dialog");
    const dialogText = $("stage-dialog-text");
    let open = null;
    let bubbleTimer = 0;
    let typeTimer = 0;
    let dialogTimer = 0;

    $("hud-spin").addEventListener("click", () => actions.spin(1));
    $("hud-zoom-in").addEventListener("click", () => actions.zoom(0.85));
    $("hud-zoom-out").addEventListener("click", () => actions.zoom(1.18));
    $("hud-motion").addEventListener("click", () => actions.toggleMotion());

    function button(label, onClick) {
        const element = document.createElement("button");
        element.type = "button";
        element.textContent = label;
        element.addEventListener("click", onClick);
        return element;
    }

    function render() {
        panel.innerHTML = "";
        const avatar = actions.avatar();
        if (!open || !avatar) {
            panel.hidden = true;
            dockButtons.forEach((b) => b.setAttribute("aria-expanded", "false"));
            return;
        }
        panel.hidden = false;
        dockButtons.forEach((b) => b.setAttribute("aria-expanded", b.dataset.dock === open ? "true" : "false"));
        if (open === "face") {
            EXPRESSIONS.forEach(([id, label]) => panel.append(button(label, () => avatar.flashFace(id))));
        } else {
            MOTIONS.forEach(([id, label]) => panel.append(button(label, () => avatar.play(id))));
        }
    }

    dockButtons.forEach((b) => b.addEventListener("click", () => {
        open = open === b.dataset.dock ? null : b.dataset.dock;
        render();
    }));

    return {
        progress(value) {
            const percent = Math.round(value * 100);
            fill.style.width = percent + "%";
            loadingText.textContent = percent + "%";
        },
        loaded() {
            loading.hidden = true;
            document.body.classList.add("has-avatar");
        },
        failed() {
            loading.hidden = true;
            document.body.classList.add("avatar-failed");
        },
        section(section) {
            $("hud-section").textContent = section.label;
            open = null;
            render();
            this.say(section.line);
        },
        camera(yaw, pitch, meters) {
            $("hud-camera").textContent = `YAW ${Math.round(yaw)}° / PITCH ${Math.round(pitch)}°`;
            $("hud-depth").textContent = `-${meters}m`;
        },
        motion(on) {
            $("hud-motion").textContent = on ? "動きを止める" : "再開する";
        },
        say(line) {
            clearInterval(typeTimer);
            clearTimeout(dialogTimer);
            if (!line) {
                dialog.hidden = true;
                return;
            }
            dialog.hidden = false;
            dialogText.textContent = "";
            let count = 0;
            // 遷移が落ち着いてから1文字ずつ出す
            dialogTimer = setTimeout(() => {
                typeTimer = setInterval(() => {
                    count += 1;
                    dialogText.textContent = line.slice(0, count);
                    if (count >= line.length) {
                        clearInterval(typeTimer);
                        dialogTimer = setTimeout(() => { dialog.hidden = true; }, 3500);
                    }
                }, 45);
            }, 600);
        },
        bubble(line) {
            clearTimeout(bubbleTimer);
            bubble.textContent = line;
            bubble.hidden = false;
            bubbleTimer = setTimeout(() => { bubble.hidden = true; }, 2400);
        },
        placeBubble(x, y) {
            if (bubble.hidden) {
                return;
            }
            const half = bubble.offsetWidth / 2 + 8;
            bubble.style.left = Math.max(half, Math.min(window.innerWidth - half, x)) + "px";
            bubble.style.top = Math.max(140, y) + "px";
        },
        hideSpeech() {
            clearInterval(typeTimer);
            clearTimeout(dialogTimer);
            dialog.hidden = true;
            bubble.hidden = true;
        }
    };
}

// URLハッシュごとの演出設定。セクションを増やすときは同じキーを足す。
// camera: yaw/pitch は度数、distance はメートル、target は注視点、x は画面上の横位置(-1〜1)
// cameraWork: duration は遷移秒数、idle は滞在中の動き
// motion: enter は入場時に1回、loop は滞在中の繰り返し
// depth: 0 が浅瀬、1 が深海

export const DEFAULT_SECTION = {
    label: "SECTION",
    camera: { yaw: 0, pitch: 5, distance: 3.4, target: "body", x: 0.42 },
    cameraWork: { duration: 1.2, idle: "drift" },
    motion: { enter: null, loop: "idle" },
    expression: "neutral",
    depth: 0.4,
    line: ""
};

// 注視点の高さ
export const TARGETS = { body: 0.66, upper: 0.95, face: 1.1 };

export const SECTIONS = {
    hero: {
        label: "HERO",
        camera: { yaw: 20, pitch: 6, distance: 2.9, target: "body", x: 0.45 },
        cameraWork: { duration: 1.3, idle: "drift" },
        motion: { enter: null, loop: "idle" },
        expression: "neutral",
        depth: 0.08,
        line: "ようこそ、水の底のアーカイブへ。"
    },
    about: {
        label: "ABOUT",
        camera: { yaw: 0, pitch: 34, distance: 2.9, target: "body", x: -0.5 },
        cameraWork: { duration: 1.2, idle: "drift" },
        motion: { enter: null, loop: "peace" },
        expression: "wink",
        depth: 0.25,
        line: "ここでは、わたしのことを少しだけ。"
    },
    skills: {
        label: "SKILLS",
        camera: { yaw: 0, pitch: 6, distance: 3.3, target: "body", x: 0.5 },
        cameraWork: { duration: 1.1, idle: "push" },
        motion: { enter: null, loop: "present" },
        expression: "cool",
        depth: 0.4,
        line: "次はどんな仕組みを作ろうかな。"
    },
    works: {
        label: "WORKS",
        camera: { yaw: 0, pitch: 5, distance: 3.4, target: "body", x: -0.55 },
        cameraWork: { duration: 1.3, idle: "drift" },
        motion: { enter: null, loop: "showcase" },
        expression: "neutral",
        depth: 0.58,
        line: "最近つくっているものを見ていってね。"
    },
    archive: {
        label: "ARCHIVE",
        camera: { yaw: -15, pitch: 8, distance: 3.3, target: "body", x: 0.5 },
        cameraWork: { duration: 1.5, idle: "drift" },
        motion: { enter: null, loop: "think" },
        expression: "cool",
        depth: 0.95,
        line: "深いところには、昔の記録が眠っています。"
    },
    contact: {
        label: "CONTACT",
        camera: { yaw: 0, pitch: 10, distance: 3.3, target: "body", x: 0 },
        cameraWork: { duration: 1.4, idle: "drift" },
        motion: { enter: null, loop: "welcome" },
        expression: "gentle",
        depth: 0.45,
        line: "またいつでも遊びに来てね。"
    }
};

// 旧URLのハッシュ
export const ALIASES = { home: "hero", portfolios: "works" };

export function sectionFor(id) {
    const custom = SECTIONS[id] || { label: id.toUpperCase() };
    return {
        ...DEFAULT_SECTION,
        ...custom,
        camera: { ...DEFAULT_SECTION.camera, ...(custom.camera || {}) },
        cameraWork: { ...DEFAULT_SECTION.cameraWork, ...(custom.cameraWork || {}) },
        motion: { ...DEFAULT_SECTION.motion, ...(custom.motion || {}) }
    };
}

// 仮置きの表示内容。確認後に差し替える
export const PROFILE = {
    name: "coffin299（ごみぃ）",
    stars: 5,
    level: "Lv.299",
    title: "AIプログラマー & 3DCGアーティスト",
    stats: [
        { label: "AI", value: 0.8 },
        { label: "3DCG", value: 0.7 },
        { label: "CODE", value: 0.75 }
    ]
};

export const REACTIONS = [
    { line: "わっ、びっくりした。", motion: "flinch", face: "puzzled" },
    { line: "呼んだ？", motion: "interact", face: "smile" },
    { line: "ふふ、どうしたの？", motion: "startle", face: "huhun" },
    { line: "ちょっと踊ってみよう。", motion: "dance", face: "wink" }
];

export const EXPRESSIONS = [
    ["smile", "笑顔"], ["gentle", "ほほえみ"], ["wink", "ウインク"], ["puzzled", "困る"], ["zitome", "ジト目"],
    ["cool", "クール"], ["huhun", "ふふん"], ["siitake", "しいたけ目"]
];

export const MOTIONS = [
    ["dance", "ダンス"], ["jump", "ジャンプ"], ["interact", "手を伸ばす"], ["pick", "拾う"], ["walk", "歩く"]
];

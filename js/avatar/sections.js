// URLハッシュごとの演出設定。セクションを増やすときは同じキーを足す。
// camera: yaw/pitch は度数、distance はメートル、target は注視点（名前か高さのメートル値）、x は画面上の横位置(-1〜1)
// About だけ全身を映し、ほかは脚が見切れるくらいまで寄る
// float: アバターの左右に浮かせる部品。数字はセクション内での並び順（0始まり）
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
        camera: { yaw: 14, pitch: 4, distance: 1.75, target: 0.93, x: 0.5 },
        cameraWork: { duration: 1.3, idle: "drift" },
        motion: { enter: null, loop: "idle" },
        expression: "neutral",
        depth: 0.08,
        line: "ようこそ海底へ。足元のバグに気をつけてね。"
    },
    about: {
        label: "ABOUT",
        camera: { yaw: 0, pitch: 34, distance: 2.9, target: "body", x: 0 },
        float: { left: [0, 1, 2, 3], right: [4, 5, 6, 7] },
        cameraWork: { duration: 1.2, idle: "drift" },
        motion: { enter: null, loop: "peace" },
        expression: "wink",
        depth: 0.25,
        line: "上から撮るの？ 盛れる角度でお願い。"
    },
    skills: {
        label: "SKILLS",
        camera: { yaw: -8, pitch: 5, distance: 2.3, target: 0.84, x: 0 },
        float: { left: [0, 1, 2, 3], right: [4, 5, 6] },
        cameraWork: { duration: 1.1, idle: "push" },
        motion: { enter: null, loop: "present" },
        expression: "cool",
        depth: 0.4,
        line: "武器はいっぱいあるよ。使い方はAIに聞いて。"
    },
    works: {
        label: "WORKS",
        camera: { yaw: 6, pitch: 4, distance: 2.3, target: 0.83, x: 0 },
        float: { left: [0, 3, 4], right: [1, 2] },
        cameraWork: { duration: 1.3, idle: "drift" },
        motion: { enter: null, loop: "showcase" },
        expression: "neutral",
        depth: 0.58,
        line: "見て見て。ちゃんと動くよ。たぶん。"
    },
    archive: {
        label: "ARCHIVE",
        camera: { yaw: -14, pitch: 6, distance: 2.0, target: 0.89, x: 0 },
        float: { left: [0, 1, 2, 3], right: [4, 5, 6] },
        cameraWork: { duration: 1.5, idle: "drift" },
        motion: { enter: null, loop: "think" },
        expression: "cool",
        depth: 0.95,
        line: "このコード書いたの誰だっけ…。わたしだ。"
    },
    contact: {
        label: "CONTACT",
        camera: { yaw: 0, pitch: 6, distance: 2.3, target: 0.83, x: 0 },
        float: { left: [0, 1, 3, 5], right: [2, 4, 6] },
        cameraWork: { duration: 1.4, idle: "drift" },
        motion: { enter: null, loop: "welcome" },
        expression: "gentle",
        depth: 0.45,
        line: "連絡待ってるね。Botより人間らしく返すよ。"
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
    title: "自称AIプログラマー & 3DCGアーティスト",
    stats: [
        { label: "AI", value: 0.8 },
        { label: "3DCG", value: 0.7 },
        { label: "CODE", value: 0.75 }
    ]
};

// つついたときの反応。変化が見えるよう、セクションの既定と重ならない表情を使う
export const REACTIONS = [
    // 吹き出しは折り返さないので短く保つ
    { line: "わっ、セグフォするかと。", face: "puzzled" },
    { line: "呼んだ？ 課金の話？", face: "siitake" },
    { line: "ふふん、見とれた？", face: "huhun" },
    { line: "連打しても速くならないよ。", face: "zitome" }
];

export const EXPRESSIONS = [
    ["smile", "笑顔"], ["gentle", "ほほえみ"], ["wink", "ウインク"], ["puzzled", "困る"], ["zitome", "ジト目"],
    ["cool", "クール"], ["huhun", "ふふん"], ["siitake", "しいたけ目"]
];

export const MOTIONS = [
    ["dance", "ダンス"], ["jump", "ジャンプ"], ["interact", "手を伸ばす"], ["pick", "拾う"], ["walk", "歩く"]
];

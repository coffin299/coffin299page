# coffin299 - Underwater Archive

`coffin299(ごみぃ)` のポートフォリオです。水没した図書館に残る、個人のデジタルアーカイブとして作品とプロフィールを置いています。

**正規URL:** <https://coffin299.net/>  
**GitHub Pages:** <https://coffin299.github.io/coffin299page/>

---

## コンセプト

AIを使った開発、Discord Bot、3DCG、バーチャルワールドの記録をガラスのUIでたどります。トップページは3Dの水族館で、アバターがセクションごとに案内します。下層ページは深海の図書館を背景に、奥の図書室と階段に座る人物を別レイヤで視差させます。ナビゲーションとカードだけを半透明にしています。

---

## 特徴

*   **レスポンシブ**: PC とスマートフォン
*   **Liquid Glass**: ナビ、ボタン、カードは半透明のガラス
*   **3Dステージ（トップ）**: アバターと手続き生成の水族館を同じ WebGL シーンで描き、アバターは海底に立つ。セクションごとにモーション、表情、カメラ、水深が変わる
*   **シェーダー（トップ）**: アバターの元の色を生かし、布はマットな色面、髪は短い帯状の艶、肌は暖かい影、金具は小さな反射に分ける。瞳とまつげは元の描き込みを残す。High のブルームは白い髪や服の明部を上塗りしない
*   **水没書庫（トップ）**: 目盛りを刻んだアーチ窓の向こうに本棚と岩礁が並び、手前にはウミウチワ、海藻、泡の列が見える。海底には屈折光が揺れ、金属の目盛りが案内役の足元を囲む。群泳魚と背びれの高い魚には、装甲の継ぎ目、光る側線とセンサーの目がある
*   **スナップ移動（トップ）**: 1セクションを1画面で表示する。ホイール、上下キー、PageUp/Down、Home/End、縦スワイプで移動し、本文が長い場合はパネル内を先にスクロールする
*   **アバター操作（トップ）**: ドラッグで回転、Ctrl+ホイールかピンチでズーム、左右キーで1周回転、タップで反応。表情とモーションを切り替えられる。既存の輪郭メッシュは目を除いた顔の肌にだけ付き、服や髪の内側の縁はシェーダーで調整する
*   **静止表示（トップ）**: Still と動きを減らす設定では描画を止め、通常スクロールに戻す。公開用の生成物がない場合、動く水族館には同梱の案内役イラストを海底に立て、Still または WebGL を使えない環境には `assets/background.png` を表示する。生成済みの `assets/figure.png` がある構成では、その立ち絵を優先する
*   **水中の演出（下層）**: WebGPU のコンピュートとポストプロセス。使えない環境では WebGL。どちらも失敗した場合、または動きを減らす設定では `assets/background.png` の静止画
*   **ロード画面**: 水色の水面で `assets/loading1.png` と `loading2.png` を交互に出し、その場で歩く。描画の準備が終わるまで表示し、失敗時と Still ではすぐ閉じる
*   **二層の背景（下層）**: `background_parallax.png` が奥、`background_avator.png` が階段の上。腰は絵の段に固定する。窓を狭めると人物は段に付いたまま画面内へ縮み、スマホは大きく見切れてよい
*   **品質切替**: ナビの Auto / Low / Still。Low は粒子数、解像度、コンピュート間隔を落とす
*   **GitHub Pages**: Actions による自動デプロイ、カスタムドメイン `coffin299.net`
*   **クリーンURL**: `/` `/pages/about/` `/pages/portfolios/` `/pages/contact/`
*   **SEO / LLM向け**: `sitemap.xml`、`robots.txt`、`llms.txt`、`llms-full.txt`、構造化データ
*   **アイコンと OGP**: タブは `photos/icon.png`、プロフィールは `photos/coffin299.gif`。Discord と Twitter のカードは `photos/ogp-card.jpg`（1200×630）。元絵は `photos/OGP.png`。共有タイトルは「ごみぃ(coffin299)の肥溜め置き場」

---

## 使用技術

*   **HTML5**
*   **CSS3**（Custom Properties、Flexbox / Grid、backdrop-filter）
*   **JavaScript (ES6+)**: 品質切替、Intersection Observer、Three.js
*   **Three.js r180（トップ）**: WebGLRenderer、GLTFLoader、KTX2、meshopt、独自トゥーンシェーダー、ポストエフェクト
*   **Three.js r180（下層）**: WebGPURenderer、TSL、GPU コンピュート、描画結果のノード合成。CDN と import map から読み込む。WebGL では同じ系統のシェーダに縮退する
*   **Font Awesome**
*   **GitHub Pages**

---

## ページ

| パス | 内容 |
| --- | --- |
| `/` | Hero、About、Skills、Works、Archive、Contact をスナップでたどる |
| `/pages/about/` | プロフィールとスキル |
| `/pages/portfolios/` | 作品の全文。メインは VRCast |
| `/pages/contact/` | GitHub / X / Discord / BOOTH |

BOOTH: <https://coffin299.booth.pm/>

---

## 3Dステージ

| ファイル | 役割 |
| --- | --- |
| `js/stage.js` | レンダラー、入力、品質切替、失敗時の処理 |
| `js/snap.js` | セクション移動とURLハッシュ |
| `js/avatar/sections.js` | ハッシュごとのカメラ、モーション、表情、水深、セリフ。プロフィール表示もここ |
| `js/avatar/motions.js` / `clips.gen.js` | モーションの再生設定と変換済みデータ |
| `js/avatar/avatar.js` / `springs.js` | アバター制御と控えめな揺れもの |
| `js/avatar/camera.js` / `ui.js` | カメラとHUD |
| `js/avatar/shading.js` | アバターの質感ごとの陰影 |
| `js/aquarium/` | 水族館の背景。窓・本棚・ウミウチワは `reading-room.js`、2種の魚は `archive-fish.js` |
| `scripts/visual/avatar-materials.html` | 非公開アバターなしでも実行できる材質・透過・変形の [比較用見本](scripts/visual/avatar-materials.md) |
| `js/shaders.js` / `js/post.js` | 共有のGLSL部品とポストエフェクト |
| `styles/avatar.css` | ステージのレイアウト |

セクションを増やすときは、`index.html` に `.stage-section` を足し、`js/avatar/sections.js` の `SECTIONS` に同じIDの設定を追加します。旧ハッシュ `#home` と `#portfolios` はそれぞれ `#hero` と `#works` へ移ります。

アバターの元データと変換ツールは `private-assets/` に置き、Git の管理外にしています。`.githooks/pre-commit` と `.github/workflows/guard-assets.yml` がモデルファイルの混入を止めます。公開用の生成物（`assets/q/`、`js/avatar/rig.gen.js`、`assets/figure.png`）も公開判断まで `.gitignore` に入れています。

---

## セットアップとデプロイ

### ローカル確認

```bash
git clone https://github.com/coffin299/coffin299page.git
cd coffin299page
```

ディレクトリURLのため、静的サーバーを使います。

```bash
npx serve .
```

### GitHub Pages

1. Settings → Pages → Source を **GitHub Actions** に設定
2. `main` へプッシュすると自動デプロイ
3. 公開URL: `https://coffin299.net/`

### LLM / SEO ファイル

| ファイル | 用途 |
| --- | --- |
| `llms.txt` | LLM向けサイトマップ |
| `llms-full.txt` | サイト内容の要約テキスト |
| `sitemap.xml` | 検索エンジン向け |
| `robots.txt` | クロール方針 |

---

## ライセンス

このプロジェクトは [MIT License](LICENSE) のもとで公開されています。

待機モーションは、専用に用意したポーズを整え、呼吸と重心移動を加えたループを使用しています。About では、上から見下ろすカメラへ目線を向けたピースのポーズを表示します。Skills では、片手を前へ差し出すポーズを表示します。Works では、手のひらを上に向けて作品を紹介するポーズを表示します。Archive では、あごに手を添えて考え込むポーズを表示します。Contact では、両手を差し出して迎えるポーズと「ほほえみ」の表情を表示します。それ以外のアバターのモーションには [KinemIQ Free Animation Pack](https://kinemiq.app/free-game-animations/)（[Quaternius](https://quaternius.com) Universal Animation Library、CC0 1.0）を使用しています。

### 非公開 GLB の直接プレビュー

ローカルのリポジトリ直下に `private-assets/avatar.glb` または
`private-assets/ash-avatar.glb` を置くと、3Dステージが直接読み込みます
（前者を優先）。元のテクスチャとスキニングを維持し、材質名から
既存のトゥーンシェーダーを選択します。変換済み rig は不要です。
直接読み込みでは GLB 内の同名アニメーション・モーフのみ利用します。
失敗時は従来の変換済みモデル、さらに静止画へフォールバックします。
GLB は公開せず、ローカル HTTP サーバーで確認してください。

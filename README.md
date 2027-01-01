# coffin299 - Underwater Archive

`coffin299(ごみぃ)` のポートフォリオです。水没した図書館に残る、個人のデジタルアーカイブとして作品とプロフィールを置いています。

**正規URL:** <https://coffin299.net/>  
**GitHub Pages:** <https://coffin299.github.io/coffin299page/>

---

## コンセプト

AIを使った開発、Discord Bot、3DCG、バーチャルワールドの記録をたどります。トップページは深いネイビーと水色を基調に、3Dの水族館をアバターが案内します。下層ページは深海の図書館を背景に、奥の図書室と階段に座る人物を別レイヤで視差させます。

---

## 特徴

*   **レスポンシブ**: PC とスマートフォン
*   **トップのデザイン**: PCでは「ごみぃ」の名前と水族館を斜めに区切り、スマートフォンではアバターの下に名前と作品・プロフィールへのリンクを配置。レベルとスキルバーは About に表示
*   **Liquid Glass（下層）**: ナビ、ボタン、カードは半透明のガラス
*   **文言と見出し**: 自虐まじりのくだけた文体。見出しは等幅フォントのコマンド風ラベル（`cat ~/README` など）と太いゴシックの日本語を組み合わせる
*   **3Dステージ（トップ）**: アバターと手続き生成の水族館を同じ WebGL シーンで描き、アバターは海底に立つ。Hero では右手を腰に添えてカメラにほほえみ、待機ループの冒頭に左手を軽く二度振る。セクションごとにモーション、表情、カメラ、水深が変わる。About は全身を映し、ほかのセクションは脚が見切れるくらいまで寄る
*   **シェーダー（トップ）**: 右上の主光で明部と二段の影を描くセル塗り。白い衣装の影は青、銀髪の影は藤色にし、髪には帯状の艶を入れる。左上からの縁取り光は浅瀬のシアンから深海の青に変わる。肌の影は暖色にし、瞳とまつげは元の描き込みを残す。アバターを別の層に描き、深度差による内側の線と濃紺の輪郭線を付ける。4x MSAA と FXAA でギザギザを抑える。ブルームと色調整は High の背景だけに掛ける
*   **水没書庫（トップ）**: 目盛りを刻んだアーチ窓の向こうに本棚と岩礁が並び、手前にはウミウチワ、海藻、泡の列が見える。海底には屈折光が揺れ、金属の目盛りが案内役の足元を囲む。群泳魚と背びれの高い魚には、装甲の継ぎ目、光る側線とセンサーの目がある
*   **スナップ移動（トップ）**: 1セクションを1画面で表示する。ホイール、上下キー、PageUp/Down、Home/End、縦スワイプで移動する。幅800px以下などで本文が長い場合はパネル内を先にスクロールする
*   **浮遊カード（トップ）**: 幅801px以上では、About 以降のカードを中央のアバターの左右と背面に浮かせる。全カードを1画面に収めるのでセクション内はスクロールしない。アバターだけを切り抜いたキャンバスをカードの手前に重ねる
*   **アバター操作（トップ）**: ドラッグで回転、Ctrl+ホイールかピンチでズーム、左右キーで1周回転、タップすると体のモーションはそのままで表情と吹き出しだけが変わる。表情とモーションを切り替えられる。既存の輪郭メッシュは目を除いた顔の肌にだけ付き、服や髪の内側の線は材質ごとに濃さを変える。袖と腰のベルトや組み紐は物理演算で重力に従って垂れ、体に当たらないよう避けながら揺れる
*   **静止表示（トップ）**: Still と動きを減らす設定では描画を止め、通常スクロールに戻す。公開用の生成物がない場合、動く水族館には同梱の案内役イラストを海底に立て、Still または WebGL を使えない環境には `assets/background.png` を表示する。生成済みの `assets/figure.png` がある構成では、その立ち絵を優先する
*   **水中の演出（下層）**: WebGPU のコンピュートとポストプロセス。使えない環境では WebGL。どちらも失敗した場合、または動きを減らす設定では `assets/background.png` の静止画
*   **ロード画面**: 水色の水面で アニメーションWebP `assets/loading-walk.webp` がその場で歩く。描画の準備が終わるまで表示し、失敗時と Still ではすぐ閉じる
*   **二層の背景（下層）**: `background_parallax.png` が奥、`background_avator.png` が階段の上。腰は絵の段に固定する。窓を狭めると人物は段に付いたまま画面内へ縮み、スマホは大きく見切れてよい
*   **品質切替**: ナビの Auto / Low / Still。Low は粒子数、解像度、コンピュート間隔を落とす
*   **GitHub Pages**: Actions による自動デプロイ、カスタムドメイン `coffin299.net`
*   **クリーンURL**: `/` `/pages/about/` `/pages/portfolios/` `/pages/contact/`
*   **SEO / LLM向け**: `sitemap.xml`、`robots.txt`、`llms.txt`、`llms-full.txt`、構造化データ
*   **アイコンと OGP**: タブは `photos/icon.png`、プロフィールは `photos/coffin299.gif`。Discord と Twitter のカードは `photos/ogp-card.jpg`（1200×630）。元絵は `photos/OGP.png`。共有タイトルは「ごみぃ(coffin299)｜深海の肥溜めアーカイブ」

---

## 使用技術

*   **HTML5**
*   **CSS3**（Custom Properties、Flexbox / Grid、backdrop-filter）
*   **JavaScript (ES6+)**: 品質切替、Intersection Observer、Three.js
*   **Three.js r180（トップ）**: WebGLRenderer、GLTFLoader、KTX2、meshopt、独自トゥーンシェーダー、ポストエフェクト
*   **Three.js r180（下層）**: WebGPURenderer、TSL、GPU コンピュート、描画結果のノード合成。CDN と import map から読み込む。WebGL では同じ系統のシェーダに縮退する
*   **Google Fonts**: Dela Gothic One（トップの名前）、Cormorant Garamond（下層）、DM Sans、JetBrains Mono、Zen Kaku Gothic New
*   **Font Awesome**
*   **GitHub Pages**

---

## ページ

| パス | 内容 |
| --- | --- |
| `/` | Hero、About、Skills、Works、Archive、Contact をスナップでたどる |
| `/pages/about/` | 「中の人について」。プロフィールとスキル |
| `/pages/portfolios/` | 「作ってみたやつ」。作品の全文。メインは VRCast |
| `/pages/contact/` | 「呼び出し口」。GitHub / X / Discord / BOOTH |

BOOTH: <https://coffin299.booth.pm/>

---

## 3Dステージ

| ファイル | 役割 |
| --- | --- |
| `js/stage.js` | レンダラー、入力、品質切替、失敗時の処理 |
| `js/snap.js` | セクション移動とURLハッシュ |
| `js/float.js` / `styles/float.css` | カードの浮遊配置と1画面への自動調整 |
| `js/avatar/sections.js` | ハッシュごとのカメラ、カードの左右配置（`float`）、モーション、表情、水深、セリフ。プロフィール表示もここ |
| `js/avatar/motions.js` / `clips.gen.js` | モーションの再生設定、Hero の挨拶ポーズと変換済みデータ |
| `js/avatar/avatar.js` / `springs.js` | アバター制御、控えめな髪の揺れ、重力で垂れるベルト類 |
| `js/avatar/camera.js` / `ui.js` | カメラとHUD |
| `js/avatar/loader.js` | アバターの読み込みと材質の差し替え |
| `js/avatar/shading.js` | アバターの質感ごとの陰影 |
| `js/avatar/layer.js` | アバターの線画とアンチエイリアス |
| `js/aquarium/` | 水族館の背景。窓・本棚・ウミウチワは `reading-room.js`、2種の魚は `archive-fish.js` |
| `scripts/visual/avatar-materials.html` | 非公開アバターなしでも実行できる材質・透過・変形の [比較用見本](scripts/visual/avatar-materials.md) |
| `js/shaders.js` / `js/post.js` | 共有のGLSL部品とポストエフェクト |
| `styles/avatar.css` | ステージのレイアウト |

セクションを増やすときは、`index.html` に `.stage-section` を足し、`js/avatar/sections.js` の `SECTIONS` に同じIDの設定を追加します。カードを浮かせる場合は `camera.x` を 0 にし、`float` の `left` と `right` に見出しやカードの並び順（0始まり）を振り分けます。漏れた分は右列の末尾に入ります。旧ハッシュ `#home` と `#portfolios` はそれぞれ `#hero` と `#works` へ移ります。

アバターの元データと変換ツールは `private-assets/` に置き、Git の管理外にしています。配信用の生成物（`assets/q/`、`assets/figure.png`）もこのリポジトリには入れません。`.githooks/pre-commit` と `.github/workflows/guard-assets.yml` が、モデルファイルと生成物の混入を止めます。

### アバターの配信

配信用の生成物は別の非公開リポジトリに置き、[デプロイ](.github/workflows/deploy.yml)のときだけ取り込みます。無効の間は、同梱の案内役イラストを表示します。

Pages の Source が **GitHub Actions** になっている必要があります。

1. 非公開リポジトリのルートに `assets/q/` と `assets/figure.png` を置きます。
2. SSH鍵を作り、公開鍵をそのリポジトリの Settings → Deploy keys に読み取り専用で登録します。
3. このリポジトリの Settings → Secrets and variables → Actions に次を登録します。

| 種類 | 名前 | 値 |
| --- | --- | --- |
| Secret | `AVATAR_DEPLOY_KEY` | 対応する秘密鍵 |
| Variable | `AVATAR_REPO` | `owner/repo` |
| Variable | `AVATAR_ENABLED` | `true` |

4. Actions から「Deploy to GitHub Pages」を実行します。

- 生成物を更新したときも、同じワークフローを再実行します。
- 取得や [.github/install-avatar.sh](.github/install-avatar.sh) の検査に失敗するとデプロイは止まり、直前の公開状態が残ります。
- 取り下げるときは `AVATAR_ENABLED` を削除して再デプロイします。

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
2. `main` へプッシュすると自動デプロイ。定期実行のバッジ更新（`update-bot-stats.yml`）で変更があったときも再デプロイされます。ブランチからの公開に戻すとアバターが取り込まれません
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

サイトに表示されるアバターのモデル、衣装、髪、テクスチャと、それらから作った配信データや立ち絵（`assets/q/`、`assets/figure.png`）は MIT License の対象外です。各素材の権利はそれぞれの権利者に帰属します。

待機モーションは、専用に用意したポーズを整え、呼吸と重心移動を加えたループを使用しています。About では、上から見下ろすカメラへ目線を向けたピースのポーズを表示します。Skills では、片手を前へ差し出すポーズを表示します。Works では、手のひらを上に向けて作品を紹介するポーズを表示します。Archive では、あごに手を添えて考え込むポーズを表示します。Contact では、両手を差し出して迎えるポーズと「ほほえみ」の表情を表示します。それ以外のアバターのモーションには [KinemIQ Free Animation Pack](https://kinemiq.app/free-game-animations/)（[Quaternius](https://quaternius.com) Universal Animation Library、CC0 1.0）を使用しています。

### 非公開 GLB の直接プレビュー

3Dステージは、セクションごとのモーションと表情を使える変換済みモデルを優先して読み込みます。
`localhost` または `127.0.0.1` で開き、`assets/q/` がない状態で `private-assets/avatar.glb` を置くと、その GLB を直接読み込みます。
元のテクスチャとスキニングを維持し、材質名から既存のトゥーンシェーダーを選択します。
直接読み込みでは GLB 内の同名アニメーション・モーフのみ利用します。
変換元のマスター GLB は直接読み込みの対象外です。
どちらも読み込めない場合や変換済みモデルの復号に失敗した場合は、画像表示へフォールバックします。
GLB は公開せず、ローカル HTTP サーバーで確認してください。

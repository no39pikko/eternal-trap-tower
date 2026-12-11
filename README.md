# Eternal Trap Tower

マイクラの天空トラップタワーがモチーフのインクリメンタルゲーム。腐った肉を集めて **1e308 エメラルド** を目指す。

## 遊び方
- `index.html` をブラウザで直接開くだけで動く（ビルド不要・依存なし）
- またはローカルサーバー: `node tools/serve.js` → http://localhost:5177
- ホットキー: `C` 交易 / `M` Max All / `1`〜`5` 各設備を次の10個まで（Shift で1個）/ `T` TTレベル最大
- 10秒ごとにオートセーブ。オフライン進行は最大24時間ぶん

## ファイル構成

```
js/engine/   ← 汎用エンジン。ゲームの中身を一切知らない
  big.js       巨大数クラス Big（m×10^e。1e308 を超えられる。Break Infinity 用）
  util.js      数値表示・softcap・コスト曲線
  core.js      レジストリ / ステート / stat(倍率)システム / tick / 購入 / プレステージ / 実績
  crafting.js  レシピ（クラフト）と時限バフ（消費アイテム）
  activities.js ドロップテーブルとタイミング系ミニゲーム（釣り）
  tree.js      アップグレードツリー（Eternity Tree）
  farming.js   畑（区画・作物・肥料・収穫）
  save.js      セーブ・ロード・エクスポート（古いセーブに新コンテンツの初期値を自動マージ）
js/content/  ← ゲームの中身はすべてここ（データ定義）
  tower.js     資源・肉屋・TT・ビルダー・スポナー・アップグレード
  world.js     New World（1層目のプレステージ）とバランス定数 BAL
  catalysts.js スポナー触媒 I〜V（World 5 解禁、IV〜V はクリスタルが必要）
  fishing.js   釣り（World 7 解禁）・エンチャント本・素材・Auto-Fishing Rod
  design.js    TT の設計図（11×11）：床・壁・くぼみ・穴・水源、モンスター（ゾンビ／スケルトン）と効率の基準
  eternity.js  Eternity（2層目）・ダイヤモンド（AD の Infinity Point 相当）・Eternity Tree・Break Infinity
  farm.js      農業（Eternity 1 解禁）：骨→骨粉→作物→農家に売る／作物で畑を強化
  overworld.js Overworld（Break Infinity 後）：ダイヤの使い道。エンチャント（I〜V）／ジュークボックス（WebAudio で曲が鳴る・おまけ）
               ダイヤは 1e308 で頭打ち → 黒曜石（1e308 ダイヤ→1、Eternity 相当のリセット付き）→ 10個でネザーポータル
  achievements.js  実績と最終ゴール
  layout.js    タブとパネルの配置
js/ui/ui.js  ← レジストリから画面を自動生成する汎用UI
sim/         ← バランス検証用のボット（本物のエンジン+コンテンツをNodeで動かす）
```

## コンテンツの足し方

新しい設備・アップグレード・プレステージ層は **定義を1つ書くだけ**で、UI・購入・セーブ・ホットキー・倍率内訳ツールチップに自動で反映される。

```js
// 例: エンチャント台（TTの出力を上げるアップグレード）
ETT.define.upgrade({
  id: 'enchant', panel: 'production', name: 'Enchanting Table', icon: '📖',
  desc: 'Looting enchantments on every tower.',
  unlock: (g) => g.get('world') >= 3,
  cost: { currency: 'emerald', base: 1e12, mult: 100 },
  effects: [{ stat: 'gen.tt.mult', value: (lvl) => Math.pow(2, lvl) }],
  describe: (lvl, g) => `Trap Towers ×${g.fmt(Math.pow(2, lvl))}`,
  resetBy: ['world'], maxAll: true,
});
```

新ファイルにした場合は `index.html` の CONTENT 欄に `<script>` を1行足す（sim も同じ並びを自動で読む）。

### 定義の種類
| 種類 | 要点 |
|---|---|
| `resource` | 通貨。`start` 初期値 |
| `generator` | `produces: { target, rate }` で資源か下位ジェネレーターを生産。`milestone: { every: 10, mult: 2 }` |
| `upgrade` | レベル制。`maxLevel` 可 |
| `converter` | 資源→資源の交換（肉屋）。`auto` で自動交易 |
| `prestige` | `requirement(g)` と `resetBy` タグでリセット範囲を決める。`auto` で自動化 |
| `recipe` | `inputs` → `outputs`。入力量は関数でも可 |
| `buff` | `item` を1個消費して `duration` 秒だけ `effects` が有効。`group` ごとに1つだけ |
| `lootTable` | 重み付きドロップ。重みは quality の関数にできる |
| `activity` | タイミングミニゲーム。待ち時間・判定幅・ストリーク・自動化を定義 |
| `achievement` / `goal` | `check(g)` が true で解除 |
| `treeNode` | `requires` と `cost` を持つツリーのノード |
| `field` / `crop` | 畑と作物。`fertilizer` で肥料資源、`plots(g)` で区画数 |
| `tab` / `panel` | 画面配置。定義側の `panel: 'id'` で配置先を指定 |

### stat（倍率）システム
どの定義も `effects: [{ stat, op, value(source, g) }]` を持てる。`op` は `mult`(既定) / `add` / `pow`。
エンジンが読む stat 名:
- `gen.<id>.mult` / `gen.all.mult` … 生産倍率
- `gen.<id>.milestone` … 10個ボーナスの倍率（既定 2）
- `cost.<id>.mult` … コスト倍率（値下げ系に）
- `butcher.eff` / `butcher.interval` … 肉屋のレートと自動交易間隔（converter 定義で名前を指定）
- `ttLevel.base` … コンテンツ側で使っている独自 stat。自由に新設できる

### コスト曲線
`cost: { currency, base, mult, step, scaleStart, scaleMult }`
= `base × mult^floor(n/step)`、さらに `n ≥ scaleStart` から `scaleMult^(k(k+1)/2)` の超指数ソフトキャップ。

### リセット層を増やすとき
新しいプレステージ `id: 'dimension'` を作り、消したいものの `resetBy` に `'dimension'` を足すだけ。
`world` 自体も `resetBy: ['dimension']` にすればワールド数もリセットされる。

## バランス設計（Antimatter Dimensions から取った肝）
1. **カスケード生産**: 上位が下位を生む（ビルダー生成機→ビルダー→TT→腐肉）。所持数が時間の多項式で伸びるので、放置でも加速感が出る
2. **10個ごと×2 & 段階コスト**: 10個単位でコストが跳ね、買い揃えると×2。「あと何個で×2」が常に次の目標になる
3. **tickspeed = TTレベル**: 全段に掛かる倍率。カスケード全体に効くので実効的に「段数乗」で効く。ここが成長エンジンの本体（TTだけに掛けたら1e35で完全に停滞した）
4. **Dimension Boost / Galaxy = New World**: リセットと引き換えに恒久倍率。特に「TTレベルの基礎倍率+0.0055/ワールド」が Galaxy 相当で、終盤の雪だるま加速を生む
5. **実績の小倍率**: 節目ごとに×1.05〜×2

### 巨大数（Break Infinity）
- 資源・ジェネレーター所持数・stat・コストはすべて `Big`（`js/engine/big.js`）。`valueOf()` が number を返すので、
  コンテンツ側の `g.get('emerald') >= 1e6` のような比較はそのまま動く（1.8e308 を超えると Infinity 扱い）
- 1e308 を超えうる計算は `g.B(x).mul(y).pow(z)` / `.gte('1e1000')` を使う（`Math.pow` だと Infinity になる）
- Break Infinity 前は `ETT.config.cap` で全量を 1.8e308 に止める
- セーブは 1e300 までは number、超えたら `"1.5e4000"` 文字列。古いセーブ（Infinity→null）も読める
- 別系統のカスケードを作るときは generator に `allStat: '<別の stat>'` を書いて gen.all.mult から切り離す（自己増幅ループ防止）
- resource の `formerIds: ['旧id']`：旧セーブの値を新しい id に足し込む（EP → ダイヤの移行で使用）
- 資源ごとの上限：resource に `cap(g)` を書くとその値で止まる（ダイヤの 1e308 の壁）
- upgrade に `action: { label, run, show }` を書くと追加ボタンが出る（ディスクの再生）。disc: { bpm, wave, notes } は js/ui/music.js が鳴らす
- prestige の表示文言：`rewardTitle`, `actionLabel(n, g)`

### 持ち越しのルール
- New World でリセット: エメラルド・腐肉・設備・TTレベル・肉屋
- 持ち越し: 触媒（在庫と使用中のもの）・釣りの素材・エンチャント本・Auto-Fishing Rod
- エンチャント本は将来の「sacrifice」層でだけ消える（`resetBy: ['sacrifice']`）

### 検証結果（`node sim/sim.js 6 2 30 1`：2秒ごとにクリック、30秒ごとに釣り、触媒を使う貪欲ボット）
- 触媒・釣りあり: **約1時間48分で 1e308**
- 触媒・釣りなし（`node sim/sim.js 6 2 0 0`）: 約4時間07分

- Break Infinity 込み（`SIM_QUIET=1 SIM_ETERNITIES=40 node sim/sim.js 10 2 30 1`）: Eternity 1 が約1時間48分、
  ツリー完成→Break Infinity が約4時間（Eternity 22前後）、その後 2.3時間で 1e324 → 1e900 前後（毎時 +250桁くらい）。
  （Overworld の数値はシミュレーション結果で調整中）

## デバッグモード

`index.html?debug` で開くと右下にデバッグパネルが出ます（セーブは別枠なので本番セーブに影響なし）。
- 速度 ×1/×10/×100/×1000、時間スキップ（+1m〜+10h）
- プリセット（World 2 / 5 / 7、1e308 直前、Eternity 後、Break 後、Overworld 中盤、黒曜石9個）
- 任意の資源・プレステージ回数・アップグレード・ジェネレータ・ツリーノードを直接設定（定義から自動で一覧化）

#### 触媒・釣り追加前の記録
- World 2 まで約13分、以降1ワールド7〜14分
- World 20 前後（約3.5時間）から Galaxy 効果で雪だるま化 → World 20 で Auto New World 解放
- **約4時間で 1e308 到達**（人間はおそらく5〜7時間）

数値をいじったら `node sim/sim.js 6 2 30 1` で再検証。
`node sim/tune.js '{"catalysts":{"powers":[1.1,1.2,1.35,1.55,1.8]},"fishing":{"books":{"looting":2}}}' 30` で触媒・本の強さを上書きして比較できる。
`node sim/grid.js '[{"ttLevelBasePer":0.006}]'` で world.js の BAL を上書きして比較できる。

## 既知の制約
- Big の指数部は double なので上限は約 1e(9e15)。それ以上（e308 の e308 乗）は別実装が要る

## 設計（Design タブ）

- 11×11 の床にブロックを置く。ブロックが増えるほど次の1個が高くなる（`costGrowth`）。素材は表示のみ（未消費）
- モンスターは乾いた床1マスごとに確率で湧く（穴やくぼみを増やすと湧きが減る）。同時に存在できるのは `mobCap` 体まで
- ゾンビ：遅いランダムウォーク、穴に落ちる → 腐肉。スケルトン：穴を避ける、水で流されたときだけ落ちる → 骨
- 水は水源から7マス、くぼみ（channel）の中だけを流れる。くぼみに落ちたモンスターは上がれない
- 設計の効率 = 20分ぶんの決定的シミュレーションで測った処理数/分（js/engine/design.js）
- TT は「建った時点の設計」の効率で生産する（既存 TT は平均で保持、設計変更は以降の TT にだけ効く）
- 盤面は最初から 11×11 全域に置ける（制限はブロック単価の上昇だけ。予算が少なければ細長い設計になる）。空マスは何もない場所で、乾いた床も設置が必要。最初は 3×3 の床＋中央の穴が無料
- 設計は New World・Eternity でリセットされない（それ以上の拡張はダイヤ以降の想定。engine は `area(g)` に対応済み）
- スケルトンは最初の Eternity まで湧かない（mob の `unlock`）
- 効率 ×1 = 35体/分（`refKpm`）。初期設計は ×0.18、11×11 に穴を1マスおきに並べると約 ×1.4
- generator の produces に `rateStat` を書くとその stat が生産率に掛かる

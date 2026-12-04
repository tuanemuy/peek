# Issue #156・#159 契約: コードブロックを含む Markdown を開くと 500 になる

## 目的

サーバーの起動後に Shiki が WASM エンジンを初めて読み込んでも、`Response.prototype.bytes()` が動くようにする。そのために `serve()` が `globalThis.Response` を差し替えないようにする。あわせて、lockfile を使わずにインストールした公開パッケージで同じ種類の破れに気づけるスモークテストを足す。

## 前提

- WASM の読み込みはプロセスで 1 回だけ起きる。壊れるのは、プロセスで最初にハイライトした経路になる
- `@shikijs/engine-oniguruma` 4.3.1 の WASM ローダーは、埋め込んだバイト列を `WebAssembly.instantiate` に直接渡し、`Response` を使わない（npm の 4.3.1 の `dist/wasm-inlined.mjs` で確認）
- `Response.prototype.bytes()` は Node 22.3.0 から存在する（22.0.0 は `undefined`、22.3.0 と 22.12.0 は `function` を実測）。22.0〜22.2 では、`serve()` の差し替えとは関係なく Shiki 4.6.0 の WASM ローダーが `bytes is not a function` で失敗する（#159）

## 変更

- `src/server/index.ts`: `serve()` に `overrideGlobalObjects: false` を渡す。`globalThis.Request` と `globalThis.Response` は Node 本体のまま残る。Hono のハンドラーが返す `Response` は Node 本体のもので、`@hono/node-server` はそれをそのまま書き出す
- `src/server/index.test.ts`: `describe("startServer / pages")` の下の `describe("Shiki highlighting")` に、ファイルモードとディレクトリモードで `startServer` した後に `new Response("ok").bytes()` が動くテストと、ファイルモードでコードブロック入りの Markdown を `GET /` するテストを足す。既存の `describe("startServer / relative assets")` は `startServer / pages` の下の `relative assets` にし、サーバーの起動ヘルパー `startWithStyles` と後始末のフックを親の describe で共有する
- `scripts/smoke-pack.mjs`・`package.json` の `test:smoke`: ビルド済みのパッケージを `npm pack` し、一時ディレクトリに lockfile なしで `npm install` する。ファイルモードとディレクトリモードを別々のプロセスで起動し、それぞれで最初にハイライトする要求が 200 を返し、`class="shiki` を含むことを確かめる
- `.github/workflows/smoke.yml`: `pull_request`（main）・毎日 00:00 UTC の `schedule`・`workflow_dispatch` で、Node 24 で `pnpm build` した後、Node 22.3.0（`engines.node` の下限）/ 22 / 24 のそれぞれで `pnpm test:smoke` を走らせる。ビルドのツール（PostCSS のプラグイン）は Node 22.3.0 では動かないので、ビルドだけ Node 24 で行う
- `package.json` の `engines.node` と `README.md` の Requirements: `>=22.0.0` を `>=22.3.0` にする（#159）

## 要求の項目と AC

| 要求の項目（Issue） | AC |
| --- | --- |
| R1 ファイルモードで、コードブロックを含む Markdown がハイライトされて表示される | AC1, AC4 |
| R2 ディレクトリモードで、コードブロックを含む Markdown がハイライトされて表示される | AC2, AC4 |
| R3a R1 の経路を、修正を戻すと落ちるテストが守る | AC3 |
| R3b R2 の経路を、修正を戻すと落ちるテストが守る | AC3 |
| R4 `serve()` が `globalThis.Response` を差し替えない | AC3 |
| R5 lockfile なしでインストールしたパッケージのスモークテストが PR で走る | AC4, AC5 |
| R6 同じスモークテストが定期実行で走る | AC5 |
| R7 依存の新しいリリースで壊れたことに気づける | AC4, AC5 |
| R8 `engines` が支える Node のすべての版で、R1・R2 が成り立つ（#159。ユーザーの答えでこの PR に入れた） | AC6 |

「グローバルにインストールした peek」は、lockfile を使わずに依存の範囲から最新を入れたパッケージと読む。AC4 がこれを確かめる。AC1・AC2 はリポジトリの lockfile で入れた依存で、画面の表示を確かめる。

| # | 基準 | 観測方法 |
| --- | --- | --- |
| AC1 | ビルドした CLI をファイルモードで起動し、コードブロック入りの Markdown をブラウザで開くと、コードブロックが `pre.shiki` として描かれ、Internal Server Error にならない。この表示がプロセスで最初のハイライトになる | browser |
| AC2 | ビルドした CLI を、最初のファイルにコードブロックが無いディレクトリで起動し、ツリーからコードブロック入りの Markdown を選ぶと、`/api/content` が 200 を返し、コードブロックが `pre.shiki` として描かれる。この選択がプロセスで最初のハイライトになる | browser |
| AC3 | `src/server/index.test.ts` のテストが、ファイルモードとディレクトリモードのそれぞれで `startServer` の後に `new Response("ok").bytes()` が `ok` を返すことと、ファイルモードでコードブロック入りの Markdown の `GET /` が 200 で `class="shiki` を含むことを確かめる。`overrideGlobalObjects: false` を消すと 3 件とも落ちる | 自動テスト（変異） |
| AC4 | `pnpm build && pnpm test:smoke` が、lockfile なしでインストールした `shiki` 4.6.0 以上で、ファイルモードの `GET /` とディレクトリモードの `GET /view?path=b.md`（最初のファイル `a.md` にはコードブロックが無い）の両方に成功する。修正を戻したビルドでは、両方が `returned 500` で失敗し、サーバーのログに Shiki の `wasm-inlined.mjs` から呼ばれた `_Response.bytes` の TypeError が出る | コマンド出力 |
| AC5 | `.github/workflows/smoke.yml` が `pull_request`（main）と `schedule` で `pnpm test:smoke` を走らせ、この PR で Node 22.3.0 / 22 / 24 のすべてが成功する | コマンド出力（`gh pr checks`）・ワークフローの定義 |
| AC6 | `engines.node` と README の Requirements が `>=22.3.0`。`pnpm test:smoke` が Node 22.3.0 で成功し、Node 22.2.0 では両モードが `bytes is not a function` の 500 で失敗する | コマンド出力 |

定期実行が失敗したとき、GitHub はワークフローの cron を最後に変更したユーザーに通知する。この PR をマージするリポジトリの所有者がそれにあたる。

## 変えない振る舞い

- ライブリロード（SSE の `/sse`）が、ファイルの保存で表示を更新する。`Response` を Node 本体のものに変えたため、ストリームの書き出しも確かめる（browser）
- ディレクトリモードの `/__peek/print` がコードブロック入りの Markdown を描く（コマンド出力）。print の経路はディレクトリモードにだけある
- 既存のテストがすべて通る

## 画面の文言

変更なし。

## 画面幅

UI は変えない。観測は agent-browser の既定（1280x633）で行う。

## スコープ

- 範囲外
  - Shiki の WASM を起動時に先読みする変更、依存のバージョンを固定する変更、Renovate の設定
  - 定期実行は、公開リポジトリで 60 日間活動が無いと GitHub が止める
- マージ後の確認: `schedule` と `workflow_dispatch` はデフォルトブランチでしか走らないので、マージ後に `workflow_dispatch` を 1 回走らせて成功を確かめる
- ユーザーの答え
  - 「ワークツリーで対応して」「issue-ship 基準にして」。スモークテストの CI を足すことは、直前の提案への返答として依頼された
  - Node 22.0〜22.2 の扱い: 「この PR で engines を上げる」。`engines.node` と README を `>=22.3.0` にし、#159 もこの PR で閉じる

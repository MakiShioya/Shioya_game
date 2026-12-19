# 好物当てサーバーのテスト

好物当てのサーバー（しおや将棋の `server.js` の「しおやゲーム専用セクション」、`/match-game`）を、2人分の接続を作って確かめるテスト。サイト（public/）には含まれない。

## 使い方

1. しおや将棋のフォルダで、手元にサーバーを起動する：`PORT=3911 node server.js`
2. このフォルダで、初回だけ `npm install`
3. `npm test`（全部）、または `node lobby.test.js` のように1つずつ

接続先は `MATCH_URL` で変えられる（既定は `http://localhost:3911/match-game`）。本番に向けるのは、作った部屋がすぐ消える読み取り程度の確認だけにする。

## 中身

- `basic.test.js` … マスター・譲渡・満員・ルールの範囲・変なデータ・重複・番号での判定・再接続（20項目）
- `leave.test.js` … 対戦中の退室と切断の知らせ（11項目）
- `restore.test.js` … 選んだ言葉・再接続で結果の色とルールが戻る（3項目）
- `rematch.test.js` … もう一度遊ぶ・先手の交代（4項目）
- `lobby.test.js` … ルール変更で準備OKの取り消し・離れている間に相手がやめたときの知らせ（9項目）
- `bot.js` … 画面の確認用の相手役（`node bot.js 部屋番号`）

画面の確認は、`public` を別の場所にコピーし、`game.html` の接続先を `http://localhost:3911/match-game` に置き換えてから、そのコピーを http.server で開いて行う（手順は docs/worklog.md）。

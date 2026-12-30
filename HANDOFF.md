# 知財びよりを途中から直す

まず `python3 tools/notice.py` で現在の問題数・条文取得日・お知らせID・ビルド状態を確認します。調査は下表の該当行から始めます。`index.html` は生成物です。全文や全教材の貼り直しは不要です。

| 直す箇所 | 主なファイル | 対象テスト |
| --- | --- | --- |
| 問題、用語、原文 | `data/分野名.json`、`data/readings.json`、`src/law.js` | `catalog lesson browser` |
| 問題リンク、判決の出典 | `src/question.js`、`src/judgments.js` | `updates review` |
| コースと中断 | `src/courses.js`、`src/preferences.js`、`src/records.js` | `scopes records courses` |
| ホーム、3問、結果 | `src/app.js`、`src/style.css` | `browser progress` |
| 復習、用語、引き継ぎ | `src/notebook.js`、`src/glossary.js`、`src/backup.js` | `notebook` |
| ふり返り、成長 | `src/report.js`、`src/recap.js`、`src/owl.js` | `report recap progress` |
| 更新のお知らせ | `data/updates.json`、`src/updates.js`、`src/courses.css` | `updates release` |
| 作問と校正 | `src/editor.html`、`src/review.html`、`tools/lesson.py` | `editor review lesson` |

## 1問だけの修正

```sh
python3 tools/lesson.py list --subject patent --level case --limit 4
python3 tools/lesson.py list --match 江差追分 --judgments
python3 tools/lesson.py show 120 application feedback.0 terms.共有 lawContext
python3 tools/lesson.py patch 120 --expect 版の12文字 --set feedback.0 '修正した説明'
```

`show` の版を指定し、差分を確認してから同じコマンドの末尾に `--write` を付けます。`lawContext` は強調箇所の周辺だけの抜粋です。`#q120` の番号、教材ID、修正画面の `#120` は共通です。公開済みのID・選択肢の順番・難易度・判例区分は中断記録に使います。

ブラウザなら `python3 build.py --review` で生成した `review.html` を開き、変更欄だけのJSONを保存します。「保存した修正案を開く」で再開できます。`python3 tools/lesson.py apply ファイル名.json` で検証し、反映時に `--write` を追加します。別の人が同じ問題を変更済みなら、最新版で差分を見直します。

## お知らせを付けて検証する

```sh
python3 tools/notice.py
python3 tools/notice.py --expect 3 --title '解説を更新しました' --change '特許法の共有' '許諾に必要な同意の説明を補いました。' q120
python3 test.py --only catalog updates release
```

上の `3` は現在の最新IDに、文面は実際の変更に合わせます。`--change` は繰り返せます。リンク先は `course`、`focus`、`judgments`、`sources`、`report`、`album`、`guide`、問題の `q番号`、リンクなしは `-` です。プレビューを確認し、同じコマンドに `--write` を付けると次のID・日本の日付で先頭に追加されます。アプリの既読判定はID単位です。

手動編集後は `python3 build.py`、対象テストは `python3 test.py --only テスト名…`。公開前は [README](README.md) の全検査も実施し、ソースと `index.html` を同じ変更で反映します。個人のバックアップや下書きは含めません。

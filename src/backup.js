'use strict';

function readState() {
  try {
    lastSaved = localStorage.getItem('chizai');
    if (lastSaved === null) return Records.empty();
    return Records.read(JSON.parse(lastSaved), byId, subjects.length, size);
  } catch {
    locked = true;
    storageWarning(
      '保存された記録を読み込めません。元の記録を保護するため、この画面の変更は端末に保存されません。',
    );
    return Records.empty();
  }
}
function storageWarning(text) {
  warning = text;
  const el = document.getElementById('storageWarning');
  el.hidden = !text;
  el.querySelector('span').textContent = text;
  el.querySelector('[data-original]').hidden = !(locked && lastSaved);
}
function warnAboutTab() {
  storageWarning(
    '別の画面で学習記録が更新されました。この画面の記録は保存を停止しています。必要ならファイルに保存してから、最新の記録を読み込んでください。',
  );
}
function save(nextState = s, replace = false) {
  if (locked && !replace) return false;
  try {
    // Avoid overwriting a newer set from another tab or an imported backup.
    if (!replace && localStorage.getItem('chizai') !== lastSaved) {
      warnAboutTab();
      return false;
    }
    const raw = JSON.stringify(nextState);
    localStorage.setItem('chizai', raw);
    lastSaved = raw;
    locked = false;
    storageWarning('');
    return true;
  } catch {
    storageWarning('端末に記録を保存できません。画面を閉じる前にファイルに保存してください。');
    return false;
  }
}
window.addEventListener('storage', (event) => {
  if ((event.key === 'chizai' || event.key === null) && event.newValue !== lastSaved)
    warnAboutTab();
});
function downloadRecord(raw = false) {
  const data = raw ? lastSaved : Records.serialize(s);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  link.download = (raw ? 'chizai-original-' : 'chizai-biyori-') + dayKey() + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}

function backupPanel() {
  return `<details class="transfer" id="transfer">
    <summary>学習記録のバックアップ・復元</summary>
    <p>端末の変更やホーム画面への追加前に、今の記録をファイルに保存できます。新しい環境で同じファイルを読み込むと続きから学べます。</p>
    <p>回答履歴・コースと難易度・設定ごとに中断中の問題・カレンダー・原文の表示設定・しおり・メモを含みます。個人用のファイルとして保管してください。</p>
    <div class="backup-controls">
      <button onclick="downloadRecord()">記録を保存（JSON）</button>
      <button onclick="document.getElementById('restoreFile').click()">ファイルから復元</button>
      <input type="file" id="restoreFile" accept=".json,application/json" aria-label="復元用のファイル" hidden onchange="restoreFile(this)">
    </div>
    <p role="status" id="restoreMessage"></p>
  </details>`;
}
async function restoreFile(field) {
  const file = field.files?.[0];
  if (!file) return;
  const status = document.getElementById('restoreMessage');
  const before = lastSaved;
  try {
    if (file.size > 2 * 1024 * 1024) throw Error('ファイルは2MB以内にしてください。');
    const text = await file.text();
    if (!field.isConnected) return;
    const incoming = Records.read(
      JSON.parse(text.replace(/^\uFEFF/, '')),
      byId,
      subjects.length,
      size,
    );
    const { attempts, seen } = LearningCore.stats(items, incoming.h);
    const current = LearningCore.stats(items, s.h);
    if (before !== lastSaved || localStorage.getItem('chizai') !== before) {
      warnAboutTab();
      return;
    }
    const msg = `今の記録（累計${current.attempts}問）を次の記録で置き換えますか？\n\n挑戦済み ${seen}問　累計 ${attempts}問\nしおり ${incoming.bookmarks.length}問　メモ ${Object.keys(incoming.memos).length}件\nコース ${Courses.name(incoming.scope)}\n中断中のセット ${Number(!!incoming.run) + Object.keys(incoming.paused).length}件\n\n記録は合算されません。`;
    if (!confirm(msg)) {
      status.textContent = '復元を取り消しました。今の記録は変わりません。';
      return;
    }
    if (!save(incoming, true)) return;
    Object.assign(s, incoming);
    home(1);
    const panel = document.getElementById('transfer');
    panel.open = true;
    document.getElementById('restoreMessage').textContent = '記録を復元しました。';
    panel.scrollIntoView({ block: 'nearest' });
  } catch (e) {
    status.textContent =
      '復元できません。' +
      (e instanceof SyntaxError ? '知財びよりのJSONファイルを選んでください。' : e.message) +
      ' 今の記録は変わりません。';
  } finally {
    field.value = '';
  }
}

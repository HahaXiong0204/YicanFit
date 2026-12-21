'use strict';
// Keep the active editor compatible with older journals. Other meals wait independently.
const hasMealDraft = (b) => !!(b && (b.path || b.rows?.some((r) => !r.pending)));
function mealDrafts() {
  return [mealBatch, ...(state.mealInbox || [])].filter(hasMealDraft);
}
function mealDraftFor(d, s) {
  return mealDrafts().find((b) => b.day === d && b.slot === s);
}
function mealDraftTitle(b) {
  return shortLabel(b.day) + slots[b.slot];
}
function mealDraftNote(b) {
  const names = b.rows.map((r) => r.name).filter(Boolean);
  return b.reading
    ? '正在识别'
    : b.replaces
      ? '正在修改已记餐品'
      : names.length
        ? names.slice(0, 2).join('、') + (b.rows.length > 2 ? ' 等 ' + b.rows.length + ' 项' : '')
        : '查看餐照并确认菜品';
}
function mealInboxEntry(compact = false) {
  const drafts = mealDrafts();
  if (!drafts.length) return '';
  const single = drafts.length === 1;
  const title = single ? '继续核对' + slots[drafts[0].slot] : drafts.length + ' 份餐食待核对';
  const note = single
    ? shortLabel(drafts[0].day) + ' · ' + mealDraftNote(drafts[0])
    : drafts.slice(0, 2).map(mealDraftTitle).join('、') + (drafts.length > 2 ? ' 等' : '');
  return compact
    ? dailyRow('edit', title, note, 'openMealInbox()')
    : panel(sfRow(title, note, 'openMealInbox()', markIcon('edit', 'amber')));
}
function openMealInbox() {
  const drafts = mealDrafts();
  if (!drafts.length) {
    shut();
    render();
    return;
  }
  if (drafts.length === 1) return reviewMealDraft(drafts[0]);
  const rows = drafts.map((b, i) => {
    const image = b.path
      ? `<img class="draft-preview" src="${esc(b.path)}" alt="">`
      : markIcon('restaurant', 'amber');
    return sfRow(mealDraftTitle(b), mealDraftNote(b), `reviewMealDraft(mealDrafts()[${i}])`, image);
  });
  fullSheet('待核对的餐食', panel(rows.join('')), 'mealInbox');
}
function draftSwitchError() {
  if (mealBatch?.reading || mealBatch?.aiRequest || photoPending) return '上一张照片还在识别，稍等一下';
  if (mealDrafts().length >= 20) return '先核对一份餐食，再继续记新的一餐';
  return '';
}
// Park only after a replacement arrives so cancelling system capture never hides the original.
function parkMealDraft() {
  if (hasMealDraft(mealBatch)) {
    cacheMealDraft();
    (state.mealInbox ??= []).unshift(state.mealDraft);
  }
  delete state.mealDraft;
  mealBatch = null;
}
function advanceMealDraft() {
  const next = state.mealInbox?.shift();
  if (next) state.mealDraft = next;
  else delete state.mealDraft;
  if (!state.mealInbox?.length) delete state.mealInbox;
}
function activateMealDraft(b) {
  if (b === mealBatch) return true;
  if (mealBatch?.reading || mealBatch?.aiRequest || photoPending) {
    toast('上一张照片还在识别，稍等一下');
    return false;
  }
  const index = state.mealInbox?.indexOf(b) ?? -1;
  if (index < 0) return false;
  state.mealInbox.splice(index, 1);
  parkMealDraft();
  mealBatch = b;
  if (!persistBasket()) {
    restoreMealDraftAfterError();
    return false;
  }
  return true;
}
function reviewMealDraft(b) {
  if (b && activateMealDraft(b)) batchSheet();
}
function reserveMealEditor() {
  const reason = draftSwitchError();
  if (reason) {
    toast(reason);
    return false;
  }
  parkMealDraft();
  return true;
}

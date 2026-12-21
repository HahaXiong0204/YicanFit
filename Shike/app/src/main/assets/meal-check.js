'use strict';
function cropBounds(r) {
  const box = r.box || r.boxes?.[0];
  if (!Array.isArray(box) || box.length !== 4 || !box.every((v) => Number.isFinite(v) && v >= 0 && v <= 1))
    return null;
  return box[2] > box[0] && box[3] > box[1] ? box : null;
}
// Use the actual photo and the normalized area returned by segmentation. Keep its aspect ratio.
function fitMealCrop(img, x1, y1, x2, y2) {
  const w = img.naturalWidth,
    h = img.naturalHeight;
  if (!w || !h) return;
  const side = Math.min(w, h, Math.max(1, (x2 - x1) * w, (y2 - y1) * h) * 1.08);
  const x = clip(((x1 + x2) * w) / 2 - side / 2, 0, w - side);
  const y = clip(((y1 + y2) * h) / 2 - side / 2, 0, h - side);
  Object.assign(img.style, {
    width: (w / side) * 100 + '%',
    height: (h / side) * 100 + '%',
    left: (-x / side) * 100 + '%',
    top: (-y / side) * 100 + '%',
  });
}
function mealCrop(r, i) {
  const bounds = cropBounds(r);
  if (!mealBatch?.path || !bounds) return '';
  return `<span class="meal-crop"><img src="${esc(mealBatch.path)}" alt="餐照第${i + 1}项" onload="fitMealCrop(this,${bounds.join(',')})"></span>`;
}
function mealRow(r, i) {
  const item = batchItem(r);
  const crop = mealCrop(r, i);
  const name = r.name || foodGroups[r.group] || '待确认';
  const title = crop ? name : `${i + 1}　${name}`;
  const hint = item
    ? `约 ${round(item.k)} 千卡${r.visionKcal || r.buddyEstimate ? ' · AI 估算' : r.reference ? ' · 参考量' : ''}`
    : '待核对';
  const food = button(
    crop + brief(title, hint),
    `basketDetail(${i})`,
    item ? 'foodName' : 'foodName uncertain'
  );
  const portion = item
    ? button(portionText(r.idx, r.g), `basketUnits(${i})`, 'qty')
    : button('选菜名' + ic('chevron_right'), `basketDetail(${i})`, 'choiceHint');
  return `<div class="basketRow">${food}${portion}<button aria-label="移除${esc(name)}" onclick="removeBasket(${i})" class="removeRow">${ic('remove_circle_outline')}</button></div>`;
}
function reviewPhotoArea(i, continueReview = false) {
  const b = mealBatch,
    row = b.rows[i],
    item = batchItem(row);
  const category = foodGroups[row.group] || '菜品';
  // A saved draft may predate new food choices. Refresh the list without changing what was selected.
  const names = new Set([...(row.suggestions || []).map((x) => x.name), ...(groupChoices[row.group] || [])]);
  const choices = Array.from(names, (name) => ({ name, idx: byName.get(name) })).filter(
    (x) => x.idx != null && x.idx !== row.idx
  );
  const recent = recentIndices().slice(0, 12);
  const plan = canMenu(b.day) && !recordingOnly(state.guide) ? guideMeal(state.guide, b.day, b.slot) : null;
  const planned = plan && !plan.flex ? plan.items.map((x) => x.idx) : [];
  const rank = (x) => Number(recent.includes(x.idx)) + 2 * Number(planned.includes(x.idx));
  if (!item) choices.sort((a, b) => rank(b) - rank(a));
  const chips = choices
    .map((x) => button(esc(x.name), `confirmArea(${i},${x.idx},${continueReview})`, 'food-option'))
    .join('');
  const count = b.rows.filter((r) => !batchItem(r)).length;
  const title = item ? row.name : '核对' + category;
  const label = continueReview && count > 1 ? `还剩 ${count} 项` : `第 ${i + 1} 项`;
  const thumb = mealCrop(row, i);
  const summary = thumb
    ? `<div class="meal-sample">${thumb}${brief(item ? item.name : category, item ? portionText(row.idx, row.g) : '按实际吃的选择或搜索')}</div>`
    : '';
  const extra = item ? dailyRow('tune', '调整分量', portionText(row.idx, row.g), `basketUnits(${i})`) : '';
  const search = button(ic('search') + ' 搜索其他食物', `basketSearch(${i})`, 'photo-search');
  sheet(
    label + ' · ' + title,
    summary +
      search +
      `<div class="photo-options">${chips}</div>` +
      extra +
      button('自定义菜名和热量', `batchCustom(${i})`, 'link wide'),
    'batchDetail'
  );
}
function confirmArea(i, id, continueReview) {
  if (!mealBatch || drawer !== 'batchDetail' || !FOODS[id] || !mealBatch.rows[i]) return;
  basketReplace(i, id);
  if (!continueReview || drawer !== 'batch') return;
  const next = mealBatch.rows.findIndex((r) => !batchItem(r));
  if (next >= 0) basketDetail(next, true);
}

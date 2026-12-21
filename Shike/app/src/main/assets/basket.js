'use strict';
let basketQueue = new Map(),
  basketTarget = -1,
  basketFilter = 0;
function chineseFoodName(q) {
  const alt = {
    白饭: '白米饭',
    米饭: '白米饭',
    西红柿炒鸡蛋: '番茄炒蛋',
    番茄炒鸡蛋: '番茄炒蛋',
    鸡蛋炒番茄: '番茄炒蛋',
    鸡蛋炒西红柿: '番茄炒蛋',
    西红柿炒蛋: '番茄炒蛋',
    青瓜: '黄瓜',
    马铃薯: '土豆',
    西蓝花: '西兰花',
    云吞: '馄饨汤',
    抄手: '馄饨汤',
    煮鸡蛋: '水煮鸡蛋',
    白煮蛋: '水煮鸡蛋',
    无糖豆浆: '豆浆（无糖）',
    鲑鱼: '三文鱼',
    鳄梨: '牛油果',
    花椰菜: '花菜',
  };
  return Object.hasOwn(alt, q) ? alt[q] : chineseFoodAliases.get(q) || q;
}
const quantityRe =
  /(半|一|二|两|三|四|五|六|七|八|九|十|\d+(?:\.\d+)?)\s*(千克|公斤|kg|碗|份|个|杯|片|根|块|克|g|勺|只|斤|两)/i;
const measureMap = {
  白米饭: [150, '碗'],
  糙米饭: [150, '碗'],
  纯牛奶: [250, '杯'],
  '豆浆（无糖）': [250, '杯'],
  水煮鸡蛋: [50, '个'],
  煎蛋: [50, '个'],
  全麦面包: [35, '片'],
  白面包: [35, '片'],
  馒头: [100, '个'],
  香蕉: [100, '根'],
  苹果: [150, '个'],
  玉米: [125, '根'],
  橙子: [150, '个'],
  '藜麦饭（熟）': [150, '碗'],
  '小米饭（熟）': [150, '碗'],
  '糯米饭（熟）': [150, '碗'],
  脱脂牛奶: [250, '杯'],
  '低脂牛奶（1%）': [250, '杯'],
  '红茶（无糖）': [250, '杯'],
  浓缩咖啡: [30, '杯'],
  原味贝果: [90, '个'],
  小麦贝果: [90, '个'],
  油炸豆腐: [20, '块'],
  水波蛋: [50, '个'],
  黑麦面包: [35, '片'],
};
function measure(i) {
  const [name, , , , , portion] = FOODS[i];
  if (measureMap[name]) return measureMap[name];
  if (/(?:油|醋|蚝油|香油|味噌|沙司|蛋黄酱)$/.test(name)) return [5, '份'];
  if (/腰果|芝麻（干）|开心果|夏威夷果|奇亚籽|亚麻籽|籽仁|碧根果|花生酱|黑巧克力|榛子/.test(name))
    return [15, '份'];
  return [portion || 100, '份'];
}
const weightFactors = { 克: 1, g: 1, 斤: 500, 两: 50, 千克: 1000, 公斤: 1000, kg: 1000 };
const quantityWords = {
  半: 0.5,
  一: 1,
  二: 2,
  两: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
  十: 10,
};
function parsedPortion(i, match) {
  const [base, unitName] = i == null ? [0, ''] : measure(i);
  if (!match) return base;
  const amount = quantityWords[match[1]] ?? Number(match[1]);
  const unit = match[2].toLowerCase();
  const g = amount * (unit === unitName || unit === '份' ? base : weightFactors[unit] || 0);
  return g >= 0.1 && g <= 10000 ? round(g, 1) : null;
}
function queryGrams(i, q) {
  return parsedPortion(i, q.match(quantityRe)) ?? measure(i)[0];
}
function portionText(i, g) {
  if (i == null) return g + ' 克';
  const [unit, label] = measure(i),
    n = g / unit;
  return (
    ([0.25, 0.5, 1, 1.5, 2, 3, 4, 5].includes(n)
      ? (n === 0.5 ? '半' : n === 0.25 ? '¼' : n) + label + ' · '
      : '') +
    g +
    ' 克'
  );
}
function recentIndices() {
  return state.meals
    .slice()
    .reverse()
    .filter((x) => x.idx != null && FOODS[x.idx])
    .sort((a, b) => b.day.localeCompare(a.day))
    .map((x) => x.idx);
}
function previousMeal(batch) {
  if (!batch || batch.rows.length || batch.path || batch.order || basketTarget >= 0 || basketQueue.size)
    return null;
  if (meals(batch.day).some((x) => x.slot === batch.slot)) return null;
  // Use the most recent same meal, without duplicating its photo, restaurant, price or time.
  const since = shift(batch.day, -14);
  const previous = state.meals.filter((x) => x.slot === batch.slot && x.day < batch.day && x.day >= since);
  const date = previous.reduce((last, m) => (m.day > last ? m.day : last), '');
  if (!date) return null;
  const items = previous.filter((x) => x.day === date);
  if (items.some((x) => !(x.g > 0 && x.g <= 10000) || (x.idx != null && !FOODS[x.idx]))) return null;
  return { items, date };
}
function draftFromRecord(x) {
  const row = { idx: x.idx ?? null, g: x.g, name: x.name, manual: true, suggestions: [] };
  if (x.idx == null)
    Object.assign(row, { custom: true, k: x.k, p: x.p, c: x.c, f: x.f, baseK: x.k, baseG: x.g });
  return row;
}
function repeatMeal() {
  const b = mealBatch,
    prev = previousMeal(b);
  if (drawer !== 'basketSearch' || !prev) return;
  b.rows = prev.items.map(draftFromRecord);
  b.touched = true;
  batchSheet();
}
function repeatMealRow() {
  const prev = previousMeal(mealBatch);
  if (!prev) return '';
  const { items, date } = prev;
  return `<div class="recent-meal">${sfRow('复用' + (date === shift(mealBatch.day, -1) ? '昨天' : shortDay(date)) + '的' + slots[mealBatch.slot], items.map((x) => x.name).join('、'), 'repeatMeal()', markIcon('replay'), ic('chevron_right'))}</div>`;
}
function searchDatabase(input, filter = 0) {
  const raw = input.trim().toLowerCase(),
    q = raw.replace(quantityRe, '').trim();
  if (!q) {
    const recent = recentIndices(),
      freq = new Map();
    recent.forEach((k) => freq.set(k, (freq.get(k) || 0) + 1));
    const count = [...freq.keys()].sort((a, b) => freq.get(b) - freq.get(a));
    const keys =
      filter === 1
        ? [...state.stars, ...count.filter((i) => freq.get(i) >= 2)]
        : filter === 2
          ? indexes
          : [...recent, ...state.stars, ...indexes];
    return { ids: [...new Set(keys)].filter((i) => FOODS[i]).slice(0, filter === 0 ? 18 : keys.length) };
  }
  const canonical = chineseFoodName(q),
    match = foodIndex(canonical),
    hits = new Set();
  if (match != null) hits.add(match);
  for (const i of indexes) {
    if (FOODS[i][0].includes(q) || FOODS[i][0].includes(canonical)) hits.add(i);
    if (hits.size >= 32) break;
  }
  if (/[a-z]/.test(q))
    for (let i = 0; i < FOODS.length && hits.size < 32; i++)
      if (FOODS[i][6].toLowerCase().includes(q)) hits.add(i);
  return { ids: [...hits] };
}
function restoreBasket() {
  if (!state.mealDraft && state.mealInbox?.length) advanceMealDraft();
  const d = state.mealDraft;
  if (d && Array.isArray(d.rows) && slots[d.slot] && d.day <= today())
    mealBatch = { ...d, aiRequest: 0, reading: false, allowAuto: false };
}
function cacheMealDraft() {
  const b = mealBatch;
  if (hasMealDraft(b)) {
    b.draftId ??= uid();
    state.mealDraft = JSON.parse(
      JSON.stringify({ ...b, aiRequest: 0, reading: false, rows: b.rows.filter((x) => !x.pending) })
    );
  } else delete state.mealDraft;
}
function persistBasket() {
  cacheMealDraft();
  return save();
}
function openCamera(camera = true, requestedSlot = null) {
  const reason = draftSwitchError();
  if (reason) return toast(reason);
  const slot = slots[requestedSlot] ? requestedSlot : mealSlotAt(day);
  const existing = mealDraftFor(day, slot);
  if (existing && camera) {
    sheet(
      mealDraftTitle(existing) + '还有草稿',
      button('继续核对', 'reviewMealDraft(mealDraftFor(day,' + slot + '))', 'primary wide') +
        button('保留草稿，另拍一张', `shut();takePhoto(true,${slot})`, 'secondary wide')
    );
    return;
  }
  takePhoto(camera, requestedSlot);
}
function discardBasket() {
  if (mealBatch?.draftId)
    state.messages = state.messages.filter((m) => m.card?.draftId !== mealBatch.draftId);
  advanceMealDraft();
  if (!save()) {
    restoreMealDraftAfterError();
    return;
  }
  mealBatch = null;
  restoreBasket();
  shut();
  render();
}
function newBasket(slot = slotNow()) {
  const existing = mealDraftFor(day, slot);
  if (existing) {
    if (!activateMealDraft(existing)) return;
  } else {
    if (!reserveMealEditor()) return;
    mealBatch = { day, slot, time: clock(), path: '', rows: [], draftId: uid() };
  }
  basketSearch();
}
function returnToBatch() {
  if (!mealBatch) return;
  mealBatch.rows = mealBatch.rows.filter((r) => !r.pending);
  batchSheet();
}
function leaveSearch() {
  if (basketQueue.size && basketTarget < 0) {
    addQueue();
    return;
  }
  if (!mealBatch?.rows.length && !mealBatch?.path) {
    mealBatch = null;
    restoreBasket();
    shut();
    render();
    return;
  }
  batchSheet();
}
function aiStrip() {
  const b = mealBatch;
  if (!b?.path) return '';
  const n = b.aiRows?.length || 0;
  return (
    `<div class="split"><small>${b.aiRequest ? '正在复核，可继续编辑' : n ? '收到 ' + n + ' 项建议' : b.reading ? '本机识别中，可先补食物' : '按实际份量核对'}</small>${b.aiRequest ? '' : button(ic('auto_awesome') + (n ? '查看建议' : 'AI 复核'), n ? 'suggestionsSheet()' : 'requestMealAi()', 'link')}</div>` +
    (b.aiMessage ? `<small role="status">${esc(b.aiMessage)}</small>` : '')
  );
}
function suggestionsSheet() {
  const b = mealBatch;
  sheet(
    '选择要采用的建议',
    `<p class="note">选一道菜，再决定要更正哪一项。已手动填写的克数会保留。</p>` +
      b.aiRows
        .map((r, i) =>
          dailyRow(
            'restaurant',
            r.name,
            `${r.g} 克 · ${r.reference ? '参考量' : 'AI 估量'}`,
            `suggestionTarget(${i})`
          )
        )
        .join('') +
      (!b.touched && !b.rows.some((x) => x.manual || x.vision)
        ? button('用这些建议重新核对', 'adoptAllSuggestions()', 'primary wide')
        : ''),
    'batchAI'
  );
}
function suggestionTarget(i) {
  const b = mealBatch,
    u = b.aiRows[i];
  sheet(
    u.name + ' · ' + u.g + ' 克',
    b.rows
      .map((r, j) =>
        dailyRow(
          'swap_horiz',
          `替换 ${j + 1}　${r.name || foodGroups[r.group] || '待确认'}`,
          r.manual ? '保留 ' + r.g + ' 克' : '采用建议分量',
          `useSuggestion(${i},${j})`
        )
      )
      .join('') + button('作为漏菜加入清单', `useSuggestion(${i},-1)`, 'primary wide'),
    'batchAI'
  );
}
function useSuggestion(i, j) {
  const b = mealBatch,
    r = { ...b.aiRows[i] },
    prev = b.rows[j];
  if (j < 0 && b.rows.some((x) => x.name === r.name)) {
    toast('清单里已有这道菜，请选择要更正的那一项');
    return;
  }
  if (prev?.manual) {
    r.g = prev.g;
    r.manual = true;
    r.reference = false;
    if (r.custom) r.k = round((r.baseK * r.g) / r.baseG, 1);
  }
  if (prev) {
    r.box = prev.box;
    r.boxes = prev.boxes;
    b.rows[j] = r;
  } else b.rows.push(r);
  b.aiRows.splice(i, 1);
  batchSheet();
  if (!batchItem(r)) {
    basketDetail(prev ? j : b.rows.length - 1);
    return;
  }
  offerUndo('已采用建议', () => {
    if (mealBatch !== b || drawer !== 'batch') return;
    const index = b.rows.indexOf(r);
    if (index < 0) return;
    if (prev) b.rows[index] = prev;
    else b.rows.splice(index, 1);
    b.aiRows.splice(i, 0, r);
    batchSheet();
  });
}
function adoptAllSuggestions() {
  const b = mealBatch;
  if (!b?.aiRows?.length || b.touched || b.rows.some((x) => x.manual || x.vision)) return;
  const old = b.rows;
  b.rows = b.aiRows;
  b.aiRows = [];
  batchSheet();
  offerUndo('已采用建议，请核对', () => {
    if (b !== mealBatch || drawer !== 'batch') return;
    b.aiRows = b.rows;
    b.rows = old;
    batchSheet();
  });
}
function receivePhoto(result) {
  const b = mealBatch;
  if (!b?.reading || b.path !== result.path) return;
  b.reading = false;
  const regions = result.regions || [];
  const rows = regions.map((r) => ({ ...regionDraft(r), reference: true }));
  if (!b.rows.length && !b.touched && drawer !== 'basketSearch' && drawer !== 'batchPick') b.rows = rows;
  else b.moreLocal = rows;
  if (canRecordPhoto(b, regions)) return saveBatchItems(b, b.rows.map(batchItem), true);
  photoDraftReady(b);
}
function extraPhotoParts() {
  const b = mealBatch;
  sheet(
    '只补漏掉的食物',
    b.moreLocal
      .map((x, i) =>
        dailyRow(
          'add',
          x.name || foodGroups[x.group] || '待确认',
          x.name ? '添加并核对分量' : '加入清单后选择菜名',
          `addPhotoPart(${i})`
        )
      )
      .join(''),
    'batchDetail'
  );
}
function addPhotoPart(i) {
  const b = mealBatch,
    r = b.moreLocal.splice(i, 1)[0];
  if (!r) return;
  b.touched = true;
  b.rows.push(r);
  batchSheet();
}
function basketPhoto() {
  const b = mealBatch;
  const boxes = b.rows
    .map((r, i) =>
      (r.boxes || (r.box ? [r.box] : []))
        .map(
          (box) =>
            `<div class="regionBox" style="left:${box[0] * 100}%;top:${box[1] * 100}%;width:${(box[2] - box[0]) * 100}%;height:${(box[3] - box[1]) * 100}%"><b>${i + 1}</b></div>`
        )
        .join('')
    )
    .join('');
  sheet(
    '对照照片',
    `<div class="regionPhoto"><img alt="本餐照片" src="${esc(b.path)}">${boxes}</div>` +
      button('返回清单', 'batchSheet()', 'primary wide'),
    'batchImage'
  );
}
function batchSheet() {
  const b = mealBatch;
  if (!b) return;
  if (drawer === 'batch') b.scroll = document.querySelector('.flow-scroll')?.scrollTop || 0;
  persistBasket();
  const list = b.rows.map(mealRow).join('');
  const items = b.rows.map(batchItem).filter(Boolean),
    need = b.rows.length - items.length;
  const image = b.path
    ? `<button class="basketPic" onclick="basketPhoto()"><img src="${esc(b.path)}" alt="本餐照片"><span>${ic('zoom_in')}对照原图</span></button><div id="aiStrip" aria-live="polite">${aiStrip()}</div>`
    : '';
  fullSheet(
    (b.replaces ? '调整' : '核对') + slots[b.slot],
    orderFields(b) +
      image +
      planPhotoShortcut(b) +
      (b.moreLocal?.length ? button('检查本机识别的其他区域', 'extraPhotoParts()', 'link wide') : '') +
      dailyHead(`这餐有 ${b.rows.length} 项`, '补食物', 'basketSearch()') +
      list +
      (need ? '<p class="note">待确认的食物暂未计入。</p>' : '') +
      `<div class="split">${button(shortDay(b.day) + ' ' + esc(b.time) + ' · ' + slots[b.slot] + ic('expand_more'), 'batchMetadata()', 'link')}${b.rows.length > 1 ? button('合并菜品', 'batchMergeSheet()', 'link') : ''}</div>` +
      button(
        '放弃这份草稿',
        `sheet('放弃这份草稿？',button('放弃草稿','discardBasket()','danger wide')+button('继续编辑','batchSheet()','secondary wide'),'batchDetail')`,
        'link wide'
      ),
    'batch',
    {
      footer: `<div class="split"><div><small>${need ? '已确认小计' : '整餐估算'}</small><b>${round(sum(items, 'k'))} 千卡</b></div>${button(need ? '核对 ' + need + ' 项' : items.length ? (b.replaces ? '更新' : '保存') + slots[b.slot] : '选择食物', 'batchCommit()', 'primary')}</div>`,
    }
  );
  document.querySelector('.flow-scroll').scrollTop = b.scroll || 0;
}
function removeBasket(i) {
  const b = mealBatch,
    [row] = b.rows.splice(i, 1);
  b.touched = true;
  batchSheet();
  offerUndo('已移除一项', () => {
    if (b !== mealBatch || drawer !== 'batch') return;
    b.rows.splice(i, 0, row);
    batchSheet();
  });
}
function batchMetadata() {
  const b = mealBatch;
  sheet(
    '餐次与时间',
    selectBox(
      'basketSlot',
      '餐次',
      slots.map((x, i) => [i, x]),
      b.slot
    ) +
      textLabel('时间', 'basketTime', b.time, 'time') +
      button(
        '确定',
        `if($('basketTime').value){mealBatch.touched=true;mealBatch.time=$('basketTime').value;mealBatch.slot=Number($('basketSlot').value);batchSheet()}`,
        'primary wide'
      ),
    'batchMeta'
  );
}
function basketDetail(i, continueReview = false) {
  const r = mealBatch.rows[i];
  if (mealBatch.path && r.group != null && !r.custom) return reviewPhotoArea(i, continueReview);
  sheet(
    r.name || '确认第 ' + (i + 1) + ' 项',
    r.suggestions
      .filter((x) => x.idx != null && x.idx !== r.idx)
      .slice(0, 4)
      .map((x) => dailyRow('restaurant', x.name, '', `basketReplace(${i},${x.idx})`))
      .join('') +
      dailyRow(
        'search',
        '换成其他食物',
        r.manual ? '保留 ' + r.g + ' 克' : '在食物库中查找',
        `basketSearch(${i})`
      ) +
      (batchItem(r) ? dailyRow('tune', '修改份量', portionText(r.idx, r.g), `basketUnits(${i})`) : '') +
      dailyRow('edit', r.custom ? '修改自定义食物' : '按已知热量自定义', '', `batchCustom(${i})`),
    'batchDetail'
  );
}
function basketUnits(i) {
  const r = mealBatch.rows[i],
    [g, u] = r.idx == null ? [r.baseG, '份'] : measure(r.idx);
  const choices = [0.5, 1, 1.5, 2]
    .map((n) =>
      button(
        (n === 0.5 ? '半' : n) + u,
        `$('portionG').value=${round(g * n, 1)};previewPortion(${i})`,
        'chip'
      )
    )
    .join('');
  sheet(
    escFood(i) + '的份量',
    `<p class="note">1 ${u}约 ${g} 克，按实际份量调整</p><div class="pills">${choices}</div>` +
      textLabel(
        '实际吃下的克数',
        'portionG',
        r.g,
        'number',
        `min="0.1" max="10000" step="0.1" inputmode="decimal" oninput="previewPortion(${i})"`
      ) +
      `<p id="portionK" class="note" aria-live="polite"></p>` +
      button('确定份量', `changePortion(${i})`, 'primary wide'),
    'batchUnits'
  );
  previewPortion(i);
}
function escFood(i) {
  return mealBatch.rows[i].name || '这一项';
}
function previewPortion(i) {
  const r = mealBatch.rows[i],
    g = Number($('portionG').value);
  $('portionK').textContent =
    g >= 0.1 && g <= 10000
      ? '这份约 ' + round((batchItem(r).k / r.g) * g) + ' 千卡'
      : '请填写 0.1 至 10000 克';
}
function scaleBatchRow(r, g) {
  if (!Number.isFinite(g) || g < 0.1 || g > 10000) return false;
  const amount = round(g, 1);
  if (r.custom) {
    const projected = round((r.baseK * amount) / r.baseG, 1);
    if (!Number.isFinite(projected) || projected < 0 || projected > 100000) return false;
    if (!r.baseMacros)
      r.baseMacros = Object.fromEntries(macroKeys.map((key) => [key, (Number(r[key] || 0) * r.baseG) / r.g]));
    for (const key of macroKeys) r[key] = round((r.baseMacros[key] * amount) / r.baseG, 1);
    r.k = projected;
  }
  r.manual = true;
  r.reference = false;
  r.g = amount;
  return true;
}
function changePortion(i) {
  const g = Number($('portionG').value);
  if (!Number.isFinite(g) || g < 0.1 || g > 10000) return toast('请填写 0.1 至 10000 克');
  if (!scaleBatchRow(mealBatch.rows[i], g)) return toast('请核对食物的热量和分量');
  mealBatch.touched = true;
  batchSheet();
}
function basketReplace(i, id) {
  const r = mealBatch.rows[i];
  const reference = !batchItem(r) && !r.manual && !!mealBatch.path && !$('basketQuery')?.value;
  mealBatch.touched = true;
  const g = batchItem(r) || r.manual || r.vision ? r.g : queryGrams(id, $('basketQuery')?.value || '');
  Object.assign(r, {
    idx: id,
    name: FOODS[id][0],
    g,
    manual: true,
    vision: false,
    custom: false,
    visionKcal: false,
    reference,
    pending: false,
  });
  batchSheet();
}
function basketSearch(i = -1) {
  basketQueue.clear();
  basketTarget = i;
  basketFilter = 0;
  fullSheet(
    i < 0 ? (mealBatch.order ? '实际买了什么' : '选食物') : '换一道菜',
    `<div class="basketFind"><input id="basketQuery" type="search" placeholder="试试半碗米饭、两个鸡蛋" maxlength="320" aria-label="搜索食物" autocomplete="off" oninput="drawMatches()"><div id="foodFilter"></div></div><div id="customDishAction">${button(ic('edit') + (mealBatch.order ? ' 自填菜名和热量' : ' 录入包装热量或自定义食物'), 'basketCustom()', 'link')}</div><div id="foodList"></div>`,
    'basketSearch',
    { footer: '<div id="basketFoot"></div>' }
  );
  drawMatches();
}
function basketCustom() {
  if (basketTarget < 0 && basketQueue.size) {
    flushQueue();
    persistBasket();
  }
  const i =
    basketTarget < 0
      ? mealBatch.rows.push({
          ...regionDraft({ group: 0, labels: [] }),
          name: $('basketQuery').value.trim(),
          pending: true,
        }) - 1
      : basketTarget;
  batchCustom(i);
}
function drawMatches() {
  const q = $('basketQuery').value;
  const multi = basketTarget < 0 && renderMealText(q);
  $('customDishAction').hidden = multi;
  if (multi) return;
  const ids = searchDatabase(q, basketFilter).ids;
  $('foodFilter').innerHTML = [recentIndices().length ? '最近吃过' : '常见食物', '常吃收藏', '全部']
    .map((n, i) =>
      button(
        n,
        `basketFilter=${i};$('basketQuery').value='';drawMatches()`,
        !q && basketFilter === i ? 'selected' : ''
      )
    )
    .join('');
  const repeat = !q && basketFilter === 0 ? repeatMealRow() : '';
  const rows = ids
    .map((i) => {
      const f = FOODS[i],
        picked = basketQueue.has(i),
        r = mealBatch.rows[basketTarget];
      const g = r && (batchItem(r) || r.manual || r.vision) ? r.g : basketQueue.get(i) || queryGrams(i, q);
      return button(
        dotIcon(basketTarget >= 0 ? 'swap_horiz' : picked ? 'done' : 'add', picked ? '' : 'blue') +
          brief(f[0], portionText(i, g)) +
          `<small>${picked ? '已选' : '约 ' + round((f[1] * g) / 100) + ' 千卡'}</small>`,
        `queueFood(${i},${g})`,
        'dailyRow'
      );
    })
    .join('');
  $('foodList').innerHTML =
    repeat +
    (rows ||
      (!q && basketFilter === 1
        ? '<p class="note">收藏的食物和记过两次以上的食物会出现在这里。</p>'
        : '<p class="note">没找到这道菜，可以换个叫法或按食材添加。</p>'));
  $('basketFoot').innerHTML =
    basketTarget >= 0
      ? button('返回清单', 'batchSheet()', 'secondary wide')
      : `<div class="split"><div><b>已选 ${basketQueue.size} 项</b><small>${basketQueue.size ? '约 ' + round([...basketQueue].reduce((v, [i, g]) => v + (g * FOODS[i][1]) / 100, 0)) + ' 千卡' : '支持连续多选'}</small></div><button class="primary" onclick="addQueue()" ${basketQueue.size ? '' : 'disabled'}>加入${slots[mealBatch.slot]}</button></div>`;
}
function queueFood(i, g) {
  if (basketTarget >= 0) {
    basketReplace(basketTarget, i);
    return;
  }
  if (basketQueue.has(i)) basketQueue.delete(i);
  else basketQueue.set(i, g);
  drawMatches();
}
function addQueue() {
  if (drawer !== 'basketSearch' || !basketQueue.size) return;
  flushQueue();
  batchSheet();
}
function flushQueue() {
  for (const [idx, g] of basketQueue) {
    mealBatch.rows.push({ idx, g, name: FOODS[idx][0], group: 0, suggestions: [], manual: true });
  }
  basketQueue.clear();
}

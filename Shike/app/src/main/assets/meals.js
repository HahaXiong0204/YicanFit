'use strict';
let draft = null;
function mealList(slot) {
  const list = meals().filter((x) => x.slot === slot);
  if (!list.length) {
    startMeal(slot);
    return;
  }
  sheet(
    slots[slot] + '记录',
    '<p class="note">' +
      shortDay(day) +
      ' · 约 ' +
      round(sum(list, 'k')) +
      ' 千卡</p>' +
      orderNotes(list) +
      '<div class="group">' +
      list
        .map((x) =>
          button(
            (x.photo ? '<img class="foodthumb" src="' + esc(x.photo) + '" alt="餐食照片">' : '') +
              '<span class="grow"><b>' +
              esc(x.name) +
              '</b><small>' +
              esc(x.time) +
              ' · ' +
              x.g +
              ' g · 约 ' +
              round(x.k) +
              ' 千卡</small></span>' +
              ic('edit'),
            "editMeal('" + x.id + "')",
            'foodrow'
          )
        )
        .join('') +
      '</div>' +
      button('添加食物', 'startMeal(' + slot + ')', 'primary wide'),
    'mealList'
  );
}
function startMeal(slot = slotNow()) {
  newBasket(slot);
}
function editMeal(id) {
  const m = state.meals.find((x) => x.id === id);
  if (!m) return;
  draft = {
    day: m.day,
    slot: m.slot,
    time: m.time,
    idx: m.idx ?? null,
    name: m.name,
    g: m.g,
    k: m.k,
    p: m.p,
    c: m.c,
    f: m.f,
    photo: m.photo,
    labels: [],
    edit: id,
    custom: m.idx == null,
  };
  mealEditor();
}
function photoMenu() {
  sheet(
    '拍照记餐',
    '<div class="feature"><img src="bento_box.png" alt=""><div class="front"><h2>整餐拍，一起记</h2><div class="tiny">拍全菜和主食，识别后逐项核对。</div></div></div>' +
      (mealBatch
        ? button('继续核对 ' + shortDay(mealBatch.day) + ' 的餐照', 'batchSheet()', 'primary wide')
        : '') +
      button(ic('photo_camera') + ' 打开相机', 'openCamera(true)', 'primary wide') +
      button(ic('photo_library') + ' 从相册选择', 'openCamera(false)', 'secondary wide') +
      '<div class="group photo-settings">' +
      button(
        '<span>' + ic('auto_awesome') + ' 视觉 AI 设置</span>' + ic('chevron_right'),
        'openMealAiSettings()',
        'listrow'
      ) +
      '</div>'
  );
}
function takePhoto(camera, requestedSlot = null) {
  if (photoPending) return;
  if (!bridge && typeof window.demoPhoto !== 'function') return toast('请在安卓版中打开相机。');
  beginPhoto(camera, requestedSlot);
  if (bridge) bridge.photo(camera);
  else window.demoPhoto(camera);
}
function chooseFood(i) {
  draft.idx = i;
  draft.name = FOODS[i][0];
  draft.g = draft.edit && draft.g > 0 ? draft.g : queryGrams(i, $('query')?.value || '');
  draft.custom = false;
  mealEditor();
}
function customFood() {
  draft.custom = true;
  draft.idx = null;
  draft.name = $('query')?.value.trim() || draft.name || '';
  draft.g = 100;
  draft.k = '';
  draft.p = draft.c = draft.f = '';
  mealEditor();
}
function searchResults() {
  const q = $('query').value;
  $('results').innerHTML =
    findFoods(q)
      .map((i) =>
        button(
          '<b>' + esc(FOODS[i][0]) + '</b><small>每 100 g 约 ' + round(FOODS[i][1]) + ' 千卡</small>',
          'chooseFood(' + i + ')',
          'result'
        )
      )
      .join('') || '<p class="note">食物库里没有匹配项。可以按包装标签自定义。</p>';
}
function toggleStar() {
  const i = draft.idx;
  state.stars = state.stars.includes(i) ? state.stars.filter((x) => x !== i) : [i, ...state.stars];
  if (!save()) return;
  mealEditor();
}
function textLabel(text, id, value, type = 'number', extra = '') {
  return (
    '<label>' +
    text +
    '<input id="' +
    id +
    '" type="' +
    type +
    '" value="' +
    esc(value ?? '') +
    '" ' +
    extra +
    '></label>'
  );
}
function syncDraft() {
  if (!draft) return;
  const g = $('grams');
  if (g) draft.g = Number(g.value);
  if ($('when')) draft.time = $('when').value;
  if ($('slot')) draft.slot = Number($('slot').value);
}
function macroInputs(prefix, row) {
  return (
    '<div class="row macro-inputs">' +
    macroKeys
      .map((key, i) =>
        textLabel(
          ['蛋白质', '碳水', '脂肪'][i] + '（g）',
          prefix + key,
          row[key] ?? '',
          'number',
          'min="0" max="10000" step="0.1" inputmode="decimal" placeholder="选填"'
        )
      )
      .join('') +
    '</div>'
  );
}
// Use a stable reference per nutrient to avoid compounding rounding errors.
// A manual override becomes the new reference at the displayed weight.
function bindPortionScaling(gramsID, prefix) {
  const weight = $(gramsID);
  const cells = ['K', ...macroKeys].map((key) => $(prefix + key));
  const refs = new Map();
  function remember(field) {
    const grams = weight.valueAsNumber,
      x = field.valueAsNumber;
    if (grams > 0 && Number.isFinite(x) && x >= 0) refs.set(field, { grams, x });
    else refs.delete(field);
  }
  for (const field of cells) {
    remember(field);
    field.addEventListener('input', () => remember(field));
  }
  weight.addEventListener('input', () => {
    const grams = weight.valueAsNumber;
    if (!(grams > 0 && grams <= 10000)) return;
    for (const [field, base] of refs) field.value = round((base.x * grams) / base.grams, 1);
  });
}
function mealEditor() {
  let inner = '';
  if (draft.photo) inner += '<img class="photo" src="' + esc(draft.photo) + '" alt="本餐照片">';
  if (draft.labels.length && draft.idx == null && !draft.custom) {
    inner +=
      '<h3>可能是这些菜</h3><div class="pills">' +
      draft.labels
        .map((n, j) => {
          const i = foodIndex(n);
          return button(
            esc(i !== undefined ? FOODS[i][0] : dishNames[n.toLowerCase()] || n),
            'candidate(' + j + ')',
            'chip'
          );
        })
        .join('') +
      '</div><p class="note">请核对候选名称，也可以直接搜索。</p>';
  }
  if (draft.idx == null && !draft.custom) {
    inner +=
      '<label>搜索食物<input id="query" placeholder="试试米饭、鸡蛋或英文名称" autocomplete="off" oninput="searchResults()"></label><div id="results" class="searchresults"></div>' +
      button('自定义食物或录入包装热量', 'customFood()', 'secondary wide');
    sheet('添加' + slots[draft.slot], inner, 'meal');
    searchResults();
    return;
  }
  if (draft.custom) {
    inner +=
      textLabel('食物名称', 'customName', draft.name, 'text', 'maxlength="100"') +
      textLabel(
        '这份食物的热量（千卡）',
        'customK',
        draft.k,
        'number',
        'min="0" step="0.1" inputmode="decimal"'
      ) +
      macroInputs('custom', draft);
  } else {
    const v = FOODS[draft.idx];
    inner +=
      '<div class="split"><div><h3>' +
      esc(v[0]) +
      '</h3><small class="micro">' +
      (String(v[7]).startsWith('HK-CFS')
        ? '香港食物安全中心'
        : v[7] === 'estimate-meat-roll'
          ? '肉馅肠粉参考估值'
          : v[7] === 'estimate'
            ? '家常做法估值'
            : 'USDA 食品成分数据') +
      ' · 每 100 g 约 ' +
      round(v[1]) +
      ' 千卡</small></div>' +
      glyph(
        state.stars.includes(draft.idx) ? 'star' : 'star_border',
        'toggleStar()',
        state.stars.includes(draft.idx) ? '取消收藏' : '收藏食物'
      ) +
      '</div>';
  }
  inner +=
    textLabel(
      '实际吃下的重量（g）',
      'grams',
      draft.g,
      'number',
      'step="0.1" min="0.1" oninput="syncDraft();showEstimate()"'
    ) +
    (!draft.custom
      ? '<div class="pills">' +
        [0.5, 1, 1.5, 2].map((n) => button(n + ' 份', 'portion(' + n + ')', 'chip')).join('') +
        '</div><div id="estimate" class="note"></div>'
      : '') +
    '<div class="row"><label>餐次<select id="slot" onchange="syncDraft()">' +
    slots
      .map(
        (n, i) => '<option value="' + i + '" ' + (i === draft.slot ? 'selected' : '') + '>' + n + '</option>'
      )
      .join('') +
    '</select></label>' +
    textLabel('时间', 'when', draft.time, 'time', 'onchange="syncDraft()"') +
    '</div>' +
    button('保存到日记', 'commitMeal()', 'primary wide') +
    button('重新选食物', 'resetFood()', 'secondary wide') +
    (draft.edit ? button('删除这条记录', 'confirmRemove()', 'danger wide') : '');
  sheet(draft.edit ? '编辑餐食' : '确认这份食物', inner, 'meal');
  if (draft.custom) bindPortionScaling('grams', 'custom');
  showEstimate();
}
function candidate(j) {
  const n = draft.labels[j],
    i = foodIndex(n);
  if (i !== undefined) {
    chooseFood(i);
    return;
  }
  $('query').value = n;
  searchResults();
  toast('请选择匹配的食物成分，或自定义这一餐。');
}
function resetFood() {
  syncDraft();
  draft.idx = null;
  draft.custom = false;
  mealEditor();
}
function portion(n) {
  $('grams').value = round(FOODS[draft.idx][5] * n, 1);
  syncDraft();
  showEstimate();
}
function showEstimate() {
  if (!$('estimate')) return;
  const x = estimate(draft.idx, draft.g);
  $('estimate').textContent =
    '这份约 ' + round(x.k) + ' 千卡 · 蛋白质 ' + x.p + ' g · 碳水 ' + x.c + ' g · 脂肪 ' + x.f + ' g';
}
function commitMeal() {
  syncDraft();
  if (!(draft.g > 0 && draft.g <= 10000) || !draft.time) {
    toast('请填写有效的重量和用餐时间。');
    return;
  }
  let item;
  if (draft.custom) {
    const name = $('customName').value.trim(),
      k = $('customK').value.trim();
    if (!name || k === '' || Number(k) < 0 || Number(k) > 100000) {
      toast('请输入名称和这份食物的热量。');
      return;
    }
    item = { name, g: draft.g, k: Number(k), idx: null };
    for (const key of macroKeys) {
      const v = Number($('custom' + key).value);
      if (v < 0 || v > 10000) {
        toast('请核对营养素数值。');
        return;
      }
      item[key] = v;
    }
  } else item = estimate(draft.idx, draft.g);
  const record = newMeal(item, draft.slot, draft.photo, draft.time);
  if (draft.edit) {
    record.day = draft.day;
    record.id = draft.edit;
    const original = state.meals.find((x) => x.id === draft.edit);
    if (original?.mealGroup) record.mealGroup = original.mealGroup;
    if (original?.order) record.order = original.order;
    if (original?.fromGuide && original.slot === record.slot) record.fromGuide = true;
  }
  state.meals = state.meals.filter((x) => x.id !== record.id).concat(record);
  if (!save()) return;
  shut();
  render();
  if (draft.edit) mealLogAt(record.day, record.slot);
  toast('已更新' + slots[draft.slot]);
}
function confirmRemove() {
  const id = draft.edit;
  sheet(
    '删除这条餐食？',
    '<p>' +
      esc(draft.name) +
      '</p>' +
      button('确认删除', "removeMeal('" + id + "')", 'danger wide') +
      button('保留记录', "editMeal('" + id + "')", 'secondary wide')
  );
}
function removeMeal(id) {
  const previous = state.meals.find((x) => x.id === id);
  if (!previous) return;
  const pos = state.meals.indexOf(previous);
  state.meals.splice(pos, 1);
  if (!save()) return;
  shut();
  render();
  if (meals(previous.day).some((x) => x.slot === previous.slot)) mealLogAt(previous.day, previous.slot);
  offerUndo('已删除' + previous.name.slice(0, 12), () => {
    state.meals.splice(pos, 0, previous);
    if (save()) {
      render();
      if (drawer === 'mealList') mealLogAt(previous.day, previous.slot);
    }
  });
}
function offerMealUndo(group, label) {
  const snapshot = () => JSON.stringify(state.meals.filter((x) => x.mealGroup === group));
  const saved = snapshot();
  offerUndo(label, () => {
    if (snapshot() !== saved) return toast('该餐记录已修改，请在实际饮食中调整');
    state.meals = state.meals.filter((x) => x.mealGroup !== group);
    if (save()) {
      if (drawer === 'mealList' || drawer === 'guideMeal') shut();
      render();
      toast('已撤销，原有记录已保留');
    }
  });
}

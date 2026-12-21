'use strict';
let mealBatch = null;
let batchMergeFood = null;
const foodGroups = [
  '待确认',
  '绿叶菜',
  '茎类蔬菜',
  '根茎蔬菜',
  '蔬菜',
  '水果',
  '肉类',
  '禽肉',
  '鱼虾海鲜',
  '鸡蛋',
  '豆类或坚果',
  '面包或面点',
  '米饭或谷物',
  '面条或米粉',
  '薯类',
  '主食',
  '汤羹',
  '香草调料',
  '乳制品',
  '零食',
  '甜点',
  '饮品',
  '油或酱汁',
  '',
  '',
  '其他食物',
];
const groupChoices = [
  [],
  ['菠菜', '生菜', '水煮小白菜', '水煮卷心菜', '蔬菜沙拉（无酱）'],
  ['西兰花', '花菜', '豆芽'],
  ['胡萝卜', '水煮莲藕', '水煮白萝卜', '水煮南瓜'],
  [
    '四季豆',
    '荷兰豆',
    '番茄',
    '黄瓜',
    '香菇',
    '西兰花',
    '鱼香茄子',
    '水煮秋葵',
    '水煮芦笋',
    '水煮白蘑菇',
    '水煮茄子',
  ],
  ['苹果', '香蕉', '梨', '草莓', '蓝莓', '西瓜', '葡萄', '牛油果', '芒果', '猕猴桃', '橙子', '菠萝', '油桃'],
  ['烤牛排', '烤猪排', '烤牛肉', '烤羊腿'],
  ['鸡胸肉', '烤鸡腿肉（去皮）', '烤鸡翅肉（去皮）', '烤鸭', '宫保鸡丁'],
  ['虾仁', '三文鱼', '金枪鱼', '烤大西洋鳕鱼', '水煮蛤蜊肉'],
  ['水煮鸡蛋', '炒鸡蛋', '煎蛋', '番茄炒蛋'],
  [
    '毛豆',
    '北豆腐',
    '嫩豆腐',
    '花生',
    '杏仁',
    '核桃',
    '麻婆豆腐',
    '鹰嘴豆（熟）',
    '黑芸豆（熟）',
    '红小豆（熟）',
    '小扁豆（熟）',
  ],
  [
    '全麦面包',
    '馒头',
    '白面包',
    '三明治',
    '披萨（参考做法）',
    '小笼包',
    '饺子',
    '汉堡',
    '肉包',
    '原味贝果',
    '全麦餐包',
  ],
  [
    '白米饭',
    '糙米饭',
    '藜麦饭（熟）',
    '小米饭（熟）',
    '糯米饭（熟）',
    '杂粮粥',
    '蛋炒饭',
    '海南鸡饭',
    '咖喱鸡饭',
    '扬州炒饭',
    '寿司',
    '牛肉青菜盖饭',
  ],
  ['荞麦面', '米粉', '意大利面（熟）', '鸡蛋面（熟）', '番茄意面', '牛肉面', '炸酱面', '炒面'],
  ['土豆', '红薯', '芋头（熟）'],
  ['玉米', '春卷', '煎饼果子'],
  ['蔬菜汤', '酸辣汤', '馄饨汤'],
  [],
  ['原味酸奶', '纯牛奶', '切达奶酪'],
  [],
  [],
  ['豆浆（无糖）', '绿茶', '黑咖啡', '橙汁', '奶茶', '纯牛奶'],
  ['橄榄油', '黄油'],
  [],
  [],
  [],
];
const photoAliases = {
  牛排: '烤牛排',
  烤肋眼牛排: '烤牛排',
  菲力牛排: '烤牛排',
  猪排: '烤猪排',
  'roast beef': '烤牛肉',
  steak: '烤牛排',
  胡萝卜: '胡萝卜',
  'green beans': '四季豆',
  'snow peas': '荷兰豆',
  carrot: '胡萝卜',
  rice: '白米饭',
  quinoa: '藜麦饭（熟）',
  'cooked quinoa': '藜麦饭（熟）',
  'mashed potato': '土豆',
};
function regionDraft(region) {
  const suggestions = [];
  for (const label of region.labels || []) {
    const translated = dishNames[label.toLowerCase()] || label;
    const idx =
      byName.get(photoAliases[translated] || photoAliases[label.toLowerCase()]) ??
      foodIndex(label) ??
      foodIndex(translated);
    suggestions.push({ name: idx != null ? FOODS[idx][0] : translated, idx });
  }
  const refs = (groupChoices[region.group] || [])
    .map((n) => ({ name: n, idx: byName.get(n) }))
    .filter((x) => x.idx != null);
  const agrees = (x) => refs.some((ref) => ref.idx === x.idx);
  const match = suggestions.find((x) => x.idx != null && (!refs.length || agrees(x)));
  const idx = match?.idx ?? null;
  const ranked = refs.length ? [...suggestions.filter(agrees), ...refs] : suggestions;
  return {
    box: region.box,
    group: region.group,
    suggestions: ranked.filter((x, i) => ranked.findIndex((y) => x.name === y.name) === i),
    idx,
    name: idx != null ? FOODS[idx][0] : refs.length ? '' : suggestions[0]?.name || '',
    g: idx == null ? 100 : FOODS[idx][5],
  };
}
function startBatch(v) {
  const context = photoContext;
  forgetCamera();
  parkMealDraft();
  mealBatch = {
    day,
    slot: mealSlotAt(day),
    time: clock(),
    draftId: uid(),
    ...context,
    path: v.path,
    reading: !!v.reading,
    rows: (v.regions || []).map(regionDraft),
  };
  batchSheet();
}
function batchItem(r) {
  if (r.idx != null) return { ...estimate(r.idx, r.g), name: r.name };
  if (r.custom) return { idx: null, name: r.name, g: r.g, k: r.k, p: r.p || 0, c: r.c || 0, f: r.f || 0 };
  return null;
}
function batchMergeSheet() {
  batchMergeFood = null;
  const rows = mealBatch.rows
    .map(
      (r, i) =>
        '<label><input type="checkbox" name="mergePart" value="' +
        i +
        '"> ' +
        (i + 1) +
        '　' +
        esc(r.name || foodGroups[r.group] || '待选食物') +
        '</label>'
    )
    .join('');
  sheet(
    '合成一道菜',
    '<p class="note">勾选属于同一道菜的区域。例如番茄和鸡蛋可以合为番茄炒蛋。只填写自己吃下的整道菜重量。</p>' +
      rows +
      '<label>合并后的菜名<input id="mergeQuery" oninput="batchMergeSearch()" placeholder="例如 番茄炒蛋"></label><div id="mergeResults" class="searchresults"></div>' +
      textLabel('整道菜实际吃下的重量（g）', 'mergeG', '', 'number', 'min="0.1" max="10000" step="0.1"') +
      button('确认合并', 'batchMergeApply()', 'primary wide') +
      button('返回清单', 'batchSheet()', 'secondary wide'),
    'batchMerge'
  );
  batchMergeSearch();
}
function batchMergeSearch() {
  batchMergeFood = null;
  $('mergeResults').innerHTML =
    findFoods($('mergeQuery').value)
      .slice(0, 8)
      .map((k) => button(esc(FOODS[k][0]), 'batchMergeSelect(' + k + ')', 'result'))
      .join('') || '<p class="note">可以搜索主要食材作为参考。</p>';
}
function batchMergeSelect(k) {
  batchMergeFood = k;
  $('mergeQuery').value = FOODS[k][0];
  $('mergeResults').textContent = '所选参考每 100 g 约 ' + round(FOODS[k][1]) + ' 千卡';
}
function batchMergeApply() {
  const indices = Array.from(document.querySelectorAll('input[name="mergePart"]:checked'), (el) =>
    Number(el.value)
  );
  const g = Number($('mergeG').value),
    idx = batchMergeFood;
  if (indices.length < 2 || idx == null || !(g > 0 && g <= 10000)) {
    toast('请至少勾选两项，点选菜名并填写整份重量。');
    return;
  }
  const b = mealBatch,
    boxes = indices.flatMap((i) => b.rows[i].boxes || (b.rows[i].box ? [b.rows[i].box] : []));
  const merged = {
    ...regionDraft({ group: 0, labels: [] }),
    manual: true,
    boxes,
    idx,
    name: FOODS[idx][0],
    g,
  };
  b.rows = b.rows.flatMap((row, i) => (i === indices[0] ? [merged] : indices.includes(i) ? [] : [row]));
  batchSheet();
}
function batchCustom(i) {
  const row = mealBatch.rows[i],
    name = $('basketQuery')?.value.trim() || row.name;
  const values = row.custom ? row : {};
  sheet(
    '自定义这道菜',
    textLabel('菜名', 'bcName', name, 'text', 'maxlength="90"') +
      textLabel('这份重量（g）', 'bcG', row.g || 100, 'number', 'min="0.1" step="0.1" inputmode="decimal"') +
      textLabel('这一份热量（千卡）', 'bcK', values.k, 'number', 'min="0" step="0.1" inputmode="decimal"') +
      '<details class="meal-macros" ' +
      (macroKeys.some((key) => values[key]) ? 'open' : '') +
      '><summary>营养成分（选填）</summary>' +
      macroInputs('bc', values) +
      '</details>' +
      button('更新本餐清单', 'batchUseCustom(' + i + ')', 'primary wide') +
      button('返回清单', 'returnToBatch()', 'secondary wide'),
    'batchPick'
  );
  bindPortionScaling('bcG', 'bc');
}
function batchUseCustom(i) {
  const name = $('bcName').value.trim(),
    g = Number($('bcG').value),
    raw = $('bcK').value,
    k = Number(raw);
  if (!name || !raw || !(g > 0 && g <= 10000) || !(k >= 0 && k <= 100000)) {
    toast('请核对菜名、重量和热量。');
    return;
  }
  const macros = Object.fromEntries(macroKeys.map((key) => [key, Number($('bc' + key).value)]));
  if (Object.values(macros).some((v) => !Number.isFinite(v) || v < 0 || v > 10000))
    return toast('请核对营养素数值。');
  Object.assign(mealBatch.rows[i], {
    idx: null,
    manual: true,
    custom: true,
    name,
    g,
    k,
    ...macros,
    baseMacros: macros,
    baseG: g,
    baseK: k,
    pending: false,
    vision: false,
    visionKcal: false,
  });
  mealBatch.touched = true;
  batchSheet();
}
function batchCommit() {
  const b = mealBatch;
  if (!b || drawer !== 'batch') return;
  const items = b.rows.map(batchItem);
  if (!b.time) {
    batchMetadata();
    return;
  }
  if (!items.length) {
    basketSearch();
    return;
  }
  const bad = items.findIndex((x) => !x || !(x.g > 0 && x.g <= 10000));
  if (bad >= 0) {
    basketDetail(bad, true);
    return;
  }
  if (b.order && b.order.cost !== '' && !/^\d{1,4}(\.\d{1,2})?$/.test(String(b.order.cost)))
    return toast('请核对实付金额');
  saveBatchItems(b, items);
}

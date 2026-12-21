'use strict';

// Only split explicit lists, not dish names such as 番茄炒鸡蛋 or English USDA descriptions.
function readMealText(raw, allowSingle = false) {
  const parts = raw
    .trim()
    .replace(/(\d),(?=\d{3}(?:克|g|公斤|千克|kg))/gi, '$1')
    .split(/[，、+＋;；,\n]/)
    .map((x) => x.trim())
    .filter(Boolean);
  if (parts.length < (allowSingle ? 1 : 2) || !/[\u3400-\u9fff]/.test(raw)) return [];
  return parts.map((text) => {
    const q = text.toLowerCase();
    const amount = q.match(quantityRe);
    const name = q.replace(quantityRe, '').trim();
    const index = byName.get(chineseFoodName(name)) ?? byName.get(aliases[name]);
    const grams = index != null ? parsedPortion(index, amount) : null;
    if (grams != null) {
      return {
        idx: index,
        name: FOODS[index][0],
        g: grams,
        manual: true,
        reference: !amount,
        suggestions: [],
      };
    }
    // An unrecognised dish or incompatible unit stays visible until the user confirms it.
    const ids = name ? searchDatabase(name).ids.slice(0, 4) : [];
    const knownWeight = amount && weightFactors[amount[2].toLowerCase()] ? parsedPortion(null, amount) : null;
    return {
      idx: null,
      name: text,
      g: knownWeight || 100,
      manual: !!knownWeight,
      suggestions: ids.map((idx) => ({ idx, name: FOODS[idx][0] })),
    };
  });
}
function renderMealText(raw) {
  const rows = readMealText(raw);
  if (!rows.length) return false;
  const pending = rows.filter((x) => x.idx == null).length;
  $('foodFilter').replaceChildren();
  $('foodList').innerHTML = rows
    .map(
      (r) =>
        `<div class="split parsed-item">${brief(r.name, r.idx == null ? '核对菜名和分量' : (r.reference ? '参考 ' : '') + portionText(r.idx, r.g))}<b>${r.idx == null ? '待确认' : round(batchItem(r).k) + ' 千卡'}</b></div>`
    )
    .join('');
  const count = rows.length + basketQueue.size;
  $('basketFoot').innerHTML =
    `<div class="split"><div><b>共 ${count} 项</b><small>${pending ? pending + ' 项待确认' : '可逐项调整分量'}</small></div>${button('核对清单', 'acceptMealText()', 'primary')}</div>`;
  return true;
}
function acceptMealText() {
  if (drawer !== 'basketSearch' || !mealBatch || basketTarget >= 0) return;
  const rows = readMealText($('basketQuery').value);
  if (!rows.length) return;
  flushQueue();
  mealBatch.rows.push(...rows);
  mealBatch.touched = true;
  batchSheet();
}

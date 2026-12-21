'use strict';
function conversationFoods(text) {
  // A trailing qualifier usually describes the preceding dish, not another plate.
  return text
    .replaceAll('腸粉', '肠粉')
    .replace(
      /肠粉[，,、]?(?:是|要的|吃的是)?(猪肉|瘦肉|叉烧|牛肉|肉末|肉馅|肉|虾仁|鲜虾|带子|罗汉斋)(?:馅儿?)?的?(?=$|[，,、。！!和+])/g,
      '$1肠粉'
    )
    .replace(/豆浆[，,、](?:是)?无糖的?/g, '无糖豆浆')
    .replace(/鸡蛋[，,、](?:是)?水煮的?/g, '水煮鸡蛋')
    .replace(/(?:吃|喝)的是/g, '吃了')
    .replace(/(?:来|买|点)了(?=.+(?:吃完|都吃|吃掉))/g, '吃了')
    .replace(/[，,、]\s*(?=(?:大概|约)?(?:半|一|两|\d+)(?:份|碗|克|g|杯|个)(?:左右)?[。！!]?$)/g, '')
    .replace(/(?:大概|约)(?=\d+克)|左右(?=$|[。!！])/g, '');
}
function buddyMealIntent(q) {
  return (
    /(?:吃了|吃完了|刚吃|喝了|记下|记一下|帮我记|记入|我吃的|记录了|吃的是|喝的是)/.test(q) &&
    !/没吃|没喝|还没|没有吃|没有喝|没记|计划|是不是|多少热量|了吗|已经记|不想记|怎么记|想吃|记录了什么|能吃|多吃了|过量|补偿|加练|运动|跑步|喝水|骑行|分析|评价|合适|热量|卡路里|可以不|应该|打算|假设|准备吃|不记录|别记|不要记/.test(
      q
    ) &&
    !askFirst.test(q)
  );
}
function buddyDraftCard(b) {
  return { kind: 'draft', d: b.day, s: b.slot, draftId: b.draftId, inline: true };
}
function buddyDraftMessage(b) {
  const unresolved = b.rows.filter((r) => !batchItem(r));
  if (unresolved.length) return '有一项需要确认：“' + unresolved[0].name + '”具体是什么？可以点下方修改。';
  const row = b.rows[0];
  if (b.rows.length === 1 && row.name === '肉肠粉') {
    return row.reference
      ? slots[b.slot] + '的肉肠粉先按一份估算。你吃了多少？'
      : '肉肠粉的份量更新好了。知道具体馅料的话也可以告诉我。';
  }
  if (b.rows.some((x) => x.reference)) return '没说份量的先按常见分量估算，和你吃的差不多吗？';
  return '这份' + slots[b.slot] + '整理好了，确认后记入。';
}
function buddyDraftTile(c, tap) {
  const b = mealDraftFor(c.d, c.s);
  if (!c.inline || !b || b.draftId !== c.draftId || lastBuddyCard() !== c) return '';
  const foods = b.rows.map(batchItem),
    ready = foods.length > 0 && foods.every(Boolean);
  const kcal = ready ? '约 ' + round(sum(foods, 'k')) + ' 千卡' : '待核对';
  const items = b.rows
    .slice(0, 4)
    .map(
      (r, i) =>
        `<li><span>${esc(r.name)}</span><span>${foods[i] ? esc(portionText(r.idx, r.g)) : '待确认'}</span></li>`
    )
    .join('');
  const first = b.rows[0];
  const amounts =
    ready && foods.length === 1 && first.idx != null
      ? [0.5, 1, 1.5]
          .map((n, i) =>
            tap(
              ['半份', '1 份', '1.5 份'][i],
              'portion' + i,
              first.g === measure(first.idx)[0] * n && !first.reference ? 'selected' : ''
            )
          )
          .join('')
      : '';
  const note = b.rows.some((r) => r.name === '肉肠粉')
    ? '肉馅按同类肠粉估算，酱料另计。'
    : b.rows.some((r) => r.buddyEstimate)
      ? '含 AI 估值，请按实际份量核对。'
      : b.rows.some((r) => r.reference)
        ? '含参考份量，可按实际情况调整。'
        : '';
  const duplicate = meals(b.day).some((x) => x.slot === b.slot);
  const commit = ready && !b.path && !b.replaces && !b.order && !duplicate;
  return `<section class="buddy-receipt buddy-review"><div class="receipt-sum"><small>${mealDraftTitle(b)} · 待确认</small><strong>${kcal}</strong></div>
    <ul>${items}</ul>${foods.length > 4 ? `<small>共 ${foods.length} 项</small>` : ''}
    ${note ? `<small>${note}</small>` : ''}${amounts ? `<div class="buddy-btns">${amounts}</div>` : ''}
    ${duplicate ? '<small>这餐已有记录，核对后再补记。</small>' : ''}
    <div class="buddy-btns">${tap(commit ? '修改' : '核对餐品', 'review')}${commit ? tap('确认记入', 'commit', 'bright') : ''}</div></section>`;
}
function onBuddyDraft(c, op) {
  const b = mealDraftFor(c.d, c.s);
  if (!c.inline || !b || b.draftId !== c.draftId || lastBuddyCard() !== c || busyAI || drawer) return;
  if (op === 'review') return reviewMealDraft(b);
  if (!activateMealDraft(b)) return;
  const items = b.rows.map(batchItem);
  if (op === 'commit') {
    if (
      !b.path &&
      !b.order &&
      !b.replaces &&
      b.time &&
      b.fromBuddy &&
      items.length &&
      items.every((r) => r && r.g > 0 && r.g <= 10000 && Number.isFinite(r.k) && r.k >= 0) &&
      !meals(b.day).some((x) => x.slot === b.slot)
    )
      return saveBatchItems(b, items);
    return reviewMealDraft(b);
  }
  if (!/^portion[012]$/.test(op) || items.length !== 1 || b.rows[0].idx == null) return;
  const row = b.rows[0],
    grams = measure(row.idx)[0] * [0.5, 1, 1.5][Number(op.slice(-1))];
  if (!scaleBatchRow(row, grams)) return;
  if (!persistBasket()) restoreMealDraftAfterError();
  render();
}
function refineBuddyDraft(q) {
  const c = lastBuddyCard();
  if (c?.kind !== 'draft' || !c.inline || askFirst.test(q)) return null;
  const b = mealDraftFor(c.d, c.s);
  if (!b || b !== mealBatch || b.draftId !== c.draftId || b.rows.length !== 1 || b.path || b.replaces)
    return null;
  const r = b.rows[0];
  const text = q
    .replace(/[。！!，, ]/g, '')
    .replace(/^(?:其实|我|才|是|只有|只|就|大概|大约|差不多|吃了|喝了|改成|改为|算)+/, '')
    .replace(/(?:只|就|才)?(?:吃了|喝了)(?=半|一|两|\d)/, '')
    .replace(/左右$/, '')
    .replace(/^一半$/, '半份');
  const match = text.match(quantityRe);
  const filling = text
    .replace(quantityRe, '')
    .match(/^(?:是)?(瘦肉|肉|猪肉|牛肉|叉烧|鲜虾|虾仁|带子|罗汉斋)(?:馅)?(?:的|肠粉)?$/);
  if (filling && /肠粉/.test(r.name)) {
    const id = foodIndex(filling[1] + '肠粉');
    if (id == null) return null;
    const grams = match ? parsedPortion(id, match) : r.idx != null ? r.g : measure(id)[0];
    if (!grams) return null;
    b.rows[0] = {
      idx: id,
      name: FOODS[id][0],
      g: grams,
      reference: !match && (r.idx == null || r.reference),
      manual: true,
      suggestions: [],
    };
  } else if (match && match[0] === text && batchItem(r)) {
    const grams = parsedPortion(r.idx, match);
    if (!grams || !scaleBatchRow(r, grams))
      return { text: '这个单位不太好换算，可以告诉我克数。', card: buddyDraftCard(b) };
  } else return null;
  cacheMealDraft();
  return { text: '已调整这份' + slots[b.slot] + '，还没记入。', card: buddyDraftCard(b) };
}
function retireBuddyDraft(id) {
  if (!id) return;
  state.messages = state.messages.filter((message) => {
    if (message.card?.draftId !== id) return true;
    if (!message.card.inline) return false;
    delete message.card;
    return true;
  });
}
function localReference(items) {
  return items.map((r) => {
    const food = batchItem(r);
    return food
      ? {
          name: r.name,
          grams: r.g,
          kcal: round(food.k),
          ...(r.idx != null
            ? { protein: round(food.p, 1), carbs: round(food.c, 1), fat: round(food.f, 1) }
            : {}),
          unconfirmedPortion: !!r.reference,
        }
      : { name: r.name, unresolved: true };
  });
}
// For an AI-originated draft prefer locally matched nutrition and any explicit user amount.
// A provider may propose an estimate for an unfamiliar dish, never write it into the diary.
function mergeDraftSuggestions(q, local, dishes) {
  if (!Array.isArray(dishes) || !dishes.length || dishes.length > 12 || local.every((x) => x.idx != null))
    return local;
  const rows = [];
  const source = q.replace(/\s/g, '');
  for (const dish of dishes) {
    if (!dish || typeof dish.name !== 'string' || !dish.name.trim() || dish.name.length > 55) return local;
    const name = dish.name.trim();
    const idx = byName.get(chineseFoodName(name)) ?? byName.get(aliases[name]);
    const known = local.find((r) => r.idx != null && r.idx === idx && !rows.includes(r));
    if (known) {
      rows.push(known);
      continue;
    }
    if (rows.some((r) => r.name === name)) continue;
    const m =
      typeof dish.portion === 'string' && source.includes(dish.portion)
        ? dish.portion.match(quantityRe)
        : null;
    const amount = m && dish.portion === m[0] ? parsedPortion(idx, m) : null;
    const explicit = local.length === 1 && dishes.length === 1 ? source.match(quantityRe) : null;
    const grams = explicit ? parsedPortion(idx, explicit) : amount;
    const suggested =
      Number.isFinite(dish.grams) && dish.grams >= 1 && dish.grams <= 3000 ? round(dish.grams, 1) : null;
    const row = {
      name,
      idx: idx ?? null,
      g: grams ?? (idx != null ? measure(idx)[0] : (suggested ?? 100)),
      reference: !grams,
      manual: true,
      suggestions: [],
    };
    if (idx == null && Number.isFinite(dish.kcal100) && dish.kcal100 > 0 && dish.kcal100 <= 900) {
      Object.assign(row, {
        custom: true,
        baseG: 100,
        baseK: dish.kcal100,
        k: round((row.g * dish.kcal100) / 100, 1),
        buddyEstimate: true,
      });
    }
    rows.push(row);
  }
  if (!rows.length || local.some((r) => r.idx != null && !rows.includes(r))) return local;
  // Do not drop a second dish when the model returns a partial list.
  if (
    rows.length < local.length &&
    local
      .filter((r) => r.idx == null)
      .some(
        (r) => !rows.some((x) => x.name.includes(r.name.replace(quantityRe, '')) || r.name.includes(x.name))
      )
  )
    return local;
  return rows;
}
function legacyBuddyDraft(b, q) {
  if (
    !b?.fromBuddy ||
    b.path ||
    b.replaces ||
    b.buddyQuery ||
    !b.rows.length ||
    b.rows.some((r) => r.idx != null || r.custom || r.manual)
  )
    return false;
  const raw = b.rows.map((r) => r.name).join('、');
  return (
    raw.length > 1 &&
    q
      .replace(/[，,]/g, '、')
      .replace(/[。！!]$/, '')
      .endsWith(raw)
  );
}

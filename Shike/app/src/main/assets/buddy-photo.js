'use strict';
let photoContext = null;
// Infer the closest meal from the user's own schedule. A previous log never shifts a second photo to a later meal.
function mealSlotAt(d, time = clock()) {
  if (!canMenu(d)) return slotNow();
  const distance = (s) => {
    const delta = Math.abs(minutesAt(time) - minutesAt(state.guide.times[s]));
    return Math.min(delta, 1440 - delta);
  };
  return orderedSlots().sort((a, b) => distance(a) - distance(b))[0];
}
function beginPhoto(camera, requestedSlot) {
  const time = clock();
  photoContext = {
    camera,
    day,
    slot: slots[requestedSlot] ? requestedSlot : mealSlotAt(day, time),
    time,
    fromBuddy: tab === 'chat',
    draftId: uid(),
    captureTab: tab,
    allowAuto: camera && state.autoMeal !== false && day === today(),
  };
  photoPending = true;
}
function forgetCamera() {
  photoContext = null;
  photoPending = false;
}
function restoreMealDraftAfterError() {
  mealBatch = null;
  restoreBasket();
}
function canRecordPhoto(b, regions) {
  if (
    !b?.allowAuto ||
    state.autoMeal === false ||
    b.day !== today() ||
    b.touched ||
    b.aiRequest ||
    b.aiRows ||
    b.moreLocal ||
    b.order ||
    b.replaces ||
    !b.path
  )
    return false;
  if ((drawer !== 'batch' && drawer !== '') || b.captureTab !== tab || document.hidden) return false;
  if (!regions.length || regions.length > 6 || regions.length !== b.rows.length) return false;
  if (new Set(b.rows.map((x) => x.idx)).size !== b.rows.length) return false;
  if (state.mealInbox?.some((x) => x.path === b.path || (x.day === b.day && x.slot === b.slot))) return false;
  if (state.meals.some((x) => x.photo === b.path || (x.day === b.day && x.slot === b.slot))) return false;
  if (recordingOnly(state.guide)) return false;
  return regions.every((r, i) => {
    const row = b.rows[i];
    if (row.manual || row.idx == null || !(row.g > 0 && row.g <= 10000) || !r.leaders?.length) return false;
    if (!groupChoices[r.group]?.includes(FOODS[row.idx][0])) return false;
    // All high-scoring classifier labels must agree with the segmented food family and exact catalog item.
    return r.leaders.every(
      (label) => r.labels?.includes(label) && regionDraft({ group: 0, labels: [label] }).idx === row.idx
    );
  });
}
// Never infer that a photo is the planned meal. A tap copies reference quantities into the existing draft.
function plannedPhotoMeal(b) {
  if (
    !b?.path ||
    b.reading ||
    b.touched ||
    b.replaces ||
    b.aiRequest ||
    b.aiRows?.length ||
    b.order ||
    b.moreLocal?.length ||
    !canMenu(b.day) ||
    recordingOnly(state.guide)
  )
    return null;
  if (meals(b.day).some((x) => x.slot === b.slot)) return null;
  const meal = guideMeal(state.guide, b.day, b.slot);
  return meal.flex ? null : meal;
}
function planPhotoShortcut(b) {
  const meal = plannedPhotoMeal(b);
  return meal
    ? button(
        plate(meal.recipe) + brief('和计划一样？', meal.recipe.name + ' · 套用分量') + ic('chevron_right'),
        'copyPhotoPlan()',
        'photo-match'
      )
    : '';
}
function copyPhotoPlan() {
  const b = mealBatch;
  const plan = plannedPhotoMeal(b);
  if (!plan || drawer !== 'batch') return;
  const before = b.rows;
  const replacement = plan.items.map((x) => ({
    idx: x.idx,
    g: x.g,
    name: x.name,
    manual: true,
    reference: true,
    suggestions: [],
  }));
  b.rows = replacement;
  b.touched = true;
  b.scroll = 0;
  batchSheet();
  const signature = JSON.stringify(replacement);
  offerUndo('已填入计划分量，核对后保存', () => {
    if (
      b !== mealBatch ||
      drawer !== 'batch' ||
      b.rows !== replacement ||
      JSON.stringify(b.rows) !== signature
    )
      return;
    b.touched = false;
    b.rows = before;
    batchSheet();
  });
}
function photoDraftReady(b) {
  b.allowAuto = false;
  const incomplete = b.rows.some((r) => r.idx == null) || !b.rows.length;
  if (!b.draftId) b.draftId = uid();
  if (!state.messages.some((m) => m.card?.draftId === b.draftId)) {
    chatLine(
      'buddy',
      incomplete ? '餐照已存好，有些菜需要你确认。' : '餐照已整理好，核对一下分量就能记入。',
      { kind: 'draft', draftId: b.draftId, d: b.day, s: b.slot }
    );
  }
  if (!persistBasket()) return;
  if (drawer === 'batch') batchSheet();
  else if (!drawer && ['chat', 'today', 'diet'].includes(tab)) render();
}
function groupRecords(group) {
  return state.meals.filter((x) => x.mealGroup === group);
}
function recordStamp(items) {
  return JSON.stringify(items.map((x) => [x.id, x.day, x.slot, x.name, x.time, x.g, x.k, x.p, x.c, x.f]));
}
function receiptIntact(c) {
  if (!c || c.removed || !c.group || !c.stamp) return false;
  const records = groupRecords(c.group);
  return records.length > 0 && c.stamp === recordStamp(records);
}
function receiptTile(c, tap) {
  if (c.kind === 'draft') return '';
  const rows = groupRecords(c.group);
  if (c.removed || !rows.length) return '<small class="buddy-meta">这次记录已撤销或移除</small>';
  const first = rows[0];
  const intact = receiptIntact(c);
  const headline = `${shortLabel(first.day)} · ${slots[first.slot]} · ${esc(first.time)}`;
  const details = rows.map(
    (x) =>
      `<li><span>${esc(x.name)}</span><span>${round(x.g, 1)} 克</span><span>${round(x.k)} 千卡</span></li>`
  );
  const visible = first.photo ? 6 : 3;
  const overflow =
    details.length > visible
      ? `<details><summary>其余 ${details.length - visible} 项</summary><ul>${details.slice(visible).join('')}</ul></details>`
      : '';
  const picture = first.photo
    ? tap(
        `<img loading="lazy" src="${esc(first.photo)}" alt="放大查看${slots[first.slot]}照片">${ic('zoom_in')}`,
        'zoom',
        'buddy-photo-full'
      )
    : '';
  const undo = intact && !c.restored ? tap(c.beforeMeal ? '撤销修改' : '撤销记餐', 'remove') : '';
  const edit = c.auto && intact ? tap('调整这餐', 'redo', 'bright') : tap('查看记录', 'log', 'bright');
  return `<section class="buddy-receipt">${picture}
   <div class="receipt-sum"><small>${headline}</small><strong>约 ${round(sum(rows, 'k'))} 千卡</strong></div>
   <ul>${details.slice(0, visible).join('')}</ul>${overflow}
   ${intact && c.auto ? '<small>按参考分量估算，可按实际吃的调整。</small>' : ''}
   <div class="buddy-btns">${undo}${edit}</div></section>`;
}
// Keep a single revision, never a chain of previous chat cards. A repeated tap cannot delete a restored meal.
function undoReceipt(c) {
  if (!receiptIntact(c) || c.restored) return '这餐已变化，请在饮食记录里查看。';
  if (mealDrafts().some((b) => b.replaces?.group === c.group)) return '这餐正在调整，请先处理草稿。';
  const prior = c.beforeMeal;
  if (
    prior?.length &&
    state.meals.some((m) => m.mealGroup === prior[0].mealGroup || prior.some((r) => r.id === m.id))
  )
    return '以前的记录已存在，没有重复添加。';
  const index = state.meals.findIndex((x) => x.mealGroup === c.group);
  state.meals = state.meals.filter((x) => x.mealGroup !== c.group);
  if (!prior?.length) {
    c.removed = true;
    return '已撤销这次记餐。';
  }
  const first = prior[0];
  state.meals.splice(index, 0, ...prior);
  delete c.beforeMeal;
  Object.assign(c, {
    restored: true,
    d: first.day,
    s: first.slot,
    group: first.mealGroup,
    auto: !!first.estimatedPhoto,
    kcal: round(sum(prior, 'k')),
    stamp: recordStamp(prior),
  });
  const m = state.messages.find((x) => x.card === c);
  if (m) m.text = '已恢复' + slots[first.slot] + '修改前的记录。';
  return '已撤销修改，原餐已恢复。';
}
function receiptDraft(c) {
  const items = groupRecords(c.group),
    first = items[0];
  return {
    day: first.day,
    slot: first.slot,
    time: first.time,
    path: first.photo,
    fromBuddy: tab === 'chat',
    draftId: uid(),
    touched: true,
    replaces: { group: c.group, stamp: c.stamp },
    ...(first.order ? { order: { ...first.order } } : {}),
    rows: items.map((x) => ({ ...draftFromRecord(x), reference: !!x.estimatedPhoto })),
  };
}
// Apply portion corrections to a draft only. The saved meal stays intact until an explicit update.
function receiptReply(q, c) {
  if (
    c?.kind !== 'receipt' ||
    c.d !== today() ||
    askFirst.test(q) ||
    /昨|明|后天|前天|推荐|计划|换餐|菜单|餐单|改吃|训练|运动|喝水|热量/.test(q)
  )
    return null;
  const s = buddySlot(q);
  if (s != null && s !== c.s) return null;
  const text = q
    .replace(
      /^(?:我|刚刚|刚才|今天|其实|实际|这顿饭?|这餐|整餐|上顿|刚才那顿|午餐|早餐|晚餐|加餐|我这顿|今早|今晚|中午|请|帮我|把|，|,)+/,
      ''
    )
    .replace(/[。！!啊吧]+$/, '');
  const half = text.match(
    /^(.*?)(?:我|实际|其实)?(?:只|就|才)?(?:吃了|喝了|吃掉了|算|改成|减到|改为)(?:一半|半份|50%)$/
  );
  const portion = text.match(
    /^(.+?)(?:我|实际|其实)?(?:只|才|就)?(?:吃了|喝了|改成|改为|改到|是|有)(.{1,15})$/
  );
  const revise =
    portion &&
    portion[2].match(quantityRe)?.[0] === portion[2] &&
    /(?:只|才|就)(?:吃|喝|有)|改成|改为|改到|实际|其实/.test(q);
  const additional = /^(?:还吃了|还喝了|也吃了|又吃了|漏了|漏记了|再加|补上|补记)/.test(text);
  const general =
    /^(?:调整|修改|重记|改下|改一下)(?:刚刚|刚才|上一顿|这顿|这餐|的|分量|份量|记录|午餐|晚餐|早餐|加餐|饭)+$/.test(
      text
    );
  if (!half && !revise && !additional && !general) return null;
  if (!receiptIntact(c))
    return {
      text: '这顿记录已经变动，先看看原来的餐品吧。',
      card: { kind: 'link', link: 'logged', d: c.d, s: c.s },
    };
  const pending = mealDrafts().find((b) => b.replaces?.group === c.group);
  if (pending) return { text: '还有一份修改没保存，先接着核对吧。', after: () => reviewMealDraft(pending) };
  const blocked = draftSwitchError();
  if (blocked) return { text: blocked + '。' };
  const draft = receiptDraft(c);
  let summary = '打开了刚才那餐，改好后点更新。';
  if (half || revise) {
    const dish = (half || portion)[1].replace(/(?:刚刚|刚才|实际|其实|我|的|就|只)$/, '');
    const same = (row) =>
      row.name === dish ||
      (row.idx != null && row.idx === (byName.get(chineseFoodName(dish)) ?? byName.get(aliases[dish])));
    const matching = dish ? draft.rows.filter(same) : draft.rows;
    const ok =
      (!dish || matching.length === 1) &&
      matching.every((row) =>
        scaleBatchRow(row, half ? row.g / 2 : parsedPortion(row.idx, portion[2].match(quantityRe)))
      );
    if (ok)
      summary =
        (dish ? matching[0].name : '整餐') +
        (half ? '已按一半预填' : '已按新分量预填') +
        '，点更新后再改原记录。';
    else {
      draft.rows = receiptDraft(c).rows;
      summary = '没有确认要改的菜品或分量。请点原餐中的分量调整。';
    }
  } else if (additional) {
    const rows = readBuddyFood(text.replace(/^(?:漏了|漏记了|再加|补上|补记)/, ''));
    if (rows.length) {
      draft.rows.push(...rows);
      summary = '已放进刚才的' + slots[c.s] + '草稿，点更新后一起记入。';
    }
  }
  parkMealDraft();
  mealBatch = draft;
  cacheMealDraft();
  return {
    text: summary,
    card: { kind: 'draft', draftId: draft.draftId, d: c.d, s: c.s },
    after: batchSheet,
  };
}
function changeReceipt(c, edit) {
  if (!receiptIntact(c)) return toast('这餐已修改，请打开实际记录核对');
  if (edit) {
    const pending = mealDrafts().find((b) => b.replaces?.group === c.group);
    if (pending) return reviewMealDraft(pending);
    if (!reserveMealEditor()) return;
    mealBatch = receiptDraft(c);
    return batchSheet();
  }
  const text = undoReceipt(c);
  if (save()) {
    render();
    toast(text);
  }
}
function saveBatchItems(b, items, auto = false) {
  if (b !== mealBatch || b.day > today() || !slots[b.slot]) return;
  if (b.replaces && !receiptIntact(b.replaces)) return toast('原记录已变化，请放弃这份草稿后重新打开');
  const group = uid();
  const records = items.map((x) => ({
    ...newMeal(x, b.slot, b.path, b.time),
    day: b.day,
    mealGroup: group,
    ...(auto ? { estimatedPhoto: true } : {}),
    ...(b.order ? { order: { ...b.order } } : {}),
  }));
  const beforeMeal = b.replaces ? groupRecords(b.replaces.group) : undefined;
  if (b.replaces) {
    state.meals = state.meals.filter((x) => x.mealGroup !== b.replaces.group);
    const old = state.messages.find((m) => m.card?.group === b.replaces.group);
    if (old) {
      old.text = '这份记录已经调整。';
      delete old.card;
    }
  }
  state.meals.push(...records);
  advanceMealDraft();
  const total = round(sum(items, 'k'));
  const msg = (auto ? '已自动记入' : b.replaces ? '已更新' : '已记入') + slots[b.slot];
  const card = {
    kind: 'receipt',
    d: b.day,
    s: b.slot,
    group,
    stamp: recordStamp(records),
    beforeMeal,
    kcal: total,
    auto,
  };
  if (b.path || b.fromBuddy) {
    if (b.draftId) state.messages = state.messages.filter((m) => m.card?.draftId !== b.draftId);
    chatLine('buddy', msg + '。', card);
  }
  if (!save()) {
    cacheMealDraft();
    return;
  }
  mealBatch = null;
  restoreBasket();
  buddyReminder = null;
  day = b.day;
  if (b.fromBuddy && tab === 'chat') {
    shut();
    render();
  } else if (auto && tab === 'today') {
    shut();
    render();
  } else {
    fuelScreen = 'log';
    openDietAt(day);
  }
  if (auto && tab !== 'chat') {
    offerUndo(`${msg}，约 ${total} 千卡`, () => changeReceipt(card, false));
  } else if (b.replaces) toast(msg + '，约 ' + total + ' 千卡');
  else if (tab !== 'chat') offerMealUndo(group, '已保存 ' + items.length + ' 项食物，共 ' + total + ' 千卡');
}

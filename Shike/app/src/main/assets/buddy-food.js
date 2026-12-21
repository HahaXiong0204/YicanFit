'use strict';
function cuisineIntent(q) {
  const preferred = q.replace(
    /(?:不想|不去|不要|不能|不吃|不点|别点|没有|没法|不)(?:再|点|吃|去|叫)?(?:食堂|饭堂|堂食|外卖|带饭|在家做|自己做|下厨|做饭|开火)/g,
    ''
  );
  if (/食堂|饭堂/.test(preferred)) return 'canteen';
  if (/便利店|买现成|超市/.test(preferred)) return 'buy';
  if (/堂食|下馆子|在外吃/.test(preferred)) return 'out';
  if (/带饭|便当/.test(preferred)) return 'pack';
  if (/外卖|点单|配送/.test(preferred)) return 'delivery';
  if (/自己做|在家做|家里做|下厨|开火|自己煮|做菜/.test(preferred)) return 'cook';
  if (/(?:不想|不去|不要|不能|不吃|不点|别点|没有|没法|不)(?:再|点|吃|去|叫)?(?:食堂|外卖|饭堂|堂食)/.test(q))
    return 'buy';
  if (/不做饭|不想做|不能做|不想自己做|不开火|不下厨|没法做饭|没时间做饭|没法开火|没有厨房/.test(q))
    return 'delivery';
  return '';
}
const mealExclusions = [
  ['eggs', /鸡蛋|鸭蛋|蛋类|^蛋$|炒蛋/],
  ['dairy', /乳制品|酸奶|牛奶|奶制品|乳糖|^奶$/],
  ['nuts', /坚果|花生|核桃|杏仁/],
  ['chicken', /鸡肉|鸡胸|鸡丁|鸡腿|^鸡$/],
  ['fish', /海鲜|鱼|虾/],
  ['beef', /牛肉|牛排/],
  ['soy', /大豆|豆腐|豆制品|黄豆|毛豆|豆浆/],
  ['mush', /蘑菇|香菇/],
  ['tomato', /番茄|西红柿/],
];
function mealRequestOptions(q, previous = {}) {
  const opts = { ...previous };
  const avoid = new Set(opts.avoid || []);
  const omit = new Set(opts.omit || []);
  let unresolved = false;
  for (const match of q.matchAll(
    /(?:不要吃|不要|别放|别加|不加|去掉|不想吃|不能吃|不吃|不含|避开|忌口)([^，。！？,!? ]{1,28})/g
  )) {
    for (let token of match[1].split(/、|和|或|及|还有/)) {
      token = token.replace(/(的|换成|帮我|想吃|推荐|改成|就行|了|谢谢|吧|再|就).*$/, '');
      if (
        !token ||
        /^(饭|太贵|重复|油腻|太油|贵|外卖|自己做|做饭|下厨|食堂|堂食|开火|带饭|点外卖|吃外卖|去食堂|辣)$/.test(
          token
        )
      ) {
        if (token === '饭') omit.add('米饭');
        continue;
      }
      const found = mealExclusions.filter(([, re]) => re.test(token));
      if (/^(肉|肉类|荤|荤菜|动物肉)$/.test(token)) opts.vegetarian = true;
      else if (found.length) found.forEach(([key]) => avoid.add(key));
      else if (guideRecipes.some((r) => menuProfile(r).text.includes(simpleName(token)))) omit.add(token);
      else unresolved = true;
    }
  }
  if (/过敏|忌食|麸质|乳糜泻|医嘱|妊娠|糖尿病|肾病/.test(q)) unresolved = true;
  if (/吃素|素食|素菜|全素/.test(q)) opts.vegetarian = true;
  if (/纯素|全素/.test(q)) opts.vegan = true;
  if (/省钱|实惠|便宜|预算低|不贵|家常|太贵/.test(q)) opts.cheap = true;
  if (/(?:不吃|别放|不要|不加|不能吃|不想吃|少)辣/.test(q)) opts.mild = true;
  const budget = q.match(/(?:预算|不到|不超(?:过)?|控制在|最多)?(\d+(?:\.\d+)?)(?:块|元)/);
  if (budget) {
    opts.budget = Number(budget[1]);
    if (opts.budget <= 20) opts.cheap = true;
  }
  if (/高蛋白|蛋白质|增肌/.test(q)) opts.protein = true;
  if (/收藏/.test(q)) opts.onlyLiked = true;
  if (/快手|简单做|十分钟|10\s*分钟/.test(q)) opts.quick = true;
  const want = q.match(
    /(?:想吃|要吃|来份|想喝|来个|换成|加点|多点|推荐.+?含)(鸡胸肉?|鸡肉|鸡腿|藜麦|鹰嘴豆|红豆|小米饭|南瓜|牛肉|鸡蛋|豆腐|鱼|米饭|米粉|面包|面条?|黄瓜|番茄|红薯|西兰花|三文鱼|酸奶|牛奶|燕麦|玉米|粥|豆浆|海鲜|虾|鸡丝|水果)/
  );
  if (want && q[want.index - 1] !== '不') opts.want = want[1] === '面条' ? '面' : want[1];
  return { ...opts, unresolved, avoid: [...avoid], omit: [...omit] };
}
function mealPickReply(q, d, prior, more = false) {
  const p = state.guide;
  const s = buddySlot(q) ?? prior?.s ?? (d === today() ? nextSlot(d) : 1) ?? slotNow();
  const why = buddyLock('meal', d, s);
  if (why) return lockedReply('meal', d, s, why);
  const mode = cuisineIntent(q) || prior?.choice.mode || mealMode(p, d, s);
  const opts = mealRequestOptions(q, prior?.options);
  if (opts.unresolved)
    return {
      text: '这项限制需要你核对食材和配料，原餐单已保留。可以在用餐偏好里选忌口。',
      card: { kind: 'link', link: 'prefs', d, s },
    };
  const current = guideMeal(p, d, s).recipe;
  const seen = prior ? [...prior.seen, prior.choice.name] : [];
  const skip = mode === mealMode(p, d, s) ? [...seen, current.name] : seen;
  const recipes = rankMeals(p, d, s, mode, { ...mealContext(p, d, s), ...opts, skip });
  if (!recipes.length)
    return {
      text: opts.onlyLiked
        ? '这顿还没有符合条件的收藏，可以点进餐单挑选。'
        : '没有更多符合这些条件的搭配。我保留了原餐单，可以自己挑。',
      card: { kind: 'link', link: 'menu', d, s },
    };
  const r = recipes[0],
    m = recipeMeal(r, d, s);
  const choice = { name: r.name, mode, scene: diningModes[mode] };
  const direct =
    !more && !askFirst.test(q) && (replacePlan.test(q) || /改吃|改点|换餐|换菜|换成|换个|换一/.test(q));
  const intro = `${shortLabel(d)}${slots[s]}可以试试这份${mode === 'pack' ? '便当' : ''}。`;
  const applied = `已换好${shortLabel(d)}的${slots[s]}，其他餐次不变。`;
  const title = r.name,
    sub = `${diningModes[mode]} · 约 ${m.kcal} 千卡 · 蛋白质 ${m.protein} g`;
  const note =
    servingGuide(m, mode) +
    (opts.mild && ['delivery', 'out', 'canteen'].includes(mode) ? ' 点单时备注不加辣。' : '') +
    (opts.budget != null ? ' 预算 ' + opts.budget + ' 元，价格以实际为准。' : '');
  return planReply(
    {
      kind: 'meal',
      choice,
      d,
      s,
      title,
      sub,
      note,
      options: opts,
      seen,
      original: current.name,
      applied,
      intro,
    },
    direct
  );
}
function flexibleAdvice(d) {
  const p = state.guide;
  if (!canMenu(d)) return { text: '现在没有可用的弹性餐日程。' };
  const distance = (p.flexDay - new Date(d + 'T12:00:00').getDay() + 7) % 7;
  const text =
    p.flexDay === -1
      ? '还没有固定弹性餐，可以按聚餐安排选择一天。'
      : beyondCycle(p, shift(d, distance))
        ? '当前周期内没有下一次弹性餐。'
        : `下一次在${shortDay(shift(d, distance))} ${p.times[p.flexSlot]}，是${slots[p.flexSlot]}。`;
  return { text, card: { kind: 'link', link: 'flex', d } };
}
function readBuddyFood(q) {
  const list = conversationFoods(q)
    .replace(
      /(?:还吃了|还喝了|又吃了|也吃了|我|今天|今日|刚刚|早上|早饭|早餐|晚上|晚饭|晚餐|下午茶|夜宵|宵夜|中午|午饭|午餐|加餐|刚才|昨天|昨日|昨晚|昨早|前天|今早|今晚|帮忙|帮|给我|请|记一下|记上|记下|记录|记了|记个|吃完了|吃掉了|吃了|喝了|刚吃|刚喝|^吃|^喝|^记)/g,
      ''
    )
    .replace(/(^[：:，、\s]+|[。.\s]+$)/g, '')
    .replace(/和|还有|另外|以及|跟|配了|加了|还喝了|还吃了|还(?=[一二两三四五六七八九0-9])/g, '、');
  return readMealText(list, true);
}
function buddyLogReply(q, d, analysis = null) {
  if (d > today()) return { text: '等吃完再记吧。现在可以让我推荐明天的搭配。' };
  const blocked = draftSwitchError();
  if (blocked) return { text: blocked + '。' };
  const local = readBuddyFood(q);
  const rows = mergeDraftSuggestions(q, local, analysis?.dishes);
  if (!rows.length) return { text: '把菜名和分量发给我，比如“午餐吃了半碗米饭和一个鸡蛋”。' };
  const followUp =
    /(还吃了|还喝了|另外|还有|再加|补充|也吃|又吃)/.test(q) &&
    !/(今天|昨天|今早|今晚|明天|昨晚|前天)/.test(q) &&
    buddySlot(q) == null &&
    hasMealDraft(mealBatch);
  if (followUp) d = mealBatch.day;
  const slot = buddySlot(q) ?? (followUp ? mealBatch.slot : mealSlotAt(d));
  const pending = mealDraftFor(d, slot);
  if (pending) {
    const same = pending.buddyQuery === q;
    if (same || legacyBuddyDraft(pending, q)) {
      const repair =
        !same ||
        (analysis?.dishes?.length && pending.rows.every((r) => r.idx == null && !r.custom && !r.manual));
      if (repair && activateMealDraft(pending)) {
        pending.rows = rows;
        pending.buddyQuery = q;
        pending.fromBuddy = true;
        cacheMealDraft();
      }
      return {
        text: analysis?.reply || '这份' + slots[slot] + '还在草稿里，没有重复记入。',
        card: buddyDraftCard(pending),
      };
    }
    if (pending.replaces || !/(补上|补记|还吃|还喝|另外|还有|再加|补充|也吃|又吃)/.test(q)) {
      return {
        text: mealDraftTitle(pending) + '还有一份草稿。先打开它，或说“还吃了一个鸡蛋”来补充。',
        after: () => reviewMealDraft(pending),
      };
    }
    if (!activateMealDraft(pending)) return { text: '这次没能添加，请在草稿里核对。' };
    mealBatch.rows.push(...rows);
    mealBatch.touched = true;
    mealBatch.fromBuddy = true;
    cacheMealDraft();
    if (analysis || (lastBuddyCard()?.inline && lastBuddyCard()?.draftId === pending.draftId))
      return {
        text: analysis?.reply || '已补到' + mealDraftTitle(pending) + '，核对后一起记入。',
        card: buddyDraftCard(mealBatch),
      };
    return { text: '已补到' + mealDraftTitle(pending) + '的草稿，核对后一起记入。', after: batchSheet };
  }
  parkMealDraft();
  mealBatch = {
    day: d,
    slot,
    time: clock(),
    path: '',
    rows,
    fromBuddy: true,
    draftId: uid(),
    touched: true,
    buddyQuery: q,
  };
  cacheMealDraft();
  const inline = !!analysis || rows.some((r) => r.reference || r.name.includes('肠粉'));
  const text = analysis?.reply || buddyDraftMessage(mealBatch);
  if (inline) return { text, card: buddyDraftCard(mealBatch) };
  return { text, card: { kind: 'draft', d, s: slot, draftId: mealBatch.draftId }, after: batchSheet };
}
function buddyFoodSummary(d) {
  const rows = meals(d);
  const text = rows.length
    ? orderedMealNames(d)
        .map((s) => {
          const items = rows.filter((x) => x.slot === s);
          return slots[s] + '　' + items.map((x) => x.name).join('、');
        })
        .join('\n') +
      '\n合计约 ' +
      energy(d) +
      ' 千卡，蛋白质 ' +
      round(sum(rows, 'p')) +
      ' 克。'
    : shortLabel(d) + '还没有用餐记录，拍张餐照就能开始。';
  return { text, card: { kind: 'link', link: 'diary', d } };
}
function orderedMealNames(d) {
  return [
    ...new Set(
      meals(d)
        .slice()
        .sort((a, b) => String(a.time).localeCompare(String(b.time)))
        .map((x) => x.slot)
    ),
  ];
}

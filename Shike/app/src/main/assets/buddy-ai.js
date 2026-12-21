'use strict';
let pendingBuddy = null;
let buddySequence = 0;
let onlineTurns = [];
function buddyService() {
  if (!bridge?.analyzeBuddy || !bridge?.buddyAiInfo) return null;
  try {
    const cfg = JSON.parse(bridge.buddyAiInfo());
    if (!cfg || typeof cfg.model !== 'string' || !cfg.model.trim()) return null;
    return cfg;
  } catch {
    return null;
  }
}
function onlineBuddy() {
  const cfg = buddyService();
  return cfg?.enabled === true ? cfg : null;
}
function buddyCloudSettings() {
  const cfg = buddyService();
  if (!cfg) return bridge?.configureAI?.();
  const use = cfg.dedicated ? '问答服务' : '计划 AI';
  sheet(
    '搭子在线分析',
    `<p>${esc(use)} · ${esc(cfg.model)}</p>
    <p class="note">发送消息时，搭子会把问题、相关饮食和运动摘要及最近两轮在线对话交给所选服务分析。不会附带照片或定位坐标。服务可能计费。</p>
    <p class="note">餐品和份量先给你核对。关闭后，文字聊天只在本机处理。</p>` +
      button(
        cfg.enabled ? '切换到本机' : '开启在线分析',
        `toggleBuddyOnline(${!cfg.enabled})`,
        'primary wide'
      ) +
      button('单独设置问答服务', 'bridge.configureAI()', 'link wide'),
    'buddyCloud'
  );
}
function toggleBuddyOnline(enabled) {
  if (!bridge?.setBuddyOnline?.(enabled)) return toast('保存失败，请重试');
  if (!enabled) cancelBuddyAnalysis();
  onlineTurns = [];
  shut();
  render();
  toast(enabled ? '已开启在线分析' : '搭子文字聊天已切换到本机');
}
function requestedPeriod(q) {
  if (!/总结|回顾|分析|复盘|报告|评估|怎么样|如何|吃得|练得|摄入|消耗/.test(q)) return null;
  const d = today();
  const monday = shift(d, -((new Date(d + 'T12:00:00').getDay() + 6) % 7));
  if (/上(?:一)?周|上(?:个)?星期/.test(q)) return [shift(monday, -7), shift(monday, -1)];
  if (/本周|这(?:一)?周|这(?:个)?星期/.test(q)) return [monday, d];
  if (/(?:最近|近|过去|这)(?:[七7]天|[一1]周)/.test(q)) return [shift(d, -6), d];
  return null;
}
function periodSummary([start, end]) {
  const days = [];
  for (let date = start; date <= end && days.length < 7; date = shift(date, 1)) {
    const items = meals(date);
    days.push({
      date,
      meals: new Set(items.map((r) => r.slot)).size,
      kcal: items.length ? energy(date) : null,
      protein: items.length ? round(sum(items, 'p'), 1) : null,
      completedMinutes: round(realSeconds(movesOn(date)) / 60),
    });
  }
  return { start, end, days };
}
function buddyFoodFollowUp(q, d) {
  const c = lastBuddyCard();
  return (
    c?.kind === 'draft' &&
    c.inline &&
    c.d === d &&
    c.draftId === mealBatch?.draftId &&
    mealBatch?.fromBuddy &&
    !mealBatch.path &&
    !mealBatch.replaces &&
    (buddySlot(q) == null || buddySlot(q) === c.s) &&
    /这份|这顿|这餐|热量|蛋白|摄入|脂肪|碳水|酱|份量|分量|估算|怎么算|多少克|千卡|营养|吃得|几克|多不多|够不够|均衡/.test(
      q
    )
  );
}
function spokenMealReference(q) {
  if (!/吃了|喝了/.test(q)) return [];
  const food = q
    .split(
      /[，,。]?(?:帮我|请|分析|估算|摄入多少|大概多少|多少|热量|合适|健康|怎么样|合理|营养|够不够|好不好|可以吗)/
    )[0]
    .replace(/[，,？?。]+$/, '');
  return readBuddyFood(food);
}
function buddyChoice(q, service) {
  if (
    !service ||
    /(?:撤销|撤消|还原|取消|别记|不记录|不要记|别改|不调整|不想记|先不记|不需要记|过敏|医嘱|生病|头晕|疼|胸闷|气短|发烧|扭伤|受伤|拉伤|不舒服|补偿|惩罚|抵消|加练消耗|催吐)/.test(
      q
    )
  )
    return null;
  // Keep corrections to saved receipts, screen navigation and deliberate actions deterministic.
  const previous = lastBuddyCard();
  if (
    previous?.kind === 'receipt' &&
    /^(?:(?:我|实际|刚才|其实|只|就|才|还|也|又|再|加|补|这顿|这餐|把|调整|修改|改成|漏)|.*(?:只吃了|只喝了|吃了一半|改成半份))/.test(
      q
    ) &&
    !askFirst.test(q) &&
    !/分析/.test(q) &&
    !/早餐|午餐|晚餐|早上|中午|晚上/.test(q)
  )
    return null;
  const d = buddyDate(q);
  const period = requestedPeriod(q);
  if (period) return { mode: 'question', d, period };
  if (buddyFoodFollowUp(q, d) && (askFirst.test(q) || /分析|估算|多少|热量/.test(q)))
    return { mode: 'question', d, followUp: true };
  if (/^(?:帮我|我要)?(?:拍照|拍张照|拍餐照|拍照记餐|记餐|记一餐)[。!！]?$/.test(q)) return null;
  if (/(?:喝水|喝了水|喝了).*?(ml|毫升|水)/i.test(q) && !/豆浆|牛奶|奶茶|咖啡/.test(q) && !askFirst.test(q))
    return null;
  if (/(?:没吃|没喝|没有吃|还没|别|不用|不必|先不|不想)(?:.*)(?:记|换|改|调|安排)|^别|保持原/.test(q))
    return null;
  if (
    /(?:分析|点评|评估|健康吗|合理吗|营养|热量|千卡|卡路里|怎么样|够不够|多不多|为什么|有啥问题|好不好|适不适合|能吃吗|复盘|均衡吗|总结|有没有问题|吃得如何)/.test(
      q
    )
  )
    return { mode: 'question', d };
  if (
    buddyMealIntent(q) &&
    d <= today() &&
    !/每周|星期|礼拜|周[一二三四五六日天]|\d+[月日号]|计划|体重|体脂|腰围|步数|练了|运动|训练|跑了|骑了/.test(
      q
    )
  ) {
    if (draftSwitchError()) return null;
    const s = buddySlot(q) ?? mealSlotAt(d);
    const existing = mealDraftFor(d, s);
    if (existing && existing.buddyQuery !== q && !legacyBuddyDraft(existing, q)) return null;
    if (/还吃|还喝|另外|还有|再加|补充|也吃|又吃/.test(q) && hasMealDraft(mealBatch)) return null;
    return { mode: 'log', d, s };
  }
  if (
    /推荐|建议|搭配|吃什么|吃点啥|吃啥|怎么吃|点什么/.test(q) &&
    (foodWords.test(q) || /吃|点餐/.test(q)) &&
    !replacePlan.test(q) &&
    !/弹性餐|放纵餐|自由餐|吃了|喝了|调整|还没吃/.test(q)
  ) {
    // Only attach an app-generated preview. Never let the provider mutate a plan.
    const local = mealPickReply(q, d, null);
    if (local.card?.kind === 'meal' && local.card?.status === 'preview')
      return { mode: 'advice', d, local, s: local.card.s };
    return { mode: 'local', local };
  }
  return null;
}
function buddyRequest(job) {
  const { q, d, mode, s, local, source } = job;
  const recent = onlineTurns
    .filter((t) => t.source === source && t.day === today() && Date.now() - t.at < 10 * 60000)
    .slice(-2);
  const data = { question: q, mode };
  if (recent.length) data.context = recent.map((t) => ({ question: t.q, reply: t.reply }));
  if (slots[s]) data.slot = slots[s];
  if (mode === 'log') {
    data.reference = localReference(readBuddyFood(job.clean)).slice(0, 12);
    return data;
  }
  if (job.period) {
    delete data.context;
    data.period = periodSummary(job.period);
    return data;
  }
  if (mode === 'question') {
    const rows = spokenMealReference(job.clean);
    if (rows.length && rows.every((r) => r.idx != null)) data.reference = localReference(rows.slice(0, 12));
  }
  const asksHealth =
    /吃|餐|练|营养|健身|运动|跑|摄入|消耗|饮食|热量|千卡|卡路里|蛋白|总结|分析|复盘|评估|今天|昨日|昨天|均衡|够不够|搭配/.test(
      q
    );
  if (asksHealth || mode === 'advice' || job.followUp) {
    const rows = meals(d);
    data.recorded = {
      date: shortLabel(d),
      kcal: energy(d),
      protein: round(sum(rows, 'p'), 1),
      items: rows.slice(-20).map((r) => ({
        slot: slots[r.slot],
        name: String(r.name).slice(0, 60),
        grams: round(r.g, 1),
        kcal: round(r.k),
      })),
    };
    if (
      d === mealBatch?.day &&
      lastBuddyCard()?.draftId === mealBatch.draftId &&
      mealBatch.fromBuddy &&
      lastBuddyCard()?.kind === 'draft' &&
      !mealBatch.path
    )
      data.draft = localReference(mealBatch.rows.slice(0, 6));
    const planned = trainingOn(d);
    data.activity = {
      completedMinutes: round(realSeconds(movesOn(d)) / 60),
      planned: planned ? { title: planned.title, minutes: planned.minutes } : null,
    };
  }
  if (mode === 'advice')
    data.candidate = {
      title: local.card.title,
      details: local.card.sub,
      serving: local.card.note.slice(0, 270),
    };
  return data;
}
function buddyStamp() {
  return JSON.stringify([
    state.meals.length,
    mealDrafts().map((b) => [b.draftId, b.day, b.slot, b.rows.map((x) => [x.name, x.g, x.idx, x.k])]),
  ]);
}
function requestBuddy(q, choice, service, preserve) {
  const job = {
    ...choice,
    q,
    clean: q.replace(/\s+/g, ''),
    id: ++buddySequence,
    today: today(),
    stamp: buddyStamp(),
    source: JSON.stringify(service),
  };
  const input = JSON.stringify(buddyRequest(job));
  job.msg = chatLine('me', q);
  if (!save()) return;
  pendingBuddy = job;
  busyAI = true;
  if (!preserve) buddyInput = '';
  render();
  chatBottom();
  job.timeout = setTimeout(() => {
    if (pendingBuddy !== job) return;
    bridge?.cancelBuddy?.(job.id);
    finishBuddy(job, { error: 'network' });
  }, 40000);
  try {
    if (bridge.analyzeBuddy(job.id, input) !== true) finishBuddy(job, { error: 'service' });
  } catch {
    finishBuddy(job, { error: 'network' });
  }
}
function cancelBuddyAnalysis() {
  const job = pendingBuddy;
  if (!job) return;
  clearTimeout(job.timeout);
  pendingBuddy = null;
  busyAI = false;
  bridge?.cancelBuddy?.(job.id);
  if (job.msg === state.messages.at(-1)) {
    chatLine('buddy', '已停止。这条消息没有改动记录。');
    save();
    if (!buddyInput) buddyInput = job.q;
  }
  if (tab === 'chat') render();
}
function buddyAnswer(data) {
  const job = pendingBuddy;
  if (!job) return;
  let result;
  try {
    result = JSON.parse(data);
  } catch {
    return;
  }
  if (result?.id !== job.id) return;
  finishBuddy(job, result);
}
function finishBuddy(job, result) {
  if (pendingBuddy !== job) return;
  clearTimeout(job.timeout);
  busyAI = false;
  pendingBuddy = null;
  const refresh = () => {
    if (tab === 'chat' && !drawer) {
      render();
      chatBottom();
    }
  };
  if (!state.messages.includes(job.msg)) return refresh();
  const response = typeof result.reply === 'string' ? result.reply.trim() : '';
  const live = onlineBuddy();
  const ok = !!response && response.length <= 1200 && !result.error;
  const stale =
    job.today !== today() ||
    job.msg !== state.messages.at(-1) ||
    JSON.stringify(live) !== job.source ||
    job.stamp !== buddyStamp() ||
    (job.mode === 'log' && (!!drawer || !!draftSwitchError())) ||
    (job.mode === 'advice' && (!canMenu(job.d) || job.local.card.stamp !== buddyPlanKey(job.local.card)));
  if (stale) {
    if (job.msg === state.messages.at(-1)) {
      chatLine('buddy', '记录或设置已变化。这次没有改动，可以再发一次。');
      save();
    }
    return refresh();
  }
  let reply = job.local;
  if (job.mode === 'log') {
    // An empty list signals the model needs a clarification. Do not invent a dish from filler words.
    reply =
      ok && Array.isArray(result.dishes) && result.dishes.length === 0
        ? { text: response }
        : buddyLogReply(job.clean, job.d, ok ? { reply: response, dishes: result.dishes } : {});
  } else if (ok) reply = { text: response, card: job.local?.card };
  const notice =
    {
      network: '网络连接超时或中断',
      auth: '服务密钥未通过验证',
      balance: '在线服务余额不足',
      busy: '在线服务正忙',
      model: '请检查服务地址和模型名',
      format: '没有收到可用的分析结果',
    }[result.error] || '在线分析暂不可用';
  if (!ok && job.period) {
    const { start, end, days } = periodSummary(job.period);
    reply = {
      text:
        shortDay(start) +
        '至' +
        shortDay(end) +
        '，已记录饮食 ' +
        days.filter((x) => x.meals > 0).length +
        ' 天，共 ' +
        sum(days, 'meals') +
        ' 餐，运动 ' +
        sum(days, 'completedMinutes') +
        ' 分钟。',
    };
  } else if (!ok && job.mode === 'question' && /饮食|吃|餐|摄入|千卡|蛋白|热量/.test(job.clean))
    reply = localMealQuestion(job.clean, job.d);
  const text = ok
    ? reply.text
    : notice + '。' + (reply?.text ? '先用本机结果。\n' + reply.text : '可以稍后再试。');
  const followUp = job.followUp && buddyFoodFollowUp(job.clean, job.d);
  const msg = chatLine('buddy', text, followUp ? buddyDraftCard(mealBatch) : reply?.card);
  if (ok) {
    msg.online = true;
    onlineTurns = [
      ...onlineTurns.slice(-1),
      {
        source: job.source,
        day: job.today,
        at: Date.now(),
        q: job.q.slice(0, 240),
        reply: text.slice(0, 300),
      },
    ];
  } else msg.retry = true;
  if (!save()) restoreMealDraftAfterError();
  refresh();
}
function retryBuddy(index) {
  if (busyAI || localPending || drawer || !onlineBuddy()) return;
  const m = state.messages[index],
    request = state.messages[index - 1];
  if (index !== state.messages.length - 1 || m.day !== today() || !m.retry || request?.who !== 'me') return;
  sendPreset(request.text);
}
function localMealQuestion(q, d) {
  if (/吃了|喝了/.test(q)) {
    const local = spokenMealReference(q);
    const rows = local.map(batchItem);
    if (rows.length && rows.every(Boolean))
      return {
        text:
          rows.map((x, i) => x.name + ' ' + (local[i].reference ? '参考 ' : '') + x.g + ' 克').join('、') +
          '，合计约 ' +
          round(sum(rows, 'k')) +
          ' 千卡。只做估算，没有记入。',
      };
  }
  if (!meals(d).length && mealBatch?.day === d)
    return {
      text: '还有一份' + slots[mealBatch.slot] + '在草稿里，确认后才会计入当天摄入。',
      card: buddyDraftCard(mealBatch),
    };
  return buddyFoodSummary(d);
}

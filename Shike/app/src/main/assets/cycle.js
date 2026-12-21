'use strict';
const cycleStamp = (d) => d.slice(0, 4) + '年' + shortDay(d);
function cycleRangeText(c) {
  const end = cycleEnd(c);
  return (
    shortDay(c.start) + ' — ' + (end.slice(0, 4) === c.start.slice(0, 4) ? shortDay(end) : cycleStamp(end))
  );
}
function chooseCycleGoal() {
  sheet(
    '更换目标',
    planGoalChoices('applyCycleGoal') + '<button hidden data-go-back onclick="recommendGuide()"></button>',
    'sf-cycle-goal'
  );
}
function applyCycleGoal(goal) {
  if (!Object.hasOwn(guideGoals, goal)) return;
  if (goal !== guideDraft.goal) {
    guideDraft.goal = goal;
    guideDraft.customPlanTarget = 0;
    guideDraft.autoWeeks = true;
  }
  recommendGuide();
}
function cycleOptions() {
  guideWizard = false;
  guideOptions();
}
function cycleIntro(p) {
  const name = mealRoutines.find(([id]) => id === p.routine)?.[1] || '用餐偏好';
  const venue = p.gym === 'gym' ? '健身房' : '居家';
  const lunch = mealPrefs(p).modes[1];
  const mealLabel =
    state.dining && p.routine === state.guide?.routine ? '午餐 · ' + diningModes[lunch] : name;
  return `<div class="cycle-person">
 ${button(`<b>${esc(guideGoals[p.goal])}</b>${ic('expand_more')}`, 'chooseCycleGoal()', 'cycle-edit')}
 ${button(`${venue} · ${p.duration} 分钟${ic('expand_more')}`, 'guideWizard=false;equipmentStep()', 'cycle-edit')}
 ${button(esc(mealLabel) + ic('expand_more'), 'guideWizard=false;guidePrefsStep()', 'cycle-edit')}
 </div>`;
}
function cycleHints(p) {
  const rec = cycleRecommendation(p);
  return `<button class="cycle-rec" id="cycleSuggestion" onclick="useSuggestedWeeks()">
   <span>${ic('auto_awesome')}推荐 ${rec.weeks} 周</span><small>${rec.why}</small><i></i></button>`;
}
function cycleFooter() {
  return '<small class="cycle-note" id="cycleInfo"></small>' + callTo('生成计划', 'nextMeasure()');
}
function reflectLength(p) {
  const n = p.cycleWeeks,
    valid = Number.isInteger(n) && n > 0 && n <= MAX_CYCLE_WEEKS;
  const config = planConfig(),
    useAI = !!config.endpoint,
    btn = $('sheet').querySelector('.sf-cta'),
    rec = $('cycleSuggestion');
  const same = n === cycleRecommendation(p).weeks;
  rec.setAttribute('aria-pressed', String(same));
  rec.querySelector(':scope > i').innerHTML = same ? ic('check_circle') : '采用';
  const stored = valid ? pausedFor(p) : null;
  const ready =
    (planJob?.complete && planJob.signature === cycleIdentity(p)) || stored?.days.length === n * 7;
  const at = stored ? stored.days.length / 7 : 0;
  const action = ready
    ? '查看已生成的计划'
    : at
      ? '继续生成第 ' + (at + 1) + ' 周'
      : (useAI ? '用 AI 生成' : '生成') + (valid ? ' ' + n + ' 周' : '') + '计划';
  btn.innerHTML = (useAI && !ready ? ic('auto_awesome') : '') + action;
  $('cycleRange').textContent = valid
    ? cycleRangeText({ start: today(), weeks: n }) + '　·　共 ' + n * 7 + ' 天'
    : '支持 1 到 ' + MAX_CYCLE_WEEKS + ' 周';
  $('cycleInfo').textContent = ready
    ? '可直接查看上次生成的完整安排'
    : at
      ? '已保留前 ' + at + ' 周，无需重复生成'
      : useAI && valid
        ? config.preview
          ? 'AI 交互示例，数据仅在本页演示'
          : (config.fromChat ? '沿用问答服务' : '使用训练与饮食偏好') +
            '，预计 ' +
            Math.ceil(n / CYCLE_BATCH) +
            ' 次请求，可能计费'
        : '包含每天的训练、休息和餐单';
}
function showCycleLoading() {
  const j = planJob,
    c = j.cycle,
    at = c.days.length / 7,
    through = Math.min(at + CYCLE_BATCH, c.weeks);
  const range = at + 1 === through ? '第 ' + through + ' 周' : '第 ' + (at + 1) + ' 至 ' + through + ' 周';
  const error = j.error;
  const status = error ? '生成暂时中断' : '正在安排' + range;
  sfShow(
    'AI 编排计划',
    `<section class="cycle-wait ${error ? 'stopped' : ''}" role="status">
  <div>${ic(error ? 'refresh' : 'auto_awesome')}</div><h2>${status}</h2>
  ${linebar(percent(at, c.weeks))}<small>已完成 ${at} / ${c.weeks} 周</small>
  <p>${esc(error || (at ? '已完成的周次可保留到今天结束。' : '正在搭配课程和餐单，可随时取消。'))}</p>
  ${error ? button('改用本机编排完整周期', 'buildOfflinePlan()', 'sf-link') : ''}
  ${error && at ? button('保留进度，稍后继续', 'pausePlanning()', 'link wide') : ''}
  </section>`,
    'sf-planning',
    at ? 'pausePlanning()' : 'abandonPlan()',
    error
      ? callTo('从第 ' + (at + 1) + ' 周继续', 'continuePlanJob()', 'refresh')
      : at
        ? softTo('保留进度，稍后继续', 'pausePlanning()')
        : softTo('停止生成', 'abandonPlan()')
  );
}
function bookProfile(saved) {
  if (saved) return state.guide;
  const c = planJob?.cycle;
  if (!isCurrentDraft(c)) {
    resetPlanJob();
    toast('日期或设置已更新，请重新生成');
    recommendGuide();
    return null;
  }
  return draftProfile(guideDraft, c);
}
function bookFooter(c, saved, index) {
  if (saved)
    return callTo(
      index == null ? '返回我的计划' : '查看当天日历',
      index == null ? 'shut()' : `dateToPlan('${shift(c.start, index)}')`
    );
  return (
    (state.series || state.guide?.cycle
      ? `<small class="cycle-note">${state.series ? '将结束当前专项' : '将替换当前计划'}，保留已完成的记录</small>`
      : '') + callTo('开始 ' + c.weeks + ' 周计划', 'applyCycle()', 'check')
  );
}
function applyCycle() {
  if (!['sf-planbook', 'sf-planDay', 'sf-weekbook'].includes(drawer) || !bookProfile(false)) return;
  saveGuide(planJob.cycle);
}
function dayRole(w) {
  return !w || w.kind === 'rest'
    ? 'rest'
    : w.kind === 'gym'
      ? 'strength'
      : w.kind === 'track'
        ? 'cardio'
        : strengthTypes.includes(getClass(w.id)?.group)
          ? 'strength'
          : 'cardio';
}
function cycleHeader(c, p) {
  return `<div class="cycle-summary"><small>${c.source === 'ai' ? (planConfig().preview ? 'AI 编排示例' : 'AI 编排') : '本机编排'}　·　${esc(guideGoals[p.goal])}</small>
 <h2>${cycleRangeText(c)}</h2></div>`;
}
function showCycleBook(saved = false, focusWeek = 0) {
  const p = bookProfile(saved),
    c = p?.cycle;
  if (!c) return;
  const entries = c.days.map((_, i) => trainingOn(shift(c.start, i), p, saved));
  const totals = { strength: 0, cardio: 0, rest: 0 };
  entries.forEach((w) => totals[dayRole(w)]++);
  const cal = Array.from({ length: c.weeks }, (_, w) => {
    const row = entries.slice(w * 7, w * 7 + 7);
    return (
      `<div class="cycle-line" data-index="${w}">
    <button aria-label="查看第 ${w + 1} 周计划表" onclick="bookWeek(${w},${saved})"><b>第 ${w + 1} 周</b><small>${cycleStage(w, c.weeks)}</small></button>` +
      row
        .map((x, i) => {
          const n = w * 7 + i,
            date = shift(c.start, n),
            role = dayRole(x);
          return `<button class="${role}${date === today() ? ' today' : ''}" aria-label="${shortDay(date)} ${esc(x?.title || '休息')}，查看餐单" onclick="bookDay(${n},${saved})">${date.endsWith('-01') ? +date.slice(5, 7) + '/1' : +date.slice(-2)}</button>`;
        })
        .join('') +
      '</div>'
    );
  }).join('');
  const chart =
    `<section class="cycle-map"><div class="cycle-line cycle-names"><small>周次</small>` +
    Array.from({ length: 7 }, (_, i) => `<small>${weekday(shift(c.start, i)).slice(-1)}</small>`).join('') +
    '</div>' +
    cal +
    '</section>';
  const counts = `<div class="cycle-totals">${[
    ['strength', '力量'],
    ['cardio', '有氧'],
    ['rest', '恢复'],
  ]
    .map(([key, label]) => `<span><i class="${key}"></i>${label} <b>${totals[key]}</b> 天</span>`)
    .join('')}</div>`;
  const top = saved ? '我的 ' + c.weeks + ' 周计划' : c.weeks + ' 周计划预览';
  sfShow(
    top,
    cycleHeader(c, p) +
      counts +
      `<div class="cycle-sub"><b>训练与餐单</b><small>点周次看整周，点日期看当天</small></div>` +
      chart +
      `<p class="cycle-explain">周期结束后回顾进展。${p.kcalRange ? '配餐按维持能量区间的中点估算。' : ''}</p>` +
      (!saved ? button('调整周期与偏好', 'recommendGuide()', 'link wide') : ''),
    'sf-planbook',
    saved ? 'shut()' : 'recommendGuide()',
    bookFooter(c, saved)
  );
  if (focusWeek > 2)
    requestAnimationFrame(() =>
      $('sheet')
        .querySelector('.cycle-line[data-index="' + focusWeek + '"]')
        ?.scrollIntoView({ block: 'center' })
    );
}
function cycleCourse(w) {
  if (!w || w.kind === 'rest')
    return (
      '<div class="cycle-rest">' +
      markIcon('spa') +
      brief('休息与恢复', '今天不排训练，按体感轻松活动。') +
      '</div>'
    );
  const c = w.kind === 'lesson' ? getClass(w.id) : null;
  const meta =
    w.kind === 'gym'
      ? w.ids.length + ' 个动作 · ' + w.ids.length * w.setCount + ' 组'
      : c
        ? gearLabel(c)
        : ['tread', 'spin'].includes(w.id)
          ? '室内计时'
          : '户外运动';
  let detail = '';
  if (w.kind === 'gym') detail = liftDetail(w);
  else if (c) {
    const parts = makeParts(c, w.minutes),
      work = parts.filter((a) => a.phase !== '热身' && a.phase !== '放松' && a.id !== 'rest');
    const ordered = [...new Set(work.map((a) => a.id))];
    detail =
      `<div class="cycle-steps"><small>包含热身、练习和放松</small>` +
      ordered
        .map((id) => {
          const segments = work.filter((x) => x.id === id),
            name = movesDB[id].title;
          return `<div><b>${esc(name)}</b><span>${segments.length} 段 · 共 ${sum(segments, 'seconds')} 秒</span></div>`;
        })
        .join('') +
      '</div>';
  } else {
    const text = w.legs ? '按日历中的跑走分段跟练。' : w.reason || '按自己的节奏完成，前后都留出放松时间。';
    detail = '<p class="cycle-explain">' + esc(text) + '</p>';
  }
  return `<details class="cycle-course"><summary class="sf-draft-class">${pict(w.photo)}
   <div><small>训练安排</small><h2>${esc(w.title)}</h2><span>${w.minutes} 分钟 · ${esc(meta)}</span></div>
   <i>${ic('expand_more')}</i></summary>${detail}</details>`;
}
function bookDay(n = 0, saved = false, from = -1) {
  const p = bookProfile(saved),
    c = p?.cycle;
  if (!c || !Number.isInteger(n) || n < 0 || n >= c.days.length) return;
  const d = shift(c.start, n),
    w = Math.floor(n / 7),
    work = trainingOn(d, p, saved);
  const days = Array.from({ length: 7 }, (_, i) => {
    const x = w * 7 + i,
      k = shift(c.start, x);
    return `<button aria-pressed="${x === n}" class="${x === n ? 'now' : ''}" onclick="bookDay(${x},${saved},${from})"><small>${k === today() ? '今' : weekday(k).slice(-1)}</small><b>${+k.slice(-2)}</b></button>`;
  }).join('');
  const arrow = (dir) =>
    `<button class="sf-icon" aria-label="${dir > 0 ? '下一周' : '上一周'}" ${w + dir < 0 || w + dir >= c.weeks ? 'disabled' : ''} onclick="bookDay(${n + dir * 7},${saved},${from})">${ic(dir > 0 ? 'chevron_right' : 'chevron_left')}</button>`;
  const nav = `<div class="cycle-jump">${arrow(-1)}${button(`第 ${w + 1} / ${c.weeks} 周　·　${cycleStage(w, c.weeks)}` + ic('expand_more'), `showCycleBook(${saved},${w})`, 'sf-text')}${arrow(1)}</div><div class="sf-week">${days}</div>`;
  const ms = p.times
    .map((time, slot) => ({ slot, time, ...guideMeal(p, d, slot) }))
    .sort((a, b) => a.time.localeCompare(b.time));
  const meals =
    sfTitle('全天餐单', `<small>约 ${sum(ms, 'kcal')} 千卡</small>`) +
    panel(
      ms
        .map(
          (m) =>
            `<details class="sf-draft-row"><summary>${plate(m.recipe)}<div><small>${slots[m.slot]}　${esc(m.time)}</small><b>${esc((m.flex ? '弹性餐 · ' : '') + m.recipe.name)}</b></div><small>${m.kcal} 千卡</small>${ic('expand_more')}</summary><p>${m.items.map((x) => esc(x.name) + ' ' + x.g + ' g').join(' · ')}</p></details>`
        )
        .join(''),
      'sf-draft-meals'
    );
  sfShow(
    shortDay(d) + ' · ' + weekday(d),
    nav + cycleCourse(work) + meals,
    'sf-planDay',
    from === -1 ? `showCycleBook(${saved},${w})` : `bookWeek(${w},${saved},${!!from})`,
    bookFooter(c, saved, n)
  );
}
function openCycleBook() {
  if (!state.guide?.cycle) return guideSetup();
  showCycleBook(true, clip(fitWeek(guideDate()) - 1, 0, state.guide.cycle.weeks - 1));
}
function calendarCycleLabel(p, d) {
  if (!hasGuide()) return '';
  if (d < p.start) return '周期开始前';
  const f = seriesFor(d);
  if (f) return f.info.name + ' · 第 ' + (f.week + 1) + ' 周';
  if (!p.cycle) return guideGoals[p.goal] + ' · 第 ' + fitWeek(d) + ' 周 ' + fitPhase(d) + '期';
  return beyondCycle(p, d)
    ? '本周期至 ' + shortDay(cycleEnd(p.cycle))
    : guideGoals[p.goal] +
        ' · 第 ' +
        fitWeek(d) +
        ' / ' +
        p.cycle.weeks +
        ' 周 · ' +
        cycleStage(fitWeek(d) - 1, p.cycle.weeks);
}
function cycleNext(d) {
  const c = state.guide.cycle;
  return panel(
    sfRow(
      '本周期至 ' + cycleStamp(cycleEnd(c)),
      d > today() && cycleEnd(c) >= today() ? '查看本周期的训练与餐单' : '回顾进展，安排下一个周期',
      cycleEnd(c) >= today() ? 'openCycleBook()' : 'guideSetup()',
      markIcon('calendar_today')
    )
  );
}
function bookWeek(w = 0, saved = false, food = false) {
  const p = bookProfile(saved),
    c = p?.cycle;
  if (!c || !Number.isInteger(w) || w < 0 || w >= c.weeks) return;
  const start = shift(c.start, 7 * w),
    end = shift(start, 6);
  const arrow = (dir) =>
    `<button class="sf-icon" aria-label="${dir > 0 ? '下一周' : '上一周'}" ${w + dir < 0 || w + dir >= c.weeks ? 'disabled' : ''} onclick="bookWeek(${w + dir},${saved},${food})">${ic(dir > 0 ? 'chevron_right' : 'chevron_left')}</button>`;
  const nav = `<div class="cycle-jump">${arrow(-1)}<b>${shortDay(start)} — ${shortDay(end)}</b>${arrow(1)}</div>`;
  const tabs = `<div class="sf-seg">${sfPill('训练表', `bookWeek(${w},${saved},false)`, !food)}${sfPill('一周餐单', `bookWeek(${w},${saved},true)`, food)}</div>`;
  const items = Array.from({ length: 7 }, (_, i) => {
    const n = w * 7 + i,
      d = shift(c.start, n),
      x = trainingOn(d, p, saved),
      type = dayRole(x);
    const date = `<span class="cycle-day ${type}"><small>${weekday(d)}</small><b>${+d.slice(-2)}</b></span>`;
    const open = `bookDay(${n},${saved},${food ? 1 : 0})`;
    if (food) {
      const rows = p.times
        .map((time, slot) => ({ time, slot, ...guideMeal(p, d, slot) }))
        .sort((a, b) => a.time.localeCompare(b.time));
      return button(
        date +
          '<span class="cycle-food">' +
          rows
            .map(
              (t) => `<span><small>${slots[t.slot]}</small>${esc(t.flex ? '弹性餐' : t.recipe.name)}</span>`
            )
            .join('') +
          '</span>' +
          ic('chevron_right'),
        open,
        'sf-row'
      );
    }
    const label = type === 'rest' ? '恢复日' : type === 'strength' ? '力量' : '有氧';
    const text =
      x?.kind === 'gym'
        ? gymMeta(x)
        : type === 'rest'
          ? '按体感轻松活动'
          : label + ' · ' + x.minutes + ' 分钟';
    return sfRow(x?.title || '休息与恢复', text, open, date);
  }).join('');
  const title = '第 ' + (w + 1) + ' / ' + c.weeks + ' 周 · ' + cycleStage(w, c.weeks);
  sfShow(
    title,
    nav + tabs + panel(items, 'cycle-agenda'),
    'sf-weekbook',
    `showCycleBook(${saved},${w})`,
    bookFooter(c, saved)
  );
}

'use strict';

// Daily drink logging stays independent of food energy and the time of the last workout.
const waterWeek = [1, 2, 3, 4, 5, 6, 7];
const drinkIntervals = [30, 60, 90, 120, 180];
const drinkClock = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
function waterConfig() {
  const legacy = state.schedules?.water;
  const p = state.hydration || (legacy ? { on: true, start: legacy, end: legacy } : {});
  return {
    on: false,
    start: '08:00',
    end: '20:00',
    interval: 120,
    cup: 250,
    goalMode: 'auto',
    goal: 0,
    quiet: false,
    quietStart: '12:00',
    quietEnd: '14:00',
    stopAtGoal: true,
    mutedOn: '',
    ...p,
    days: Array.isArray(p.days) ? waterWeek.filter((n) => p.days.includes(n)) : waterWeek.slice(),
  };
}
function drinkingReference() {
  const g = state.guide;
  if (!g || recordingOnly(g) || !(g.age >= 19) || g.level !== 0) return 0;
  return g.sex === 'm' ? 1700 : g.sex === 'f' ? 1500 : 0;
}
function drinkingGoal(p = waterConfig()) {
  if (p.goalMode === 'custom') return p.goal;
  if (p.goalMode === 'auto') return drinkingReference();
  return 0;
}
function drinkingAdvice() {
  const g = state.guide;
  if (recordingOnly(g) || !(g?.age >= 19)) return '默认只记录饮水。如需控制液体摄入，请遵医嘱设置。';
  const reference = drinkingReference();
  if (g.level !== 0) return '运动和出汗会改变需水量，暂不设固定目标。可按个人情况设置。';
  return reference
    ? `温和天气、活动量低时，每日参考 ${reference} 毫升。`
    : '温和天气下，低活动量成年人可参考每天 1500–1700 ml。未设具体目标。';
}
const drunkOn = (d) =>
  round(
    sum(
      state.water.filter((x) => x.day === d),
      'ml'
    ),
    1
  );
const drinkPercent = (ml, goal) => (goal > 0 ? clip(Math.floor((ml * 100) / goal), 0, 100) : 0);
const waterTime = (n) => digits(n / 60) + ':' + digits(n % 60);
const drinkMinute = (s) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
function waterSlots(p) {
  if (
    !drinkClock.test(p.start) ||
    !drinkClock.test(p.end) ||
    p.start > p.end ||
    !drinkIntervals.includes(p.interval)
  )
    return [];
  if (
    p.quiet &&
    (!drinkClock.test(p.quietStart) || !drinkClock.test(p.quietEnd) || p.quietStart >= p.quietEnd)
  )
    return [];
  const times = [];
  for (let m = drinkMinute(p.start); m <= drinkMinute(p.end); m += p.interval) {
    const at = waterTime(m);
    if (!p.quiet || at < p.quietStart || at >= p.quietEnd) times.push(at);
  }
  return times;
}
function waterPaused(p, d) {
  const goal = drinkingGoal(p);
  return p.mutedOn === d || (p.stopAtGoal && goal > 0 && drunkOn(d) >= goal);
}
// The offline preview uses the same local wall-clock windows as Android.
function nextWaterTime(p, now = new Date()) {
  if (!p.on) return null;
  const slots = waterSlots(p);
  for (let i = 0; i <= 7; i++) {
    const d = shift(dateKey(now), i);
    if (!p.days.includes(new Date(d + 'T12:00:00').getDay() || 7) || waterPaused(p, d)) continue;
    for (const t of slots) {
      const dt = new Date(d + 'T' + t + ':00');
      if (dt > now && dateKey(dt) === d && waterTime(dt.getHours() * 60 + dt.getMinutes()) === t) return dt;
    }
  }
  return null;
}
function waterReminderLabel(p = waterConfig(), info = waterStatus()) {
  if (!p.on) return '未开启';
  if (bridge && !info.notification) return '通知未开启';
  const date = info.next ? new Date(info.next) : nextWaterTime(p);
  if (!date) return '检查提醒时段';
  const hhmm = waterTime(date.getHours() * 60 + date.getMinutes());
  return '预计下次 ' + (dateKey(date) === today() ? '' : shortLabel(dateKey(date)) + ' ') + hhmm;
}
let lastWaterSync = '';
function waterPayload(p, d) {
  return JSON.stringify({ ...p, target: drinkingGoal(p), loggedDate: d, loggedMl: drunkOn(d) });
}
function syncDrinkingProgress(d, settings = false) {
  if (!bridge || (!settings && !state.hydration?.on)) return;
  const p = waterConfig(),
    payload = waterPayload(p, d);
  try {
    if (settings) bridge.hydration(payload, JSON.stringify(state.schedules || {}));
    else if (payload !== lastWaterSync) bridge.syncWater(payload);
    lastWaterSync = payload;
  } catch {
    toast('记录已保存，饮水提醒未同步。请重新保存提醒设置。');
    return false;
  }
  return true;
}
function refreshDrinks() {
  render();
  if (drawer === 'sf-drink' || drawer === 'sf-drink-entry') waterPlan();
}
function fuelWater(ml) {
  if (!Number.isInteger(ml) || ml <= 0 || ml > 5000) return toast('请核对实际饮水量');
  const entry = { id: uid(), day: today(), time: clock(), ml };
  state.water.push(entry);
  if (!save()) return;
  refreshDrinks();
  offerUndo('已记 ' + ml + ' ml', () => {
    state.water = state.water.filter((x) => x.id !== entry.id);
    if (!save()) return;
    refreshDrinks();
    toast('已撤销这笔饮水');
  });
}
function waterUndo(id) {
  const i = state.water.findIndex((x) => x.id === id && x.day === today());
  if (i < 0) return;
  const [row] = state.water.splice(i, 1);
  if (!save()) return;
  refreshDrinks();
  offerUndo('已移除 ' + row.ml + ' ml', () => {
    if (state.water.some((x) => x.id === id)) return;
    state.water.splice(i, 0, row);
    if (save()) refreshDrinks();
  });
}
function pauseWater() {
  const p = waterConfig();
  p.mutedOn = p.mutedOn === today() ? '' : today();
  state.hydration = p;
  if (save()) refreshDrinks();
}
function hydrationCard() {
  return panel(
    sfRow(
      '今日饮水 · ' + drunkOn(today()) + ' ml',
      waterReminderLabel(),
      'waterPlan()',
      markIcon('local_drink', 'blue')
    )
  );
}
function customDrink() {
  sfShow(
    '记录饮水',
    panel(
      `<div class="water-in">${textLabel('这次喝了多少毫升？', 'drinkMl', waterConfig().cup, 'number', 'min="1" max="5000" inputmode="numeric"')}</div>`
    ),
    'sf-drink-entry',
    'waterPlan()',
    callTo('保存记录', `fuelWater(Number($('drinkMl').value))`, 'check')
  );
  $('drinkMl').select();
}
function waterChart(d) {
  const days = Array.from({ length: 7 }, (_, i) => shift(d, i - 6));
  const values = days.map(drunkOn);
  const max = Math.max(1, drinkingGoal(), ...values);
  return `<div class="water-bars">${days.map((key, i) => `<div aria-label="${key} 已记录 ${values[i]} 毫升" class="${key === d ? 'current' : ''}"><b>${values[i] || '—'}</b><span><i style="height:${percent(values[i], max)}%"></i></span><small>${key === d ? '今天' : weekday(key)}</small></div>`).join('')}</div>`;
}
function refreshDrinkTime() {
  const next = $('waterNextLabel');
  if (next && drawer === 'sf-drink') next.textContent = waterReminderLabel();
}
function waterPlan() {
  const p = waterConfig(),
    d = today(),
    info = waterStatus();
  const ml = drunkOn(d),
    goal = drinkingGoal(p),
    pct = drinkPercent(ml, goal);
  const regular = p.goalMode === 'auto';
  const range =
    regular && !goal && state.guide?.age >= 19 && !recordingOnly(state.guide) && state.guide.level === 0;
  const goalText = goal
    ? (regular ? '参考 ' : '目标 ') + goal + ' ml'
    : range
      ? '参考 1500–1700 ml'
      : '只记录饮水量';
  const log = state.water.filter((x) => x.day === d).reverse();
  const paused = waterPaused(p, d);
  const subtitle = !p.on
    ? '安排每天的喝水时间'
    : p.mutedOn === d
      ? '今天已静音'
      : paused
        ? regular
          ? '已达参考量，今天暂停'
          : '已达目标，今天暂停'
        : waterDaysLabel(p.days) + ' · ' + p.start + (p.start === p.end ? '' : ' – ' + p.end);
  const fill = pct;
  const cups = [...new Set([p.cup, 150, 250, 350, 500])].slice(0, 3).sort((a, b) => a - b);
  const glass = `<div class="drink-level${goal ? '' : ' plain'}${fill ? '' : ' empty'}" style="--level:${fill}%"><div class="drink-wave"></div>${goal ? `<strong>${pct}<small>%</small></strong>` : ic('water_drop')}</div>`;
  const top = `<section class="water-banner"><div><span>${ic('water_drop')} 今日已喝</span><b>${ml} <small>ml</small></b>
    <p>${goalText}</p></div>${glass}</section>
    <div class="drink-cups">${cups.map((n) => button('+' + n + '<small>ml</small>', `fuelWater(${n})`, n === p.cup ? 'default-cup' : '')).join('')}${button('其他', 'customDrink()', '')}</div>`;
  const permission =
    bridge && p.on && !info.notification
      ? button('允许通知', `bridge.systemOptions('notifications')`, 'sf-text')
      : '';
  const mute =
    p.on && (!paused || p.mutedOn === d)
      ? button(p.mutedOn === d ? '恢复提醒' : '今天静音', 'pauseWater()', 'sf-text')
      : '';
  const reminders = panel(
    sfRow('饮水提醒', subtitle, 'waterSetup()', markIcon('notifications_none', 'blue')) +
      (p.on
        ? `<div class="water-next"><span id="waterNextLabel">${esc(waterReminderLabel(p, info))}</span>${permission || mute}</div>`
        : ''),
    'drink-alert'
  );
  const advice = `<details class="drink-advice"><summary>${regular ? '饮水参考依据' : '每日饮水说明'}${ic('expand_more')}</summary>
    <p>${esc(drinkingAdvice())} 饮水量不含食物里的水。建议少量多次，天热或运动出汗时按实际需要调整。有医嘱时遵医嘱。</p>
    <small>参考《中国居民膳食指南（2022）》</small></details>`;
  const rows = log
    .map(
      (x) =>
        `<div class="water-line">${ic('local_drink')}<span>${esc(x.time)}</span><b>${x.ml} ml</b>${glyph('delete_outline', `waterUndo('${x.id}')`, `移除 ${x.time} 的 ${x.ml} 毫升`)}</div>`
    )
    .join('');
  sfShow(
    '饮水计划',
    top +
      reminders +
      advice +
      sfTitle('近 7 天', '<small>单位 ml</small>') +
      panel(waterChart(d)) +
      sfTitle('今日记录', '<small>' + log.length + ' 次</small>') +
      (rows ? panel(rows) : '<p class="drink-empty">喝水后，点上面的杯量就能记一笔。</p>'),
    'sf-drink',
    'shut()',
    '',
    glyph('settings', 'waterSetup()', '设置饮水目标和提醒'),
    'drink-screen'
  );
}
function waterDaysLabel(days) {
  const key = days.join('');
  if (key === '1234567') return '每天';
  if (key === '12345') return '周一至周五';
  if (key === '67') return '周末';
  return days.length ? '每周' + days.map((n) => '一二三四五六日'[n - 1]).join('、') : '未选日期';
}
let previousReminderFields = null;
function returnToReminders() {
  const fields = previousReminderFields;
  previousReminderFields = null;
  setReminders();
  for (const [id, key, value] of fields || []) if ($(id)) $(id)[key] = value;
  mealReminderMode();
}
function waterToggle(id, title, on, note = '') {
  return `<label class="switch-row drink-toggle"><span><b>${esc(title)}</b>${note ? `<small>${esc(note)}</small>` : ''}</span><input role="switch" id="${id}" type="checkbox" ${on ? 'checked' : ''}></label>`;
}
function waterSetup() {
  const p = waterConfig(),
    ref = drinkingReference(),
    from = drawer;
  const back =
    from === 'sf-drink' ? 'waterPlan()' : from === 'dailyReminders' ? 'returnToReminders()' : 'shut()';
  previousReminderFields =
    from === 'dailyReminders'
      ? [...$('sheet').querySelectorAll('input[id]')].map((input) => {
          const k = input.type === 'checkbox' ? 'checked' : 'value';
          return [input.id, k, input[k]];
        })
      : null;
  const goalEditor =
    choices(
      'hGoalMode',
      '每日饮水量',
      [
        ['auto', ref ? '参考量' : '按资料'],
        ['custom', '自己设定'],
        ['none', '只记录'],
      ],
      p.goalMode,
      'drink-choice'
    ) +
    `<div id="hCustom">${textLabel('每日目标（ml）', 'hGoal', p.goal || ref || '', 'number', 'min="1" max="9999" inputmode="numeric" placeholder="填写个人目标"')}</div>
    <p class="drink-note" id="hAdvice">${esc(drinkingAdvice())}</p>` +
    choices(
      'hCup',
      '首页一杯的容量',
      [150, 200, 250, 350, 500].map((n) => [n, n + ' ml']),
      p.cup,
      'drink-choice'
    );
  const repeat = `
    <fieldset class="water-days"><legend>重复</legend>
    <div class="water-presets">${[
      ['1234567', '每天'],
      ['12345', '周一至周五'],
      ['67', '周末'],
    ]
      .map(([key, label]) => sfPill(label, `presetWaterDays('${key}')`, false))
      .join('')}</div>
    <div class="water-week">${waterWeek.map((n) => `<label><input class="hDay" type="checkbox" value="${n}" aria-label="星期${'一二三四五六日'[n - 1]}" ${p.days.includes(n) ? 'checked' : ''}><span>${'一二三四五六日'[n - 1]}</span></label>`).join('')}</div></fieldset>`;
  const options =
    waterToggle('hOn', '定时提醒', p.on, '按手机当地时间重复') +
    `<div id="hSchedule">${repeat}
      <div class="row">${textLabel('从几点开始', 'hStart', p.start, 'time')}${textLabel('到几点结束', 'hEnd', p.end, 'time')}</div>` +
    choices(
      'hEvery',
      '提醒间隔',
      drinkIntervals.map((n) => [n, n % 60 ? n + ' 分钟' : n / 60 + ' 小时']),
      p.interval,
      'drink-choice'
    ) +
    waterToggle('hQuiet', '免打扰时段', p.quiet) +
    `<div class="row" id="hRest">${textLabel('暂停提醒', 'hQuietStart', p.quietStart, 'time')}${textLabel('恢复提醒', 'hQuietEnd', p.quietEnd, 'time')}</div>` +
    waterToggle('hStop', '达到当天目标后暂停', p.stopAtGoal, '下一个提醒日自动恢复') +
    `<div class="drink-preview" aria-live="polite" id="waterPreview"></div></div>`;
  sfShow(
    '饮水设置',
    `<form id="drinkForm" onsubmit="return false">${panel(goalEditor, 'drink-options')}${panel(options, 'drink-options')}<div id="waterPermission"></div></form>`,
    'sf-drink-config',
    back,
    callTo('保存饮水设置', 'saveWaterSettings()', 'check'),
    '',
    'drink-screen'
  );
  $('drinkForm').addEventListener('input', drawDrinkOptions);
  refreshWaterPermission();
  drawDrinkOptions();
}
function refreshWaterPermission() {
  if (drawer === 'sf-drink') return waterPlan();
  const el = $('waterPermission');
  if (!el) return;
  if (!bridge) {
    el.innerHTML = '<p class="drink-note">在安卓版中开启通知后，即可收到提醒。</p>';
    return;
  }
  const info = waterStatus(),
    expanded = el.querySelector('details')?.open;
  el.innerHTML =
    `${info.notification ? '' : panel(sfRow('允许系统通知', '未开启时收不到饮水提醒', `bridge.systemOptions('notifications')`, markIcon('notifications_none', 'blue')))}
  <details class="drink-advice" ${expanded ? 'open' : ''}><summary>通知与后台${ic('expand_more')}</summary>` +
    panel(
      sfRow(
        '系统通知',
        info.notification ? '已允许' : '去开启',
        `bridge.systemOptions('notifications')`,
        markIcon('notifications_none')
      ) +
        sfRow(
          '电池与后台限制',
          info.battery ? '已允许后台运行' : '查看设置',
          `bridge.systemOptions('battery')`,
          markIcon('battery_saver')
        ) +
        switchRow(
          '常驻通知',
          '显示下次提醒时间',
          `toggleWaterService(${!info.running})`,
          markIcon('local_drink', 'blue'),
          info.running
        )
    ) +
    '<p>省电模式可能延迟通知。请根据实际情况安排提醒，按需喝水。</p></details>';
}
function toggleWaterService(on) {
  if (on && !state.hydration?.on) return toast('先保存已开启的定时提醒');
  bridge?.waterSession(on);
  setTimeout(refreshWaterPermission, 700);
}
function presetWaterDays(key) {
  for (const el of document.querySelectorAll('.hDay')) el.checked = key.includes(el.value);
  drawDrinkOptions();
}
function collectDrinks() {
  const goalMode = chosen('hGoalMode');
  return {
    ...waterConfig(),
    goalMode,
    goal: goalMode === 'custom' ? Number($('hGoal').value) : 0,
    on: $('hOn').checked,
    cup: Number(chosen('hCup')),
    start: $('hStart').value,
    end: $('hEnd').value,
    interval: Number(chosen('hEvery')),
    days: [...document.querySelectorAll('.hDay:checked')].map((el) => Number(el.value)),
    quiet: $('hQuiet').checked,
    quietStart: $('hQuietStart').value,
    quietEnd: $('hQuietEnd').value,
    stopAtGoal: $('hStop').checked,
  };
}
function waterProblem(p) {
  if (!Number.isInteger(p.cup) || p.cup < 1 || p.cup > 5000) return '请设置一杯的容量';
  if (p.goalMode === 'custom' && (!Number.isInteger(p.goal) || p.goal <= 0 || p.goal > 9999))
    return '请核对每日饮水目标';
  if (!p.on) return '';
  if (!p.days.length) return '请选择至少一个提醒日';
  if (!p.start || !p.end || p.start > p.end) return '开始和结束要在同一天，结束不能早于开始';
  if (p.quiet && (!p.quietStart || !p.quietEnd || p.quietStart >= p.quietEnd))
    return '请检查免打扰时段的起止时间';
  if (!waterSlots(p).length) return '没有可用的提醒时间，请调整时段';
  return '';
}
function drawDrinkOptions() {
  const p = collectDrinks();
  $('hCustom').hidden = p.goalMode !== 'custom';
  $('hAdvice').hidden = p.goalMode !== 'auto';
  $('hSchedule').hidden = !p.on;
  $('hRest').hidden = !p.quiet;
  $('hStop').closest('label').hidden = !drinkingGoal(p);
  const presets = document.querySelectorAll('.water-presets button');
  for (const [i, key] of ['1234567', '12345', '67'].entries())
    presets[i].setAttribute('aria-pressed', p.days.join('') === key);
  const problem = waterProblem(p),
    times = waterSlots(p);
  $('waterPreview').innerHTML = problem
    ? esc(problem)
    : `<b>${esc(waterDaysLabel(p.days))} · 每天最多 ${times.length} 次</b><span>${times.join('　')}</span>`;
}
function saveWaterSettings() {
  let cfg = collectDrinks();
  const problem = waterProblem(cfg);
  if (problem) return toast(problem);
  const old = waterConfig();
  if (!cfg.on) cfg = { ...old, on: false, cup: cfg.cup, goalMode: cfg.goalMode, goal: cfg.goal, mutedOn: '' };
  if (!cfg.quiet) {
    cfg.quietStart = old.quietStart;
    cfg.quietEnd = old.quietEnd;
  }
  state.hydration = cfg;
  if (state.schedules?.water) delete state.schedules.water;
  if (!save({ waterSettings: true })) return;
  const result = syncDrinkingProgress(today(), true);
  render();
  sfDismiss();
  if (result !== false) toast(bridge ? '饮水设置已保存' : '已保存预览，安卓版可接收提醒');
}

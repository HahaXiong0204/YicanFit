'use strict';

// Approximate general-intensity activities for manual records, from the 2024 Adult Compendium.
// Keep this separate from timed lessons, where work and rest are accumulated per movement.
const journalMet = Object.freeze({
  散步: 3.5,
  跑步: 7.5,
  骑行: 4,
  游泳: 6,
  力量训练: 3.5,
  家务: 3.3,
  羽毛球: 5.5,
  网球: 6.8,
  篮球: 7.5,
  足球: 7,
  排球: 4,
  乒乓球: 4,
  瑜伽: 2.3,
  飞盘: 3,
  舞蹈: 3.8,
  爬楼: 6.8,
  跳绳: 11,
  椭圆机: 5,
  普拉提: 2.8,
  划船: 5,
});
function canEstimateMotion() {
  const p = state.guide;
  return !!p && !recordingOnly(p) && Number.isInteger(p.age) && p.age >= 19 && p.age <= 59;
}
function effortWeight(d) {
  // Never recalculate yesterday using a weigh-in from tomorrow.
  const g = state.guide;
  let when = g?.start <= d ? g.start : '';
  let weight = when ? +g.weight : 0;
  for (const b of state.body) {
    if (b.day <= d && b.day >= when && +b.kg > 0) {
      weight = +b.kg;
      when = b.day;
    }
  }
  return Number.isFinite(weight) && weight > 0 ? weight : 0;
}
function manualEffort(x) {
  if (x.kind || !canEstimateMotion() || !Object.hasOwn(journalMet, x.name)) return null;
  const kg = effortWeight(x.day),
    minutes = Number(x.minutes);
  if (!kg || !(minutes >= 1 && minutes <= 1440)) return null;
  const met = journalMet[x.name];
  const kcal = round(((met - 1) * minutes * kg) / 60);
  return kcal > 0
    ? { kcal, kg, method: `按${x.name}的参考强度 ${met} MET 和补记时长估算，实际强度可能不同。` }
    : null;
}
function effortFor(x) {
  if (!canEstimateMotion()) return null;
  const e = x.effort || manualEffort(x);
  return e && Number.isFinite(e.kcal) && e.kcal > 0 ? e : null;
}
function movementMinutes(logs) {
  return realSeconds(logs) > 0 && realSeconds(logs) < 60 ? '不足 1' : countedMinutes(logs);
}
function dailyEffort(d) {
  const logs = movesOn(d);
  const estimates = logs.map(effortFor).filter(Boolean);
  const missing = logs.length - estimates.length;
  const kcal = round(sum(estimates, 'kcal'));
  return { logs, missing, kcal, known: canEstimateMotion() && (!logs.length || estimates.length > 0) };
}
function energyStrip(d) {
  const spent = dailyEffort(d),
    goal = goalFuel(),
    used = energy(d);
  const mealLabel = meals(d).length
    ? goal
      ? `参考 ${round(goal)} 千卡`
      : `已记录 ${new Set(meals(d).map((x) => x.slot)).size} 餐`
    : '还没记餐';
  const moveLabel = !spent.known
    ? recordingOnly(state.guide)
      ? '仅记录活动'
      : '暂无估算'
    : spent.missing
      ? '部分记录可估算'
      : spent.logs.length
        ? `已记录 ${movementMinutes(spent.logs)} 分钟`
        : '还没记运动';
  const figure = (icon, title, value, note, fn, cl, pct = 0) => {
    const unit = value === '—' ? '' : '<em>千卡</em>';
    return button(
      `<span class="day-symbol" style="--progress:${pct * 3.6}deg">${ic(icon)}</span>` +
        `<span class="day-value"><span>${title}</span><b>${value}${unit}</b><small>${esc(note)}</small></span>`,
      fn,
      `day-counter ${cl}`
    );
  };
  return `<section aria-label="当日能量" class="day-energy">${figure(
    'restaurant',
    '饮食摄入',
    used,
    mealLabel,
    `openDietAt('${d}')`,
    'day-food-count',
    percent(used, goal)
  )}${figure(
    'local_fire_department',
    '运动消耗',
    spent.known ? (spent.kcal ? '约 ' + spent.kcal : 0) : '—',
    moveLabel,
    `effortDetails('${d}')`,
    'day-move-count'
  )}</section>`;
}
function effortDetails(d) {
  const e = dailyEffort(d);
  const text = e.known ? (e.kcal ? '约 ' + e.kcal + ' 千卡' : '0 千卡') : '暂无估算';
  const intro = `<div class="effort-top">${markIcon('local_fire_department')}<div><small>${shortLabel(d)} · 运动消耗</small><b>${text}</b></div></div>`;
  const notices = [];
  if (!canEstimateMotion()) notices.push('活动消耗估算适用于 19–59 岁的一般成人，需要有年龄和体重记录。');
  else if (e.missing) notices.push(`有 ${e.missing} 项运动缺少相应的强度、体重或时长数据，未计入估算。`);
  const rows = e.logs.map((x) => {
    const estimate = effortFor(x);
    const met = estimate ? `约 ${estimate.kcal} 千卡` : '未估算';
    return sfRow(
      x.title || x.name,
      `${x.time || ''}　${niceTime(x)}`,
      `recordDetail('${x.id}','effort')`,
      markIcon(x.mode ? trackIcon(x.mode) : x.kind === 'gym' ? 'fitness_center' : 'directions_run'),
      `<span class="effort-k">${met}</span>${ic('chevron_right')}`
    );
  });
  sfShow(
    '运动消耗',
    panel(intro + (rows.join('') || '<p class="effort-empty">当天还没有保存运动记录</p>')) +
      notices.map((t) => `<p class="note">${esc(t)}</p>`).join('') +
      panel(
        '<div class="estimate-note"><b>这个数字怎么算？</b><p>只合计已保存运动比静息多消耗的热量。未完成的计划、步数和全天基础代谢不计入，也不会改变饮食目标。</p><p>参考《2024 成人身体活动汇编》，用相近活动的代谢当量减 1，乘以体重（公斤）与实际时长（小时）。点一条运动可查看估算依据。</p></div>'
      ),
    'sf-effort',
    'shut()',
    softTo('补记运动', `openSportLog('${d}')`, 'add')
  );
}

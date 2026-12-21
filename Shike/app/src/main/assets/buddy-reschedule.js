'use strict';
// A swap exchanges two dates. Postponing rotates the affected classes through the next rest day.
function swapRequest(q) {
  if (!/运动|训练|课|锻炼|健身|推迟|延后|改天练|挪到|挪去|明天再练|明天补练|调休|对调|调换|改天再练/.test(q))
    return false;
  return (
    /对调|调换|互换|交换|挪|移到|推到|推迟|推后|顺延|延后|改天再?练|调到|改到|换到|明天再练|明天补练/.test(
      q
    ) &&
    !/(?:改到|调到|换到|挪到)(?:\d+分钟|室内|室外|健身房|家里|户外|工位)/.test(q) &&
    !/餐|吃饭|饮食/.test(q)
  );
}
function swapDates(c) {
  return c.dates || [c.d, c.other];
}
function rotatedWorkouts(days) {
  const classes = days.map((d) => trainingOn(d));
  return [classes.at(-1), ...classes.slice(0, -1)];
}
function swapSafety(c) {
  const dates = swapDates(c);
  for (const d of dates) {
    const blocked = buddyLock('motion', d);
    if (blocked) return blocked;
  }
  if (rotatedWorkouts(dates).some((x, i) => outdoorWorkout(x) && weatherFor(dates[i])?.indoor))
    return '有一天的天气不适合户外运动。可以先改成室内训练。';
  return '';
}
function swapVersion(card) {
  return JSON.stringify(swapDates(card).map((d) => buddyPlanKey({ kind: 'motion', d })));
}
function workoutSummary(x) {
  return x.title + (x.minutes ? ' · ' + x.minutes + ' 分钟' : '');
}
function proposeSwap(q) {
  const todayDate = today(),
    tomorrow = shift(todayDate, 1),
    later = shift(todayDate, 2);
  const explicit = /对调|调换|互换|交换/.test(q);
  const oneDay = /(?:推迟|推后|顺延|延后)(?:1|一)[天日]/.test(q);
  const fromTomorrow = /明[天日]/.test(q) && (/后天/.test(q) || oneDay) && !/今[天日]/.test(q);
  const a = fromTomorrow ? tomorrow : todayDate,
    b = fromTomorrow || /后天/.test(q) ? later : tomorrow;
  const ask = {
    text: '请在日历上选日期，或说“今天和明天的训练对调”。',
    card: { kind: 'link', link: 'plan', d: todayDate },
  };
  if (
    /昨天|前天|大后天|[一二三四五六七八九十0-9]+天后|[两二三四五六七八九十2-9]天|点钟|\d点|早上|上午|下午|晚上|下周|周[一二三四五六日天]|[今明][早晚]/.test(
      q
    ) ||
    (!/明[天日]|后天/.test(q) && !oneDay) ||
    (/今[天日]/.test(q) && /明[天日]/.test(q) && /后天/.test(q)) ||
    (!explicit &&
      (/挪到今|调到今|改到今|推到今|后天.*(?:挪到|改到|推到)明/.test(q) || (oneDay && /后天/.test(q))))
  )
    return ask;
  const blocked = buddyLock('motion', a) || buddyLock('motion', b);
  if (blocked) return lockedReply('motion', a, null, blocked);
  const first = trainingOn(a),
    second = trainingOn(b);
  if (first.kind === 'rest' && !explicit)
    return {
      text: shortLabel(a) + '已经是休息日，其他日期的安排没变。',
      card: { kind: 'link', link: 'plan', d: b },
    };
  if (
    explicit &&
    first.kind === second.kind &&
    first.id === second.id &&
    first.minutes === second.minutes &&
    !first.legs &&
    !second.legs
  )
    return { text: '这两天的训练安排相同，我保留了原计划。' };
  const dates = [a, b];
  if (!explicit) {
    // Never silently drop a session or move one past this cycle. Show at most a week in one confirmation.
    while (trainingOn(dates.at(-1)).kind !== 'rest') {
      const next = shift(dates.at(-1), 1);
      if (daysBetween(a, next) > 6 || buddyLock('motion', next))
        return {
          text: '后面的安排没有足够空位，我保留了原计划。也可以说“' + shortLabel(a) + '改成休息”。',
          card: { kind: 'link', link: 'plan', d: a },
        };
      dates.push(next);
    }
  }
  const card = {
    kind: 'swap',
    status: 'preview',
    d: a,
    other: b,
    dates,
    postpone: !explicit,
    titles: rotatedWorkouts(dates).map(workoutSummary),
    applied: explicit ? '两天的训练已调换，餐单照旧。' : shortLabel(a) + '休息，训练已顺延，餐单照旧。',
  };
  const reason = swapSafety(card);
  if (reason) return lockedReply('motion', a, null, reason);
  card.stamp = swapVersion(card);
  const text = explicit
    ? '调换后这样练，可以吗？'
    : dates.length === 2
      ? '把休息日挪过来，确认一下新安排。'
      : shortLabel(b) + '也有课。我会把训练依次往后挪，空出' + shortLabel(a) + '。';
  return { text, card };
}
function applySwapCard(c) {
  const blocked = swapSafety(c);
  if (blocked) return blocked;
  if (c.status !== 'preview' || c.stamp !== swapVersion(c)) return '训练安排有变化，请重新选择。';
  const edits = (state.motionEdits ??= {}),
    days = swapDates(c);
  const arranged = rotatedWorkouts(days).map(exerciseOverride);
  c.previous = days.map((d) => edits[d] || null);
  c.token = uid();
  days.forEach((d, i) => {
    edits[d] = { ...arranged[i], buddyId: c.token };
  });
  c.status = 'applied';
  return '';
}
function canUndoSwap(c) {
  return (
    c.status === 'applied' &&
    !!c.token &&
    swapDates(c).every((d) => state.motionEdits?.[d]?.buddyId === c.token && !buddyLock('motion', d))
  );
}
function undoSwapCard(c) {
  if (!canUndoSwap(c)) return '其中一天已变更或已开始，保留现在的安排。';
  swapDates(c).forEach((d, i) => {
    if (c.previous[i]) state.motionEdits[d] = c.previous[i];
    else delete state.motionEdits[d];
  });
  c.status = 'undone';
  return '';
}
function swapTile(c, tap, active) {
  const canApply = active && c.status === 'preview' && !swapSafety(c) && c.stamp === swapVersion(c);
  const buttons = canApply
    ? tap(c.postpone ? '确认顺延' : '确认调换', 'use', 'bright')
    : (canUndoSwap(c) ? tap('撤销', 'undo') : '') + tap('查看日历', 'view', 'bright');
  const titles = c.titles || [c.first, c.second];
  return `<section class="buddy-detail">
 ${swapDates(c)
   .map((d, i) => `<div class="swap-calendar"><span>${shortLabel(d)}</span><b>${esc(titles[i])}</b></div>`)
   .join('')}
 ${c.status === 'undone' ? '<small class="buddy-meta">已撤销</small>' : `<div class="buddy-btns">${buttons}</div>`}</section>`;
}

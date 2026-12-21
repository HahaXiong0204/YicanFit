function windowCard() {
  const w = state.mealWindow;
  let text = '尚未设置';
  if (w) {
    const m = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)),
      now = m(clock()),
      start = m(w.start),
      end = m(w.end);
    const inside = start < end ? now >= start && now < end : now >= start || now < end;
    text = w.start + ' – ' + w.end + ' · ' + (inside ? '当前在所设时段内' : '当前在所设时段外');
  }
  return (
    '<div class="card split"><span><b>我的用餐时段</b><small class="sub">' +
    esc(text) +
    '</small></span>' +
    button('设置', 'editWindow()', 'secondary') +
    '</div>'
  );
}
function editWindow() {
  const w = state.mealWindow || { start: '08:00', end: '20:00' };
  sheet(
    '用餐时段',
    '<p class="note">记录自己习惯的首餐和末餐时间，可跨过午夜。</p><div class="row">' +
      textLabel('开始时间', 'winStart', w.start, 'time') +
      textLabel('结束时间', 'winEnd', w.end, 'time') +
      '</div>' +
      button('保存时段', 'keepWindow()', 'primary wide') +
      (state.mealWindow ? button('关闭时段显示', 'dropWindow()', 'secondary wide') : '')
  );
}
function keepWindow() {
  const start = $('winStart').value,
    end = $('winEnd').value;
  if (!start || !end || start === end) {
    toast('请选择两个不同的时间。');
    return;
  }
  state.mealWindow = { start, end };
  if (!save()) return;
  shut();
  render();
}
function dropWindow() {
  state.mealWindow = null;
  if (!save()) return;
  shut();
  render();
}
function setReminders() {
  const cfg = state.schedules || {};
  const info = waterStatus(),
    times = companionMealTimes();
  fullSheet(
    '每日提醒',
    '<div class="group">' +
      planRow(
        'local_drink',
        '饮水提醒',
        waterConfig().on ? waterReminderLabel(waterConfig(), info) : '设置每日时段和间隔',
        'waterSetup()'
      ) +
      planRow(
        'notifications_none',
        '系统通知',
        info.notification ? '已允许' : '打开系统设置',
        "bridge?.systemOptions('notifications')"
      ) +
      '</div>' +
      `<div class="entry-panel reminder-row"><label class="switch-row"><b>搭子提醒拍照</b><input type="checkbox" id="on_buddy" ${cfg.buddy ? 'checked' : ''} onchange="mealReminderMode()"></label><small class="sub">按三餐时间提醒，已记过的餐会跳过</small><div class="meal-times">${times.map((t, i) => `<div><small>${slots[i]}</small><b>${esc(t)}</b></div>`).join('')}</div></div>` +
      [
        ['meal', '每天提醒记餐一次', '12:30'],
        ['move', '运动提醒', '19:00'],
        ['quit', '戒烟回顾', '20:30'],
      ]
        .map(
          ([k, n, t]) =>
            '<div class="entry-panel reminder-row"><label class="switch-row"><b>' +
            n +
            '</b><input type="checkbox" id="on_' +
            k +
            '" ' +
            (cfg[k] ? 'checked' : '') +
            ' onchange="mealReminderMode()"></label><div class="reminder-time">' +
            textLabel(n + '时间', 'at_' + k, cfg[k] || t, 'time') +
            '</div></div>'
        )
        .join(''),
    'dailyReminders',
    { footer: button('保存每日提醒', 'keepReminders()', 'primary wide') }
  );
  mealReminderMode();
}
function companionMealTimes() {
  return (state.guide?.times || defaultGuideTimes).slice(0, 3);
}
function mealReminderMode() {
  const auto = $('on_buddy').checked;
  $('on_meal').closest('.reminder-row').hidden = auto;
  document.querySelector('.meal-times').hidden = !auto;
  for (const key of ['meal', 'move', 'quit'])
    $('at_' + key).closest('.reminder-time').hidden = !$('on_' + key).checked;
}
function syncCompanionReminder() {
  const cfg = state.schedules;
  if (!cfg?.buddy) return;
  const times = companionMealTimes();
  if (JSON.stringify(times) === JSON.stringify(cfg.mealTimes)) return;
  cfg.mealTimes = times;
  if (save()) bridge?.schedules(JSON.stringify(cfg));
}
function openBuddyReminder(s) {
  const d = today();
  if (needsPurpose()) return;
  if (drawer || photoPending) {
    toast(slots[s] + '提醒已到，可以稍后拍照记餐');
    return;
  }
  if (meals(d).some((x) => x.slot === s)) {
    openDietAt(d);
    return;
  }
  buddyReminder = { s, d };
  visit('chat');
}
function keepReminders() {
  const cfg = { ...state.schedules };
  for (const k of ['meal', 'move', 'quit']) {
    if (k === 'meal' && $('on_buddy').checked) continue;
    if ($('on_' + k).checked) {
      if (!$('at_' + k).value) {
        toast('请选择提醒时间。');
        return;
      }
      cfg[k] = $('at_' + k).value;
    } else delete cfg[k];
  }
  if ($('on_buddy').checked) {
    cfg.buddy = true;
    cfg.mealTimes = companionMealTimes();
    delete cfg.meal;
  } else {
    delete cfg.buddy;
    delete cfg.mealTimes;
  }
  state.schedules = cfg;
  if (!save()) return;
  bridge?.schedules(JSON.stringify(cfg));
  shut();
  render();
  toast(bridge ? '提醒已保存' : '预览已保存，安卓版可接收通知');
}
function speakLast() {
  const last = [...state.messages].reverse().find((x) => x.who === 'buddy');
  if (last && bridge) bridge.speak(last.text);
}

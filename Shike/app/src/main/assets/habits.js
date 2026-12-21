'use strict';
function waterStatus() {
  try {
    return JSON.parse(bridge?.waterInfo() || '{}');
  } catch {
    return {};
  }
}
const copingOptions = [
  ['walk', '走一走', 'directions_walk'],
  ['drink', '喝点水', 'local_drink'],
  ['breathe', '慢慢呼吸', 'air'],
  ['friend', '找人聊聊', 'chat_bubble_outline'],
];
const copingSteps = {
  drink: '倒杯水，慢慢喝',
  walk: '换个地方，走几步',
  breathe: '放松肩膀，慢慢呼吸',
  friend: '找信任的人聊几句',
};
const smokeTriggers = ['饭后', '工作间歇', '社交时', '压力大时', '起床后', '其他时候'].map((x) => [x, x]);
function habits() {
  const q = state.quit;
  let section =
    '<div class="entry-panel quit-card"><div class="quit-lead"><span class="polish-icon">' +
    ic('smoke_free') +
    '</span><div><b>选个戒烟日</b><small class="sub">准备一个烟瘾来时能做的小动作</small></div></div>' +
    button('制定戒烟计划', 'quitSetup()', 'primary wide') +
    '</div>';
  if (q) {
    const t = today(),
      elapsed = daysBetween(q.date, t),
      logs = q.logs || {},
      d = logs[t] || {},
      clean = Object.keys(logs).filter((k) => k >= q.date && logs[k].clean).length;
    section =
      '<div class="entry-panel quit-card"><div class="split"><div class="quit-lead"><span class="polish-icon">' +
      ic('smoke_free') +
      '</span><div><b>' +
      (elapsed < 0 ? '距戒烟日 ' + -elapsed + ' 天' : '戒烟计划第 ' + (elapsed + 1) + ' 天') +
      '</b><small class="sub">' +
      esc(q.date) +
      '</small></div></div>' +
      button('调整', 'quitSetup()', 'link') +
      '</div>' +
      '<div class="progress-stats"><div><b>' +
      clean +
      ' <small>天</small></b><span>已确认无烟</span></div><div><b>' +
      (d.cigarettes == null ? '—' : d.cigarettes + ' <small>支</small>') +
      '</b><span>今天的记录</span></div></div>' +
      button('我现在想抽烟', 'cravingSheet()', 'primary wide') +
      button('记录今天抽了几支', 'smokeLog()', 'secondary wide') +
      (q.events?.length
        ? '<p class="note">最近一次应对 · ' +
          esc(q.events.at(-1).trigger) +
          ' · ' +
          esc(copingSteps[q.events.at(-1).strategy] || '已记录') +
          '</p>'
        : '') +
      '</div>';
  }
  return (
    '<div class="split"><h1 class="heading">日常习惯</h1>' +
    button(ic('notifications_none') + ' 提醒', 'setReminders()', 'link') +
    '</div>' +
    hydrationCard() +
    '<div class="sec"><h2>戒烟计划</h2></div>' +
    section
  );
}
function quitSetup() {
  const q = state.quit || { date: shift(today(), 7), baseline: '', trigger: '饭后', strategy: 'walk' };
  const days = [
    [0, '今天'],
    [1, '明天'],
    [7, '一周后'],
  ];
  fullSheet(
    '戒烟计划',
    '<div class="quit-start"><span class="polish-icon">' +
      ic('event_available') +
      '</span><div><h3>从哪天开始？</h3>' +
      '<label class="quit-date"><span aria-hidden="true" id="quitDateDisplay"></span>' +
      ic('expand_more') +
      '<input aria-label="戒烟日" id="qDate" type="date" value="' +
      esc(q.date) +
      '" oninput="updateQuitDate()"></label>' +
      '<div class="quick-numbers">' +
      days.map(([n, label]) => button(label, 'updateQuitDate(' + n + ')', '')).join('') +
      '</div></div></div>' +
      '<div class="quit-baseline">' +
      textLabel(
        '平时每天吸烟（支）',
        'qBase',
        q.baseline,
        'number',
        'min="1" max="200" inputmode="numeric" placeholder="填写支数"'
      ) +
      quickNumbers('qBase', [5, 10, 20], '支') +
      '</div>' +
      choices('qTrigger', '什么时候最容易想抽？', smokeTriggers, q.trigger, 'trigger-choices') +
      choices('qStrategy', '烟瘾来了，先做什么？', copingOptions, q.strategy, 'coping-choices'),
    'quitSetup',
    { footer: button('保存戒烟计划', 'saveQuitPlan()', 'primary wide') }
  );
  updateQuitDate();
}
function updateQuitDate(offset) {
  const input = $('qDate');
  if (offset != null) input.value = shift(today(), offset);
  $('quitDateDisplay').textContent = input.value
    ? shortDay(input.value) + ' · ' + weekdayNames[new Date(input.value + 'T12:00:00').getDay()]
    : '选择戒烟日';
}
function saveQuitPlan() {
  const date = $('qDate').value,
    baseline = Number($('qBase').value);
  if (!date || !Number.isInteger(baseline) || baseline < 1 || baseline > 200) {
    toast('请填写戒烟日和日常支数。');
    return;
  }
  state.quit = {
    logs: {},
    events: [],
    ...state.quit,
    date,
    baseline,
    trigger: chosen('qTrigger'),
    strategy: chosen('qStrategy'),
  };
  if (!save()) return;
  shut();
  render();
  toast('戒烟计划已保存');
}
function cravingSheet() {
  const q = state.quit;
  fullSheet(
    '烟瘾来了',
    '<div class="coping-hero">' +
      companion +
      '<small>先做一个小动作</small><h3 id="copingAction">' +
      esc(copingSteps[q.strategy]) +
      '</h3></div>' +
      choices('qNowStrategy', '也可以换个动作', copingOptions, q.strategy, 'coping-choices') +
      choices('qNowTrigger', '这次发生在', smokeTriggers, q.trigger, 'trigger-choices'),
    'craving',
    { footer: button('我做到了，记一下', 'logCraving()', 'primary wide') }
  );
  document.querySelectorAll('input[name="qNowStrategy"]').forEach(
    (input) =>
      (input.onchange = () => {
        $('copingAction').textContent = copingSteps[input.value];
      })
  );
}
function logCraving() {
  const q = state.quit;
  q.events || (q.events = []);
  q.events.push({
    id: uid(),
    day: today(),
    time: clock(),
    trigger: chosen('qNowTrigger'),
    strategy: chosen('qNowStrategy'),
  });
  if (!save()) return;
  shut();
  render();
  toast('已记下这次应对');
}
function smokeLog() {
  const d = state.quit.logs?.[today()] || {};
  fullSheet(
    '今天的吸烟记录',
    '<div class="entry-panel">' +
      textLabel(
        '今天一共抽了几支？',
        'smokeCount',
        d.cigarettes ?? '',
        'number',
        'min="0" max="200" inputmode="numeric"'
      ) +
      quickNumbers('smokeCount', [0, 1, 3, 5], '支') +
      '<p class="note">按实际支数记录。今天抽了，也可以继续你的计划。</p></div>',
    'smokeLog',
    { footer: button('保存记录', 'saveSmokeLog()', 'primary wide') }
  );
}
function saveSmokeLog() {
  const raw = $('smokeCount').value,
    n = Number(raw);
  if (raw === '' || !Number.isInteger(n) || n < 0 || n > 200) {
    toast('请填写实际支数。');
    return;
  }
  state.quit.logs[today()] = { cigarettes: n, clean: n === 0 };
  if (!save()) return;
  shut();
  render();
  toast('今天的记录已保存');
}

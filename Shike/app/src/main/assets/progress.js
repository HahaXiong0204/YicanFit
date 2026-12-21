'use strict';
const niceTime = (x) => (x.seconds ? formatDuration(x.seconds) : x.minutes + ' 分钟');
function historyRows(records) {
  if (!records.length)
    return sfEmpty(
      '暂无运动记录',
      '跟练、跑骑和力量训练完成后都会出现在这里。',
      softTo('去运动', `switchFeature('sports')`)
    );
  return panel(
    records
      .map((x) =>
        sfRow(
          x.title || x.name,
          `${shortDay(x.day)}　${x.time}  ·  ${niceTime(x)}` +
            (x.metres
              ? '  ·  ' + trackDistance(x.metres).join(' ')
              : x.sets?.length
                ? ' · ' + x.sets.length + ' 组'
                : ''),
          `recordDetail('${x.id}')`,
          x.photo != null ? pict(x.photo, 'sf-rowPhoto') : markIcon('directions_run')
        )
      )
      .join('')
  );
}
function historyHub(filter = 'all') {
  let xs = state.exercise.slice().sort((a, b) => (b.day + b.time).localeCompare(a.day + a.time));
  if (filter !== 'all')
    xs = xs.filter(
      (x) => x.kind === filter || (filter === 'other' && !['gym', 'lesson', 'track'].includes(x.kind))
    );
  const a = weekOf(today()).map((d) => ({ d, k: countedMinutes(xs.filter((x) => x.day === d)) })),
    max = Math.max(1, ...a.map((x) => x.k));
  sfShow(
    '运动记录',
    `<div class="sf-scroll">${[
      ['all', '全部'],
      ['lesson', '跟练'],
      ['track', '户外'],
      ['gym', '健身房'],
      ['other', '其他'],
    ]
      .map(([key, title]) => sfPill(title, `historyHub('${key}')`, filter === key))
      .join('')}</div>` +
      panel(
        `<div class="sf-stats">${stat(xs.length, '累计次数', '次')}${stat(countedMinutes(xs), '运动时长', '分钟')}${stat(kilo(sfDistance(xs)), '总里程', 'km')}</div><small>本周运动 · 分钟</small><div class="sf-bars">${a.map((x) => `<button onclick="dateToPlan('${x.d}')"><b>${x.k || '·'}</b><span><i style="height:${percent(x.k, max)}%"></i></span><small>${weekday(x.d).slice(1)}</small></button>`).join('')}</div>`
      ) +
      sfTitle('活动明细', '补记', 'openSportLog()') +
      historyRows(xs),
    'sf-history',
    'shut()',
    '',
    glyph('emoji_events', 'medalHub()', '奖牌')
  );
}
function tripActions(x) {
  return (
    '<div class="trip-actions">' +
    button(
      ic(x.pinned ? 'star' : 'star_border') + (x.pinned ? '取消收藏' : '收藏路线'),
      `pinRoute('${x.id}')`,
      'link'
    ) +
    button(ic('near_me') + '高德导航到起点', `toTrackStart('${x.id}')`, 'link') +
    button(ic('file_download') + '导出 GPX', `askExportTrail('${x.id}')`, 'link') +
    '</div>'
  );
}
function toTrackStart(id) {
  const log = state.exercise.find((x) => x.id === id);
  const point = routeGeometry(log?.path).start;
  if (!point) return toast('这条记录没有可用的起点');
  route({ name: (log.title || '运动路线') + ' 起点', lat: point[0], lon: point[1] });
}
function recordDetail(id, entry = 'history') {
  const x = state.exercise.find((x) => x.id === id);
  if (!x) return;
  const back =
    entry === 'effort'
      ? `effortDetails('${x.day}')`
      : entry === 'done'
        ? 'shut();render()'
        : entry === 'day'
          ? 'shut()'
          : 'historyHub()';
  const ids = [...new Set(x.sets?.map((j) => j.exercise) || [])];
  const extras = x.sets
    ? sfTitle('力量明细', '力量趋势', 'liftTrends()') +
      panel(
        ids
          .map(
            (k) =>
              `<div class="sf-cue"><b>${esc(gymMove(k).title)}</b><p>${x.sets
                .filter((y) => y.exercise === k)
                .map((r) => r.kg + ' kg × ' + r.reps)
                .join('　')}</p></div>`
          )
          .join('')
      )
    : x.kind === 'track'
      ? (x.path?.length > 1 ? tripActions(x) : '') + trackSummary(x)
      : '';
  const hero =
    x.kind === 'track'
      ? trackHeadline(x)
      : `<div class="sf-banner sf-detail">${pict(x.photo ?? 2)}<div><small>${esc(shortDay(x.day))} · ${esc(x.time)}</small><h2>${esc(x.title || x.name)}</h2></div></div>`;
  const stats = panel(
    `<div class="sf-stats">${stat(niceTime(x), '实际时长')}${x.sets ? stat(x.sets.length, '完成', '组') + stat(x.volume, '总容量', 'kg') : x.metres ? trackStats(x) : x.kind === 'lesson' ? stat(x.actions, '计时完成', '组') + stat(x.skipped, '跳过', '段') : ''}</div>`
  );
  const feedback = { easy: '很轻松', ok: '刚刚好', hard: '有点吃力' }[x.feel];
  const next = entry === 'done' && trainingOn(shift(today(), 1));
  const content =
    hero +
    stats +
    sessionEstimate(x) +
    extras +
    (feedback
      ? panel(
          `<div class="sf-cue"><b>训练感受　${feedback}</b>${x.note ? `<p>${esc(x.note)}</p>` : ''}${x.substituted ? `<p>本次换用了 ${x.substituted} 个基础动作。</p>` : ''}</div>`
        )
      : '') +
    (next
      ? sfTitle('明天的安排', '查看计划', `dateToPlan('${next.d}')`) +
        panel(sfRow(next.title, next.reason, `trainingLand('${next.d}')`, pict(next.photo, 'sf-rowPhoto')))
      : '') +
    (x.course && getClass(x.course) ? softTo('再练这节课', `showClass('${x.course}')`) : '') +
    (x.mode ? softTo('再来一次', `trackSetup('${x.mode}')`) : '') +
    button('删除这条记录', `removeExercise('${id}')`, 'link wide');
  sfShow(
    entry === 'done' ? '已保存' : '运动详情',
    content,
    'sf-record',
    back,
    entry === 'done'
      ? callTo('完成', 'shut();render()', 'check')
      : softTo('分享成绩', `shareActivity('${id}')`, 'share'),
    entry === 'done' ? glyph('share', `shareActivity('${id}')`, '分享成绩') : ''
  );
  if (x.kind === 'track') mountRouteMap(x);
}
function removeExercise(id) {
  const x = state.exercise.find((r) => r.id === id);
  sheet(
    '删除这次运动？',
    `<p class="note">${esc(x.title || x.name)} · ${niceTime(x)}${x.path ? '，将同时删除对应路线。' : ''}</p>` +
      button('确认删除', `deleteMotion('${id}')`, 'danger wide') +
      softTo('取消', `recordDetail('${id}')`),
    'deleteMotion'
  );
}
function deleteMotion(id) {
  state.exercise = state.exercise.filter((x) => x.id !== id);
  if (save()) {
    render();
    historyHub();
  }
}
function shareAsText(id) {
  const x = state.exercise.find((r) => r.id === id);
  shareCopy(
    [
      '运动打卡 · ' + (x.title || x.name),
      x.day + ' · ' + niceTime(x),
      x.metres ? trackDistance(x.metres).join(' ') : '',
      x.sets ? x.sets.length + ' 组，累计 ' + x.volume + ' kg' : '',
      '一餐日记',
    ]
      .filter(Boolean)
      .join('\n')
  );
}
function myAwards() {
  const xs = state.exercise,
    a = sfDayCount(xs),
    k = kilo(sfDistance(xs)),
    n = new Set(state.meals.map((m) => m.day)).size;
  return [
    ['第一步', a, 1, '天有运动', 'directions_walk'],
    ['练习成习惯', a, 7, '个运动日', 'fitness_center'],
    ['坚持一个月', a, 30, '个运动日', 'event_available'],
    ['跑骑初体验', k, 1, '公里', 'directions_run'],
    ['十公里足迹', k, 10, '公里', 'directions_bike'],
    ['力量起步', xs.flatMap((x) => x.sets || []).length, 20, '组力量', 'fitness_center'],
    ['认真吃饭', n, 7, '天记餐', 'restaurant'],
    ['百分钟', countedMinutes(xs), 100, '分钟运动', 'timer'],
    ['自在呼吸', xs.filter((x) => x.name === '冥想').length, 3, '次冥想', 'spa'],
  ];
}
const awardTile = ([title, val, target, unit, icon], i) =>
  `<div class="sf-award ${val >= target ? 'earned' : ''}"><div class="medal m${i % 3}">${ic(icon)}</div><b>${title}</b><small>${val >= target ? '已获得' : `${val} / ${target}`}</small><small>${target} ${unit}</small></div>`;
function challengeCard() {
  const plan = state.sportChallenge;
  if (!plan)
    return sfEmpty('给自己定个小目标', '选一个适合自己的 7 天挑战。', softTo('选择挑战', 'newChallenge()'));
  const end = shift(plan.start, 6),
    xs = state.exercise.filter((r) => r.day >= plan.start && r.day <= end);
  let count = [
    sfDayCount(xs),
    kilo(sfDistance(xs)),
    new Set(state.meals.filter((a) => a.day >= plan.start && a.day <= end).map((a) => a.day)).size,
  ][plan.type];
  const ok = count >= plan.total;
  return panel(
    `<div class="sf-title"><b>${esc(plan.title)}</b><strong>${count} / ${plan.total}</strong></div>${linebar(percent(count, plan.total))}<div class="sf-title"><small>${shortDay(plan.start)} – ${shortDay(end)}</small><b>${ok ? '已达成' : end < today() ? '已结束' : '进行中'}</b></div>`
  );
}
function medalHub() {
  const a = myAwards();
  sfShow(
    '挑战与奖牌',
    sfTitle('个人挑战', state.sportChallenge ? '换挑战' : '', state.sportChallenge ? 'newChallenge()' : '') +
      challengeCard() +
      sfTitle('我的奖牌', `<small>已获得 ${a.filter((x) => x[1] >= x[2]).length} / ${a.length}</small>`) +
      `<div class="sf-grid-3">${a.map(awardTile).join('')}</div>`,
    'sf-award',
    'shut()'
  );
}
const challenges = [
  ['本周运动 3 天', 3],
  ['累计跑骑走 5 公里', 5],
  ['一周记餐 5 天', 5],
];
function newChallenge() {
  sheet(
    '选择 7 天挑战',
    challenges
      .map(([t], i) => sfRow(t, today() + ' 开始', `pickChallenge(${i})`, markIcon('emoji_events', 'amber')))
      .join('') + '<p class="note">替换后从今天重新统计，原运动与饮食记录都会保留。</p>',
    'chooseChallenge'
  );
}
function pickChallenge(i) {
  state.sportChallenge = { type: i, title: challenges[i][0], start: today(), total: challenges[i][1] };
  if (save()) {
    render();
    medalHub();
  }
}
function stepHub() {
  const a = Array.from({ length: 7 }, (_, i) => {
    const d = shift(today(), i - 6);
    return { d, n: state.steps?.[d] };
  });
  sfShow(
    '步数',
    `<h2>${shortDay(today())} · ${state.steps?.[today()] ?? '—'} 步</h2>` +
      panel(
        a
          .reverse()
          .map((x) =>
            sfRow(
              shortDay(x.d) + ' ' + weekday(x.d),
              (x.n ?? '尚无记录') + (x.n != null ? ' 步' : ''),
              `selectStepDay('${x.d}')`,
              markIcon('directions_walk', 'blue')
            )
          )
          .join('')
      ) +
      `<p class="note">选择一天手填，或在支持健康连接的安卓设备上读取当日总步数。同一天更新时替换，避免重复累计。</p>`,
    'sf-step',
    'shut()',
    callTo('记录今天的步数', `selectStepDay('${today()}')`)
  );
}
function selectStepDay(d) {
  sheet(
    shortDay(d) + '步数',
    textLabel('当日总步数', 'sf-steps', state.steps?.[d] ?? '', 'number', 'min="0" step="1"') +
      callTo('保存', `saveSteps('${d}')`) +
      (bridge ? softTo('读取手机总步数', `bridge.steps('${d}')`, 'sync') : '') +
      '<button hidden data-go-back onclick="stepHub()"></button>',
    'sf-stepEdit'
  );
}
function saveSteps(d) {
  const n = +$('sf-steps').value;
  if (!$('sf-steps').value || !Number.isInteger(n) || n < 0 || n > 250000) return toast('请检查输入的步数');
  state.steps ??= {};
  state.steps[d] = n;
  if (save()) {
    render();
    stepHub();
  }
}
const healthFields = [
  ['sleep', '昨晚睡眠', '小时', 24],
  ['chest', '胸围', 'cm', 300],
  ['hip', '臀围', 'cm', 350],
  ['rhr', '静息心率', '次/分', 300],
  ['hrv', '心率变异性', 'ms', 1000],
  ['vo', '最大摄氧量', 'ml/kg/min', 140],
];
function healthHub(d = today()) {
  const x = state.vitals?.[d] || {},
    body = state.body.find((x) => x.day === d);
  sfShow(
    '身体与睡眠',
    `<div class="sf-title"><h2>${shortLabel(d)}</h2><input id="vital-day" type="date" aria-label="选择记录日期" value="${d}" max="${today()}" onchange="if(this.value&&this.value<=today()) healthHub(this.value)"></div>` +
      panel(
        sfRow(
          '体重',
          body?.kg ? body.kg + ' kg' : '点此记录',
          `quickWeight('${d}',true)`,
          markIcon('monitor_weight')
        ) +
          sfRow(
            '腰围与体脂率',
            [body?.waist ? body.waist + ' cm' : '', body?.fat ? body.fat + '%' : '']
              .filter(Boolean)
              .join(' · ') || '补充数据',
            `day='${d}';logSheet('body')`,
            markIcon('straighten', 'blue')
          )
      ) +
      sfTitle('睡眠与体能') +
      `<div class="sf-tidy">${healthFields.map(([k, label, unit]) => '<details class="sf-toexpand" name="vitals" ' + (k === 'sleep' ? 'open' : '') + '><summary>' + label + '<span id="shown-' + k + '">' + (x[k] != null ? x[k] + ' ' + unit : '未填') + '</span></summary><div>' + textLabel(label + ' · ' + unit, 'health-' + k, x[k] ?? '', 'number', 'min="0" step="0.1" placeholder="选填"') + (bridge?.readVital && ['sleep', 'rhr', 'hrv', 'vo'].includes(k) ? button(ic('sync') + ' 读取设备', `bridge.readVital('${d}','${k}')`, 'sf-text sf-read') : '') + '</div></details>').join('')}</div>` +
      (bridge?.readVital
        ? '<details class="sf-metric-help"><summary>设备数据如何计算</summary><p>从健康连接读取。睡眠为前一日中午到当日中午的累计时长，静息心率取当日平均。心率变异性和最大摄氧量取当日最新一次测量。读取后可核对再保存。</p></details>'
        : '') +
      softTo('查看吃练睡回顾', 'insightHub()', 'bar_chart'),
    'sf-body',
    'shut()',
    callTo('保存记录', `saveVitals('${d}')`)
  );
  for (const [k, , unit] of healthFields)
    $('health-' + k).oninput = () => {
      const v = $('health-' + k).value;
      $('shown-' + k).textContent = v ? v + ' ' + unit : '未填';
    };
}
function saveVitals(d) {
  const x = {};
  for (const [k, label, , max] of healthFields) {
    const el = $('health-' + k);
    if (el.validity.badInput) return toast('请检查' + label);
    if (el.value === '') continue;
    const v = Number(el.value);
    if (!Number.isFinite(v) || v < 0 || v > max) return toast('请核对' + label);
    x[k] = round(v, 1);
  }
  state.vitals ??= {};
  state.vitals[d] = x;
  if (save()) {
    shut();
    render();
    toast('已保存' + shortLabel(d) + '的记录');
  }
}
function insightHub() {
  const dates = Array.from({ length: 7 }, (_, i) => shift(today(), -i));
  const rows = dates.map((d) => ({
    d,
    logs: meals(d),
    k: energy(d),
    m: movesOn(d),
    sleep: state.vitals?.[d]?.sleep,
  }));
  const a = rows.filter((x) => x.sleep != null),
    b = rows.filter((x) => x.logs.length);
  const m = state.exercise.filter((x) => dates.includes(x.day)),
    diff = countedMinutes(m) - countedMinutes(state.exercise.filter((x) => dates.includes(shift(x.day, 7))));
  const compare = `近 7 天共记录 ${countedMinutes(m)} 分钟运动，${diff ? '比前 7 天' + (diff > 0 ? '多' : '少') + Math.abs(diff) + ' 分钟' : '与前 7 天相同'}。${a.length ? '睡眠记录 ' + a.length + ' 天。' : '睡眠记录为空。'}`;
  sfShow(
    '吃练睡回顾',
    sfTitle('最近 7 天', '身体数据', 'healthHub()') +
      panel(
        `<div class="sf-stats">${stat(b.length ? round(sum(b, 'k') / b.length) : '—', '日均千卡')}${stat(sfDayCount(m), '运动日', '天')}${stat(a.length ? round(sum(a, 'sleep') / a.length, 1) : '—', '平均睡眠', '小时')}</div><p class="sf-copy">${compare}</p>`
      ) +
      panel(
        `<div class="sf-four"><b>日期</b><span>千卡</span><span>运动 / 分</span><span>睡眠 / 时</span></div>` +
          rows
            .map((x) =>
              button(
                `<b>${x.d.slice(-5).replace('-', '/')}</b><span>${x.logs.length ? x.k : '—'}</span><span>${x.m.length ? countedMinutes(x.m) : '—'}</span><span>${x.sleep ?? '—'}</span>`,
                `healthHub('${x.d}')`,
                'sf-four'
              )
            )
            .join('')
      ) +
      `<p class="note">日均只计算有相应记录的日期。点某天可以补充记录。</p>` +
      panel(
        sfRow('营养回顾', '本周各餐摄入', `foodTrends('${today()}')`, markIcon('restaurant', 'amber')) +
          sfRow('身体与训练趋势', '体重、活动与步数', `day=today();visit('stats')`, markIcon('bar_chart'))
      ),
    'sf-insight'
  );
}
function personHub() {
  const p = state.guide,
    xs = state.exercise,
    awards = myAwards(),
    achieved = awards.filter((x) => x[1] >= x[2]).length;
  const last = state.body.filter((x) => x.kg > 0).sort((a, b) => b.day.localeCompare(a.day))[0]?.kg;
  return (
    sfTop('我的', glyph('settings', 'settings()', '设置')) +
    panel(
      `<div class="sf-profile"><div class="sf-avatar">${sfMark}</div><div><b>${guideGoals[p?.goal || state.useGoal] || '规律运动'}</b><small>${hasGuide() ? calendarCycleLabel(p, today()).replace(guideGoals[p.goal] + ' · ', '') : '自由记录'}</small></div>${button('目标设置' + ic('chevron_right'), 'guideSetup()', 'sf-text')}</div>
 <button class="sf-totals" onclick="historyHub()">${stat(xs.length, '累计运动', '次')}${stat(countedMinutes(xs), '累计时长', '分钟')}${stat(sfDayCount(xs), '运动天数', '天')}${ic('chevron_right')}</button>`,
      'sf-profile-block'
    ) +
    `<div class="sf-pair">${button(markIcon('monitor_weight', 'blue') + `<small>记体重</small><b>${last || '—'} <em>kg</em></b>`, 'openBodyLog()', 'sf-stat-card')}${button(markIcon('emoji_events', 'amber') + `<small>已获奖牌</small><b>${achieved} <em>/ ${awards.length}</em></b>`, 'medalHub()', 'sf-stat-card')}</div>` +
    sfTitle('个人记录') +
    panel(
      sfRow('运动记录', '跑骑、跟练与力量明细', 'historyHub()', markIcon('history')) +
        sfRow('吃练睡回顾', '饮食、运动与睡眠趋势', 'insightHub()', markIcon('bar_chart', 'blue')) +
        sfRow('身体与睡眠', '围度、体重和设备测量值', 'healthHub()', markIcon('favorite_border', 'coral')) +
        sfRow(
          '步数',
          state.steps?.[today()] != null ? state.steps[today()] + ' 步' : '填写或同步',
          'stepHub()',
          markIcon('directions_walk', 'violet')
        )
    ) +
    sfTitle('更多') +
    panel(
      sfRow('我的搭子', state.buddy, `visit('chat')`, buddyAvatar) +
        sfRow('日常习惯', '喝水提醒和戒烟计划', `visit('habits')`, markIcon('spa', 'blue')) +
        sfRow('更多工具', '习惯挑战、食谱与用餐计时', 'moreTools()', markIcon('tune', 'violet'))
    )
  );
}
function acceptDeviceValue(data) {
  const [d, k, n] = String(data).split('|'),
    spec = healthFields.find(([id]) => id === k);
  if (
    drawer !== 'sf-body' ||
    $('vital-day')?.value !== d ||
    !spec ||
    !['sleep', 'rhr', 'hrv', 'vo'].includes(k)
  )
    return;
  if (n == null || !Number.isFinite(+n) || +n < 0 || +n > spec[3])
    return toast('这个数据需要核对，请手动填写。');
  const node = $('health-' + k),
    old = node.value,
    value = round(+n, 1);
  node.value = value;
  node.oninput?.();
  if (old !== '' && +old !== value)
    offerUndo(spec[1] + '已填入', () => {
      node.value = old;
      node.oninput?.();
    });
  else toast('已填入' + spec[1] + '，核对后点保存');
}
function shareActivity(id, theme = 0) {
  const x = state.exercise.find((r) => r.id === id);
  if (!x) return;
  sfShow(
    '分享成绩',
    `<canvas id="sf-poster" class="sf-poster" width="1080" height="1350" aria-label="运动成绩卡"></canvas>` +
      `<div class="sf-scroll sf-colors">${['薄荷绿', '夜跑蓝', '日出橙'].map((t, i) => sfPill(t, `shareActivity('${id}',${i})`, i === theme)).join('')}</div>` +
      '<p class="note">成绩卡隐藏路线、身体数据和私人笔记。</p>',
    'sf-score',
    `recordDetail('${id}')`,
    `<div class="sf-first-actions">${softTo('文字分享', `shareAsText('${id}')`)}${callTo(bridge ? '分享成绩卡' : '保存图片', 'savePoster()', bridge ? 'share' : 'file_download')}</div>`
  );
  const canvas = $('sf-poster'),
    g = canvas.getContext('2d');
  const [bg, accent, sub] = [
    ['#092923', '#62f6b8', '#acdad1'],
    ['#111d43', '#97caff', '#adbbec'],
    ['#341b22', '#ff995e', '#f9cabc'],
  ][theme];
  g.fillStyle = bg;
  g.fillRect(0, 0, 1080, 1350);
  const font = (n, w = 650) => `${w} ${n}px "Segoe UI","Microsoft YaHei",sans-serif`;
  const write = (txt, x, y, n, clr = '#fff', weight = 650, max = 915) => {
    g.font = font(n, weight);
    g.fillStyle = clr;
    g.fillText(String(txt), x, y, max);
  };
  g.save();
  g.translate(950, 206);
  g.rotate(-0.39);
  for (let i = 0; i < 16; i++) {
    const radius = 80 + i * 24;
    g.strokeStyle = accent;
    g.lineWidth = i === 7 ? 16 : 4;
    g.globalAlpha = i === 7 ? 0.9 : 0.17 + i * 0.012;
    g.beginPath();
    g.arc(0, 0, radius, Math.PI / 2, Math.PI * 1.5);
    g.lineTo(900, -radius);
    g.moveTo(0, radius);
    g.lineTo(900, radius);
    g.stroke();
  }
  g.restore();
  write('一餐日记', 73, 113, 46, accent, 770);
  write('运动打卡', 75, 245, 35, sub, 500);
  write((x.title || x.name || '运动').slice(0, 24), 72, 350, 78, '#fff', 780, 805);
  write(x.day.split('-').join('  /  '), 77, 433, 36, sub, 540);
  const main =
    x.metres > 0
      ? [trackDistance(x.metres)[0], '完成里程  /  ' + trackDistance(x.metres)[1]]
      : x.sets?.length
        ? [x.sets.length, '完成组数']
        : [formatDuration(x.seconds ?? x.minutes * 60), '用时'];
  const big = String(main[0]);
  write(big, 63, 865, big.length > 5 ? 175 : 237, accent, 740, 815);
  write(main[1], 82, 661, 39, sub, 540);
  g.fillStyle = sub;
  g.globalAlpha = 0.36;
  g.fillRect(78, 958, 925, 3);
  g.globalAlpha = 1;
  const stats = x.metres
    ? [
        ['活动用时', niceTime(x)],
        [trackRate(x)[1], trackRate(x)[0] + ' ' + trackRate(x)[2]],
      ]
    : x.sets
      ? [
          ['活动用时', niceTime(x)],
          ['训练容量', x.volume + ' kg'],
        ]
      : [
          ['训练类型', x.name || '运动'],
          ['当周运动', sfDayCount(weekLogs(x.day)) + ' 天'],
        ];
  stats.forEach(([k, v], i) => {
    write(k, 78 + 477 * i, 1057, 35, sub, 510);
    write(v, 75 + 477 * i, 1150, 58, '#fff', 695, 430);
  });
  write(
    '本周第 ' + sfDayCount(weekLogs(x.day).filter((j) => j.day <= x.day)) + ' 个运动日',
    77,
    1281,
    33,
    sub,
    510
  );
  g.fillStyle = accent;
  for (let i = 0; i < 3; i++) {
    g.beginPath();
    const a = 856 + 50 * i;
    g.moveTo(a, 1290);
    g.lineTo(a + 32, 1235);
    g.lineTo(a + 55, 1235);
    g.lineTo(a + 23, 1290);
    g.fill();
  }
}
function savePoster() {
  const png = $('sf-poster').toDataURL('image/png');
  if (bridge?.shareScore) return bridge.shareScore(png.split(',')[1]);
  const a = document.createElement('a');
  a.href = png;
  a.download = '一餐日记-运动成绩卡.png';
  a.click();
}

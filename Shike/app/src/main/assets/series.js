'use strict';
// Minutes between the five-minute walking bookends. First, third, ... intervals are runs.
// Source for the timings: NHS Couch to 5K running plan, links in the project notes.
const runPattern = [
  [[...Array(7).fill([1, 1.5]).flat(), 1]],
  [[...Array(5).fill([1.5, 2]).flat(), 1.5]],
  [[1.5, 1.5, 3, 3, 1.5, 1.5, 3]],
  [[3, 1.5, 5, 2.5, 3, 1.5, 5]],
  [[5, 3, 5, 3, 5], [8, 5, 8], [20]],
  [[5, 3, 8, 3, 5], [10, 3, 10], [25]],
  [[25]],
  [[28]],
  [[30]],
];
function runLegs(w, n) {
  const set = runPattern[w];
  return [5, ...(set[n] || set[0]), 5].map((t) => t * 60);
}
const legName = (i, a) =>
  i === 0 ? '步行热身' : i === a.length - 1 ? '步行放松' : i % 2 ? '轻松跑' : '步行';
const legLength = (t) => Math.floor(t / 60) + (t % 60 ? ' 分 30 秒' : ' 分钟');
const legTotal = (a) => a.reduce((n, k) => n + k, 0);
const seriesDB = {
  easy: {
    name: '零基础居家入门',
    pic: 0,
    span: 2,
    desc: '不跳跃，从短时有氧和基础力量开始。',
    data: ['begin10 full15 - walk12 seat6 home15 -', 'light15 full15 - walk15 ease8 home20 -'],
  },
  shape: {
    name: '居家力量与塑形',
    pic: 4,
    span: 4,
    desc: '每周两次全身力量，穿插有氧、姿态练习和恢复。',
    data: [
      'full15 walk12 - flow10 home15 ease8 -',
      'full20 light15 - balance10 home20 recover8 -',
      'home20 walk15 - flow15 full20 ease8 -',
      'desk15 light12 - seat6 full15 recover8 -',
    ],
  },
  db: {
    name: '哑铃力量基础',
    pic: 1,
    span: 4,
    desc: '需要一对合适的哑铃与防滑垫。最后一周调低训练量。',
    data: [
      'strong15 walk12 - strong15 - ease8 -',
      'strong20 light15 - strong20 - flow10 -',
      'strong25 walk15 - strong25 - flow12 -',
      'strong15 light12 - strong15 - ease8 -',
    ],
  },
  stretch: {
    name: '久坐舒展一周',
    pic: 10,
    span: 1,
    desc: '每天 5 到 10 分钟，办公室和家中都能练。',
    data: ['seat6 ease8 flow10 - ease8 seat6 calm5'],
  },
  office: {
    name: '工位轻活动',
    pic: 10,
    span: 2,
    desc: '工作日穿插坐姿、肩背活动和站姿舒展，椅子要稳定无轮。',
    data: ['sitfive5 break6 - sitfive5 rotateflow7 - -', 'desklegs8 desksteps8 - sitfive5 unwind10 - -'],
  },
  space: {
    name: '小空间无跳跃',
    pic: 6,
    span: 3,
    desc: '站姿为主，不用哑铃、垫子或跳绳，给上下班和出差留出余地。',
    data: [
      'desksteps8 upright12 - softwalk12 - break6 -',
      'softwalk15 legquiet12 - easycardio15 coreup10 - -',
      'easycardio18 upright15 - softwalk16 coreup12 unwind8 -',
    ],
  },
  core: {
    name: '垫上核心与臀腿',
    pic: 7,
    span: 2,
    desc: '站姿热身后进行垫上训练，穿插轻松走和恢复日。',
    data: [
      'corefloor10 - softwalk12 hipfloor12 - rotateflow7 -',
      'hipfloor15 - desksteps8 corefloor12 - unwind10 -',
    ],
  },
  road: {
    name: '从跑走到连续跑',
    pic: 2,
    span: 9,
    desc: '每周 3 次，逐步过渡到连续跑 30 分钟。全程含步行热身与放松。',
  },
};
function buildWeek(k, w) {
  const s = seriesDB[k];
  return Array.from({ length: 7 }, (_, i) => {
    if (k === 'road') {
      const j = [0, 2, 4].indexOf(i);
      if (j === -1) return null;
      const legs = runLegs(w, j);
      return { id: 'run', kind: 'track', legs, minutes: legTotal(legs) / 60, number: j + 1 };
    }
    const m = s.data[w].split(' ')[i].match(/^([a-z]+)(\d+)$/);
    return m ? { kind: 'lesson', id: m[1], minutes: Number(m[2]) } : null;
  });
}
function seriesFor(d) {
  const plan = state.series;
  if (!plan || !seriesDB[plan.key]) return null;
  const n = daysBetween(plan.start, d);
  if (n < 0 || n >= plan.weeks.length * 7) return null;
  const page = Math.floor(n / 7),
    week = plan.weeks[page];
  return { plan, page, week, idx: n % 7, info: seriesDB[plan.key] };
}
function scheduledSeries(d) {
  const a = seriesFor(d);
  if (!a) return null;
  const event = buildWeek(a.plan.key, a.week)[a.idx];
  const reason = a.info.name + ' · 第 ' + (a.week + 1) + ' 周';
  if (!event) return { d, kind: 'rest', id: 'rest', title: '休息与恢复', minutes: 0, photo: 3, reason };
  return event.legs
    ? { ...event, d, photo: 2, title: '跑走训练 · 第 ' + event.number + ' 次', reason }
    : { ...event, d, photo: getClass(event.id).photo, title: getClass(event.id).title, reason };
}
function courseBlock() {
  const current = seriesFor(today()) || seriesFor(shift(today(), 1));
  if (!current)
    return sfRow(
      '专项计划',
      '居家入门、哑铃力量和九周跑走',
      'allSeries()',
      markIcon('calendar_today', 'blue')
    );
  const { plan, info, week } = current;
  return sfRow(
    info.name,
    `第 ${week + 1} / ${info.span} 周 · 查看安排`,
    `seriesPreview('${plan.key}',${week})`,
    pict(info.pic, 'sf-rowPhoto')
  );
}
function allSeries() {
  sfShow(
    '专项计划',
    Object.entries(seriesDB)
      .map(([key, s]) => {
        const a = seriesFor(today()) || seriesFor(shift(today(), 1)),
          joined = a?.plan.key === key;
        return button(
          `${pict(s.pic)}<span><small>${joined ? '进行中  ·  ' : ''}${s.span} 周</small><strong>${s.name}</strong><small>每周 ${buildWeek(key, 0).filter(Boolean).length} 次</small></span>`,
          `seriesPreview('${key}',${joined ? a.week : 0})`,
          'sf-classCover feature sf-wide-series'
        );
      })
      .join('') + '<p class="note">一次采用一个专项计划。退出后恢复日常训练安排，保留训练记录和饮食。</p>',
    'sf-series'
  );
}
function seriesPreview(key, w = 0) {
  const s = seriesDB[key];
  if (!s || w < 0 || w >= s.span) return;
  const days = buildWeek(key, w),
    a = seriesFor(today()) || seriesFor(shift(today(), 1)),
    joined = a?.plan.key === key;
  const show = days
    .map((v, i) => {
      if (!v) return `<div class="sf-program-rest">第 ${i + 1} 天　休息</div>`;
      return v.legs
        ? sfRow(
            '第 ' + (i + 1) + ' 天 · 跑走训练',
            legLength(legTotal(v.legs)),
            `guidedRun(${w},${v.number - 1})`,
            pict(2, 'sf-rowPhoto')
          )
        : sfRow(
            '第 ' + (i + 1) + ' 天 · ' + getClass(v.id).title,
            v.minutes + ' 分钟',
            `showClass('${v.id}',${v.minutes})`,
            pict(getClass(v.id).photo, 'sf-rowPhoto')
          );
    })
    .join('');
  const first = movesOn(today()).length ? shift(today(), 1) : today();
  const label =
    key === 'road'
      ? '按 NHS 九周跑走进度编排。慢跑之间留出休息日，身体不适请停止。可以从当前周重新开始。'
      : '可在计划页单独换课或调整日期。';
  sfShow(
    s.name,
    `<div class="sf-banner sf-detail">${pict(s.pic)}<div><small>${s.span} 周专项</small><h2>${s.name}</h2></div></div>` +
      `<p class="sf-copy">${s.desc}</p>` +
      (s.span > 1
        ? `<div class="sf-scroll">${Array.from({ length: s.span }, (_, i) => sfPill('第 ' + (i + 1) + ' 周', `seriesPreview('${key}',${i})`, i === w)).join('')}</div>`
        : '') +
      panel(show) +
      `<p class="note">${label}</p>` +
      (joined ? softTo('从第 ' + (w + 1) + ' 周重新开始', `confirmSeries('${key}',${w},'${first}')`) : '') +
      `<p class="note">需根据自身能力选择。已设定的单日调整优先，未调整的日期将按专项安排。餐单不受影响。</p>`,
    'sf-seriesDetail',
    'allSeries()',
    joined
      ? softTo('退出专项计划', 'leaveSeries()')
      : callTo('加入日历 · ' + shortLabel(first) + '开始', `confirmSeries('${key}',0,'${first}')`, 'add')
  );
  alignSelected($('sheet'));
}
function confirmSeries(key, w, d) {
  if (!hasGuide()) return state.guide ? toast('记录模式不自动安排专项训练') : guideSetup();
  const info = seriesDB[key];
  if (!info || d < today() || w < 0 || w >= info.span) return;
  const prior = seriesFor(d),
    slots = info.span - w;
  sheet(
    '加入专项计划',
    `<p class="sf-copy">${info.name}，从${shortLabel(d)}开始安排 ${slots} 周。${prior ? '会替换目前的专项。' : ''}期间优先使用专项课表，已单独调整的日程保留。</p>` +
      callTo('确认加入', `applySeries('${key}',${w},'${d}')`) +
      button('返回', `seriesPreview('${key}',${w})`, 'link wide'),
    'confirmSeries'
  );
}
function applySeries(key, w, d) {
  const info = seriesDB[key];
  if (!info || !hasGuide() || drawer !== 'confirmSeries') return;
  const old = state.series;
  state.series = { key, start: d, weeks: Array.from({ length: info.span - w }, (_, i) => i + w) };
  if (save()) {
    dateToPlan(d);
    offerUndo('专项计划已加入日历', () => {
      state.series = old;
      if (save()) render();
    });
  }
}
function leaveSeries() {
  const old = state.series;
  state.series = null;
  if (save()) {
    shut();
    render();
    offerUndo('已退出专项，恢复日常训练', () => {
      state.series = old;
      if (save()) render();
    });
  }
}
function guidedRun(w, n) {
  const legs = runLegs(w, n);
  runSession(
    {
      d: today(),
      kind: 'track',
      id: 'run',
      legs,
      number: n + 1,
      minutes: legTotal(legs) / 60,
      reason: `第 ${w + 1} 周 · 第 ${n + 1} 次`,
    },
    false
  );
}
function runSession(a, planned = true) {
  if (liveConflict()) return;
  outdoorDraft = {
    mode: 'run',
    minutes: Math.ceil(a.minutes),
    metres: 0,
    goal: 'minutes',
    day: a.d,
    quiet: state.trackQuiet ?? false,
    story: false,
    manual: !bridge,
    planned,
    legs: a.legs,
    seriesLabel: a.reason,
  };
  runSessionSheet();
}
function runSessionSheet() {
  const x = outdoorDraft,
    legs = x.legs;
  const forecast = weatherFor(x.day);
  const flow = legs
    .map(
      (s, i) =>
        `<div class="sf-phase-row"><span>${i + 1}</span><b>${legName(i, legs)}</b><strong>${formatDuration(s)}</strong></div>`
    )
    .join('');
  sfShow(
    '跑走训练',
    `<div class="sf-banner sf-detail">${pict(2)}<div><small>${esc(x.seriesLabel)}</small><h2>${legLength(legTotal(legs))}</h2></div></div>` +
      (forecast?.indoor ? `<p class="sf-warn">${esc(forecast.reason)}，可改用室内计时或另选日期。</p>` : '') +
      panel(
        (bridge
          ? switchRow(
              '记录轨迹',
              x.manual ? '仅计时，训练页需保持打开' : '记录位置、距离和配速',
              'outdoorDraft.manual=!outdoorDraft.manual;runSessionSheet()',
              markIcon('my_location'),
              !x.manual
            )
          : '') +
          switchRow(
            '分段提示',
            x.quiet ? '只看倒计时' : '语音与倒计时',
            'outdoorDraft.quiet=!outdoorDraft.quiet;runSessionSheet()',
            markIcon('volume_up', 'blue'),
            !x.quiet
          )
      ) +
      sfTitle('本次节奏', `<small>含热身与放松</small>`) +
      panel(flow) +
      `<p class="note">舒适配速即可。注意路况，途中不要操作手机。需要时可以停下来休息。</p>`,
    'sf-setuptrack',
    'shut()',
    x.day === today()
      ? callTo(x.manual ? '开始分段计时' : '开始跑走训练', 'beginTrack()', 'play_arrow')
      : softTo('调整这天的训练', `changeTraining('${x.day}')`)
  );
}
function currentLeg(a, seconds) {
  let end = 0;
  for (let i = 0; i < a.length; i++) {
    end += a[i];
    if (seconds < end) return { idx: i, remaining: Math.ceil(end - seconds), label: legName(i, a) };
  }
  return { idx: a.length, remaining: 0, label: '本次已完成' };
}
function legDisplay(a, seconds) {
  const t = currentLeg(a, seconds);
  return `<div class="sf-legs"><b>${t.label}</b><strong>${formatDuration(t.remaining)}</strong></div>`;
}

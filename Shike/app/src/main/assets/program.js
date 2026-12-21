'use strict';
const soundPlan = () => hasGuide() && state.guide.start;
const fitWeek = (d) => Math.max(1, Math.floor(daysBetween(state.guide?.start || today(), d) / 7) + 1);
const fitBlock = (d) => (fitWeek(d) - 1) % 4;
const fitPhase = (d) => ['适应', '巩固', '提升', '恢复'][fitBlock(d)];
const modeTypes = {
  run: '户外跑步',
  walk: '健走',
  cycle: '骑行',
  hike: '徒步',
  trail: '越野跑',
  tread: '跑步机',
  spin: '室内单车',
  timer: '自由计时',
};
const planFeedback = (d) =>
  state.exercise
    .filter((x) => x.feel && x.day < d && daysBetween(x.day, d) <= 3)
    .sort((a, b) => b.day.localeCompare(a.day) || b.time.localeCompare(a.time))[0];
function trainingOn(d, p = state.guide, carry = true) {
  if (!p || recordingOnly(p) || d < p.start) return null;
  let w = guideWorkout(p, d);
  const idx = daysBetween(p.start, d) % 7;
  const manual = carry && state.motionEdits?.[d];
  const special = carry && scheduledSeries(d);
  if (manual?.legs) return { ...manual, d, title: '跑走训练', reason: '已调换的跑走课程', photo: 2 };
  if (!manual && special) return special;
  if (!manual && beyondCycle(p, d)) return null;
  const week = Math.max(0, Math.floor(daysBetween(p.start, d) / 7)) % 4,
    ai = plannedDay(p, d);
  let reason = ai
    ? p.cycle?.source === 'local'
      ? '按当前周期安排。'
      : '按 AI 计划安排。'
    : '根据目标、经验和训练场地安排。';
  let id,
    kind = 'lesson',
    minutes = w.minutes || 0;
  const extra = p.goal === state.guide?.goal && state.trainingDays;
  const isFixed = extra?.includes?.(new Date(d + 'T12:00:00').getDay());
  const regular = p.experience === 'regular';
  const careful = p.age >= 65 || Number(p.weight) / (p.height / 100) ** 2 >= 28;
  const current = weatherFor(d);
  const rest = manual?.id === 'rest' || (!manual && (extra && !ai ? !isFixed : !minutes));
  if (manual?.kind === 'gym') return plannedLift(manual.id, manual.minutes, d);
  if (!manual && ai?.lift) return plannedLift(ai.lift, ai.minutes, d);
  if (rest)
    return {
      kind: 'rest',
      id: 'rest',
      title: '休息与恢复',
      minutes: 0,
      photo: 3,
      reason: '今天留给恢复，可按体感轻松活动。',
      d,
    };
  if (extra && !ai && !manual) {
    // Spread resistance sessions across fixed days with a rest or cardio day in between.
    const selected = Array.from({ length: 7 }, (_, i) => i).filter((i) =>
      extra.includes((new Date(p.start + 'T12:00:00').getDay() + i) % 7)
    );
    const strength = [];
    const max = (p.goal === 'gain' || p.goal === 'shape') && regular ? 3 : 2;
    const order = selected
      .slice()
      .sort(
        (a, b) =>
          Number(guideWorkout(p, shift(p.start, b)).focus === 'strength') -
          Number(guideWorkout(p, shift(p.start, a)).focus === 'strength')
      );
    for (const i of order)
      if (strength.length < max && strength.every((j) => Math.abs(i - j) > 1 && Math.abs(i - j) < 6))
        strength.push(i);
    const type = strength.includes(idx) ? 'strength-a' : p.mode || 'walk';
    w = fitnessWorkout(p, d, { workout: type, minutes: p.duration });
    minutes = w.minutes;
    reason = '按你选的训练日安排。';
  }
  if (manual) {
    id = manual.id;
    kind = manual.kind;
    minutes = manual.minutes;
    reason = '按你调整后的日程安排。';
  } else if (ai?.course && getClass(ai.course)) {
    id = ai.course;
  } else if (w.focus === 'strength') {
    const second = ai ? ai.workout === 'strength-b' : idx >= 3;
    id =
      p.gym === 'gym'
        ? regular
          ? second
            ? 'dblegs'
            : 'dbbody'
          : 'strong'
        : regular
          ? second
            ? 'mix'
            : 'home'
          : second
            ? 'home'
            : 'full';
    if (!minutes) minutes = p.duration;
  } else if (['户外快走', '轻松慢跑', '跑走交替', '户外骑行'].includes(w.title)) {
    id = w.type === '骑行' ? 'cycle' : w.type === '散步' ? 'walk' : 'run';
    kind = 'track';
    reason = (current?.summary || '留意当地天气') + '，出发前再留意路况。';
  } else if (['跑步机步行', '健身房单车'].includes(w.title)) {
    kind = 'track';
    id = w.title === '跑步机步行' ? 'tread' : 'spin';
    reason = '健身房室内计时，结束时填写器械距离。';
  } else {
    const choices = careful
      ? ['walk', 'light', 'begin']
      : regular
        ? ['quiet', 'tempo', 'light']
        : ['light', 'walk', 'begin'];
    id = ai?.indoorStyle === 'march' ? 'walk' : choices[(idx + week) % 3];
    if (p.mode !== 'inside')
      reason = current?.indoor
        ? `${current.reason}，已安排室内训练。`
        : !current
          ? '暂无有效天气，先安排室内备选。'
          : reason;
  }
  if (kind === 'lesson' && !getClass(id)) {
    id = 'light';
    minutes = 15;
  }
  if (!manual && !ai) {
    const recent = planFeedback(d);
    if (recent?.feel === 'hard' || week === 3) {
      const max = minutes;
      minutes = Math.min(minutes, Math.max(10, Math.floor((minutes * 0.8) / 5) * 5));
      if (kind === 'lesson' && getClass(id)?.level >= 2)
        id = w.focus === 'strength' ? (p.gym === 'gym' ? 'strong' : 'home') : 'light';
      reason =
        (recent?.feel === 'hard' ? '上次感觉吃力' : '本周以恢复为主') +
        `，本次${minutes < max ? '缩短到 ' + minutes + ' 分钟' : '保持轻松节奏'}。`;
    } else if (
      recent?.feel === 'easy' &&
      week > 0 &&
      week < 3 &&
      regular &&
      !careful &&
      kind === 'lesson' &&
      id === 'light'
    ) {
      id = 'quiet';
      reason = '上一次完成得轻松，这次在原时间内换成无跳跃间歇。';
    }
  }
  const c = getClass(id);
  return {
    kind,
    id,
    d,
    photo: kind === 'track' ? trackPhoto(id) : c.photo,
    title: kind === 'track' ? (id === 'run' && !regular ? '跑走交替' : modeTypes[id]) : c.title,
    minutes,
    reason,
    manual: !!manual,
  };
}
function trainingLand(d) {
  const a = trainingOn(d);
  if (!a) return '';
  if (a.kind === 'gym') return viewPlannedLift(a);
  if (a.kind === 'rest') return openRest(d);
  if (a.legs) return runSession(a);
  if (a.kind === 'track') return trackSetup(a.id, a.minutes, d);
  showClass(a.id, a.minutes, d);
}
function openRest(d) {
  sfShow(
    '恢复日',
    `<div class="sf-banner">${pict(3)}<div><small>${shortLabel(d)}</small><h2>让身体休息一下</h2></div></div>` +
      sfTitle('可选放松') +
      ['calm', 'ease', 'recover'].map((id) => classRow(getClass(id))).join(''),
    'sf-rest',
    'shut()',
    softTo('调整日程', `changeTraining('${d}')`)
  );
}
function changeTraining(d = today()) {
  let x = trainingOn(d);
  if (!x) return guideSetup();
  sheet(
    '调整' + shortLabel(d) + '的训练',
    `<div class="sf-stack">${x.kind === 'lesson' && x.id !== 'tabata' ? sfRow('调整训练时长', x.minutes + ' 分钟', `changeMinutes('${d}')`, markIcon('timer')) : ''}
 ${sfRow('换一节课', '按时长、部位和器械选择', `openLibrary('${d}')`, markIcon('fitness_center', 'violet'))}
 ${sfRow('换成跑步、健走或骑行', '室内和户外均可', `switchOutdoor('${d}')`, markIcon('directions_run', 'blue'))}
 ${!trainingOn(shift(d, 1)) ? '' : sfRow('与其他日期对调', '选择后续训练日', `moveTraining('${d}')`, markIcon('date_range', 'amber'))}
 ${x.kind !== 'rest' ? sfRow('安排休息日', '不影响三餐', `editTraining('${d}','rest','rest',0)`, markIcon('spa')) : ''}
 ${state.motionEdits?.[d] ? sfRow('恢复原计划', '', `editTraining('${d}')`) : ''}</div>`,
    'adjustSchedule'
  );
}
function switchOutdoor(d) {
  sheet(
    '选择运动',
    Object.entries(modeTypes)
      .filter(([id]) => id !== 'timer')
      .map(([id, title]) =>
        sfRow(
          title,
          '',
          `editTraining('${d}','track','${id}',${state.guide.duration})`,
          markIcon(trackIcon(id))
        )
      )
      .join(''),
    'switchOutdoor'
  );
}
function changeMinutes(d) {
  const x = trainingOn(d);
  sheet(
    '这次有多少时间？',
    `<div class="sf-grid-3">${[6, 10, 15, 20, 25, 30, 40, 45].map((n) => sfPill(n + ' 分钟', `editTraining('${d}','lesson','${x.id}',${n})`, n === x.minutes)).join('')}</div>`,
    'changeTime'
  );
}
function editTraining(d, kind, id, minutes) {
  state.motionEdits ??= {};
  let old = state.motionEdits[d];
  if (kind) state.motionEdits[d] = { kind, id, minutes };
  else delete state.motionEdits[d];
  if (!save()) return;
  shut();
  render();
  offerUndo(shortLabel(d) + '的训练已更新', () => {
    if (old) state.motionEdits[d] = old;
    else delete state.motionEdits[d];
    if (save()) render();
  });
}
function moveTraining(d) {
  sheet(
    '调换训练日',
    Array.from({ length: 7 }, (_, i) => {
      const k = shift(d, i + 1),
        o = trainingOn(k);
      if (!o) return '';
      return sfRow(
        shortLabel(k) + ' · ' + weekday(k),
        o.title + (o.minutes ? ' · ' + o.minutes + ' 分钟' : ''),
        `swapTraining('${d}','${k}')`
      );
    }).join(''),
    'moveSchedule'
  );
}
function exerciseOverride({ kind, id, minutes, legs, number }) {
  return { kind, id, minutes, legs, number };
}
function swapTraining(a, b) {
  if (!trainingOn(a) || !trainingOn(b)) return;
  const prior = { ...state.motionEdits },
    first = exerciseOverride(trainingOn(a)),
    second = exerciseOverride(trainingOn(b));
  state.motionEdits = { ...prior, [a]: second, [b]: first };
  if (save()) {
    shut();
    render();
    offerUndo('已调换两个训练日', () => {
      state.motionEdits = prior;
      if (save()) render();
    });
  }
}
function changeWeek() {
  const active =
    state.trainingDays ||
    Array.from({ length: 7 }, (_, i) => shift(today(), i))
      .filter((d) => trainingOn(d)?.minutes)
      .map((d) => new Date(d + 'T12:00:00').getDay());
  sheet(
    '固定每周训练日',
    `<div class="sf-weekpick">${[1, 2, 3, 4, 5, 6, 0].map((i) => `<label><input type="checkbox" value="${i}" ${active.includes(i) ? 'checked' : ''}><span>${weekdayNames[i].slice(1)}</span></label>`).join('')}</div><p class="note">未选日期休息。重排余下的训练，保留餐单与单日调整。</p>` +
      callTo('保存训练日', 'setWeekPattern()') +
      button('恢复自动安排', 'setWeekPattern(true)', 'link wide'),
    'weekPattern'
  );
}
function setWeekPattern(reset) {
  const picked = [...document.querySelectorAll('.sf-weekpick input:checked')].map((el) => +el.value);
  if (!reset && !picked.length) return toast('至少选择一天，或恢复自动安排');
  state.trainingDays = reset ? null : picked;
  applyCyclePattern(state.guide, state.trainingDays);
  if (save()) {
    shut();
    render();
  }
}
function activeLink(live = currentLive()) {
  return live
    ? button(
        markIcon('play_arrow') +
          brief(live.title, live.sub) +
          `<span>${live.ended ? '核对' : '继续'} ${ic('chevron_right')}</span>`,
        'resumeLive()',
        'sf-resume'
      )
    : '';
}
function liveCard(live) {
  const caption = [formatDuration(live.seconds || 0), live.detail].filter(Boolean).join('　·　');
  const action = live.ended ? '核对并保存' : '继续训练';
  return `<section class="sf-hero sf-ongoing">${pict(live.photo)}
 <button class="sf-hero-info" onclick="resumeLive()"><span class="sf-kicker">${esc(live.sub)}</span>
 <b>${esc(live.title)}</b><small>${esc(caption)}</small></button>
 <div class="sf-hero-actions">${button(ic(live.ended ? 'check' : 'play_arrow') + action, 'resumeLive()', 'sf-play')}
 </div></section>`;
}
function heroCard(x, completed = null, cl = '') {
  const c = x.kind === 'lesson' ? getClass(x.id) : null;
  const meta =
    x.kind === 'gym'
      ? gymMeta(x)
      : c
        ? [levelLabel(c.level), x.minutes + ' 分钟', gearLabel(c)].join('  ·  ')
        : x.kind === 'track'
          ? x.minutes + ' 分钟   ·   ' + (['spin', 'tread'].includes(x.id) ? '室内计时' : 'GPS 轨迹')
          : '按自己的节奏，轻松活动';
  const title = x.title,
    ready = x.d === today(),
    rest = x.kind === 'rest';
  const play = ready && !rest && !completed,
    open = completed ? `recordDetail('${completed.id}','day')` : `trainingLand('${x.d}')`;
  const action = play
    ? x.kind === 'gym'
      ? 'beginPlannedLift()'
      : x.kind === 'lesson'
        ? `startLesson('${x.id}',${x.minutes},'${x.d}')`
        : open
    : open;
  const group =
    c?.group ||
    (rest ? '恢复日' : x.kind === 'gym' ? '力量训练' : isOutdoorMode(x.id) ? '户外运动' : '室内训练');
  const prefix = completed
    ? '已完成'
    : tab === 'sports'
      ? '今日计划'
      : ready && state.guide?.cycle
        ? '第 ' + (daysBetween(state.guide.start, x.d) + 1) + ' 天'
        : '';
  return `<section class="sf-hero ${cl}">${pict(x.photo)}
  <button class="sf-hero-info" onclick="${open}"><span class="sf-kicker">${esc([prefix, group].filter(Boolean).join('  ·  '))}</span>
 <b>${esc(title)}</b><small>${completed ? '实际用时 ' + esc(niceTime(completed)) : esc(meta)}</small></button>
 <div class="sf-hero-actions">${button((play ? ic('play_arrow') : '') + (rest && ready ? '放松一下' : play ? '开始训练' : completed ? '查看运动记录' : '查看详情'), action, 'sf-play')}
 ${completed || rest ? '' : button(ic('swap_horiz') + '调整', `changeTraining('${x.d}')`, 'sf-glass')}</div></section>`;
}
function dateToPlan(d) {
  calendarMonth = '';
  guideDayOffset = daysBetween(lastToday, d);
  visit('plans');
}
function openDietAt(d) {
  calendarMonth = '';
  guideDayOffset = daysBetween(lastToday, d);
  visit('diet');
}
function weatherChip() {
  const cached = cachedWeather(),
    w = weatherFor(today()) || cached,
    loc = (state.followWeather && positionNotice && !cached ? '重新定位' : state.weatherPlace?.name || '')
      .split(/·|，| /)
      .filter(Boolean)
      .at(-1);
  const summary = w
    ? (cached ? '上次 ' : '') + w.summary.replace(/^当前 |^预报 | 体感| 最高| ·/g, '')
    : locationContext === 'autoWeather' || weatherBusy
      ? '更新中'
      : '';
  const place = loc === '当前位置' && summary ? '本地' : loc || '定位看天气';
  return button(
    ic(w?.summary.includes('晴') ? 'wb_sunny' : w ? 'cloud_queue' : 'location_on') +
      `<span>${esc(place)}</span>` +
      (summary ? `<strong>${esc(summary)}</strong>` : '') +
      ic('expand_more'),
    !state.weatherPlace && !positionNotice && bridge?.weatherLocation
      ? 'refreshWeatherNow()'
      : 'weatherPlaceSheet(false)',
    'sf-weather'
  );
}
function startCard() {
  const pending = pendingSetup();
  if (pending) return pending;
  const draft = state.firstSetup,
    field = draft?.step;
  const title = draft ? '继续设置计划' : '安排我的计划';
  const subtitle =
    field === 'cycleWeeks'
      ? '已填好身体数据，接下来选周期'
      : field === 'weight'
        ? '还差体重，就能选择计划周期'
        : field === 'age'
          ? '身高已保存，接下来填年龄'
          : '从当前身高、年龄和体重开始';
  return `<section class="sf-hero">${pict(0)}<div class="sf-hero-info"><span class="sf-kicker">我的目标  /  ${guideGoals[state.useGoal] || '规律运动'}</span><b>${title}</b><small>${subtitle}</small></div><div class="sf-hero-actions">${button((draft ? '继续设置' : '制定计划') + ic('arrow_forward'), 'guideSetup()', 'sf-play')}</div></section>`;
}
function scheduleWorkout(x, completed, live) {
  const c = x.kind === 'lesson' ? getClass(x.id) : null;
  const meta =
    x.kind === 'gym'
      ? gymMeta(x)
      : c
        ? x.minutes + ' 分钟 · ' + gearLabel(c)
        : x.kind === 'rest'
          ? '按自己的节奏，轻松活动'
          : x.minutes + ' 分钟 · ' + (['spin', 'tread'].includes(x.id) ? '室内计时' : '户外运动');
  const view = completed ? `recordDetail('${completed.id}','day')` : `trainingLand('${x.d}')`,
    ready = !live && x.d === today() && !completed && x.kind !== 'rest';
  const go =
    ready && x.kind === 'gym'
      ? 'beginPlannedLift()'
      : ready && c
        ? `startLesson('${x.id}',${x.minutes},'${x.d}')`
        : view;
  return (
    sfTitle(shortLabel(x.d) + '的训练', completed || live ? '' : '调整训练', `changeTraining('${x.d}')`) +
    panel(
      '<div class="sf-schedule-workout">' +
        sfRow(
          x.title,
          completed ? '已完成 · ' + niceTime(completed) : meta,
          view,
          pict(x.photo, 'sf-rowPhoto'),
          ''
        ) +
        (ready
          ? glyph('play_arrow', go, '开始训练', 'sf-course-go')
          : glyph(
              completed ? 'check_circle' : 'chevron_right',
              view,
              completed ? '已完成，查看详情' : '查看详情'
            )) +
        '</div>'
    )
  );
}
function scheduleHub() {
  const d = guideDate(),
    p = state.guide,
    a = trainingOn(d),
    todayLogs = movesOn(d);
  const head =
    agendaDetailHeader(
      '计划总览',
      `<div class="sf-inline">${p?.cycle ? button('完整周期', 'openCycleBook()', 'sf-text') : ''}${glyph('tune', 'planActions()', '调整计划')}</div>`,
      calendarCycleLabel(p, d)
    ) +
    planCalendar(d) +
    (p ? pendingSetup() : '');

  if (d < today())
    return (
      head +
      sfTitle('运动记录', todayLogs.length ? '补记运动' : '', `openSportLog('${d}')`) +
      (todayLogs.length
        ? historyRows(todayLogs)
        : panel(sfRow('补记当天的运动', '选择运动和实际时长', `openSportLog('${d}')`, markIcon('add')))) +
      sfTitle('实际饮食', '饮食详情', `openDietAt('${d}')`) +
      loggedFoodRows(d)
    );
  if (!hasGuide()) return head + (p ? recordingPlanCard() : startCard());
  if (beyondCycle(p, d) && !a) return head + cycleNext(d);
  const completed = completedRecord(a, todayLogs),
    live = currentLive();
  const upcoming = Array.from({ length: 7 }, (_, i) => trainingOn(shift(d, i + 1))).filter(Boolean);
  return (
    head +
    activeLink(live) +
    (a
      ? scheduleWorkout(a, completed, live && d === today()) +
        (a.reason?.includes('室内') || a.reason?.includes('吃力')
          ? `<small class="sf-context">${esc(a.reason)}</small>`
          : '')
      : '') +
    (canMenu(d)
      ? sfTitle(shortLabel(d) + '的餐单', '饮食详情', `openDietAt('${d}')`) + mealPlanRows(d)
      : cycleNext(d)) +
    (upcoming.length
      ? sfTitle('接下来 ' + upcoming.length + ' 天', '训练日历', 'monthToPlan()') +
        panel(
          upcoming
            .map((a) => {
              const k = a.d;
              return sfRow(
                a.title,
                `${weekday(k)}　${a.minutes ? a.minutes + ' 分钟' : '轻松休息'}`,
                `changeDay('${k}');window.scrollTo(0,0)`,
                `<b class="sf-date">${+k.slice(5, 7)}/${+k.slice(8)}</b>`
              );
            })
            .join('')
        )
      : cycleNext(d))
  );
}
function planActions() {
  if (!hasGuide()) return guideSetup();
  sheet(
    '调整计划',
    panel(
      (seriesFor(guideDate())
        ? sfRow('管理专项计划', '', 'allSeries()', markIcon('calendar_today'))
        : sfRow('每周训练日', '', 'changeWeek()', markIcon('calendar_today'))) +
        sfRow('用餐偏好', '', 'openMealPrefs()', markIcon('restaurant', 'amber')) +
        sfRow(
          '安排新周期',
          '按目标生成完整训练与餐单',
          'guideSetup()',
          markIcon('calendar_today', 'violet')
        ) +
        sfRow('目标与身体数据', '', 'initializeGuide();guideOptions()', markIcon('tune', 'blue')) +
        (state.previousPlan
          ? sfRow(
              '恢复上个计划',
              guideGoals[state.previousPlan.guide.goal],
              'offerRestorePlan()',
              markIcon('restore')
            )
          : '')
    ),
    'planActions'
  );
}
function monthToPlan() {
  calendarMonth = guideDate().slice(0, 8) + '01';
  render();
  window.scrollTo(0, 0);
}
function completedRecord(plan, records) {
  if (!plan || plan.kind === 'rest') return null;
  return records.find((r) => {
    if (plan.kind === 'gym')
      return (
        r.kind === 'gym' &&
        r.liftKey === plan.id &&
        plan.ids.every((id) => (r.sets || []).filter((x) => x.exercise === id).length >= plan.setCount)
      );
    if (r.kind === 'lesson')
      return plan.kind === 'lesson' && r.course === plan.id && r.finished && r.seconds >= plan.minutes * 60;
    if ((r.kind === 'track' || r.kind === 'timer') && plan.kind === 'track')
      return r.mode === plan.id && r.seconds >= plan.minutes * 60;
    return !r.kind && !!r.fromGuide && r.minutes >= plan.minutes;
  });
}
function wasCompleted(plan, records) {
  return !!completedRecord(plan, records);
}

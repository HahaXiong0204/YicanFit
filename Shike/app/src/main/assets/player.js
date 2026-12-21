'use strict';
let indoorLive = null,
  autoTick = null,
  lastTickSaved = 0,
  pendingReport = null,
  coachLine = '',
  lastCue = -1,
  lockedPlayer = false;
function saveLive() {
  state.sfLive = indoorLive
    ? { ...JSON.parse(JSON.stringify(indoorLive)), used: liveElapsed(), anchor: Date.now() }
    : null;
  lastTickSaved = Date.now();
  return save();
}
const occupied = (id) => !!(indoorLive && indoorLive.id !== id) || !!nativeRun()?.id;
function currentLive() {
  const r = nativeRun();
  if (r?.id)
    return {
      title: modeTypes[r.mode],
      sub: r.finished ? '已结束，待核对' : r.paused ? '已暂停' : '正在记录轨迹',
      ended: r.finished,
      photo: trackPhoto(r.mode),
      seconds: r.seconds,
    };
  const x = indoorLive;
  if (!x) return null;
  const elapsed = Math.max(0, liveElapsed() - (x.kind === 'lesson' ? 4 : 0));
  const detail =
    x.kind === 'gym'
      ? `已完成 ${completedSets(x).length} 组`
      : x.kind === 'lesson' && !x.ended
        ? partName(partNow())
        : '';
  return {
    title: x.title,
    sub: x.ended ? '待核对' : x.paused ? '已暂停' : '进行中',
    ended: x.ended,
    seconds: elapsed,
    detail,
    photo: x.cover ?? 0,
  };
}
function liveConflict() {
  if (!occupied()) return false;
  const v = currentLive();
  sheet(
    '有一场运动还没结束',
    sfRow(v.title, v.sub, 'resumeLive()', markIcon('play_arrow')) + button('暂时收起', 'shut()', 'link wide'),
    'liveConflict'
  );
  return true;
}
function resumeLive() {
  const r = nativeRun(true);
  if (r?.id) return showTrack(r);
  if (!indoorLive) return;
  if (indoorLive.ended) return reviewSession();
  if (indoorLive.kind === 'gym') return drawGym();
  if (indoorLive.kind === 'timer') return drawTimer();
  syncPlayer();
  if (!indoorLive.ended) drawPlayer();
}
function prepareLive(kind, title, add) {
  const t = Date.now();
  indoorLive = {
    id: uid(),
    kind,
    title,
    started: t,
    day: today(),
    time: clock(),
    used: 0,
    anchor: t,
    paused: false,
    ended: false,
    ...add,
  };
  if (!saveLive()) {
    indoorLive = null;
    return false;
  }
  render();
  return true;
}
const liveElapsed = () =>
  indoorLive
    ? Math.max(
        0,
        indoorLive.used + (!indoorLive.paused ? Math.max(0, Date.now() - indoorLive.anchor) / 1000 : 0)
      )
    : 0;
function freezeClock() {
  releaseWorkoutFocus();
  const x = indoorLive;
  if (!x || x.paused) return;
  x.used = liveElapsed();
  x.paused = true;
}
function liveResume() {
  const x = indoorLive;
  if (!x || !x.paused) return;
  x.paused = false;
  x.anchor = Date.now();
}
function togglePause() {
  if (indoorLive.paused) liveResume();
  else {
    freezeClock();
    stopSpeech();
  }
  saveLive();
  resumeLive();
}
function liveMinimize() {
  if (!indoorLive) return;
  if (indoorLive.kind === 'lesson' && !indoorLive.ended) {
    syncPlayer();
    freezeClock();
    stopSpeech();
  }
  saveLive();
  shut();
  render();
}
function setScreen(on) {
  bridge?.keepAwake?.(on);
}
function startLesson(id, n, d = '') {
  if (liveConflict()) return;
  const c = getClass(id);
  if (!c) return;
  if (!state.safetySeen) {
    sheet(
      '准备好了吗？',
      `<p class="sf-copy">请留出足够的安全空间。${classGear(c).length ? `准备好${gearLabel(c)}。` : ''}动作不熟悉可以先点示范。膝腰不适、孕产恢复或有运动限制时，先向专业人员确认适合的动作。</p>
  <p class="note">训练时保留余力。胸痛、头晕或异常气短时请马上停下，必要时求助。</p>` +
        callTo('准备好了，开始', `state.safetySeen=true;startLesson('${id}',${n},'${d}')`) +
        button('先看动作', `showClass('${id}',${n},'${d}')`, 'link wide'),
      'safety'
    );
    return;
  }
  const parts = makeParts(c, n, state.gentle ? 'gentle' : '');
  startQueue(c.title, {
    parts,
    lesson: id,
    cover: c.photo,
    fromGuide: d === today() && trainingOn(d)?.id === id,
    category: c.group,
    duration: n,
  });
}
function startCustom(work, rest, n) {
  if (liveConflict()) return;
  const parts = [];
  for (let i = 1; i <= n; i++) {
    parts.push({ id: 'free', phase: `第 ${i} / ${n} 轮`, seconds: work });
    if (rest) parts.push({ id: 'rest', phase: '休息', seconds: rest });
  }
  startQueue('间歇训练', { parts, cover: 0, category: '计时', duration: ((work + rest) * n) / 60 });
}
function startQueue(title, data) {
  if (
    !prepareLive('lesson', title, {
      ...data,
      index: 0,
      mark: 0,
      extra: 0,
      past: [],
      changed: [],
      skip: 0,
      ready: 4,
      activeMetSeconds: 0,
      partOffset: 0,
    })
  )
    return;
  lastCue = -1;
  lockedPlayer = false;
  drawPlayer();
  speakPart();
}
const partNow = () => indoorLive.parts[indoorLive.index];
const partElapsed = () => Math.max(0, liveElapsed() - indoorLive.mark);
function partName(p) {
  if (!p) return '完成训练';
  if (p.id === 'rest') return '休息一下';
  if (p.id === 'free') return '开始运动';
  return movesDB[p.id].title;
}
function voiceEnabled() {
  return state.workoutVoice !== false;
}
function speakPart() {
  const x = indoorLive;
  if (!x || x.paused || !voiceEnabled() || document.hidden || drawer !== 'sf-player') return;
  const part = partNow(),
    next = x.parts[x.index + 1];
  const m = movesDB[part.id];
  const words = x.ready
    ? '准备开始，' + partName(part)
    : part.id === 'rest'
      ? `休息 ${part.seconds} 秒。${next ? '下一个动作，' + partName(next) : ''}`
      : m
        ? `${m.title}。${m.cue}`
        : partName(part);
  if (x.category !== '冥想' || x.index === 0) trySpeech(words);
}
function syncPlayer() {
  const x = indoorLive;
  if (!x || x.kind !== 'lesson' || x.ended || x.paused) return;
  let changed = false;
  const elapsed = liveElapsed();
  if (x.ready && elapsed >= x.ready) {
    x.mark = x.ready;
    x.ready = 0;
    changed = true;
  }
  while (!x.ready && elapsed - x.mark >= partNow().seconds + x.extra) {
    const p = partNow(),
      n = p.seconds + x.extra;
    accountMotion(x, p.id, n);
    x.partOffset = 0;
    x.past.push(p.id);
    x.mark += n;
    x.extra = 0;
    if (x.index === x.parts.length - 1) {
      freezeClock();
      x.used = x.mark;
      x.ended = true;
      x.autoDone = true;
      saveLive();
      if (voiceEnabled()) trySpeech('本次训练完成。辛苦了。');
      if (drawer === 'sf-player') reviewSession();
      else render();
      return;
    }
    x.index++;
    changed = true;
  }
  if (changed) {
    saveLive();
    lastCue = -1;
    if (drawer === 'sf-player') {
      drawPlayer();
      speakPart();
    }
  }
}
function timerPulse() {
  let x = indoorLive;
  if (!x) return;
  if (!x.paused && Date.now() - lastTickSaved > 15000) saveLive();
  if (x.kind === 'gym') {
    if (drawer === 'sf-gym') gymTick();
    return;
  }
  if (x.kind === 'timer') {
    if (drawer === 'sf-timer') timerTick();
    return;
  }
  if (x.ended) return;
  syncPlayer();
  if (drawer !== 'sf-player' || x.ended) return;
  const p = partNow(),
    duration = x.ready || p.seconds + x.extra;
  const elapsed = x.ready ? liveElapsed() : partElapsed();
  const left = clip(Math.ceil(duration - elapsed), 0, duration);
  $('sf-tick').textContent = x.ready ? left : formatDuration(left);
  $('sf-totaltime').textContent = formatDuration(Math.max(0, liveElapsed() - 4));
  $('sf-phase-meter').style.width = percent(elapsed, duration) + '%';
  let debug = $('sf-progress');
  debug.style.width = percent(x.index + elapsed / duration, x.parts.length) + '%';
  if (
    voiceEnabled() &&
    !x.paused &&
    !x.ready &&
    x.category !== '冥想' &&
    p.seconds >= 12 &&
    left === 3 &&
    lastCue !== x.index
  ) {
    lastCue = x.index;
    trySpeech('三、二、一');
  }
}
function drawPlayer() {
  const x = indoorLive;
  if (!x || x.kind !== 'lesson') return;
  if (x.ended) return reviewSession();
  const p = partNow(),
    m = movesDB[p.id],
    next = x.parts[x.index + 1];
  const hint = x.ready
    ? '准备好，跟着自己的节奏开始。'
    : p.id === 'rest'
      ? '放松肩膀，调整呼吸。'
      : m?.cue || '按自己的节奏完成本轮。';
  const nextMove = next?.id === 'rest' ? x.parts[x.index + 2] : next;
  const action = lockedPlayer ? 'lockedHint()' : 'playerBack()';
  const voice = glyph(voiceEnabled() ? 'volume_up' : 'volume_off', 'toggleCoachVoice()', '语音提示');
  sfShow(
    x.title,
    `<div class="sf-player"><div class="sf-playing-phase"><small>${p.phase}　${x.index + 1} / ${x.parts.length}</small><small id="sf-totaltime"></small></div><span class="sf-meter"><i id="sf-progress"></i></span>
 <div class="sf-stage"><div id="pose"></div>${p.id === 'rest' && next ? '<small class="sf-nextDemo">下一动作</small>' : ''}
 ${x.paused ? `<span class="sf-paused">已暂停</span>` : ''}</div>
 <div class="sf-player-mid"><h2>${x.ready ? '准备' : partName(p)}</h2><b id="sf-tick"></b></div>
 <span class="sf-meter sf-part-meter"><i id="sf-phase-meter"></i></span>
 <p>${esc(hint)}</p>
 ${!lockedPlayer ? `<div class="sf-player-hints">${m ? button(ic('info_outline') + ' 动作要领', 'playerDemo()', 'sf-link') + button(ic('swap_horiz') + ' 降低难度', 'playerEasier()', 'sf-link') : p.id === 'rest' ? button('多休息 15 秒', 'extraRest()', 'sf-link') : ''}</div>` : ''}
 <small class="sf-context">${nextMove ? `接下来　${partName(nextMove)}　${nextMove.seconds} 秒` : '最后一组，按体力完成'}</small></div>`,
    'sf-player',
    action,
    lockedPlayer
      ? callTo('解锁控制', 'lockedPlayer=false;drawPlayer()', 'lock_open')
      : `<div class="sf-playctrl">
 ${glyph('stop', 'finishIndoor()', '结束训练')}${glyph('skip_previous', 'skipPart(-1)', '上一个')}${glyph(x.paused ? 'play_arrow' : 'pause', 'togglePause()', x.paused ? '继续' : '暂停', 'sf-mainToggle')}${glyph('skip_next', 'skipPart(1)', '下一个')}${glyph('lock_open', 'lockedPlayer=true;drawPlayer()', '锁定控制')}</div>`,
    voice,
    'sf-trainer'
  );
  setScreen(!x.paused);
  demoPose(p.id === 'rest' && next ? next.id : p.id, x.paused);
  timerPulse();
}
function lockedHint() {
  toast('点底部解锁后可以退出。');
}
function playerBack() {
  freezeClock();
  stopSpeech();
  saveLive();
  drawPlayer();
  sheet(
    '已暂停',
    callTo('继续训练', 'togglePause()', 'play_arrow') +
      softTo('稍后继续', 'liveMinimize()') +
      button('结束并核对', 'finishIndoor()', 'link wide') +
      '<button hidden data-go-back onclick="drawPlayer()"></button>',
    'sf-break'
  );
  setScreen(false);
}
function playerDemo() {
  freezeClock();
  saveLive();
  stopSpeech();
  setScreen(false);
  previewMotion(partNow().id, 'player');
}
function playerEasier() {
  const id = partNow().id,
    m = movesDB[id],
    easy = easierMap[id];
  freezeClock();
  stopSpeech();
  saveLive();
  setScreen(false);
  sheet(
    '轻松版',
    `<p class="sf-copy">${esc(m.easy)}</p>` +
      (easy ? callTo('本组换成' + movesDB[easy].title, `replacePart('${easy}')`) : '') +
      softTo('按自己的节奏继续', 'togglePause()') +
      '<button hidden data-go-back onclick="drawPlayer()"></button>',
    'sf-easy'
  );
}
function replacePart(id) {
  const x = indoorLive;
  if (!x.ready) accountMotion(x, partNow().id, partElapsed());
  x.parts[x.index].id = id;
  x.changed.push(x.index);
  liveResume();
  saveLive();
  drawPlayer();
  speakPart();
}
function skipPart(n) {
  const x = indoorLive;
  if (!x || x.ended) return;
  if (x.index + n >= x.parts.length) {
    finishIndoor();
    return;
  }
  if (!x.ready) {
    accountMotion(x, partNow().id, partElapsed());
    if (n === 1) x.skip++;
  }
  x.partOffset = 0;
  if (x.ready) {
    x.used = Math.max(4, liveElapsed());
    x.anchor = Date.now();
    x.ready = 0;
    if (n === 1) x.skip++;
  }
  x.index = clip(x.index + n, 0, x.parts.length - 1);
  x.mark = liveElapsed();
  x.extra = 0;
  lastCue = -1;
  saveLive();
  drawPlayer();
  speakPart();
}
function extraRest() {
  if (indoorLive.extra >= 180) return toast('需要休息更久可以暂停');
  indoorLive.extra += 15;
  saveLive();
  drawPlayer();
}
function toggleCoachVoice() {
  state.workoutVoice = !voiceEnabled();
  if (!save()) return;
  if (!voiceEnabled()) stopSpeech();
  if (drawer === 'sf-player') {
    drawPlayer();
    if (voiceEnabled()) speakPart();
  } else lessonOptions();
}
function lessonOptions() {
  sheet(
    '跟练设置',
    switchRow(
      '动作语音与倒数',
      voiceEnabled() ? '已开启 · 使用系统中文语音' : '已关闭',
      'toggleCoachVoice()',
      markIcon('volume_up'),
      voiceEnabled()
    ) +
      switchRow(
        '有氧延长休息',
        state.gentle ? '每轮多休息，活动时间相应缩短' : '常规间隔',
        'state.gentle=!state.gentle;if(save())lessonOptions()',
        markIcon('timer', 'blue'),
        state.gentle
      ) +
      callTo('回到课程', 'reopenClass()') +
      '<button hidden data-go-back onclick="reopenClass()"></button>',
    'sf-lessonopts'
  );
}
function finishIndoor() {
  const x = indoorLive;
  if (!x) return;
  freezeClock();
  stopSpeech();
  setScreen(false);
  x.ended = true;
  saveLive();
  reviewSession();
}
function dropLive(ask = true) {
  if (ask) {
    sheet(
      '放弃这次运动？',
      '<p class="note">过程中的数据将不会写入运动记录。</p>' +
        callTo('保留，继续核对', 'reviewSession()') +
        button('确认放弃', 'dropLive(false)', 'danger wide') +
        '<button hidden data-go-back onclick="reviewSession()"></button>',
      'sf-drop'
    );
    return;
  }
  const r = nativeRun();
  if (r?.id) {
    if (!r.finished && !r.interrupted) return;
    bridge.clearTrack(r.id);
  } else {
    indoorLive = null;
    saveLive();
  }
  pendingReport = null;
  stopSpeech();
  setScreen(false);
  shut();
  render();
  toast('已放弃本次记录');
}
function returnLive() {
  indoorLive.ended = false;
  saveLive();
  resumeLive();
}
function reviewSession() {
  const r = nativeRun(true),
    x = indoorLive;
  if (r?.id && (r.finished || r.interrupted)) {
    trackReview(r);
    return;
  }
  if (!x) return;
  const duration = Math.max(0, Math.floor(liveElapsed() - (x.kind === 'lesson' ? 4 : 0)));
  const data = {
    id: x.id,
    day: x.day,
    time: x.time,
    name: x.kind === 'gym' ? '力量训练' : x.category || x.title,
    title: x.title,
    seconds: duration,
    kind: x.kind,
    photo: x.cover,
    fromGuide: !!x.fromGuide,
  };
  if (x.kind === 'lesson') {
    data.course = x.lesson;
    data.skipped = x.skip;
    data.substituted = x.changed.length;
    data.finished = !!x.autoDone && !x.skip;
    data.actions = x.past.filter((id) => id !== 'rest').length;
  } else if (x.kind === 'gym') {
    data.liftKey = x.liftKey;
    data.sets = completedSets(x);
    data.volume = round(
      data.sets.reduce((s, v) => s + v.kg * v.reps, 0),
      1
    );
  } else {
    data.mode = x.mode;
    data.legs = x.legs;
    data.manualDistance = true;
  }
  estimateSession(data, x);
  showReview(data, !x.autoDone);
}
function showReview(data, resumable = false) {
  if (data.kind === 'track') estimateSession(data, null);
  pendingReport = { ...data, feel: 'ok' };
  const inputs =
    data.manualDistance && data.mode !== 'timer'
      ? textLabel(
          '器械距离（公里，可留空）',
          'sf-km',
          '',
          'number',
          'step="0.01" min="0" max="1000" placeholder="按器械显示填写"'
        )
      : '';
  const card = panel(
    `<div class="sf-stats">${stat(formatDuration(data.seconds), '实际用时')}${
      data.sets
        ? stat(data.sets.length, '已完成', '组') + stat(data.volume, '训练容量', 'kg')
        : data.kind === 'track'
          ? trackStats(data)
          : data.kind === 'lesson'
            ? stat(data.actions, '完整计时', '组') + stat(data.skipped, '已跳过', '段')
            : stat(data.title, '运动')
    }</div>`
  );
  const back = resumable ? 'returnLive()' : 'keepReview()';
  sfShow(
    '训练小结',
    (data.kind === 'track'
      ? trackHeadline(data)
      : `<div class="sf-banner">${pict(data.photo ?? 0)}<div><small>${esc(shortLabel(data.day))} · ${esc(data.time)}</small><h2>${esc(data.title)}</h2></div></div>`) +
      card +
      (data.kind === 'track' ? trackSummary(data) : '') +
      inputs +
      sessionEstimate(data) +
      sfTitle('练完感觉怎么样？') +
      `<div class="sf-grid-3" id="sf-feel">${feelingOptions()}</div>` +
      `<p id="sf-feel-note" class="note"></p>
 <details class="sf-toexpand"><summary>写训练笔记</summary><input id="sf-notes" aria-label="训练笔记" maxlength="180" placeholder="留给下次训练的自己"></details>` +
      (resumable ? button('继续训练', 'returnLive()', 'sf-text') : '') +
      button('放弃记录', 'dropLive()', 'sf-text'),
    'sf-review',
    back,
    callTo('保存运动记录', 'commitSession()', 'check')
  );
  if (data.kind === 'track') mountRouteMap(data);
  setScreen(false);
}
function keepReview() {
  shut();
  render();
}
function feelingOptions() {
  return [
    ['easy', '很轻松'],
    ['ok', '刚刚好'],
    ['hard', '有点吃力'],
  ]
    .map(([v, t]) => sfPill(t, `selectFeeling('${v}')`, pendingReport.feel === v))
    .join('');
}
function selectFeeling(v) {
  pendingReport.feel = v;
  $('sf-feel').innerHTML = feelingOptions();
  $('sf-feel-note').textContent =
    v === 'hard'
      ? '接下来三天自动安排会优先调轻，手动安排和 AI 日程保持不变。'
      : v === 'easy'
        ? '如果你已有训练经验，巩固和提升周可在原时长内逐步进阶。'
        : '保留当前节奏，休息日也很重要。';
}
function commitSession() {
  const data = pendingReport;
  if (drawer !== 'sf-review' || !data) return;
  if ($('sf-km')) {
    const v = Number($('sf-km').value);
    if (!Number.isFinite(v) || v < 0 || v > 1000) return toast('请核对距离');
    data.metres = Math.round(1000 * v);
  }
  if (data.seconds < 1) return toast('尚无有效时长，可以返回继续或放弃。');
  if (data.kind === 'gym' && !data.sets.length) return toast('先完成至少一组，或放弃本次记录。');
  if (data.manualDistance) estimateSession(data, null);
  data.minutes = round(data.seconds / 60, 2);
  data.note = $('sf-notes').value.trim();
  if (!state.exercise.some((x) => x.id === data.id)) state.exercise.push(data);
  if (data.kind !== 'track') state.sfLive = null;
  if (focusVisible(data.day)) state.focusQuietDay = today();
  if (!save()) return;
  if (data.kind === 'track') bridge?.clearTrack(data.id);
  indoorLive = null;
  pendingReport = null;
  setScreen(false);
  render();
  recordDetail(data.id, 'done');
}
function restoreLive() {
  if (state.sfLive) {
    indoorLive = JSON.parse(JSON.stringify(state.sfLive));
    const x = indoorLive;
    if (!x.paused) x.used += clip((lastTickSaved || x.anchor) - x.anchor, 0, 15000) / 1000;
    x.paused = true;
  }
  if (autoTick) clearInterval(autoTick);
  autoTick = setInterval(timerPulse, 350);
  const r = nativeRun();
  if (r?.id && r.finished && state.exercise.some((a) => a.id === r.id)) bridge?.clearTrack?.(r.id);
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden || !indoorLive || indoorLive.ended) return;
  if (indoorLive.kind === 'lesson' && !indoorLive.paused) {
    syncPlayer();
    freezeClock();
    stopSpeech();
    if (!indoorLive.ended && drawer === 'sf-player') drawPlayer();
  }
  saveLive();
});
// A practical mapping to 2024 Adult Compendium activities. Estimate incremental energy only.
function metForMove(id) {
  if (['free', 'rest', 'breathe'].includes(id)) return 1;
  if (id === 'rope') return 11;
  if (id === 'jog') return 4.8;
  if (id === 'jump') return 7.5;
  if (['reach', 'stretch', 'swing', 'sitmarch', 'sitlift', 'sitcalf', 'sitopen', 'rotate'].includes(id))
    return 2.3;
  if (['warrior', 'tree'].includes(id)) return 2.5;
  if (
    [
      'dead',
      'plank',
      'bird',
      'bridge',
      'chair',
      'sideleg',
      'heel',
      'calf',
      'wall',
      'sidetap',
      'legcurl',
      'slide',
      'toetap',
      'kick',
    ].includes(id)
  )
    return 2.8;
  if (movesDB[id]?.gear === '哑铃') return 3.5;
  if (['march', 'step', 'box', 'knee', 'jack', 'squat', 'wide', 'push', 'lunge', 'climb'].includes(id))
    return 3.8;
  return 3.5;
}
function accountMotion(x, id, to) {
  const from = x.partOffset || 0;
  x.activeMetSeconds = (x.activeMetSeconds || 0) + (metForMove(id) - 1) * Math.max(0, to - from);
  x.partOffset = to;
}
function estimateSession(data, x) {
  const kg = effortWeight(data.day || today());
  if (!canEstimateMotion() || !(kg > 0) || data.seconds < 60) return;
  let load = 0,
    method = '';
  if (data.kind === 'lesson' && x && data.course && x.category !== '冥想') {
    load = x.activeMetSeconds || 0;
    if (!x.autoDone && !x.ready)
      load += (metForMove(partNow().id) - 1) * Math.max(0, partElapsed() - (x.partOffset || 0));
    method = '按计时的各段动作估算，暂停、准备与段间休息不计。';
  } else if (data.kind === 'gym' && data.sets?.length) {
    load = (3.5 - 1) * data.seconds;
    method = '按常规多动作力量训练估算，组间长休息会使数值偏高。';
  } else if (data.metres >= 100) {
    const speed = (3.6 * data.metres) / data.seconds;
    const cycle = ['cycle', 'spin'].includes(data.mode);
    if (speed < 3 || speed > (cycle ? 29 : 16) || ['trail', 'hike', 'spin'].includes(data.mode)) return;
    const met = cycle
      ? speed < 16
        ? 4
        : speed < 19.3
          ? 6.8
          : speed < 22.5
            ? 8
            : 10
      : speed < 4
        ? 2.8
        : speed < 4.5
          ? 3
          : speed < 5.6
            ? 3.8
            : speed < 6.4
              ? 4.8
              : speed < 7
                ? 6.5
                : speed < 9
                  ? 7.8
                  : speed < 10.4
                    ? 9.3
                    : speed < 12
                      ? 11
                      : 12;
    load = (met - 1) * data.seconds;
    method = '按平路平均速度估算，速度变化、坡度和定位误差会影响结果。';
  }
  const kcal = round((load * kg) / 3600);
  if (kcal > 0 && Number.isFinite(kcal)) data.effort = { kcal, kg, method };
}
function sessionEstimate(data) {
  const e = effortFor(data);
  if (!e) return '';
  return `<details class="sf-burn"><summary>${ic('local_fire_department')} 活动消耗估计 <b>约 ${e.kcal} 千卡</b>${ic('expand_more')}</summary><p>${esc(e.method)}用 2024 成人身体活动汇编中相近活动的代谢当量减 1，乘以体重 ${e.kg} kg 和时长（小时）。结果只供参考，不改变配餐目标。</p></details>`;
}

'use strict';
let outdoorDraft = {},
  activeTrack = null,
  trackWaiting = 0,
  trackWatch = 0;
function nativeRun(path = false) {
  if (!bridge?.track) return null;
  try {
    const x = JSON.parse(bridge.track(path));
    return x.id ? x : null;
  } catch {
    return null;
  }
}
function trackPhoto(mode) {
  return { run: 18, walk: 19, cycle: 20, hike: 21, trail: 21, spin: 5, tread: 0 }[mode] ?? 2;
}
function outdoorHub() {
  const weather = weatherFor(today());
  const cards = [
    ['run', '户外跑'],
    ['walk', '健走'],
    ['cycle', '骑行'],
    ['hike', '徒步'],
  ];
  const more = [
    ['tread', '跑步机'],
    ['spin', '室内单车'],
    ['trail', '越野跑'],
    ['timer', '自由计时'],
  ];
  const warm = [getClass('runprep'), getClass('rideprep')];
  return (
    sfTitle('户外运动', '附近与路线', 'routeBook()') +
    (weather?.indoor
      ? panel(sfRow('今天可改在室内', weather.reason, `trackSetup('tread')`, markIcon('home')))
      : '') +
    `<div class="sport-tracks">${cards.map(([id, label]) => button(`${pict(trackPhoto(id))}<strong>${label}</strong>${ic('play_arrow')}`, `trackSetup('${id}')`, 'sport-track')).join('')}</div>` +
    panel(
      `<div class="sf-grid-4">${more.map(([id, t]) => entry(trackIcon(id), t, `trackSetup('${id}')`)).join('')}</div>`,
      'sport-alts'
    ) +
    sfTitle('出发前热身') +
    panel(warm.map((c) => classRow(c)).join('')) +
    panel(
      sfRow(
        '九周跑走入门',
        '循序练到连续跑 30 分钟',
        `seriesPreview('road',seriesFor(today())?.plan.key==='road'?seriesFor(today()).week:0)`,
        markIcon('timer', 'blue')
      )
    )
  );
}
function isOutdoorMode(k) {
  return ['run', 'cycle', 'walk', 'hike', 'trail'].includes(k);
}
function trackSetup(mode = 'run', minutes = 0, d = '') {
  if (liveConflict()) return;
  outdoorDraft = {
    mode,
    minutes,
    metres: 0,
    goal: minutes ? 'minutes' : 'free',
    day: d || today(),
    quiet: state.trackQuiet ?? false,
    story: false,
    intervals: !!d && mode === 'run' && state.guide?.experience !== 'regular',
    manual: !isOutdoorMode(mode),
    planned: !!d,
  };
  drawStart();
}
function setTrackGoal(key) {
  const x = outdoorDraft;
  x.goal = key;
  if (key === 'minutes' && !x.minutes) x.minutes = 20;
  if (key === 'metres' && !x.metres) x.metres = x.mode === 'cycle' ? 10000 : 3000;
  drawStart();
}
function drawStart() {
  if (outdoorDraft.legs) return runSessionSheet();
  const x = outdoorDraft,
    id = x.mode,
    outside = isOutdoorMode(id),
    distance = x.goal === 'metres',
    later = x.day !== today();
  const choices = distance
    ? id === 'cycle'
      ? [5, 10, 20, 30, 50]
      : [1, 3, 5, 10, 21.1]
    : [5, 10, 15, 20, 30, 45, 60];
  const title = modeTypes[id];
  const goal = segment(
    [['free', '自由'], ['minutes', '时间'], ...(outside && !x.manual ? [['metres', '距离']] : [])],
    x.goal,
    'setTrackGoal'
  );
  const hint =
    outside && !x.manual
      ? '开始后用精确位置记录，暂停或结束即停止定位。'
      : id !== 'timer'
        ? '结束后可以填写实际距离。'
        : '只记录时间，可随时暂停。';
  const msg =
    id === 'cycle'
      ? '戴好头盔，途中请勿操作手机。'
      : id === 'run' && state.guide?.experience !== 'regular'
        ? '刚开始可以慢跑 1 分钟、步行 2 分钟，按体感调整。'
        : '从慢速开始，留意环境和身体感受。';
  const opt = (t, n, k, icon, cl = '') =>
    switchRow(
      t,
      n,
      `outdoorDraft.${k}=!outdoorDraft.${k};if(outdoorDraft.manual&&outdoorDraft.goal==='metres')outdoorDraft.goal='free';drawStart()`,
      markIcon(icon, cl),
      ['manual', 'quiet'].includes(k) ? !x[k] : x[k]
    );
  const options = outside
    ? panel(
        opt('记录轨迹', x.manual ? '仅计时' : 'GPS 距离与路线', 'manual', 'my_location') +
          (!x.manual
            ? switchRow(
                '街道地图',
                state.streetMap === false ? '仅画轨迹，不联网加载底图' : '按显示区域加载地图，轨迹留在本机',
                'toggleStreetOption()',
                markIcon('map', 'blue'),
                state.streetMap !== false
              ) +
              opt('语音播报', '整公里与目标达成', 'quiet', 'volume_up', 'blue') +
              (!x.quiet && ['run', 'walk'].includes(id)
                ? opt('故事陪跑', '海边灯塔 · 5 段语音', 'story', 'headphones', 'violet')
                : '') +
              (id === 'run' && !x.quiet
                ? opt('跑走交替', '慢跑 1 分钟，步行 2 分钟', 'intervals', 'timer', 'amber')
                : '')
            : '')
      )
    : '';
  sfShow(
    title,
    `<div class="sf-banner sf-detail">${pict(id === 'cycle' || id === 'spin' ? 5 : 2)}<div><small>${shortLabel(x.day)}</small><h2>${title}</h2></div></div>` +
      (outside ? planWeather(x.day) : '') +
      (outside && weatherFor(x.day)?.indoor
        ? `<p class="sf-warn">${esc(weatherFor(x.day).reason)}，建议改为室内训练。</p>`
        : '') +
      sfTitle('本次目标') +
      goal +
      (x.goal !== 'free'
        ? `<div class="sf-scroll">${choices.map((v) => sfPill(v + (distance ? ' 公里' : ' 分钟'), `outdoorDraft.${x.goal}=${distance ? v * 1000 : v};drawStart()`, v === (distance ? x.metres / 1000 : x.minutes))).join('')}</div><label class="sf-input-row">${distance ? '目标公里' : '目标分钟'}<input id="runLength" type="number" inputmode="decimal" value="${distance ? x.metres / 1000 : x.minutes}" oninput="outdoorDraft.${x.goal}=+this.value*${distance ? 1000 : 1}"></label>`
        : '') +
      options +
      `<p class="note">${msg}${hint}</p>`,
    'sf-setuptrack',
    'shut()',
    later
      ? softTo('调整这一天', `changeTraining('${x.day}')`)
      : callTo('开始' + title, 'beginTrack()', 'play_arrow')
  );
}
function toggleStreetOption() {
  state.streetMap = state.streetMap === false;
  if (save()) drawStart();
}
function beginTrack() {
  const x = outdoorDraft;
  if (liveConflict()) return;
  if (x.goal === 'minutes' && (!Number.isInteger(x.minutes) || x.minutes < 1 || x.minutes > 1440))
    return toast('请输入 1 到 1440 的整数分钟');
  if (x.goal === 'metres' && (!Number.isFinite(x.metres) || x.metres < 100 || x.metres > 500000))
    return toast('请检查目标距离（0.1–500 公里）');
  const options = {
    mode: x.mode,
    goalMinutes: x.goal === 'minutes' ? x.minutes : 0,
    goalMetres: x.goal === 'metres' ? Math.round(x.metres) : 0,
    story: !!x.story && !x.quiet,
    quiet: x.quiet,
    intervals: !!x.intervals && !x.quiet,
    planned: x.planned,
    legs: x.legs,
  };
  if (x.manual) {
    if (
      prepareLive('timer', modeTypes[x.mode], {
        mode: x.mode,
        target: x.legs ? legTotal(x.legs) : options.goalMinutes * 60,
        legs: x.legs,
        quiet: x.quiet,
        fromGuide: x.planned,
        cover: ['spin', 'cycle'].includes(x.mode) ? 5 : 2,
      })
    )
      drawTimer();
    return;
  }
  if (!bridge?.startTrack) return trackProblem('网页预览不能记录 GPS，可用仅计时体验流程。');
  state.trackQuiet = x.quiet;
  save();
  bridge.startTrack(JSON.stringify(options));
}
function trackProblem(msg) {
  if (drawer === 'sf-setuptrack')
    sheet(
      '暂时无法记录路线',
      `<p class="note">${esc(msg)}</p>` +
        (bridge
          ? softTo('手机定位设置', 'bridge.trackOptions(false)') +
            softTo('应用权限', 'bridge.trackOptions(true)')
          : '') +
        callTo(
          '改用仅计时',
          `outdoorDraft.manual=true;if(outdoorDraft.goal==='metres')outdoorDraft.goal='free';beginTrack()`
        ) +
        button('返回', 'drawStart()', 'link wide') +
        '<button hidden data-go-back onclick="drawStart()"></button>',
      'sf-trackIssue'
    );
  else if (drawer === 'sf-running' && bridge) {
    sheet(
      '无法继续定位',
      '<p class="note">' +
        esc(msg) +
        '</p>' +
        callTo('手机定位设置', 'bridge.trackOptions(false)') +
        softTo('应用权限', 'bridge.trackOptions(true)') +
        button('回到运动记录', 'showTrack()', 'link wide') +
        '<button hidden data-go-back onclick="showTrack()"></button>',
      'sf-trackIssue'
    );
  } else toast(msg);
}
function waitForTrack() {
  if (trackWaiting) clearInterval(trackWaiting);
  let tries = 0;
  trackWaiting = setInterval(() => {
    const r = nativeRun(true);
    if (r?.id || ++tries > 35) {
      clearInterval(trackWaiting);
      trackWaiting = 0;
      if (r?.id) {
        render();
        showTrack(r);
      } else trackProblem('暂时无法获取位置，请检查手机定位开关。');
    }
  }, 150);
}
function trackPath(path, short = false) {
  const p = routeGeometry(path).sections.flatMap((group) =>
    group.map(([lat, lon], index) => [lat, lon, index === 0])
  );
  if (p.length < 2)
    return `<div class="sf-route sf-waitgps">${ic('my_location')}<span>${p.length ? '已定位，移动后显示轨迹' : '暂无轨迹'}</span></div>`;
  const base = p[0];
  const lat = Math.cos((base[0] * Math.PI) / 180),
    x = [],
    y = [];
  for (const point of p) {
    x.push((point[1] - base[1]) * lat);
    y.push(base[0] - point[0]);
  }
  const center = (a) => (Math.min(...a) + Math.max(...a)) / 2;
  const span = (a) => Math.max(0.000001, Math.max(...a) - Math.min(...a));
  const h = short ? 143 : 208,
    cx = center(x),
    cy = center(y),
    ratio = Math.min(278 / span(x), (h - 36) / span(y));
  const xy = (i) => [round(160 + (x[i] - cx) * ratio, 2), round(h / 2 + (y[i] - cy) * ratio, 2)];
  const line = p.map((a, i) => (!i || a[2] ? 'M' : 'L') + xy(i).join(' ')).join(' ');
  const pin = (i, col) =>
    `<circle cx="${xy(i)[0]}" cy="${xy(i)[1]}" r="6" fill="${col}" stroke="white" stroke-width="3"/>`;
  return `<div class="sf-route"><svg role="img" aria-label="运动路线示意" viewBox="0 0 320 ${h}"><path d="${line}" stroke="#123343" stroke-width="7" stroke-linejoin="round" stroke-linecap="round" fill="none"/><path d="${line}" stroke="#52f6b6" stroke-width="4" stroke-linejoin="round" stroke-linecap="round" fill="none"/>${pin(0, '#10b77d') + pin(p.length - 1, '#ff7949')}</svg><small>北 ↑</small></div>`;
}
function trackHeadline(x) {
  const icon =
    x.mode === 'cycle'
      ? 'directions_bike'
      : ['walk', 'hike'].includes(x.mode)
        ? 'directions_walk'
        : 'directions_run';
  return (
    '<div class="trip-heading">' +
    markIcon(icon) +
    '<h2>' +
    esc(x.title || x.name || modeTypes[x.mode]) +
    '</h2><small>' +
    esc(shortLabel(x.day)) +
    ' · ' +
    esc(x.time) +
    '</small></div>' +
    (x.path?.length
      ? routeMapSlot()
      : '<p class="trip-no-fix">' + ic('location_on') + '未取得有效定位，本次只保留运动数据。</p>')
  );
}
function trackSummary(x) {
  const laps = x.laps || [];
  return (
    (laps.length
      ? sfTitle('分段配速') +
        panel(
          laps
            .map(
              (n, i) =>
                `<div class="sf-numbers"><b>第 ${i + 1} 公里</b><span>${formatDuration(n - (laps[i - 1] || 0))}</span><small>累计 ${formatDuration(n)}</small></div>`
            )
            .join('')
        )
      : '') + (x.path?.length && x.metres === 0 ? '<p class="note">没有有效里程，仅记录本次时长。</p>' : '')
  );
}
function showTrack(r = nativeRun(true)) {
  if (!r?.id) return;
  if (r.finished) return trackReview(r);
  activeTrack = r;
  const ctl = `<div class="sf-footer-row">${softTo('结束记录', 'endTrack()', 'stop')}${callTo(r.paused ? '继续' : '暂停', `controlRun('${r.paused ? 'resume' : 'pause'}')`, r.paused ? 'play_arrow' : 'pause')}</div>`;
  const voice = glyph(r.quiet ? 'volume_off' : 'volume_up', "controlRun('voice')", '语音开关');
  const same = drawer === 'sf-running' && $('sf-run-info') && routeViewer?.id === r.id;
  if (!same)
    sfShow(
      modeTypes[r.mode],
      '<div class="route-live">' + routeMapSlot() + '<div class="sf-run" id="sf-run-info"></div></div>',
      'sf-running',
      'shut();render()',
      ctl,
      voice
    );
  if (same) {
    $('sheet').querySelector('.flow-footer').innerHTML = ctl;
    $('sheet').querySelector('.sf-detail-head > :last-child').outerHTML = workoutTools('sf-running', voice);
  } else {
    mountRouteMap(r, true);
    routeViewer.id = r.id;
  }
  paintRun(r);
  clearInterval(trackWatch);
  trackWatch = setInterval(() => {
    if (drawer !== 'sf-running') {
      clearInterval(trackWatch);
      return;
    }
    const z = nativeRun();
    if (!z) return;
    if (
      z.finished ||
      z.paused !== activeTrack.paused ||
      z.quiet !== activeTrack.quiet ||
      z.interrupted !== activeTrack.interrupted
    )
      return showTrack();
    if (z.id !== activeTrack.id) return showTrack();
    if (z.fixes !== activeTrack.fixes) {
      const fresh = nativeRun(true);
      if (!fresh) return;
      activeTrack = fresh;
    }
    paintRun({ ...z, path: activeTrack.path });
  }, 650);
}
// Keep full GPS precision for pace calculations. Round only the displayed distance.
function trackDistance(metres) {
  return metres < 1000 ? [round(metres), '米'] : [kilo(metres), 'km'];
}
function trackRate(record) {
  const { mode, seconds, metres } = record;
  if (mode === 'cycle' || mode === 'spin') {
    const speed = seconds > 0 && metres ? round((metres * 3.6) / seconds, 1) : '—';
    return [speed, '均速', 'km/h'];
  }
  return [paceStr(seconds, metres), '平均配速', '/ km'];
}
function trackStats(r) {
  const [distance, units] = trackDistance(r.metres);
  const [value, label, rateUnit] = trackRate(r);
  return stat(distance, '距离', units) + stat(value, label + ' ' + rateUnit);
}
function paintRun(r) {
  const elem = $('sf-run-info');
  if (!elem) return;
  routeViewer?.update(r);
  const goal = r.legs
    ? '分段跑走 · ' + legLength(legTotal(r.legs))
    : r.goalMinutes
      ? `目标 ${r.goalMinutes} 分钟`
      : r.goalMetres
        ? `目标 ${kilo(r.goalMetres)} 公里`
        : '自由运动';
  const progress = r.goalMetres
    ? percent(r.metres, r.goalMetres)
    : percent(r.seconds, r.legs ? legTotal(r.legs) : r.goalMinutes * 60);
  const [value, label, unit] = trackRate(r);
  const [distance, distanceUnit] = trackDistance(r.metres);
  elem.innerHTML =
    `<div class="sf-flag">${ic('my_location')}${esc(r.interrupted ? '记录中断，可恢复' : r.signal)}</div><div class="sf-giant">${distance}<small> ${distanceUnit}</small></div>` +
    `<div class="sf-stats">${stat(formatDuration(r.seconds, true), '运动时长')}${stat(value, label + ' ' + unit)}</div>` +
    (r.goalMetres || r.goalMinutes ? linebar(progress) : '') +
    `<p>${goal}${r.goalDone ? ' · 已达成' : ''}</p>` +
    (r.legs ? legDisplay(r.legs, r.seconds) : '') +
    (!r.legs && r.guidance ? `<p>${esc(r.guidance)}</p>` : '');
}
function controlRun(action) {
  if (activeTrack?.interrupted && action === 'resume') {
    bridge.startTrack(JSON.stringify({ mode: activeTrack.mode, resume: true }));
    return;
  }
  if (activeTrack?.interrupted) return toast('恢复后可以操作');
  if (action === 'pause') releaseWorkoutFocus();
  bridge.changeTrack(action);
  setTimeout(() => {
    if (drawer === 'sf-running') showTrack();
  }, 180);
}
function endTrack() {
  const r = nativeRun(true);
  if (!r) return;
  if (r.interrupted || r.finished) return trackReview(r);
  releaseWorkoutFocus();
  bridge.changeTrack('finish');
  waitForTrack();
}
function trackReview(r) {
  clearInterval(trackWatch);
  const date = new Date(r.started);
  showReview({
    id: r.id,
    time: digits(date.getHours()) + ':' + digits(date.getMinutes()),
    day: r.day,
    kind: 'track',
    name: modeTypes[r.mode],
    title: modeTypes[r.mode],
    mode: r.mode,
    metres: r.metres,
    seconds: r.seconds,
    photo: trackPhoto(r.mode),
    laps: r.laps,
    path: r.path || [],
    signal: r.signal,
    goalMinutes: r.goalMinutes,
    goalMetres: r.goalMetres,
    story: r.story,
    legs: r.legs,
    fromGuide: r.planned || trainingOn(r.day)?.id === r.mode,
  });
}
function drawTimer() {
  const x = indoorLive;
  sfShow(
    x.title,
    `<div class="sf-timehero">${pict(x.cover)}<div><b id="timernum"></b><p>${x.paused ? '已暂停' : x.target ? '目标 ' + formatDuration(x.target) : '自由计时'}</p></div></div><div id="timerProgress"></div><p class="note">${x.mode === 'timer' ? '仅记录实际时长。' : '仅计时模式。结束后可以填写距离。'}</p>`,
    'sf-timer',
    'liveMinimize()',
    `<div class="sf-footer-row">${softTo('结束', 'finishIndoor()', 'stop')}${callTo(x.paused ? '继续' : '暂停', 'togglePause()', x.paused ? 'play_arrow' : 'pause')}</div>`
  );
  timerTick();
}
function timerTick() {
  const x = indoorLive,
    elapsed = liveElapsed();
  if (!$('timernum')) return;
  $('timernum').textContent = formatDuration(elapsed, true);
  if (x.target) {
    if (x.legs) {
      const stage = currentLeg(x.legs, elapsed);
      $('timerProgress').innerHTML = linebar(percent(elapsed, x.target)) + legDisplay(x.legs, elapsed);
      if (!x.paused && x.lastCue !== stage.idx) {
        x.lastCue = stage.idx;
        if (!x.quiet) trySpeech(stage.label + (stage.remaining ? '，' + legLength(x.legs[stage.idx]) : ''));
      }
      return;
    }
    $('timerProgress').innerHTML =
      linebar(percent(elapsed, x.target)) + (elapsed >= x.target ? '目标已达成' : '');
    if (elapsed >= x.target && !x.noticed) {
      x.noticed = true;
      if (voiceEnabled()) trySpeech('已完成今天的时间目标');
      saveLive();
    }
  }
}
function pinRoute(id) {
  const x = state.exercise.find((x) => x.id === id);
  x.pinned = !x.pinned;
  if (save()) {
    recordDetail(id);
    toast(x.pinned ? '已收藏路线' : '已移除收藏');
  }
}

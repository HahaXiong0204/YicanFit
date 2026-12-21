'use strict';
let placeSeq = 0,
  forecastSeq = 0,
  weatherInSetup = false,
  placeResults = [],
  weatherBusy = false,
  lastWeatherAttempt = 0,
  weatherMessage = '';
let locationContext = '',
  positionTimeout = 0,
  positionHint = 0;
const commonPlaces = [
  ['北京', 39.9, 116.4],
  ['上海', 31.2, 121.5],
  ['广州', 23.1, 113.3],
  ['深圳', 22.5, 114.1],
  ['成都', 30.7, 104.1],
  ['杭州', 30.3, 120.2],
  ['武汉', 30.6, 114.3],
  ['重庆', 29.6, 106.6],
  ['南京', 32.1, 118.8],
  ['西安', 34.3, 108.9],
  ['苏州', 31.3, 120.6],
  ['天津', 39.1, 117.2],
];
function weatherPlaceSheet(setup = false) {
  weatherInSetup = setup;
  placeSeq++;
  placeResults = [];
  sheet(
    '位置与天气',
    '<section class="position-chooser">' +
      '<div class="position-info">' +
      markIcon('my_location', 'blue') +
      '<div><strong>' +
      esc(state.weatherPlace?.name || '使用手机位置') +
      '</strong><small>' +
      esc(
        state.followWeather
          ? positionStatus()
          : state.weatherPlace
            ? '手动选择的城市'
            : '按精确位置查询当地天气'
      ) +
      '</small></div></div>' +
      button(
        ic('my_location') + (state.followWeather ? ' 重新精确定位' : ' 使用精确定位'),
        'askPlace()',
        'primary wide'
      ) +
      '<div class="searchresults" id="cityHits" role="status">' +
      (positionNotice ? positionHelp(positionNotice) : '') +
      '</div>' +
      '<details id="cityOptions"><summary>手动选择城市</summary><div class="city-find"><input id="cityName" aria-label="搜索城市" maxlength="80" placeholder="输入城市名" onkeydown="if(event.key===&quot;Enter&quot;)findCity()">' +
      button('搜索', 'findCity()', 'secondary') +
      '</div><div class="pills">' +
      commonPlaces
        .slice(0, 6)
        .map((p, i) => button(p[0], 'quickPlace(' + i + ')', 'chip'))
        .join('') +
      '</div></details>' +
      (state.weatherPlace ? button('停用天气并清除地点', 'clearPlace()', 'link wide') : '') +
      '</section>',
    'place'
  );
}
function closePlace() {
  if (locationContext === 'place') dropPositionRequest();
  if (weatherInSetup) equipmentStep();
  else shut();
}
function quickPlace(i) {
  const p = commonPlaces[i];
  choosePlace({ name: p[0], lat: p[1], lon: p[2] });
}
function askPlace() {
  if (locationContext === 'place') {
    dropPositionRequest();
    $('cityHits').textContent = '已停止定位，可手动选择城市。';
    return;
  }
  useTrainingLocation('place');
}
let positionSeq = 0;
let positionNotice = '';
function resetPositionWait() {
  clearTimeout(positionTimeout);
  clearTimeout(positionHint);
  if (locationContext === 'place') {
    const button = $('sheet').querySelector('.position-chooser .primary');
    if (button)
      button.innerHTML = ic('my_location') + (state.followWeather ? ' 重新精确定位' : ' 使用精确定位');
  }
}
function dropPositionRequest() {
  resetPositionWait();
  if (locationContext) bridge?.cancelWeatherLocation?.();
  locationContext = '';
  positionSeq++;
}
function forgetOldPosition() {
  // Earlier Android releases saved a rounded GPS grid centre as if it were a selected city.
  if (state.followWeather && state.weatherPlace && state.weatherPlace.mode !== 'device') {
    state.weatherPlace = { name: '当前位置', mode: 'device' };
    state.weatherData = null;
    save();
  }
}
let pendingPositionReturn = '';
function positionSettings(app) {
  pendingPositionReturn = drawer;
  bridge.trackOptions(app);
}
function resumePosition() {
  const pending = pendingPositionReturn;
  pendingPositionReturn = '';
  if (!pending || drawer !== pending || locationContext || !bridge?.hasWeatherPermission?.()) return;
  if (pending === 'nearDining' && near) locateDining();
  if (pending === 'place' || pending === 'guideEquipment') useTrainingLocation(pending);
}
function positionActions() {
  if (!bridge?.trackOptions) return '';
  return (
    button('应用定位权限', 'positionSettings(true)', 'link') +
    button('系统定位设置', 'positionSettings(false)', 'link')
  );
}
function positionHelp(reason) {
  return `<div class="precise-help" role="status">${esc(reason)}<div>${positionActions()}</div></div>`;
}
function positionStatus() {
  if (!bridge?.hasWeatherPermission?.()) return '请先为应用开启精确位置';
  const cached = cachedWeather();
  if (cached) return '上次天气 · ' + forecastTime() + ' · ' + cached.summary.replace(/^当前 |^预报 /, '');
  if (!isLocalOrigin(600000)) return state.weatherData ? '上次天气已过期，可重新定位' : '定位更新当地天气';
  const mins = Math.floor((Date.now() - nearbyOrigin.at) / 60000);
  return `${mins ? mins + ' 分钟前' : '刚刚'}定位 · 精度约 ${Math.max(1, Math.round(nearbyOrigin.accuracy))} 米`;
}
function showWeatherChanges() {
  if (!drawer || ['today', 'plans', 'sports'].includes(tab)) render();
  for (const row of $('sheet').querySelectorAll('.planWeather[data-date]'))
    row.outerHTML = planWeather(row.dataset.date);
}
function refreshWeatherNow() {
  if (!state.weatherPlace || state.followWeather) useTrainingLocation('main');
  else refreshForecast(true);
  showWeatherChanges();
}
function useTrainingLocation(context) {
  if (!bridge?.weatherLocation) return toast('请在安卓版使用定位。');
  if (locationContext) {
    if (locationContext === 'autoWeather' && context !== 'autoWeather') dropPositionRequest();
    else return toast('正在获取精确位置…');
  }
  if (context === 'place') placeSeq++;
  locationContext = context;
  if (context !== 'nearDining' && !cachedWeather()) positionNotice = '';
  const info = $(context === 'place' ? 'cityHits' : 'trainingLocationNote');
  const id = ++positionSeq;
  if (info) info.textContent = '正在获取精确位置…';
  if (context === 'place') {
    const btn = $('sheet').querySelector('.position-chooser .primary');
    if (btn) btn.innerHTML = ic('close') + ' 取消定位';
  }
  if (context === 'main') toast('正在获取精确位置…');
  positionHint = setTimeout(() => {
    if (id !== positionSeq || !info?.isConnected) return;
    info.textContent = '信号较弱，可以开启 Wi-Fi，或手动选择城市。';
  }, 3500);
  // A bridge failure, backgrounding or a lost permission callback must not leave a spinner forever.
  positionTimeout = setTimeout(() => positionTimedOut(id), bridge.hasWeatherPermission?.() ? 14000 : 45000);
  try {
    bridge.weatherLocation(id, context !== 'autoWeather');
  } catch {
    positionTimedOut(id);
  }
}
function positionTimedOut(id) {
  if (id !== positionSeq || !locationContext) return;
  const context = locationContext;
  dropPositionRequest();
  if (['main', 'autoWeather'].includes(context) || context === drawer)
    positionFailed(context, '暂时无法精确定位，请检查定位权限或稍后重试。');
}
function findCity() {
  dropPositionRequest();
  const q = $('cityName').value.trim();
  if (!q) return;
  placeSeq++;
  placeResults = [];
  const local = commonPlaces.find((c) => q === c[0] || q === c[0] + '市');
  if (local) {
    quickPlace(commonPlaces.indexOf(local));
    return;
  }
  $('cityHits').textContent = '正在查询城市…';
  bridge?.citySearch(q, placeSeq);
}
function usablePosition(p) {
  return (
    p &&
    Number.isFinite(p.lat) &&
    Math.abs(p.lat) <= 90 &&
    Number.isFinite(p.lon) &&
    Math.abs(p.lon) <= 180 &&
    Number.isFinite(p.accuracy) &&
    p.accuracy > 0 &&
    p.accuracy <= 30 &&
    Number.isFinite(p.ageMs) &&
    p.ageMs >= 0 &&
    p.ageMs <= 12000
  );
}
function choosePlace(p, context = 'place', device = false) {
  if (!Number.isFinite(p?.lat) || !Number.isFinite(p?.lon)) return;
  dropPositionRequest();
  if (device) {
    if (!usablePosition(p) || !bridge?.hasWeatherPermission?.())
      return positionFailed(context, '请重新获取精确位置。');
    nearbyOrigin = { lat: p.lat, lon: p.lon, name: p.name, at: Date.now() - p.ageMs, accuracy: p.accuracy };
    if (context === 'nearDining') {
      if (near && drawer === context) {
        near.busy = '';
        near.problem = '';
        near.places = [];
        near.ai = null;
        near.status = '';
        near.permissionError = false;
        searchNearby();
      }
      return;
    }
  }
  state.followWeather = device;
  state.weatherDisabled = false;
  lastAutoPlace = Date.now();
  state.weatherPlace = device
    ? { name: p.name, mode: 'device' }
    : { name: p.name, lat: p.lat, lon: p.lon, mode: 'city' };
  state.weatherData = null;
  weatherMessage = '';
  positionNotice = '';
  if (!save()) return;
  if (context === 'place' && drawer === 'place') closePlace();
  if (context === 'guideEquipment' && drawer === 'guideEquipment') {
    readEquipment();
    equipmentStep();
  }
  refreshForecast(true);
  showWeatherChanges();
}
function positionFailed(context, reason) {
  nearbyOrigin = null;
  if (context === 'nearDining') {
    if (near && drawer === context) {
      near.busy = '';
      near.origin = null;
      near.problem = reason;
      near.permissionError = true;
      near.places = [];
      near.ai = null;
      nearPage();
    }
    return;
  }
  positionNotice = reason;
  if (drawer === 'place') {
    const status = $('sheet').querySelector('.position-info small');
    if (status && state.followWeather) status.textContent = positionStatus();
  }
  if ((context === 'place' || context === 'autoWeather') && drawer === 'place')
    $('cityHits').innerHTML = positionHelp(reason);
  else if (context === 'guideEquipment' && drawer === 'guideEquipment' && $('trainingLocationNote'))
    $('trainingLocationNote').innerHTML = positionHelp(reason);
  else if (context === 'main') {
    if (!drawer) weatherPlaceSheet(false);
    else toast(reason);
  }
  showWeatherChanges();
}
function clearPlace() {
  dropPositionRequest();
  positionNotice = '';
  nearbyOrigin = null;
  state.weatherDisabled = true;
  state.followWeather = false;
  placeSeq++;
  forecastSeq++;
  weatherBusy = false;
  state.weatherPlace = null;
  state.weatherData = null;
  weatherMessage = '';
  if (!save()) return;
  closePlace();
  render();
}
function refreshForecast(force = false) {
  if (!bridge || !state.weatherPlace || (weatherBusy && !force)) return;
  if (
    !force &&
    (Date.now() - lastWeatherAttempt < 600000 ||
      (state.weatherData && Date.now() - state.weatherData.at < 30 * 60000))
  )
    return;
  if (state.followWeather && !isLocalOrigin()) return;
  weatherBusy = true;
  lastWeatherAttempt = Date.now();
  const p = state.followWeather ? nearbyOrigin : state.weatherPlace;
  bridge.weatherAt(p.lat, p.lon, ++forecastSeq);
}
function weatherFor(d) {
  if (state.followWeather && (positionNotice || !bridge?.hasWeatherPermission?.())) return null;
  return forecastFor(d);
}
// The old weather report is display-only. Never use it as a fresh location or for planning.
function cachedWeather() {
  if (!state.followWeather || !positionNotice || !bridge?.hasWeatherPermission?.()) return null;
  return forecastFor(today());
}
function forecastTime() {
  return new Date(state.weatherData.at).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
}
function forecastFor(d) {
  const data = state.weatherData;
  if (!state.weatherPlace || !data || Date.now() - data.at > 6 * 3600000 || Date.now() < data.at) return null;
  if (!Array.isArray(data.daily?.time) || typeof data.current?.time !== 'string') return null;
  const i = data.daily.time.indexOf(d);
  if (i < 0) return null;
  const current = d === today() && data.current.time.slice(0, 10) === d;
  const code = current ? data.current.weather_code : data.daily.weather_code[i],
    high = current ? data.current.apparent_temperature : data.daily.temperature_2m_max[i],
    low = current ? high : data.daily.temperature_2m_min[i],
    wind = current ? data.current.wind_speed_10m : data.daily.wind_speed_10m_max[i];
  if (![code, high, low, wind].every(Number.isFinite)) return null;
  const name =
    code >= 95
      ? '雷暴'
      : code >= 85
        ? '阵雪'
        : code >= 80
          ? '阵雨'
          : code >= 71
            ? '降雪'
            : code >= 51
              ? '有降水'
              : code >= 45
                ? '有雾'
                : code >= 1
                  ? '多云'
                  : '晴';
  let reason = '';
  if (code >= 45) reason = name;
  else if (wind >= 35) reason = '风较大';
  else if (high >= 32 || low <= 0) reason = '温度偏高或偏低';
  return {
    summary:
      (current ? '当前' : '预报') +
      ' ' +
      name +
      ' · ' +
      Math.round(high) +
      '°C' +
      (current ? ' 体感' : ' 最高'),
    indoor: !!reason,
    reason,
  };
}
function weatherCard(date) {
  const place = state.weatherPlace,
    forecast = weatherFor(date),
    at = state.weatherData?.at;
  const status = forecast
    ? forecast.summary + (forecast.indoor ? ' · 建议室内' : '')
    : weatherBusy
      ? '正在更新…'
      : weatherMessage || (place ? '天气暂不可用，已提供室内备选' : '精确定位后，根据天气安排户外活动');
  return (
    '<div class="weather-strip"><span class="polish-icon">' +
    ic('cloud_queue') +
    '</span><div class="grow"><b>' +
    esc(place?.name || '训练天气') +
    '</b><small>' +
    esc(status) +
    '</small>' +
    (place
      ? '<small class="weather-meta">Open-Meteo' +
        (at ? ' · ' + new Date(at).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) : '') +
        '</small>'
      : '') +
    '</div>' +
    '<div class="weather-actions">' +
    button(
      place ? '换位置' : '定位',
      place ? 'weatherPlaceSheet(false)' : "useTrainingLocation('main')",
      'link'
    ) +
    (place
      ? '<button type="button" aria-label="刷新天气" class="refresh-weather" onclick="refreshWeatherNow()">' +
        ic('refresh') +
        '</button>'
      : '') +
    '</div></div>'
  );
}
function weatherEvent(event, data) {
  if (event === 'place' || event === 'placeError') {
    const context = locationContext;
    if (!context) return;
    let result;
    try {
      result = JSON.parse(data);
    } catch {
      result = null;
    }
    if (result?.id !== positionSeq) return;
    resetPositionWait();
    locationContext = '';
    if (!['autoWeather', 'main'].includes(context) && context !== drawer) return;
    if (event === 'place' && usablePosition(result)) choosePlace(result, context, true);
    else positionFailed(context, result.reason || '当前信号不够精确，请稍后重试。');
    return;
  }
  if (event === 'cities' && drawer === 'place') {
    const x = JSON.parse(data);
    if (x.id !== placeSeq) return;
    placeResults = x.hits;
    $('cityHits').innerHTML =
      x.hits
        .map((p, i) =>
          button(esc(p.name) + ' · ' + esc(p.area), 'choosePlace(placeResults[' + i + '])', 'result')
        )
        .join('') || '未找到城市，可试拼音或附近城市。';
    return;
  }
  if (event === 'forecast') {
    const x = JSON.parse(data);
    if (x.id !== forecastSeq || !state.weatherPlace) return;
    weatherBusy = false;
    weatherMessage = '';
    state.weatherData = { ...x, at: Date.now() };
    if (!save()) return;
    showWeatherChanges();
    return;
  }
  if (event === 'weatherError') {
    const x = JSON.parse(data);
    if (x.kind === 'cities' && drawer === 'place' && x.id === placeSeq)
      $('cityHits').textContent = '城市查询失败。可重试或选下方城市。';
    if (x.kind === 'forecast' && x.id === forecastSeq) {
      weatherBusy = false;
      weatherMessage = '天气更新失败，可重试。';
      showWeatherChanges();
    }
  }
}
let lastAutoPlace = 0;
function autoWeather() {
  if (
    !bridge ||
    state.weatherDisabled ||
    document.hidden ||
    !['today', 'plans', 'sports', 'diet'].includes(tab) ||
    needsPurpose()
  )
    return;
  if (!state.followWeather) {
    if (state.weatherPlace) refreshForecast();
    return;
  }
  if (!bridge.hasWeatherPermission()) {
    nearbyOrigin = null;
    lastAutoPlace = 0;
    positionNotice = '请为应用开启精确位置。';
    return;
  }
  if (drawer || locationContext || weatherBusy) return;
  const elapsed = Date.now() - lastAutoPlace;
  if (elapsed >= (positionNotice ? 5 : 30) * 60000 || elapsed < 0 || !lastAutoPlace) {
    lastAutoPlace = Date.now();
    useTrainingLocation('autoWeather');
  }
}
setInterval(autoWeather, 60000);
document.addEventListener('visibilitychange', autoWeather);

'use strict';
function render() {
  sfRefresh();
}
function settings() {
  const ai = planConfig();
  const customChat = bridge
    ? sfRow(
        '问答服务',
        bridge?.aiName() || '连接自己的问答模型',
        'bridge.configureAI()',
        markIcon('chat_bubble_outline')
      )
    : '';
  sfShow(
    '我的设置',
    sfTitle('计划和提醒') +
      panel(
        sfRow(
          '计划与餐照 AI',
          ai.endpoint
            ? ai.fromChat
              ? '计划沿用问答服务'
              : '已配置 · 生成计划时默认使用'
            : '设置后可自动编排计划',
          `openMealAiSettings('settings')`,
          markIcon('auto_awesome', 'violet')
        ) +
          sfRow('记餐、饮水和活动提醒', '', 'setReminders()', markIcon('notifications_none', 'amber')) +
          sfRow(
            '运动专注',
            state.focusReminder ? '饮食提醒已开启' : '设置提醒和屏幕固定',
            'focusChoices(true)',
            markIcon('directions_walk')
          ) +
          sfRow('首页快捷入口', '喝水、戒烟', 'homeShortcuts()', markIcon('dashboard')) +
          sfRow('日记偏好', '热量参考、每日通知和点单暂停', 'journalPreferences()', markIcon('tune', 'blue'))
      ) +
      sfTitle('天气和搭子') +
      panel(
        sfRow(
          '训练天气',
          state.weatherPlace?.name || '设置位置',
          'weatherPlaceSheet(false)',
          markIcon('cloud_queue', 'blue')
        ) +
          sfRow('离线聊天模型', '在本机运行', 'modelMenu()', markIcon('download', 'violet')) +
          customChat
      ) +
      sfTitle('关于') +
      panel(sfRow('数据与素材说明', '一餐日记 2.3.1', 'about()', markIcon('info_outline'))),
    'sf-settings'
  );
}
function homeShortcuts() {
  const options = [
    ['pinWater', '喝水快捷记录'],
    ['pinSmoke', '戒烟快捷入口'],
  ];
  sfShow(
    '首页快捷入口',
    panel(options.map(([key, n]) => switchRow(n, '', `togglePinned('${key}')`, '', state[key])).join('')),
    'sf-shortcuts',
    'settings()'
  );
}
function togglePinned(key) {
  state[key] = !state[key];
  if (save()) {
    render();
    homeShortcuts();
  }
}
function journalPreferences() {
  const enabled = bridge?.pauseStatus() === 'true';
  fullSheet(
    '日记偏好',
    '<h3>日记偏好</h3>' +
      textLabel('搭子的名字', 'buddyName', state.buddy, 'text', 'maxlength="12"') +
      textLabel(
        '每日热量参考（千卡，可留空）',
        'goal',
        state.goal || '',
        'number',
        'min="0" max="15000" placeholder="填写自己的参考值"'
      ) +
      button('按身体数据估算维持需要量', 'eerSheet()', 'secondary') +
      '<h3>每天提醒我</h3><label><input id="allowRem" type="checkbox" ' +
      (state.reminder ? 'checked' : '') +
      '> 开启每日通知</label>' +
      textLabel('提醒时间', 'remTime', state.reminder || '19:30', 'time') +
      textLabel('通知内容', 'remText', state.remindText, 'text', 'maxlength="100"') +
      '<h3>点单暂停</h3><label><input id="allowPause" type="checkbox" ' +
      (state.pause ? 'checked' : '') +
      '> 达到我设定的热量参考时提醒</label><p class="note">在美团、美团外卖及饿了么打开时弹出提醒，可临时放行 15 分钟。需开启系统无障碍服务，仅接收这些应用的切换事件。</p>' +
      (bridge
        ? button(enabled ? '无障碍服务已开启' : '打开系统无障碍设置', 'bridge.pauseSettings()', 'secondary')
        : '') +
      '',
    'journal-preferences',
    { back: 'settings()', footer: button('保存设置', 'applySettings()', 'primary wide') }
  );
}
function applySettings() {
  const goal = Number($('goal').value),
    time = $('remTime').value,
    enabled = $('allowRem').checked;
  if ($('goal').validity.badInput || !Number.isFinite(goal) || goal < 0 || goal > 15000) {
    toast('请检查热量参考值。');
    return;
  }
  if (enabled && !time) {
    toast('请选择提醒时间。');
    return;
  }
  if ($('allowPause').checked && !goal) {
    toast('请先填写用于触发提醒的热量参考值。');
    return;
  }
  state.buddy = $('buddyName').value.trim() || '小团';
  state.goal = goal;
  state.pause = $('allowPause').checked;
  state.reminder = enabled ? time : '';
  state.remindText = $('remText').value.trim() || '来记下今天的一餐吧。';
  if (!save()) return;
  bridge?.reminder(state.reminder, state.remindText);
  shut();
  render();
  toast('设置已保存');
}
function about() {
  sheet(
    '数据与素材说明',
    '<p>一餐日记 2.3.1 · 运动与饮食</p><p class="note">运动、路线、饮食、照片和身体记录保存在本机应用空间。卸载或清除应用数据会移除日记。系统语音输入由手机的语音服务提供。离线聊天使用 Qwen2.5 0.5B（Apache 2.0）与 llama.cpp（MIT）。搭子开启在线分析时，会发送提问、相关的饮食与运动摘要及最近两轮在线对话。优先使用问答服务，未单独设置时沿用计划 AI。可在搭子设置中切换到本机。</p><h3>运动地图</h3><p class="note">开启街道底图时会向 OpenStreetMap 请求屏幕所在区域的地图图片，服务方可据此推断浏览区域。完整 GPS 轨迹留在本机。关闭底图仍可记录路线。地图数据 © OpenStreetMap contributors，遵循 ODbL。地图组件使用 Leaflet 1.9.4（BSD 2-Clause）。</p>' +
      button('地图数据许可', 'showStreetCredit()', 'link wide') +
      '<h3>附近用餐与天气</h3><p class="note">天气由 Open-Meteo 提供。选用手机定位后，只接受精确权限下符合精度要求的新位置。天气服务与查店时选用的地图服务会收到查询坐标。搭配建议不含定位坐标。高德地图按自己的定位权限规划步行路线。门店图片若标示为搭配示意，仅作参考。</p><h3>新手计划</h3><p class="note">维持需要量采用加拿大卫生部成人能量需要估算公式。普通成人的减脂或增肌菜单采用小幅调整作为配餐起点。运动参考 CDC 成人体力活动建议与 NHS 居家力量练习。份量为备餐参考，食材和调味品请按个人需要选择。</p><h3>本地识别</h3><p class="note">Google AIY Food V1、aspis 的 Food-101 Swin 与 ONNX Community 量化模型（Apache 2.0），通过 TensorFlow Lite 和 ONNX Runtime 在本机运行。使用 Google Mobile Food Segmenter 划分餐照区域并逐区识别，部分候选为英文。候选名称、食材和份量均可修改。开启视觉 AI 后，只有确认发送才会上传本餐照片。</p><h3>食物成分</h3><p class="note">美国农业部 FoodData Central，SR Legacy 2018。中文常用食材映射至原始条目，英文名称可检索。肠粉数据参考香港食物安全中心《中式点心的营养素含量》。肉馅不明确时取牛肉、叉烧肠粉两种参考值的均值。标注「家常做法估值」的菜品使用参考配方估算。不同做法、用油与份量会影响结果。</p><h3>图标</h3><p class="note">Microsoft Fluent Emoji（MIT）与 Google Material Icons（Apache 2.0）。</p>'
  );
}
function dismissSheet() {
  if (sfDismiss()) return;
  if (drawer === 'journal-preferences') {
    settings();
    return;
  }
  if (drawer === 'restorePlan') {
    planActions();
    return;
  }
  if (drawer === 'meal' && draft?.edit) {
    mealLogAt(draft.day, state.meals.find((m) => m.id === draft.edit)?.slot ?? draft.slot);
    return;
  }
  if (mealBatch && ['batchUnits', 'batchAI', 'batchMeta', 'batchImage', 'batchDetail'].includes(drawer)) {
    batchSheet();
    return;
  }
  if (drawer === 'basketSearch') {
    leaveSearch();
    return;
  }
  if (diningBack()) return;
  if (drawer === 'mealSwap') {
    openGuideMeal(swapSlot, true);
    return;
  }
  if (drawer === 'sportCancel') {
    showSportSession();
    return;
  }
  if (drawer === 'mealAiSettings') {
    returnFromMealAiSettings();
    return;
  }
  if (mealBatch && drawer === 'mealAiConsent') {
    batchSheet();
    return;
  }
  if (mealBatch && drawer === 'batchPick') {
    returnToBatch();
    return;
  }
  if (mealBatch && drawer === 'batchMerge') {
    batchSheet();
    return;
  }
  if (drawer === 'place' && locationContext === 'place') dropPositionRequest();
  if (drawer === 'place' && weatherInSetup) {
    closePlace();
    return;
  }
  if (drawer === 'guideTarget' && targetFromWeight) {
    guideBodyStep();
    return;
  }
  if (drawer === 'guideDetails' || drawer === 'guideBody') {
    backProfile();
    return;
  }
  if (drawer === 'guideSummary') {
    backFromSummary();
    return;
  }
  if (drawer === 'guideEquipment' && guideWizard) {
    guideBodyStep();
    return;
  }
  if (drawer === 'guidePrefs' && guideWizard) {
    equipmentStep();
    return;
  }
  if (['guideEstimate', 'guideTarget'].includes(drawer)) {
    guideOptions();
    return;
  }
  if (['guideEquipment', 'guidePrefs', 'guideOptions'].includes(drawer)) {
    recommendGuide();
    return;
  }
  const returnToDay = drawer === 'batch';
  shut();
  if (returnToDay) render();
}
function goBack() {
  if (routeViewer?.expanded) {
    routeViewer.expand();
    return true;
  }
  if (drawer) {
    dismissSheet();
    return true;
  }
  if (calendarMonth && ['today', 'plans', 'diet'].includes(tab)) {
    calendarMonth = '';
    render();
    return true;
  }
  if (tab === 'today' && homePicked) {
    selectHomeDate(today());
    return true;
  }
  if (tab !== 'today') {
    if (tab === 'chat') leaveBuddy();
    else if (tab === 'plans' || tab === 'diet') returnFromAgenda();
    else visit(['stats', 'habits'].includes(tab) ? 'mine' : 'today');
    return true;
  }
  return false;
}
window.nativeEvent = (event, data) => {
  handleLocal(event, data);
  weatherEvent(event, data);
  diningEvent(event, data);
  if (event === 'trackReady') waitForTrack();
  if (event === 'reminderTab' && data === 'water' && !needsPurpose()) {
    if (drawer || photoPending || tab === 'chat') {
      if (drawer !== 'sf-drink') toast('饮水提醒已到，可以稍后记录');
    } else {
      visit('today');
      waterPlan();
    }
  }
  if (event === 'trail') previewTrailText(data);
  if (event === 'trailSaved') toast('已导出 GPX 文件');
  if (event === 'trackProblem') trackProblem(data);
  if (event === 'reminderTab' && /^buddy[012]$/.test(data)) openBuddyReminder(Number(data.slice(-1)));
  if (event === 'reminderTab' && data === 'track' && !needsPurpose()) resumeLive();
  if (event === 'reminderTab' && data === 'diet' && !needsPurpose()) switchFeature('diet');
  if (event === 'mealAiResult') mealAiResult(data);
  if (event === 'planAiResult') planAdviceResult(data);
  if (event === 'reminderTab' && !needsPurpose() && ['today', 'sports', 'habits'].includes(data)) visit(data);
  if (event === 'photoBusy') {
    sheet(
      '正在识别',
      '<div class="photo-loading" aria-hidden="true">' +
        ic('center_focus_weak') +
        '</div><p class="note">正在手机上分析这张照片…</p>',
      'busy'
    );
  }
  if (event === 'photoCancel') {
    forgetCamera();
    syncDay();
  }
  if (event === 'photoReady') {
    startBatch({ path: data, regions: [], reading: true });
  }
  if (event === 'photo') receivePhoto(JSON.parse(data));
  if (event === 'error') {
    forgetCamera();
    if (mealBatch?.reading) {
      mealBatch.reading = false;
      if (drawer === 'batch') batchSheet();
    }
    if (drawer === 'busy') shut();
    toast(data);
  }
  if (event === 'steps') {
    const [d, n] = data.split('|');
    state.steps = state.steps || {};
    state.steps[d] = Number(n);
    if (!save()) return;
    render();
    if (drawer === 'sf-stepEdit') stepHub();
    toast('步数已同步');
  }
  if (event === 'vital') acceptDeviceValue(data);
  if (event === 'voice') {
    if (tab !== 'chat') visit('chat');
    $('say').value = (buddyInput + ' ' + data).trim().slice(0, 1600);
    buddyTyping();
    $('say').focus();
  }
  if (event === 'buddyAnswer') buddyAnswer(data);
  if (event === 'settings') {
    onlineTurns = [];
    if (drawer === 'sf-settings') settings();
    else if (drawer === 'sf-buddy' || drawer === 'buddyCloud') buddySettings();
    if (tab === 'chat') render();
  }
  if (
    event === 'resume' &&
    !drawer &&
    !photoPending &&
    !syncDay() &&
    !document.activeElement?.matches('input,textarea')
  )
    render();
  if (event === 'resume') {
    refreshWaterPermission();
    resumePosition();
    if (drawer === 'sf-running') showTrack();
  }
};
let lastToday = today();
// Keep open editors tied to the displayed day, even while the camera is in front.
function syncDay() {
  const now = today();
  const waterOpen = drawer === 'sf-drink';
  if (lastToday === now || (drawer && !waterOpen) || photoPending) return false;
  const selected = guideDate();
  if (day === lastToday) day = now;
  if (homePicked === now) homePicked = '';
  if (guideDayOffset !== 0) guideDayOffset = daysBetween(now, selected);
  lastToday = now;
  calendarMonth = '';
  save();
  render();
  if (waterOpen) waterPlan();
  return true;
}
setInterval(() => {
  if (!document.hidden && !syncDay()) refreshDrinkTime();
}, 30000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) syncDay();
});
$('overlay').addEventListener('click', (e) => {
  if (e.target === $('overlay')) dismissSheet();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') goBack();
});
forgetOldPosition();
restoreBasket();
updateOlderGuide();
restoreLive();
syncDrinkingProgress(today());
render();

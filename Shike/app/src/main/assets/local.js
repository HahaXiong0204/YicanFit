let loadingModel = false,
  localPending = false;
function modelMenu() {
  const status = bridge?.localStatus() || 'unsupported';
  const available = status === 'ready';
  sheet(
    '离线聊天模型',
    '<div class="feature"><img src="rice_ball.png" alt=""><div class="front"><h2>本机聊天</h2><p class="tiny">让搭子在你的手机上生成回答。</p></div></div><p class="note">Qwen2.5 0.5B Instruct，Q4_K_M，约 491 MB。模型准备好后，通用问答也可以断网使用。生成速度取决于手机性能。</p>' +
      (status === 'unsupported'
        ? '<p class="note">本机不支持这款 64 位生成模型。仍可使用日记搭子或连接自己的服务。</p>'
        : available
          ? '<div class="card"><b>离线模型就绪</b></div>' +
            button('和搭子聊天', "visit('chat')", 'primary wide')
          : loadingModel
            ? '<div class="card" id="modelProgress">正在准备模型…</div>' +
              button('取消', 'bridge.cancelImport()', 'secondary wide')
            : button('下载模型 · 491 MB', 'getModel(false)', 'primary wide') +
              button('从手机导入 GGUF 文件', 'getModel(true)', 'secondary wide')),
    'model'
  );
}
function getModel(fromFile) {
  if (!bridge) return;
  if (fromFile) {
    bridge.importModel();
    return;
  }
  loadingModel = true;
  modelMenu();
  bridge.downloadModel();
}
function sendLocal() {
  if (localPending) {
    bridge.stopLocal();
    return;
  }
  const q = $('say').value.trim();
  if (!q) {
    toast('先写下想和搭子聊的问题。');
    return;
  }
  const history = state.messages
    .slice(-4)
    .map((m) => (m.who === 'me' ? '用户' : '搭子') + '：' + m.text.slice(0, 100))
    .join('\n');
  const context =
    shortDay(today()) +
    ' 共记录 ' +
    energy(today()) +
    ' 千卡。' +
    meals(today())
      .slice(-10)
      .map((x) => x.name + ' ' + x.g + 'g')
      .join('、');
  chatLine('me', q);
  if (!save()) return;
  buddyInput = '';
  localPending = true;
  render();
  chatBottom();
  bridge.askLocal(q, context, history);
}
function handleLocal(event, data) {
  if (event === 'localAnswer') {
    localPending = false;
    chatLine('buddy', data);
    if (!save()) return;
    if (tab === 'chat') {
      render();
      chatBottom();
    }
  }
  if (event === 'modelProgress') {
    loadingModel = true;
    if (drawer === 'model') {
      if (!$('modelProgress')) modelMenu();
      if ($('modelProgress')) $('modelProgress').textContent = '正在准备模型 · ' + data + '%';
    }
  }
  if (event === 'modelDone' || event === 'modelError') {
    loadingModel = false;
    if (drawer === 'model') modelMenu();
    render();
    toast(data);
  }
}

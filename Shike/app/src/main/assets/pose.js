'use strict';
function clipData(id) {
  if (!/^[a-z0-9]{2,14}$/.test(id)) return '';
  const base = bridge?.exerciseClip?.(id) || window.exerciseClips?.[id];
  return base ? 'data:video/mp4;base64,' + base : '';
}
function stopInstructor() {
  const v = $('pose');
  if (v?.tagName === 'VIDEO') {
    v.onerror = null;
    v.onloadedmetadata = null;
    v.onloadeddata = null;
    v.pause();
    v.removeAttribute('src');
    v.load();
  }
}
function demoPose(id, freeze = false) {
  const placeholder = $('pose');
  if (!placeholder) return;
  const m = movesDB[id] || gymCatalog.find((o) => o.id === id);
  if (!m) {
    placeholder.outerHTML = '<span class="sf-free-move">' + ic(id === 'rest' ? 'spa' : 'timer') + '</span>';
    return;
  }
  const v = document.createElement('video');
  v.className = 'sf-instructor';
  v.id = 'pose';
  v.muted = true;
  v.defaultMuted = true;
  v.loop = true;
  v.playsInline = true;
  v.preload = 'auto';
  v.setAttribute('aria-label', m.title + ' · 动作示范');
  v.setAttribute('disablepictureinpicture', '');
  v.setAttribute('playsinline', '');
  v.setAttribute('muted', '');
  // WebView may display a large default play icon before decoding the first frame.
  v.style.opacity = '0';
  v.onloadeddata = () => {
    v.style.opacity = '1';
  };
  placeholder.replaceWith(v);
  const fallback = () => {
    if (!v.isConnected) return;
    v.outerHTML = '<div class="sf-demo-help"><b>' + esc(m.title) + '</b><p>' + esc(m.cue) + '</p></div>';
    const ctrl = $('clipControls');
    if (ctrl) ctrl.remove();
  };
  v.onerror = fallback;
  v.onloadedmetadata = () => {
    if (freeze && v.duration > 0) v.currentTime = v.duration * 0.22;
  };
  v.ontimeupdate = () => {
    if ($('clipPosition') && v.duration && $('pose') === v)
      $('clipPosition').value = Math.round((v.currentTime / v.duration) * 1000);
  };
  v.onpause = () => {
    if ($('pose') === v && $('clipPlay')) $('clipPlay').innerHTML = ic('play_arrow');
  };
  v.onplay = () => {
    if ($('pose') === v && $('clipPlay')) $('clipPlay').innerHTML = ic('pause');
  };
  const src = clipData(id);
  if (!src) {
    fallback();
    return;
  }
  v.src = src;
  if (!freeze)
    v.play().catch((e) => {
      if (e.name === 'AbortError' || !v.isConnected) return;
      if (e.name === 'NotAllowedError') {
        v.parentElement.insertAdjacentHTML(
          'beforeend',
          button(
            ic('play_arrow') + '播放示范',
            'event.stopPropagation();toggleClip();this.remove()',
            'sf-play-demo'
          )
        );
      } else fallback();
    });
}
function clipControls() {
  return `<div id="clipControls"><button aria-label="暂停或播放动作" id="clipPlay" onclick="toggleClip()">${ic('pause')}</button>
 <input type="range" min="0" max="1000" step="1" value="0" id="clipPosition" aria-label="查看动作进度" oninput="seekClip(this.value)">
 <button id="clipRate" onclick="slowClip()">0.5× 慢放</button></div>`;
}
function seekClip(v) {
  const video = $('pose');
  if (!video?.duration) return;
  video.pause();
  video.currentTime = Math.min(+v / 1000, 0.999) * video.duration;
}
function toggleClip() {
  const v = $('pose');
  if (v?.tagName !== 'VIDEO') return;
  if (v.paused) v.play().catch(() => toast('请重新打开动作示范'));
  else v.pause();
}
function slowClip() {
  const v = $('pose');
  if (v?.tagName !== 'VIDEO') return;
  v.playbackRate = v.playbackRate === 1 ? 0.5 : 1;
  $('clipRate').textContent = v.playbackRate === 1 ? '0.5× 慢放' : '恢复原速';
  if (v.paused) toggleClip();
}

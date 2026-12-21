'use strict';
const dotIcon = (name, color = '') => `<span class="dotIcon ${color}">${ic(name)}</span>`;
const brief = (name, note = '') =>
  `<span class="grow"><b>${esc(name)}</b>${note ? `<small>${esc(note)}</small>` : ''}</span>`;
const dailyRow = (icon, title, note, fn, c = '') =>
  button((icon ? dotIcon(icon, c) : '') + brief(title, note) + ic('chevron_right'), fn, 'dailyRow');
const dailyHead = (title, action = '', fn = '') =>
  `<div class="dailyHead"><h2>${esc(title)}</h2>${action ? button(esc(action) + ic('chevron_right'), fn, 'link') : ''}</div>`;
let undoTimer;
function offerUndo(label, fn) {
  toast(label + '　');
  const undo = document.createElement('button');
  undo.textContent = '撤销';
  undo.className = 'undoAction';
  undo.onclick = () => {
    clearTimeout(toastTimer);
    $('toast').className = '';
    undo.remove();
    fn();
  };
  $('toast').appendChild(undo);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    $('toast').className = '';
    undo.remove();
  }, 5500);
}
function moreTools() {
  fullSheet('计划工具', habitPlans(), 'tools');
}

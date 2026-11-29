'use strict';

const ui = Object.fromEntries([
  'json-input', 'validation-status', 'tree-view', 'search-input', 'search-status',
  'selected-path', 'copy-path-btn', 'copy-value-btn', 'theme-toggle', 'node-count',
  'format-btn', 'minify-btn', 'sample-btn', 'clear-btn', 'expand-btn', 'collapse-btn', 'toast'
].map(id => [id, document.getElementById(id)]));
const sample = { users: [{ name: 'Ada Lovelace', active: true, skills: ['Mathematics', 'Computing'] }, { name: 'Alan Turing', active: false, score: 98.5 }], 'special-key': { 'a.b': 'Click a value to copy its path', empty: null }, version: 1 };
let parsed;
let valid = false;
let selectedValue;
let selectedPath = '$';
let toastTimer;
let parseTimer;
const collapsed = new Set();

function storageGet(key) { try { return localStorage.getItem(key); } catch { return null; } }
function storageSet(key, value) { try { localStorage.setItem(key, value); } catch { /* Storage can be unavailable or full. */ } }
function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  ui['theme-toggle'].textContent = theme === 'dark' ? 'Light theme' : 'Dark theme';
  ui['theme-toggle'].setAttribute('aria-label', `Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`);
  ui['theme-toggle'].setAttribute('aria-pressed', String(theme === 'dark'));
  storageSet('jsonpath-theme', theme);
}
function childPath(parent, key, isArray) {
  if (isArray) return `${parent}[${key}]`;
  return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key) ? `${parent}.${key}` : `${parent}[${JSON.stringify(key)}]`;
}
function errorHint(error, source) {
  const message = error.message;
  const positionMatch = message.match(/position\s+(\d+)/i);
  const lineMatch = message.match(/line\s+(\d+)\s+column\s+(\d+)/i);
  let position = positionMatch ? Number(positionMatch[1]) : null;
  if (position === null && lineMatch) {
    const lines = source.split('\n');
    position = lines.slice(0, Number(lineMatch[1]) - 1).reduce((sum, line) => sum + line.length + 1, 0) + Number(lineMatch[2]) - 1;
  }
  if (position === null && /end|unterminated/i.test(message)) position = source.length;
  if (position === null) return `Invalid JSON: ${message}`;
  const before = source.slice(0, position).split('\n');
  return `Invalid JSON · Line ${before.length}, column ${before.at(-1).length + 1} (position ${position}): ${message}`;
}
function resetSelection() {
  selectedPath = '$'; selectedValue = undefined;
  ui['selected-path'].textContent = '$';
  ui['copy-path-btn'].disabled = true; ui['copy-value-btn'].disabled = true;
}
function parseInput() {
  clearTimeout(parseTimer);
  const source = ui['json-input'].value;
  storageSet('jsonpath-input', source);
  collapsed.clear(); resetSelection();
  ui['validation-status'].className = 'status';
  if (!source.trim()) {
    valid = false; parsed = undefined;
    ui['validation-status'].textContent = 'Paste JSON to get started.';
    render(); return;
  }
  try {
    parsed = JSON.parse(source); valid = true;
    ui['validation-status'].textContent = '✓ Valid JSON';
    ui['validation-status'].classList.add('valid');
    selectNode('$', parsed);
  } catch (error) {
    valid = false; parsed = undefined;
    ui['validation-status'].textContent = errorHint(error, source);
    ui['validation-status'].classList.add('invalid');
  }
  render();
}
function selectNode(path, value) {
  selectedPath = path; selectedValue = value;
  ui['selected-path'].textContent = path;
  ui['copy-path-btn'].disabled = false; ui['copy-value-btn'].disabled = false;
  ui['tree-view'].querySelectorAll('.tree-row').forEach(row => row.classList.toggle('selected', row.dataset.path === path));
}
function highlighted(text, query) {
  const fragment = document.createDocumentFragment();
  if (!query) { fragment.append(document.createTextNode(text)); return fragment; }
  const lower = text.toLowerCase();
  let start = 0, found;
  while ((found = lower.indexOf(query, start)) !== -1) {
    fragment.append(document.createTextNode(text.slice(start, found)));
    const mark = document.createElement('mark'); mark.textContent = text.slice(found, found + query.length);
    fragment.append(mark); start = found + query.length;
  }
  fragment.append(document.createTextNode(text.slice(start)));
  return fragment;
}
function render() {
  const viewer = ui['tree-view']; viewer.replaceChildren();
  ui['search-status'].textContent = ''; ui['node-count'].textContent = '0 nodes';
  if (!valid) {
    const empty = document.createElement('p'); empty.className = 'empty';
    empty.textContent = ui['json-input'].value.trim() ? 'Fix the JSON to start exploring.' : 'Your JSON, with room to explore.';
    viewer.append(empty); return;
  }
  const query = ui['search-input'].value.trim().toLowerCase();
  let count = 0, matches = 0;
  function build(value, key, path, root = false) {
    count++;
    const container = value !== null && typeof value === 'object';
    const valueText = container ? '' : String(value);
    const ownMatch = Boolean(query && ((!root && String(key).toLowerCase().includes(query)) || (!container && valueText.toLowerCase().includes(query))));
    if (ownMatch) matches++;
    const children = container ? Object.keys(value).map(k => build(value[k], k, childPath(path, k, Array.isArray(value)))) : [];
    const included = !query || ownMatch || children.some(child => child.included);
    const li = document.createElement('li');
    const row = document.createElement('div'); row.className = 'tree-row'; row.dataset.path = path;
    row.classList.toggle('selected', path === selectedPath);
    const hasChildren = children.length > 0;
    const expanded = Boolean(query) || !collapsed.has(path);
    const caret = document.createElement(hasChildren ? 'button' : 'span');
    caret.className = hasChildren ? 'caret' : 'caret-spacer';
    let list;
    if (hasChildren) {
      caret.type = 'button'; caret.textContent = expanded ? '▾' : '▸';
      caret.setAttribute('aria-label', `Toggle ${path}`); caret.setAttribute('aria-expanded', String(expanded));
      caret.addEventListener('click', () => {
        const open = list.hidden;
        list.hidden = !open; caret.textContent = open ? '▾' : '▸'; caret.setAttribute('aria-expanded', String(open));
        if (open) collapsed.delete(path); else collapsed.add(path);
      });
    }
    row.append(caret);
    const select = document.createElement('button'); select.type = 'button'; select.className = 'node-select'; select.title = `Select ${path}`;
    const keySpan = document.createElement('span'); keySpan.className = 'json-key';
    keySpan.append(highlighted(root ? '$' : JSON.stringify(String(key)), query));
    select.append(keySpan, document.createTextNode(': '));
    const content = document.createElement('span');
    if (container) {
      content.className = 'summary';
      content.textContent = Array.isArray(value) ? `[ ${children.length} ${children.length === 1 ? 'item' : 'items'} ]` : `{ ${children.length} ${children.length === 1 ? 'key' : 'keys'} }`;
    } else {
      content.className = `json-${value === null ? 'null' : typeof value}`;
      content.append(highlighted(JSON.stringify(value), query));
    }
    select.append(content); select.addEventListener('click', () => selectNode(path, value)); row.append(select); li.append(row);
    if (hasChildren) {
      list = document.createElement('ul'); list.className = 'tree-list'; list.hidden = !expanded;
      children.filter(child => !query || ownMatch || child.included).forEach(child => list.append(child.li));
      li.append(list);
    }
    return { li, included };
  }
  const root = build(parsed, '$', '$', true);
  ui['node-count'].textContent = `${count} ${count === 1 ? 'node' : 'nodes'}`;
  if (query) ui['search-status'].textContent = `${matches} matching ${matches === 1 ? 'node' : 'nodes'}`;
  if (root.included) { const list = document.createElement('ul'); list.className = 'tree-list'; list.append(root.li); viewer.append(list); }
  else { const empty = document.createElement('p'); empty.className = 'empty'; empty.textContent = 'No matching keys or values.'; viewer.append(empty); }
}
function toast(message) {
  clearTimeout(toastTimer); ui.toast.textContent = message; ui.toast.hidden = false;
  toastTimer = setTimeout(() => { ui.toast.hidden = true; }, 2600);
}
async function copy(text, label) {
  try {
    if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(text);
    else {
      const field = document.createElement('textarea'); field.value = text;
      field.style.cssText = 'position:fixed;left:-9999px'; document.body.append(field);
      const previous = document.activeElement;
      try { field.select(); if (!document.execCommand('copy')) throw new Error('Copy unavailable'); }
      finally { field.remove(); if (previous) previous.focus(); }
    }
    toast(`${label} copied`);
  } catch { toast('Copy unavailable. Select and copy the text manually.'); }
}
ui['json-input'].addEventListener('input', () => {
  // Immediately invalidate stale selections while waiting for parsing.
  valid = false; resetSelection(); ui['tree-view'].replaceChildren();
  ui['validation-status'].textContent = 'Checking JSON…';
  ui['validation-status'].className = 'status';
  clearTimeout(parseTimer); parseTimer = setTimeout(parseInput, 180);
});
for (const [id, spacing] of [['format-btn', 2], ['minify-btn', 0]]) {
  ui[id].addEventListener('click', () => { parseInput(); if (valid) { ui['json-input'].value = JSON.stringify(parsed, null, spacing); parseInput(); } });
}
ui['sample-btn'].addEventListener('click', () => { ui['json-input'].value = JSON.stringify(sample, null, 2); parseInput(); });
ui['clear-btn'].addEventListener('click', () => { ui['json-input'].value = ''; ui['search-input'].value = ''; parseInput(); ui['json-input'].focus(); });
ui['search-input'].addEventListener('input', render);
ui['expand-btn'].addEventListener('click', () => { collapsed.clear(); render(); });
ui['collapse-btn'].addEventListener('click', () => {
  ui['search-input'].value = '';
  ui['tree-view'].querySelectorAll('.tree-row').forEach(row => collapsed.add(row.dataset.path)); render();
});
ui['copy-path-btn'].addEventListener('click', () => { if (valid) copy(selectedPath, 'Path'); });
ui['copy-value-btn'].addEventListener('click', () => { if (valid) copy(JSON.stringify(selectedValue, null, 2), 'JSON value'); });
ui['theme-toggle'].addEventListener('click', () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'));
window.addEventListener('pagehide', () => storageSet('jsonpath-input', ui['json-input'].value));
const savedTheme = storageGet('jsonpath-theme');
setTheme(savedTheme === 'dark' || savedTheme === 'light' ? savedTheme : (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
ui['json-input'].value = storageGet('jsonpath-input') || '';
parseInput();

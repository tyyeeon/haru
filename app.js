// 하루: 이 폰(브라우저) 안에만 저장하는 판. 구글 시트 연결은 나중에 붙인다.
(() => {
  const KEY = 'haru.items.v1';
  const THEME_KEY = 'haru.theme';
  const $ = (s) => document.querySelector(s);
  const WD = ['일', '월', '화', '수', '목', '금', '토'];
  const SKIN_KEY = 'haru.skin', NAMES_KEY = 'haru.projectNames';
  // 아이콘 9개(녹색·달빛). 이름은 11/14 프로젝트 목록 순서로 넣은 기본값이고, 프로젝트 화면에서 바꿀 수 있다.
  const DEFAULT_NAMES = ['관제탑', '개인', '하버뷰', '첫눈반', '첫마디', '전자책', '영상', '자잘한 앱', '구직'];
  const PIDS = DEFAULT_NAMES.map((_, i) => 'p' + String(i + 1).padStart(2, '0'));

  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  };

  let items = store.get(KEY, []);
  if (!Array.isArray(items)) items = [];
  const save = () => { if (!store.set(KEY, items)) toast('저장하지 못했어요'); };

  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const todayIso = () => iso(new Date());
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  let names = store.get(NAMES_KEY, {}) || {};
  let skin = store.get(SKIN_KEY, 'green');
  const pName = (id) => names[id] || DEFAULT_NAMES[PIDS.indexOf(id)] || '';
  const pIcon = (id) => `icons/p/p-${id.slice(1)}-${skin}.webp`;
  let openProject = null;

  let selected = todayIso();
  let view = 'day';
  let editingId = null;

  // ---- 주간 줄
  function renderWeek() {
    const sel = parse(selected);
    const start = new Date(sel); start.setDate(sel.getDate() - sel.getDay());
    const week = $('#week'); week.innerHTML = '';
    week.append(navBtn('‹', -7, '이전 주'));
    const t = todayIso();
    for (let i = 0; i < 7; i++) {
      const d = new Date(start); d.setDate(start.getDate() + i);
      const k = iso(d);
      const has = items.some((x) => x.date === k && !(x.type === 'todo' && x.done));
      const b = document.createElement('button');
      b.className = 'day' + (k === selected ? ' sel' : '') + (k === t ? ' today' : '');
      b.setAttribute('aria-label', `${d.getMonth() + 1}월 ${d.getDate()}일 ${WD[i]}요일`);
      if (k === selected) b.setAttribute('aria-current', 'date');
      b.innerHTML = `<small>${WD[i]}</small><b>${d.getDate()}</b><span class="dot${has ? '' : ' none'}"></span>`;
      b.onclick = () => { selected = k; render(); };
      week.append(b);
    }
    week.append(navBtn('›', 7, '다음 주'));
  }
  function navBtn(txt, delta, label) {
    const b = document.createElement('button');
    b.className = 'nav'; b.textContent = txt; b.setAttribute('aria-label', label);
    b.onclick = () => { const d = parse(selected); d.setDate(d.getDate() + delta); selected = iso(d); render(); };
    return b;
  }

  // ---- 목록 한 줄
  function row(x, showDate) {
    const li = document.createElement('li');
    li.className = 'item' + (x.type === 'todo' && x.done ? ' done' : '');
    if (x.type === 'todo') {
      const c = document.createElement('button');
      c.className = 'check' + (x.done ? ' on' : '');
      c.setAttribute('aria-label', x.done ? '안 한 걸로 되돌리기' : '끝냄');
      c.setAttribute('aria-pressed', x.done ? 'true' : 'false');
      c.textContent = x.done ? '✓' : '';
      c.onclick = () => { x.done = !x.done; x.updated = Date.now(); save(); render(); };
      li.append(c);
    } else {
      const s = document.createElement('span');
      s.className = 'time'; s.textContent = x.time || '종일';
      li.append(s);
    }
    const body = document.createElement('button');
    body.className = 'body';
    const t = document.createElement('span'); t.className = 't'; t.textContent = x.title;
    body.append(t);
    const meta = [];
    if (showDate && x.date) { const d = parse(x.date); meta.push(`${d.getMonth() + 1}/${d.getDate()}(${WD[d.getDay()]})`); }
    if (x.memo) meta.push(x.memo);
    if (meta.length || x.project) {
      const m = document.createElement('span'); m.className = 'm';
      if (x.project && PIDS.includes(x.project)) {
        const tg = document.createElement('span'); tg.className = 'tag-p';
        const im = document.createElement('img'); im.src = pIcon(x.project); im.alt = '';
        tg.append(im, document.createTextNode(pName(x.project)));
        m.append(tg); if (meta.length) m.append(document.createTextNode(' · '));
      }
      m.append(document.createTextNode(meta.join(' · ')));
      body.append(m);
    }
    body.onclick = () => openItem(x);
    li.append(body);
    return li;
  }
  function fill(listSel, emptySel, arr, showDate) {
    const ul = $(listSel); ul.innerHTML = '';
    arr.forEach((x) => ul.append(row(x, showDate)));
    $(emptySel).hidden = arr.length > 0;
  }

  function render() {
    renderWeek();
    const d = parse(selected);
    const rel = selected === todayIso() ? ' · 오늘' : '';
    $('#day-title').textContent = `${d.getMonth() + 1}월 ${d.getDate()}일 ${WD[d.getDay()]}요일${rel}`;
    const byTime = (a, b) => (a.time || '').localeCompare(b.time || '') || a.created - b.created;
    fill('#list-events', '#empty-events', items.filter((x) => x.type === 'event' && x.date === selected).sort(byTime));
    fill('#list-todos', '#empty-todos', items.filter((x) => x.type === 'todo' && x.date === selected).sort((a, b) => a.done - b.done || a.created - b.created));
    fill('#list-undated', '#empty-undated', items.filter((x) => x.type === 'todo' && !x.date && !x.done).sort((a, b) => a.created - b.created));
    fill('#list-dated', '#empty-dated', items.filter((x) => x.type === 'todo' && x.date && !x.done).sort((a, b) => a.date.localeCompare(b.date)), true);
    fill('#list-done', '#empty-done', items.filter((x) => x.type === 'todo' && x.done).sort((a, b) => (b.updated || 0) - (a.updated || 0)).slice(0, 30), true);
    renderProjects();
    if (openProject) renderProjectDialog();
    $('#view-proj').hidden = view !== 'proj';
    $('#view-day').hidden = view !== 'day';
    $('#view-todo').hidden = view !== 'todo';
    document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('on', b.dataset.view === view));
  }

  // ---- 추가·고치기
  const dlg = $('#dlg-item'), form = $('#form-item');
  function syncTimeField() { $('#field-time').hidden = form.type.value !== 'event'; }
  form.querySelectorAll('input[name=type]').forEach((r) => r.addEventListener('change', syncTimeField));
  function openItem(x) {
    editingId = x ? x.id : null;
    $('#dlg-title').textContent = x ? '고치기' : '추가';
    form.type.value = x ? x.type : (view === 'todo' ? 'todo' : 'event');
    form.title.value = x ? x.title : '';
    form.date.value = x ? (x.date || '') : (view === 'todo' ? '' : selected);
    form.time.value = x ? (x.time || '') : '';
    form.memo.value = x ? (x.memo || '') : '';
    fillProjectSelect();
    form.project.value = x ? (x.project || '') : (openProject || '');
    $('#btn-delete').hidden = !x;
    syncTimeField();
    dlg.showModal();
    if (!x) setTimeout(() => form.title.focus(), 50);
  }
  form.addEventListener('submit', (e) => {
    const title = form.title.value.trim();
    if (!title) { e.preventDefault(); return; }
    const type = form.type.value;
    const data = { type, title, date: form.date.value, time: type === 'event' ? form.time.value : '', memo: form.memo.value.trim(), project: form.project.value, updated: Date.now() };
    if (type === 'event' && !data.date) { e.preventDefault(); toast('일정은 날짜가 있어야 해요'); return; }
    if (editingId) Object.assign(items.find((x) => x.id === editingId), data);
    else items.push({ id: uid(), created: Date.now(), done: false, ...data });
    save(); render();
  });
  $('#btn-cancel').onclick = () => dlg.close();
  $('#btn-delete').onclick = () => {
    if (!editingId) return;
    if (!confirm('지울까요?')) return;
    items = items.filter((x) => x.id !== editingId);
    save(); dlg.close(); render(); toast('지웠어요');
  };
  $('#btn-add').onclick = () => openItem(null);
  document.querySelectorAll('.tab').forEach((b) => (b.onclick = () => { view = b.dataset.view; render(); }));

  // ---- 프로젝트
  function fillProjectSelect() {
    const sel = $('#sel-project'); sel.innerHTML = '';
    sel.append(new Option('없음', ''));
    PIDS.forEach((id) => sel.append(new Option(pName(id), id)));
  }
  const openCount = (id) => items.filter((x) => x.project === id && x.type === 'todo' && !x.done).length;
  function renderProjects() {
    const g = $('#proj-grid'); g.innerHTML = '';
    PIDS.forEach((id) => {
      const b = document.createElement('button'); b.className = 'proj';
      const n = openCount(id);
      b.setAttribute('aria-label', `${pName(id)}, 할 일 ${n}개`);
      const im = document.createElement('img'); im.src = pIcon(id); im.alt = ''; im.loading = 'lazy';
      const t = document.createElement('b'); t.textContent = pName(id);
      const c = document.createElement('small'); c.textContent = n ? `할 일 ${n}` : '·';
      b.append(im, t, c);
      b.onclick = () => { openProject = id; renderProjectDialog(); $('#dlg-proj').showModal(); };
      g.append(b);
    });
  }
  function renderProjectDialog() {
    const id = openProject;
    $('#pj-icon').src = pIcon(id); $('#pj-title').textContent = pName(id);
    if (document.activeElement !== $('#pj-name')) $('#pj-name').value = pName(id);
    const t = todayIso();
    fill('#pj-todos', '#pj-todos-empty', items.filter((x) => x.project === id && x.type === 'todo' && !x.done).sort((a, b) => (a.date || '9').localeCompare(b.date || '9') || a.created - b.created), true);
    fill('#pj-events', '#pj-events-empty', items.filter((x) => x.project === id && x.type === 'event' && x.date >= t).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || ''))).slice(0, 20), true);
  }
  $('#pj-name').addEventListener('change', (e) => {
    const v = e.target.value.trim(), id = openProject;
    if (!v || v === DEFAULT_NAMES[PIDS.indexOf(id)]) delete names[id]; else names[id] = v;
    store.set(NAMES_KEY, names); render();
  });
  $('#dlg-proj').addEventListener('close', () => { openProject = null; });
  $('#pj-add').onclick = () => { const id = openProject; openItem(null); form.type.value = 'todo'; form.date.value = ''; form.project.value = id; syncTimeField(); };

  // ---- 설정: 백업·테마
  const sdlg = $('#dlg-settings');
  $('#btn-settings').onclick = () => sdlg.showModal();
  $('#btn-export').onclick = () => {
    const blob = new Blob([JSON.stringify({ app: 'haru', version: 1, exported: new Date().toISOString(), items }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `haru-backup-${todayIso()}.json`;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  $('#inp-import').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const j = JSON.parse(await f.text());
      const arr = Array.isArray(j) ? j : j.items;
      if (!Array.isArray(arr)) throw 0;
      const ids = new Set(items.map((x) => x.id));
      let n = 0;
      arr.forEach((x) => { if (x && x.id && x.title && !ids.has(x.id)) { items.push(x); n++; } });
      save(); render(); toast(`${n}개 불러왔어요`);
    } catch { toast('백업 파일을 읽지 못했어요'); }
    e.target.value = '';
  };
  const themes = ['auto', 'light', 'dark'], tLabel = { auto: '자동', light: '밝게', dark: '어둡게' };
  let theme = store.get(THEME_KEY, 'auto');
  function applyTheme() {
    if (theme === 'auto') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.dataset.theme = theme;
    $('#btn-theme').textContent = '화면: ' + tLabel[theme];
  }
  $('#btn-theme').onclick = () => { theme = themes[(themes.indexOf(theme) + 1) % 3]; store.set(THEME_KEY, theme); applyTheme(); };

  const skinLabel = { green: '녹색 유리', moon: '달빛 유리' };
  function applySkin() {
    document.documentElement.dataset.skin = skin;
    $('#btn-skin').textContent = '테마: ' + skinLabel[skin];
    const meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.content = skin === 'moon' ? '#e2e4f6' : '#dfe9d4';
  }
  $('#btn-skin').onclick = () => { skin = skin === 'green' ? 'moon' : 'green'; store.set(SKIN_KEY, skin); applySkin(); render(); };

  let tt;
  function toast(msg) { const el = $('#toast'); el.textContent = msg; el.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => el.classList.remove('show'), 1800); }

  // 자정이 지나 다시 열면 오늘로
  document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });

  applyTheme();
  applySkin();
  render();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();

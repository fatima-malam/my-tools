(() => {
  const STORAGE_KEY = 'largeCountdownTimers_v2';
  const LEGACY_KEY = 'largeCountdownTimer';
  const DEFAULT_HOURS = 0;

  const timerList = document.getElementById('timerList');
  const timerCount = document.getElementById('timerCount');
  const archiveList = document.getElementById('archiveList');
  const archiveCount = document.getElementById('archiveCount');
  const timersTab = document.getElementById('timersTab');
  const archiveTab = document.getElementById('archiveTab');
  const timerPanel = document.getElementById('timerPanel');
  const appShell = document.getElementById('app');
const sidebar = document.querySelector('.sidebar');
const sidebarCollapseButton = document.getElementById('sidebarCollapseButton');
  const hideTimersButton = document.getElementById('hideTimersButton');
  const timerView = document.getElementById('timerView');
  const viewBadge = document.getElementById('viewBadge');
  const toast = document.getElementById('toast');

  let timers = [];
  let selectedId = null;
  let creating = false;
  let activeSidebarTab = 'timers';
  let timersListHidden = false;
  let interval = null;
  let audioContext = null;
  let toastTimeout = null;

  const uid = () => (window.crypto && crypto.randomUUID)
    ? crypto.randomUUID()
    : `timer-${Date.now()}-${Math.random().toString(16).slice(2)}`;

  const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  }[char]));

  const icon = (name) => {
    const paths = {
      clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
      play:'<path d="m8 5 11 7-11 7z"/>',
      pause:'<path d="M8 5h3v14H8zM15 5h3v14h-3z"/>',
      reset:'<path d="M3 12a9 9 0 1 0 2.64-6.36L3 8"/><path d="M3 3v5h5"/>',
      archive:'<rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v11h14V8M10 12h4"/>',
      trash:'<path d="M3 6h18M8 6V4h8v2m-11 0 1 14h12l1-14M10 10v6m4-6v6"/>',
      plus:'<path d="M12 5v14M5 12h14"/>',
      restore:'<path d="M3 12a9 9 0 1 0 2.64-6.36L3 8"/><path d="M3 3v5h5m4-1v5l3 2"/>',
      chevron:'<path d="m6 9 6 6 6-6"/>'
    };
    return `<svg viewBox="0 0 24 24" aria-hidden="true">${paths[name] || paths.clock}</svg>`;
  };

  const showToast = message => {
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => toast.classList.remove('show'), 2400);
  };

  const format = ms => {
    const totalSeconds = Math.ceil(Math.max(0, ms) / 1000);
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;
    return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
  };

  const getTimer = id => timers.find(timer => timer.id === id);
  const visibleTimers = () => timers.filter(timer => !timer.archived);
  const archivedTimers = () => timers.filter(timer => timer.archived);

  const statusText = timer => ({
    idle:'جاهز للبدء',
    running:'يعمل الآن',
    paused:'متوقف مؤقتًا',
    done:'انتهى الوقت'
  }[timer.status] || 'جاهز للبدء');

  const remainingFor = timer => timer.status === 'running'
    ? Math.max(0, timer.endAt - Date.now())
    : Math.max(0, timer.remainingMs);

  const save = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        version:2,
        selectedId,
        timers
      }));
    } catch (error) {
      console.warn('تعذر حفظ المؤقتات:', error);
      showToast('تعذر حفظ التغييرات في هذا المتصفح');
    }
  };

  const playFinishSound = () => {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      audioContext = audioContext || new Ctx();
      if (audioContext.state === 'suspended') audioContext.resume();
      [0,.35,.7].forEach(delay => {
        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();
        oscillator.connect(gain);
        gain.connect(audioContext.destination);
        oscillator.frequency.value = 880;
        gain.gain.setValueAtTime(.001, audioContext.currentTime + delay);
        gain.gain.exponentialRampToValueAtTime(.18, audioContext.currentTime + delay + .02);
        gain.gain.exponentialRampToValueAtTime(.001, audioContext.currentTime + delay + .22);
        oscillator.start(audioContext.currentTime + delay);
        oscillator.stop(audioContext.currentTime + delay + .24);
      });
    } catch (error) {}
  };

  const finishTimer = (timer, playSound = true) => {
    timer.status = 'done';
    timer.remainingMs = 0;
    timer.endAt = null;
    timer.finishedAt = Date.now();
    save();
    if (playSound) playFinishSound();
    renderAll();
  };

  const validateDuration = (hours, minutes, seconds) => {
    const h = Number(hours), m = Number(minutes), s = Number(seconds);
    if (![h,m,s].every(Number.isSafeInteger) || h < 0 || m < 0 || m > 59 || s < 0 || s > 59) {
      return {error:'أدخلي أرقامًا صحيحة؛ الدقائق والثواني من 0 إلى 59.'};
    }
    const total = ((h * 60 + m) * 60 + s) * 1000;
    if (!Number.isSafeInteger(total) || total <= 0) {
      return {error:'أدخلي مدة أكبر من صفر وضمن النطاق المدعوم.'};
    }
    return {value:total};
  };

  const createTimer = (name, hours, minutes, seconds) => {
    const result = validateDuration(hours, minutes, seconds);
    if (result.error) {
      showToast(result.error);
      return false;
    }
    const timer = {
      id:uid(),
      name:name.trim() || 'مؤقت جديد',
      hours:String(hours),
      minutes:String(minutes),
      seconds:String(seconds),
      durationMs:result.value,
      remainingMs:result.value,
      endAt:null,
      status:'idle',
      archived:false,
      createdAt:Date.now(),
      startedAt:null,
      finishedAt:null,
      archivedAt:null
    };
    timers.unshift(timer);
    selectedId = timer.id;
    creating = false;
    save();
    renderAll();
    showToast('تم إنشاء المؤقت');
    return true;
  };

  const startTimer = timer => {
    if (!timer || timer.archived || timer.status === 'running') return;
    if (timer.status === 'done' || timer.remainingMs <= 0) {
      timer.remainingMs = timer.durationMs;
      timer.finishedAt = null;
      timer.startedAt = null;
    }
    if (!timer.remainingMs) return;
    timer.startedAt = timer.startedAt || Date.now();
    timer.endAt = Date.now() + timer.remainingMs;
    timer.status = 'running';
    save();
    renderAll();
  };

  const pauseTimer = timer => {
    if (!timer || timer.status !== 'running') return;
    timer.remainingMs = Math.max(0, timer.endAt - Date.now());
    if (timer.remainingMs <= 0) {
      finishTimer(timer);
      return;
    }
    timer.endAt = null;
    timer.status = 'paused';
    save();
    renderAll();
  };

  const resetTimer = timer => {
    if (!timer || timer.archived) return;
    timer.status = 'idle';
    timer.endAt = null;
    timer.remainingMs = timer.durationMs;
    timer.finishedAt = null;
    timer.startedAt = null;
    save();
    renderAll();
    showToast('تمت إعادة ضبط المؤقت');
  };

  const archiveTimer = timer => {
    if (!timer || timer.status !== 'done') return;
    timer.archived = true;
    timer.archivedAt = Date.now();
    if (selectedId === timer.id) {
      selectedId = visibleTimers().find(item => item.id !== timer.id)?.id || null;
    }
    save();
    renderAll();
    showToast('نُقل المؤقت إلى الأرشيف');
  };

  const formatDateTime = timestamp => {
    if (!Number.isFinite(timestamp)) return 'غير مسجل';
    const date = new Date(timestamp);
    const pad = value => String(value).padStart(2, '0');
    return `${date.getFullYear()}/${pad(date.getMonth()+1)}/${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  };

  const durationLabel = ms => {
    const total = Math.round(Math.max(0, ms || 0) / 1000);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const sec = total % 60;
    const parts = [];
    if (h) parts.push(`${h} ساعة`);
    if (m) parts.push(`${m} دقيقة`);
    if (sec || !parts.length) parts.push(`${sec} ثانية`);
    return parts.join(' و ');
  };

  const deleteTimer = timer => {
    if (!timer) return;
    const name = timer.name || 'هذا المؤقت';
    if (!window.confirm(`هل تريدين حذف "${name}" نهائيًا؟ لا يمكن التراجع عن هذا الإجراء.`)) return;
    timers = timers.filter(item => item.id !== timer.id);
    if (selectedId === timer.id) {
      selectedId = visibleTimers()[0]?.id || null;
      creating = false;
    }
    save();
    renderAll();
    showToast('تم حذف المؤقت');
  };

  const renderSidebar = () => {
    const visible = visibleTimers();
    const archived = archivedTimers();
    timerCount.textContent = `${visible.length} ${visible.length === 1 ? 'مؤقت' : 'مؤقتات'}`;
    archiveCount.textContent = `(${archived.length})`;

    timerList.innerHTML = visible.map(timer => {
      const selected = timer.id === selectedId && !creating;
      return `
        <button type="button" class="timer-item ${selected ? 'selected' : ''}"
          data-select="${escapeHTML(timer.id)}" data-status="${timer.status}"
          aria-current="${selected ? 'true' : 'false'}">
          <span class="timer-icon">${icon('clock')}</span>
          <span class="timer-item-text">
            <span class="timer-item-name">${escapeHTML(timer.name)}</span>
            <span class="timer-item-time">${format(remainingFor(timer))}</span>
          </span>
        </button>`;
    }).join('');

    archiveList.innerHTML = archived.length ? archived.slice().sort((a,b) => (b.finishedAt || 0) - (a.finishedAt || 0)).map(timer => `
      <article class="archive-entry">
        <span class="archive-entry-name" title="${escapeHTML(timer.name)}">${escapeHTML(timer.name)}</span>
        <span class="archive-entry-duration">المدة: ${escapeHTML(durationLabel(timer.durationMs))}</span>
        <div class="archive-entry-dates">
          <span>البداية: <b>${escapeHTML(formatDateTime(timer.startedAt))}</b></span>
          <span>النهاية: <b>${escapeHTML(formatDateTime(timer.finishedAt))}</b></span>
        </div>
        <span class="archive-entry-actions">
          <button class="icon-button small danger" type="button" data-delete="${escapeHTML(timer.id)}" title="حذف السجل نهائيًا" aria-label="حذف سجل ${escapeHTML(timer.name)}">${icon('trash')}</button>
        </span>
      </article>`).join('') : '<p class="count">لا توجد سجلات مكتملة بعد.</p>';

    const showingTimers = activeSidebarTab === 'timers';
    timersTab.classList.toggle('active', showingTimers);
    archiveTab.classList.toggle('active', !showingTimers);
    timersTab.setAttribute('aria-selected', String(showingTimers));
    archiveTab.setAttribute('aria-selected', String(!showingTimers));
    timerPanel.classList.toggle('hidden', !showingTimers);
    archiveList.classList.toggle('hidden', showingTimers);
    timerList.classList.toggle('hidden', timersListHidden);
    hideTimersButton.textContent = timersListHidden ? 'إظهار القائمة' : 'إخفاء القائمة';
    hideTimersButton.setAttribute('aria-expanded', String(!timersListHidden));
  };

  const updateBadge = timer => {
    const status = timer ? timer.status : 'idle';
    viewBadge.dataset.status = status;
    viewBadge.innerHTML = `<span class="status-dot"></span><span>${timer ? statusText(timer) : 'لا يوجد مؤقت محدد'}</span>`;
    const dot = viewBadge.querySelector('.status-dot');
    if (dot) {
      dot.style.background = status === 'running' ? 'var(--green)' :
        status === 'paused' ? 'var(--orange)' :
        status === 'done' ? 'var(--red)' : 'var(--accent)';
    }
  };

  const renderCreateForm = () => {
    updateBadge(null);
    timerView.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">${icon('plus')}</div>
        <h2>إنشاء مؤقت جديد</h2>
      </div>
      <div class="settings-inner" style="width:min(520px,100%);margin:0 auto">
        <div class="field name-field">
          <label for="newName">اسم المؤقت (اختياري)</label>
          <input id="newName" type="text" maxlength="60" placeholder="مثال: مؤقت الدراسة" autocomplete="off">
        </div>
        <section class="inputs" aria-label="مدة المؤقت">
          <div class="field"><label for="newHours">الساعات</label><input id="newHours" type="number" min="0" step="1" value="${DEFAULT_HOURS}" inputmode="numeric"></div>
          <div class="field"><label for="newMinutes">الدقائق</label><input id="newMinutes" type="number" min="0" max="59" step="1" value="0" inputmode="numeric"></div>
          <div class="field"><label for="newSeconds">الثواني</label><input id="newSeconds" type="number" min="0" max="59" step="1" value="0" inputmode="numeric"></div>
        </section>
        <div class="form-actions">
          <button class="text-button primary" type="button" id="createSubmit">إنشاء المؤقت</button>
          <button class="text-button" type="button" id="createCancel">إلغاء</button>
        </div>
      </div>`;
  };

  const renderEmpty = () => {
    updateBadge(null);
    timerView.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">${icon('clock')}</div>
        <h2>لا توجد مؤقتات بعد</h2>
        <br>
        <button class="text-button primary" type="button" id="emptyAdd">إضافة أول مؤقت</button>
      </div>`;
  };

  const renderTimer = timer => {
    updateBadge(timer);
    const remaining = remainingFor(timer);
    const isRunning = timer.status === 'running';
    const canEdit = !isRunning;
    const isDone = timer.status === 'done';

    timerView.innerHTML = `
      <div class="timer-title">${escapeHTML(timer.name || 'المؤقت التنازلي')}</div>
      <div class="display ${timer.status}" id="selectedDisplay" role="timer" aria-live="off">${format(remaining)}</div>
      <p class="status-line" id="selectedStatus">${statusText(timer)}</p>

      <div class="settings ${isRunning ? 'hidden' : ''}" id="selectedSettings">
        <div class="settings-inner">
          <div class="field name-field">
            <label for="editName">اسم المؤقت</label>
            <input id="editName" type="text" maxlength="60" value="${escapeHTML(timer.name)}" autocomplete="off">
          </div>
          <section class="inputs" aria-label="مدة المؤقت">
            <div class="field"><label for="editHours">الساعات</label><input id="editHours" type="number" min="0" step="1" value="${escapeHTML(timer.hours)}" ${canEdit ? '' : 'disabled'} inputmode="numeric"></div>
            <div class="field"><label for="editMinutes">الدقائق</label><input id="editMinutes" type="number" min="0" max="59" step="1" value="${escapeHTML(timer.minutes)}" ${canEdit ? '' : 'disabled'} inputmode="numeric"></div>
            <div class="field"><label for="editSeconds">الثواني</label><input id="editSeconds" type="number" min="0" max="59" step="1" value="${escapeHTML(timer.seconds)}" ${canEdit ? '' : 'disabled'} inputmode="numeric"></div>
          </section>
        </div>
      </div>

      <div class="action-row">
        ${isRunning
          ? `<button class="icon-button pause" type="button" data-action="pause" title="إيقاف مؤقت" aria-label="إيقاف مؤقت">${icon('pause')}</button>`
          : `<button class="icon-button play" type="button" data-action="start" title="${isDone ? 'بدء من جديد' : 'بدء المؤقت'}" aria-label="${isDone ? 'بدء من جديد' : 'بدء المؤقت'}">${icon('play')}</button>`}
        <button class="icon-button" type="button" data-action="reset" title="إعادة ضبط" aria-label="إعادة ضبط">${icon('reset')}</button>
        ${isDone ? `<button class="icon-button archive" type="button" data-action="archive" title="أرشفة المؤقت" aria-label="أرشفة المؤقت">${icon('archive')}</button>
        <button class="icon-button danger" type="button" data-action="delete" title="حذف المؤقت" aria-label="حذف المؤقت">${icon('trash')}</button>` : ''}
      </div>
      <p class="action-label">${isRunning ? '' : isDone ? '' : ''}</p>`;
  };

  const renderAll = () => {
    renderSidebar();
    if (creating) {
      renderCreateForm();
      return;
    }
    const selected = getTimer(selectedId);
    if (selected && !selected.archived) {
      renderTimer(selected);
      return;
    }
    const first = visibleTimers()[0];
    if (first) {
      selectedId = first.id;
      renderTimer(first);
      renderSidebar();
    } else {
      selectedId = null;
      renderEmpty();
    }
  };

  const updateSelectedName = value => {
    const timer = getTimer(selectedId);
    if (!timer) return;
    timer.name = value.trim() || 'مؤقت جديد';
    save();
    const title = timerView.querySelector('.timer-title');
    if (title) title.textContent = timer.name;
    renderSidebar();
  };

  const updateSelectedDuration = () => {
    const timer = getTimer(selectedId);
    if (!timer || timer.status === 'running') return;
    const h = document.getElementById('editHours');
    const m = document.getElementById('editMinutes');
    const s = document.getElementById('editSeconds');
    if (!h || !m || !s) return;
    const result = validateDuration(h.value, m.value, s.value);
    if (result.error) return;
    timer.hours = h.value;
    timer.minutes = m.value;
    timer.seconds = s.value;
    timer.durationMs = result.value;
    timer.remainingMs = result.value;
    timer.status = 'idle';
    timer.endAt = null;
    timer.finishedAt = null;
    timer.startedAt = null;
    save();
    const display = document.getElementById('selectedDisplay');
    const status = document.getElementById('selectedStatus');
    if (display) {
      display.textContent = format(timer.remainingMs);
      display.className = 'display idle';
    }
    if (status) status.textContent = statusText(timer);
    updateBadge(timer);
    renderSidebar();
  };

  document.getElementById('addTimer').addEventListener('click', () => {
    creating = true;
    renderAll();
    document.getElementById('newName')?.focus();
  });

  timersTab.addEventListener('click', () => {
    activeSidebarTab = 'timers';
    renderSidebar();
  });

  archiveTab.addEventListener('click', () => {
    activeSidebarTab = 'archive';
    renderSidebar();
  });

  hideTimersButton.addEventListener('click', () => {
    timersListHidden = !timersListHidden;
    renderSidebar();
  });
sidebarCollapseButton.addEventListener('click', () => {
  const collapsed = sidebar.classList.toggle('collapsed');

  appShell.classList.toggle('sidebar-collapsed', collapsed);

  sidebarCollapseButton.textContent = collapsed ? '›' : '‹';

  sidebarCollapseButton.setAttribute(
    'aria-expanded',
    String(!collapsed)
  );

  sidebarCollapseButton.setAttribute(
    'aria-label',
    collapsed ? 'توسيع القائمة الجانبية' : 'طي القائمة الجانبية'
  );

  sidebarCollapseButton.title = collapsed
    ? 'توسيع القائمة'
    : 'طي القائمة';
});
  timerList.addEventListener('click', event => {
    const button = event.target.closest('[data-select]');
    if (!button) return;
    selectedId = button.dataset.select;
    creating = false;
    save();
    renderAll();
  });

  archiveList.addEventListener('click', event => {
    const deleteButton = event.target.closest('[data-delete]');
    if (deleteButton) deleteTimer(getTimer(deleteButton.dataset.delete));
  });

  timerView.addEventListener('click', event => {
    const actionButton = event.target.closest('[data-action]');
    if (actionButton) {
      const timer = getTimer(selectedId);
      if (!timer) return;
      const action = actionButton.dataset.action;
      if (action === 'start') startTimer(timer);
      if (action === 'pause') pauseTimer(timer);
      if (action === 'reset') resetTimer(timer);
      if (action === 'archive') archiveTimer(timer);
      if (action === 'delete') deleteTimer(timer);
      return;
    }

    if (event.target.closest('#createSubmit')) {
      createTimer(
        document.getElementById('newName').value,
        document.getElementById('newHours').value,
        document.getElementById('newMinutes').value,
        document.getElementById('newSeconds').value
      );
    }
    if (event.target.closest('#createCancel')) {
      creating = false;
      renderAll();
    }
    if (event.target.closest('#emptyAdd')) {
      creating = true;
      renderAll();
    }
  });

  timerView.addEventListener('input', event => {
    if (event.target.id === 'editName') {
      updateSelectedName(event.target.value);
    }
  });

  timerView.addEventListener('change', event => {
    if (['editHours','editMinutes','editSeconds'].includes(event.target.id)) {
      updateSelectedDuration();
    }
  });

  const migrateLegacy = () => {
    try {
      const raw = localStorage.getItem(LEGACY_KEY);
      if (!raw) return false;
      const old = JSON.parse(raw);
      if (!old || !['idle','running','paused','done'].includes(old.status)) return false;
      const hours = String(old.hours ?? '100');
      const minutes = String(old.minutes ?? '0');
      const seconds = String(old.seconds ?? '0');
      const durationResult = validateDuration(hours, minutes, seconds);
      const durationMs = durationResult.value || Math.max(1000, Number(old.remainingMs) || DEFAULT_HOURS * 3600000);
      const timer = {
        id:uid(),
        name:String(old.name || 'مؤقتي الأول'),
        hours,minutes,seconds,
        durationMs,
        remainingMs:Math.max(0, Number(old.remainingMs) || durationMs),
        endAt:old.status === 'running' ? Number(old.endAt) : null,
        status:old.status,
        archived:false,
        createdAt:Date.now(),
        startedAt:null,
        finishedAt:null,
        archivedAt:null
      };
      if (timer.status === 'running') {
        timer.remainingMs = Math.max(0, timer.endAt - Date.now());
        if (!timer.remainingMs) {
          timer.status = 'done';
          timer.endAt = null;
          timer.finishedAt = Date.now();
        }
      }
      if (timer.status === 'done') timer.remainingMs = 0;
      timers = [timer];
      selectedId = timer.id;
      save();
      return true;
    } catch (error) {
      console.warn('تعذرت ترقية بيانات المؤقت القديم:', error);
      return false;
    }
  };

  const load = () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const data = JSON.parse(raw);
        if (data && Array.isArray(data.timers)) {
          timers = data.timers.filter(timer =>
            timer && typeof timer.id === 'string' &&
            ['idle','running','paused','done'].includes(timer.status) &&
            Number.isFinite(timer.durationMs) &&
            Number.isFinite(timer.remainingMs)
          );
          selectedId = data.selectedId || null;
          timers.forEach(timer => {
            if (!Number.isFinite(timer.startedAt)) timer.startedAt = null;
            if (timer.status === 'running') {
              if (!Number.isFinite(timer.endAt)) {
                timer.status = 'paused';
                timer.endAt = null;
              } else {
                timer.remainingMs = Math.max(0, timer.endAt - Date.now());
                if (timer.remainingMs <= 0) {
                  timer.status = 'done';
                  timer.remainingMs = 0;
                  timer.endAt = null;
                  timer.finishedAt = timer.finishedAt || Date.now();
                }
              }
            }
            if (timer.archived && timer.status !== 'done') {
              timer.archived = false;
              timer.archivedAt = null;
            }
          });
          return true;
        }
      }
    } catch (error) {
      console.warn('تعذرت قراءة المؤقتات المحفوظة:', error);
    }
    return migrateLegacy();
  };

  const tickAll = () => {
    let changed = false;
    timers.forEach(timer => {
      if (timer.status !== 'running') return;
      timer.remainingMs = Math.max(0, timer.endAt - Date.now());
      if (timer.remainingMs <= 0) {
        timer.status = 'done';
        timer.remainingMs = 0;
        timer.endAt = null;
        timer.finishedAt = Date.now();
        changed = true;
        playFinishSound();
      }
    });

    const selected = getTimer(selectedId);
    if (selected && !selected.archived && !creating) {
      // إذا انتهى المؤقت المعروض، أعد بناء أزراره لإظهار الأرشفة والحذف.
      if (changed && selected.status === 'done') {
        renderTimer(selected);
      } else {
        const display = document.getElementById('selectedDisplay');
        if (display) {
          display.textContent = format(remainingFor(selected));
          display.className = `display ${selected.status}`;
        }
        const status = document.getElementById('selectedStatus');
        if (status) status.textContent = statusText(selected);
        updateBadge(selected);
      }
    }
    if (changed) {
      renderSidebar();
      save();
    } else {
      // Update countdown text in place: rebuilding the buttons every 200ms caused flicker and missed clicks.
      timerList.querySelectorAll('[data-select]').forEach(button => {
        const timer = getTimer(button.dataset.select);
        const time = button.querySelector('.timer-item-time');
        if (timer && time) time.textContent = format(remainingFor(timer));
      });
    }
  };

  // استعادة المؤقتات القديمة أو تحميل المجموعة المحفوظة.
  load();
  if (selectedId && !getTimer(selectedId)) selectedId = null;
  renderAll();

  // مؤقت تحديث واحد يدير جميع المؤقتات بالتوازي.
  interval = setInterval(tickAll, 200);

  // حفظ الحالة عند انتقال الصفحة إلى الخلفية أو إغلاقها.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') save();
  });
  window.addEventListener('pagehide', save);

  // مزامنة التغييرات بين تبويبات المتصفح نفسه.
  window.addEventListener('storage', event => {
    if (event.key !== STORAGE_KEY || !event.newValue) return;
    try {
      const data = JSON.parse(event.newValue);
      if (!data || !Array.isArray(data.timers)) return;
      timers = data.timers;
      selectedId = data.selectedId || null;
      if (selectedId && !getTimer(selectedId)) selectedId = null;
      renderAll();
    } catch (error) {}
  });
})();
(() => {
  const STORAGE_KEYS = {
    SETTINGS: 'kintai_settings_v1',
    LOCAL_LOGS: 'kintai_local_logs_v1',
    LOCAL_DAILY: 'kintai_local_daily_v1',
    PENDING_QUEUE: 'kintai_pending_queue_v1',
  };

  const TYPE_LABELS = {
    clock_in: '出勤',
    clock_out: '退勤',
    am_half: '午前半休',
    pm_half: '午後半休',
    full_day_off: '全休',
    outing_start: '外出',
    outing_return: '帰社',
  };

  const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'];

  const el = {
    liveDate: document.getElementById('liveDate'),
    liveTime: document.getElementById('liveTime'),
    modeBadge: document.getElementById('modeBadge'),
    pinBtn: document.getElementById('pinBtn'),
    refreshBtn: document.getElementById('refreshBtn'),
    settingsBtn: document.getElementById('settingsBtn'),
    hideBtn: document.getElementById('hideBtn'),
    statusDot: document.getElementById('statusDot'),
    statusText: document.getElementById('statusText'),
    locationToggleBtn: document.getElementById('locationToggleBtn'),
    statusTimes: document.getElementById('statusTimes'),
    btnClockIn: document.getElementById('btnClockIn'),
    btnClockOut: document.getElementById('btnClockOut'),
    subClockIn: document.getElementById('subClockIn'),
    subClockOut: document.getElementById('subClockOut'),
    btnAmHalf: document.getElementById('btnAmHalf'),
    btnPmHalf: document.getElementById('btnPmHalf'),
    btnFullOff: document.getElementById('btnFullOff'),
    btnOutingStart: document.getElementById('btnOutingStart'),
    btnOutingReturn: document.getElementById('btnOutingReturn'),
    pendingBanner: document.getElementById('pendingBanner'),
    pendingText: document.getElementById('pendingText'),
    retrySyncBtn: document.getElementById('retrySyncBtn'),
    toast: document.getElementById('toast'),
    settingsPanel: document.getElementById('settingsPanel'),
    closeSettingsBtn: document.getElementById('closeSettingsBtn'),
    settingsForm: document.getElementById('settingsForm'),
    gasUrlInput: document.getElementById('gasUrlInput'),
    tokenInput: document.getElementById('tokenInput'),
    deviceInput: document.getElementById('deviceInput'),
    autoDetectLocationCheck: document.getElementById('autoDetectLocationCheck'),
    companyIpsInput: document.getElementById('companyIpsInput'),
    detectIpBtn: document.getElementById('detectIpBtn'),
    wifiField: document.getElementById('wifiField'),
    companySsidsInput: document.getElementById('companySsidsInput'),
    detectWifiBtn: document.getElementById('detectWifiBtn'),
    desktopOpts: document.getElementById('desktopOpts'),
    alwaysOnTopCheck: document.getElementById('alwaysOnTopCheck'),
    autoLaunchCheck: document.getElementById('autoLaunchCheck'),
    testConnBtn: document.getElementById('testConnBtn'),
    copyShareUrlBtn: document.getElementById('copyShareUrlBtn'),
    periodLabel: document.getElementById('periodLabel'),
    periodRange: document.getElementById('periodRange'),
    periodStats: document.getElementById('periodStats'),
    periodOutingDetail: document.getElementById('periodOutingDetail'),
    chatWebhookInput: document.getElementById('chatWebhookInput'),
    saveWebhookBtn: document.getElementById('saveWebhookBtn'),
    runReconcileBtn: document.getElementById('runReconcileBtn'),
    runForgottenCheckBtn: document.getElementById('runForgottenCheckBtn'),
    recentList: document.getElementById('recentList'),
    exportCsvBtn: document.getElementById('exportCsvBtn'),
  };

  const isDesktop = Boolean(window.desktopAPI);
  let isBusy = false;
  let toastTimer = null;
  let manualLocation = '会社';
  let manualOverrideAt = 0;
  let currentTodayStatus = null;

  function detectDefaultDevice() {
    if (isDesktop && window.desktopAPI.platform) {
      if (window.desktopAPI.platform === 'darwin') return 'Mac';
      if (window.desktopAPI.platform === 'win32') return 'Windows';
      return window.desktopAPI.platform;
    }
    const ua = navigator.userAgent || '';
    if (/Android/i.test(ua)) return 'Android';
    if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS';
    if (/Macintosh/i.test(ua)) return 'Mac(Web)';
    if (/Windows/i.test(ua)) return 'Windows(Web)';
    return 'Web';
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      const parsed = raw ? JSON.parse(raw) : {};
      return {
        gasUrl: parsed.gasUrl || '',
        token: parsed.token || '',
        device: parsed.device || detectDefaultDevice(),
        autoDetectLocation: typeof parsed.autoDetectLocation === 'boolean' ? parsed.autoDetectLocation : true,
        companyIps: parsed.companyIps || '',
        companySsids: parsed.companySsids || '',
      };
    } catch {
      return {
        gasUrl: '',
        token: '',
        device: detectDefaultDevice(),
        autoDetectLocation: true,
        companyIps: '',
        companySsids: '',
      };
    }
  }

  function saveSettings(settings) {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
  }

  function absorbUrlConfig() {
    const cleanUrl = new URL(window.location.href);
    const hashParams = new URLSearchParams((window.location.hash || '').replace(/^#/, ''));
    const searchParams = cleanUrl.searchParams;

    const incomingGasUrl = hashParams.get('gasUrl') || searchParams.get('gasUrl');
    const incomingToken = hashParams.get('token') ?? searchParams.get('token');
    const incomingIps = hashParams.get('companyIps') ?? searchParams.get('companyIps');
    const punchAction = searchParams.get('punch');

    if (incomingGasUrl !== null || incomingToken !== null || incomingIps !== null) {
      const current = loadSettings();
      if (incomingGasUrl !== null) current.gasUrl = incomingGasUrl.trim();
      if (incomingToken !== null) current.token = incomingToken.trim();
      if (incomingIps !== null) current.companyIps = incomingIps.trim();
      saveSettings(current);
    }

    if (incomingGasUrl !== null || incomingToken !== null || incomingIps !== null || punchAction) {
      searchParams.delete('gasUrl');
      searchParams.delete('token');
      searchParams.delete('companyIps');
      searchParams.delete('punch');
      cleanUrl.hash = '';
      window.history.replaceState({}, document.title, cleanUrl.toString());
    }

    return punchAction;
  }

  function todayDateStr(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function formatHHMM(date = new Date()) {
    const h = String(date.getHours()).padStart(2, '0');
    const m = String(date.getMinutes()).padStart(2, '0');
    return `${h}:${m}`;
  }

  function formatHHMMSS(date = new Date()) {
    const h = String(date.getHours()).padStart(2, '0');
    const m = String(date.getMinutes()).padStart(2, '0');
    const s = String(date.getSeconds()).padStart(2, '0');
    return `${h}:${m}:${s}`;
  }

  function updateClock() {
    const now = new Date();
    const m = now.getMonth() + 1;
    const d = now.getDate();
    const w = WEEKDAYS[now.getDay()];
    el.liveDate.textContent = `${now.getFullYear()}/${m}/${d} (${w})`;
    el.liveTime.textContent = formatHHMMSS(now);
  }

  function showToast(message, isError = false) {
    if (toastTimer) clearTimeout(toastTimer);
    el.toast.textContent = message;
    el.toast.classList.toggle('is-error', isError);
    el.toast.classList.remove('hidden');
    toastTimer = setTimeout(() => {
      el.toast.classList.add('hidden');
    }, 3400);
  }

  function renderLocationPill(loc) {
    manualLocation = loc === '外出先' ? '外出先' : '会社';
    el.locationToggleBtn.textContent = manualLocation;
    el.locationToggleBtn.classList.toggle('loc-office', manualLocation === '会社');
    el.locationToggleBtn.classList.toggle('loc-outing', manualLocation === '外出先');
  }

  function getLocalDailyMap() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEYS.LOCAL_DAILY) || '{}');
    } catch {
      return {};
    }
  }

  function getLocalLogs() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEYS.LOCAL_LOGS) || '[]');
    } catch {
      return [];
    }
  }

  function getPendingQueue() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEYS.PENDING_QUEUE) || '[]');
    } catch {
      return [];
    }
  }

  function setPendingQueue(queue) {
    localStorage.setItem(STORAGE_KEYS.PENDING_QUEUE, JSON.stringify(queue));
    renderPendingBanner();
  }

  function toMinutes(hhmm) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
    if (!m) return null;
    return Number(m[1]) * 60 + Number(m[2]);
  }

  function minutesToHHMM(totalMin, padHour = false) {
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    const hStr = padHour ? String(h).padStart(2, '0') : String(h);
    return `${hStr}:${String(m).padStart(2, '0')}`;
  }

  function roundUp15(hhmm) {
    const min = toMinutes(hhmm);
    if (min === null) return '';
    return minutesToHHMM(Math.ceil(min / 15) * 15, true);
  }

  function roundDown15(hhmm) {
    const min = toMinutes(hhmm);
    if (min === null) return '';
    return minutesToHHMM(Math.floor(min / 15) * 15, true);
  }

  function calcBreakAndWork15(leaveType, roundedIn, roundedOut) {
    if (leaveType === '全休' || !roundedIn || !roundedOut) {
      return { breakTime: '', workDuration: '', overtime: '' };
    }
    const inMin = toMinutes(roundedIn);
    const outMin = toMinutes(roundedOut);
    if (inMin === null || outMin === null || outMin <= inMin) {
      return { breakTime: '', workDuration: '', overtime: '' };
    }
    const grossMin = outMin - inMin;
    const isHalfDay = leaveType === '午前半休' || leaveType === '午後半休';
    let breakMin = 0;
    if (isHalfDay) {
      breakMin = grossMin > 360 ? 60 : 0;
    } else {
      const overlapsLunch = inMin <= 12 * 60 && outMin >= 13 * 60;
      breakMin = (overlapsLunch || grossMin > 360) ? 60 : 0;
    }
    const netMin = Math.max(0, grossMin - breakMin);
    const standardMin = isHalfDay ? 240 : 480;
    const overtimeMin = Math.max(0, netMin - standardMin);

    return {
      breakTime: minutesToHHMM(breakMin),
      workDuration: minutesToHHMM(netMin),
      overtime: minutesToHHMM(overtimeMin),
    };
  }

  function deriveOutingClassification(clockInLoc, clockOutLoc, outingState, prevPattern) {
    const wasOut =
      clockInLoc === '外出先' ||
      clockOutLoc === '外出先' ||
      outingState === '外出中' ||
      outingState === '帰社済' ||
      Boolean(prevPattern);

    if (!wasOut) {
      return { outingCount: 0, outingPattern: '' };
    }
    if (clockInLoc === '外出先') {
      if (clockOutLoc === '会社' || outingState === '帰社済') {
        return { outingCount: 1, outingPattern: '直行→帰社' };
      }
      return { outingCount: 1, outingPattern: '直行直帰' };
    }
    if (clockOutLoc === '外出先') {
      return { outingCount: 1, outingPattern: '出社→直帰' };
    }
    return { outingCount: 1, outingPattern: '出社→外出→帰社' };
  }

  function getBillingPeriodForDate(dateStr) {
    const [y, m, d] = dateStr.split('-').map(Number);
    let targetYear = y;
    let targetMonth = m;
    if (d >= 21) {
      targetMonth += 1;
      if (targetMonth > 12) {
        targetMonth = 1;
        targetYear += 1;
      }
    }
    const startMonth = targetMonth === 1 ? 12 : targetMonth - 1;
    const startYear = targetMonth === 1 ? targetYear - 1 : targetYear;
    const pad2 = (n) => String(n).padStart(2, '0');
    return {
      periodLabel: `${targetYear}年${pad2(targetMonth)}月度`,
      rangeText: `${startYear}-${pad2(startMonth)}-21 〜 ${targetYear}-${pad2(targetMonth)}-20`,
    };
  }

  function computeLocalPeriodSummary(dateStr = todayDateStr()) {
    const period = getBillingPeriodForDate(dateStr);
    const dailyMap = getLocalDailyMap();
    let workDays = 0;
    let amHalfDays = 0;
    let pmHalfDays = 0;
    let fullOffDays = 0;
    let totalMinutes = 0;
    let totalOvertimeMinutes = 0;
    let outingCount = 0;
    const patternCounts = {
      '直行直帰': 0,
      '直行→帰社': 0,
      '出社→直帰': 0,
      '出社→外出→帰社': 0,
    };

    for (const [d, rec] of Object.entries(dailyMap)) {
      if (getBillingPeriodForDate(d).periodLabel !== period.periodLabel) continue;
      if (rec.leaveType === '午前半休') amHalfDays++;
      if (rec.leaveType === '午後半休') pmHalfDays++;
      if (rec.leaveType === '全休') fullOffDays++;
      if (rec.clockIn) workDays++;
      const wm = toMinutes(rec.workDuration);
      if (wm !== null) totalMinutes += wm;
      const om = toMinutes(rec.overtime);
      if (om !== null) totalOvertimeMinutes += om;
      if (rec.outingCount > 0) {
        outingCount += 1;
        if (patternCounts[rec.outingPattern] !== undefined) {
          patternCounts[rec.outingPattern]++;
        }
      }
    }

    const breakdownParts = Object.entries(patternCounts)
      .filter(([, count]) => count > 0)
      .map(([name, count]) => `${name}:${count}`);

    return {
      periodLabel: period.periodLabel,
      rangeText: period.rangeText,
      workDays,
      amHalfDays,
      pmHalfDays,
      fullOffDays,
      totalWorkTime: minutesToHHMM(totalMinutes),
      totalOvertime: minutesToHHMM(totalOvertimeMinutes),
      outingCount,
      outingBreakdown: breakdownParts.join(' / ') || 'なし',
    };
  }

  function renderPeriodSummary(summary) {
    const s = summary || computeLocalPeriodSummary();
    el.periodLabel.textContent = s.periodLabel || '----年--月度';
    el.periodRange.textContent = s.rangeText || '';
    const leaveCount = (s.amHalfDays || 0) + (s.pmHalfDays || 0) + (s.fullOffDays || 0);
    el.periodStats.textContent =
      `出勤 ${s.workDays || 0}日 / 休暇 ${leaveCount}件 / 外出 ${s.outingCount || 0}回 / 実働 ${s.totalWorkTime || '0:00'} / 残業 ${s.totalOvertime || '0:00'}`;
    el.periodOutingDetail.textContent = `外出内訳: ${s.outingBreakdown || 'なし'}`;
  }

  function applyPunchLocally(payload) {
    const dateStr = payload.date;
    const now = new Date(payload.timestamp);
    const timeStr = formatHHMM(now);
    const dailyMap = getLocalDailyMap();
    const cur = dailyMap[dateStr] || {
      date: dateStr,
      leaveType: '通常',
      clockIn: '',
      clockOut: '',
      roundedIn: '',
      roundedOut: '',
      breakTime: '',
      workDuration: '',
      overtime: '',
      outingPattern: '',
      outingCount: 0,
      clockInLocation: '',
      clockOutLocation: '',
      outingState: '社内',
    };

    const loc = payload.location === '外出先' ? '外出先' : (payload.location === '会社' ? '会社' : '');

    if (payload.type === 'clock_in') {
      cur.clockIn = timeStr;
      if (cur.leaveType === '全休') cur.leaveType = '通常';
      cur.clockInLocation = loc || cur.clockInLocation || '会社';
      if (cur.clockInLocation === '外出先' && cur.outingState !== '帰社済') {
        cur.outingState = '外出中';
      } else if (cur.clockInLocation === '会社' && cur.outingState !== '外出中' && cur.outingState !== '帰社済') {
        cur.outingState = '社内';
      }
    } else if (payload.type === 'clock_out') {
      cur.clockOut = timeStr;
      if (cur.leaveType === '全休') cur.leaveType = '通常';
      cur.clockOutLocation = loc || (cur.outingState === '外出中' ? '外出先' : '会社');
      if (cur.clockOutLocation === '会社' && cur.outingState === '外出中') {
        cur.outingState = '帰社済';
      }
    } else if (payload.type === 'am_half') {
      cur.leaveType = '午前半休';
    } else if (payload.type === 'pm_half') {
      cur.leaveType = '午後半休';
    } else if (payload.type === 'full_day_off') {
      cur.leaveType = '全休';
      cur.clockIn = '';
      cur.clockOut = '';
      cur.outingPattern = '';
      cur.outingCount = 0;
      cur.clockInLocation = '';
      cur.clockOutLocation = '';
      cur.outingState = '社内';
    } else if (payload.type === 'outing_start') {
      if (cur.leaveType === '全休') cur.leaveType = '通常';
      if (!cur.clockIn && !cur.clockInLocation) {
        cur.clockInLocation = '外出先';
      }
      cur.outingState = '外出中';
    } else if (payload.type === 'outing_return') {
      if (cur.leaveType === '全休') cur.leaveType = '通常';
      cur.outingState = '帰社済';
    }

    cur.roundedIn = roundUp15(cur.clockIn);
    cur.roundedOut = roundDown15(cur.clockOut);
    const calc = calcBreakAndWork15(cur.leaveType, cur.roundedIn, cur.roundedOut);
    cur.breakTime = calc.breakTime;
    cur.workDuration = calc.workDuration;
    cur.overtime = calc.overtime;

    const outing = cur.leaveType === '全休'
      ? { outingCount: 0, outingPattern: '' }
      : deriveOutingClassification(cur.clockInLocation, cur.clockOutLocation, cur.outingState, cur.outingPattern);
    cur.outingPattern = outing.outingPattern;
    cur.outingCount = outing.outingCount;
    cur.updatedAt = payload.timestamp;

    dailyMap[dateStr] = cur;
    localStorage.setItem(STORAGE_KEYS.LOCAL_DAILY, JSON.stringify(dailyMap));

    const logs = getLocalLogs();
    logs.unshift({
      timestamp: payload.timestamp,
      date: dateStr,
      label: TYPE_LABELS[payload.type],
      time: timeStr,
      device: payload.device,
      meta: loc || '',
    });
    localStorage.setItem(STORAGE_KEYS.LOCAL_LOGS, JSON.stringify(logs.slice(0, 100)));

    return {
      status: cur,
      periodSummary: computeLocalPeriodSummary(dateStr),
      recentLogs: logs.slice(0, 10),
      recordedTime: timeStr,
    };
  }

  function renderStatus(status) {
    const s = status || {
      date: todayDateStr(),
      leaveType: '通常',
      clockIn: '',
      clockOut: '',
      workDuration: '',
      overtime: '',
      outingPattern: '',
      outingCount: 0,
      clockInLocation: '',
      clockOutLocation: '',
      outingState: '社内',
    };
    currentTodayStatus = s;

    el.statusDot.className = 'status-dot';
    let label = '未出勤';

    if (s.leaveType === '全休') {
      el.statusDot.classList.add('dot-leave');
      label = '全休';
    } else if (s.clockIn && s.clockOut) {
      el.statusDot.classList.add('dot-done');
      label = s.leaveType !== '通常' ? `退勤済 (${s.leaveType})` : '退勤済';
    } else if (s.clockIn) {
      el.statusDot.classList.add('dot-working');
      const extras = [];
      if (s.leaveType !== '通常') extras.push(s.leaveType);
      if (s.outingState === '外出中') extras.push('外出中');
      else if (s.outingState === '帰社済') extras.push('帰社済');
      label = extras.length > 0 ? `勤務中 (${extras.join('・')})` : '勤務中';
    } else if (s.leaveType !== '通常') {
      el.statusDot.classList.add('dot-leave');
      label = s.leaveType;
    } else if (s.outingState === '外出中') {
      el.statusDot.classList.add('dot-leave');
      label = '直行待機中';
    } else {
      el.statusDot.classList.add('dot-idle');
    }

    if (s.clockIn && s.clockOut && s.outingPattern) {
      label += ` [${s.outingPattern}]`;
    }

    el.statusText.textContent = label;

    const otSuffix = s.overtime && s.overtime !== '0:00' ? `/残${s.overtime}` : '';
    const durationPart = s.workDuration ? ` (${s.workDuration}${otSuffix})` : '';
    el.statusTimes.innerHTML = `<span>出: ${s.clockIn || '--:--'}</span><span>退: ${s.clockOut || '--:--'}${durationPart}</span>`;

    el.subClockIn.textContent = s.clockIn
      ? `記録済 ${s.clockIn}${s.clockInLocation ? ` (${s.clockInLocation})` : ''}`
      : 'ワンクリック打刻';
    el.subClockOut.textContent = s.clockOut
      ? `記録済 ${s.clockOut}${s.clockOutLocation ? ` (${s.clockOutLocation})` : ''}`
      : 'ワンクリック打刻';

    el.btnAmHalf.classList.toggle('is-active', s.leaveType === '午前半休');
    el.btnPmHalf.classList.toggle('is-active', s.leaveType === '午後半休');
    el.btnFullOff.classList.toggle('is-active', s.leaveType === '全休');
    el.btnOutingStart.classList.toggle('is-outing', s.outingState === '外出中');
    el.btnOutingReturn.classList.toggle('is-returned', s.outingState === '帰社済');

    // 手動オーバーライド中でなければ現在の外出状態をピルへ反映
    if (Date.now() - manualOverrideAt > 120000) {
      renderLocationPill(s.outingState === '外出中' ? '外出先' : '会社');
    }
  }

  function renderRecentLogs(logs) {
    if (!logs || logs.length === 0) {
      el.recentList.innerHTML = '<li class="recent-empty">まだ記録がありません</li>';
      return;
    }
    el.recentList.innerHTML = '';
    for (const item of logs) {
      const li = document.createElement('li');
      li.className = 'recent-item';
      const left = document.createElement('span');
      const metaPart = item.meta ? ` (${item.meta})` : '';
      left.textContent = `${item.date} ${item.time}  ${item.label}${metaPart}`;
      const right = document.createElement('span');
      right.style.color = '#94a3b8';
      right.textContent = item.device || '';
      li.appendChild(left);
      li.appendChild(right);
      el.recentList.appendChild(li);
    }
  }

  function updateModeBadge(offline = false) {
    const { gasUrl } = loadSettings();
    el.modeBadge.className = 'badge';
    if (!gasUrl) {
      el.modeBadge.classList.add('badge-local');
      el.modeBadge.textContent = 'ローカル';
    } else if (offline || !navigator.onLine) {
      el.modeBadge.classList.add('badge-offline');
      el.modeBadge.textContent = 'オフライン';
    } else {
      el.modeBadge.classList.add('badge-gas');
      el.modeBadge.textContent = 'シート連携';
    }
  }

  function renderPendingBanner() {
    const queue = getPendingQueue();
    if (queue.length === 0) {
      el.pendingBanner.classList.add('hidden');
    } else {
      el.pendingText.textContent = `未同期の打刻が ${queue.length} 件あります`;
      el.pendingBanner.classList.remove('hidden');
    }
  }

  async function fetchPublicIp(timeoutMs = 1500) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch('https://api.ipify.org?format=json', { signal: controller.signal });
      if (!res.ok) return '';
      const data = await res.json();
      return String(data.ip || '').trim();
    } catch {
      return '';
    } finally {
      clearTimeout(timer);
    }
  }

  function parseCsvList(str) {
    return String(str || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }

  async function resolveLocationForPunch(type) {
    if (type === 'outing_start') return '外出先';
    if (type === 'outing_return') return '会社';
    if (type !== 'clock_in' && type !== 'clock_out') return '';

    // ユーザーが直前に手動ピルを押していた場合は優先
    if (Date.now() - manualOverrideAt <= 120000) {
      return manualLocation;
    }

    const settings = loadSettings();
    const ips = parseCsvList(settings.companyIps);
    const ssids = parseCsvList(settings.companySsids);

    if (settings.autoDetectLocation && (ips.length > 0 || ssids.length > 0)) {
      if (isDesktop && ssids.length > 0 && window.desktopAPI.getCurrentWifiSsid) {
        try {
          const ssid = await window.desktopAPI.getCurrentWifiSsid();
          if (ssid) {
            return ssids.includes(ssid) ? '会社' : '外出先';
          }
        } catch {
          // fall through to IP check
        }
      }

      if (ips.length > 0) {
        const ip = await fetchPublicIp(1500);
        if (ip) {
          return ips.includes(ip) ? '会社' : '外出先';
        }
      }
    }

    if (type === 'clock_out' && currentTodayStatus && currentTodayStatus.outingState === '外出中') {
      return '外出先';
    }
    return manualLocation;
  }

  async function gasGet(action) {
    const { gasUrl, token } = loadSettings();
    if (!gasUrl) return null;
    const url = new URL(gasUrl);
    url.searchParams.set('action', action);
    url.searchParams.set('date', todayDateStr());
    if (token) url.searchParams.set('token', token);
    const res = await fetch(url.toString(), { method: 'GET', redirect: 'follow' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || 'GAS error');
    return data;
  }

  async function gasPost(payload) {
    const { gasUrl, token } = loadSettings();
    if (!gasUrl) return null;
    const res = await fetch(gasUrl, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...payload, token }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || 'GAS error');
    return data;
  }

  async function refreshStatus(silent = false) {
    const { gasUrl } = loadSettings();
    const today = todayDateStr();
    if (!gasUrl) {
      updateModeBadge(false);
      const daily = getLocalDailyMap();
      renderStatus(daily[today]);
      renderPeriodSummary(computeLocalPeriodSummary(today));
      renderRecentLogs(getLocalLogs().slice(0, 10));
      return;
    }

    try {
      const data = await gasGet('status');
      updateModeBadge(false);
      renderStatus(data.status);
      renderPeriodSummary(data.periodSummary);
      renderRecentLogs(data.recentLogs);
      if (!silent) showToast('スプレッドシートと同期しました');
    } catch (err) {
      updateModeBadge(true);
      const daily = getLocalDailyMap();
      renderStatus(daily[today]);
      renderPeriodSummary(computeLocalPeriodSummary(today));
      renderRecentLogs(getLocalLogs().slice(0, 10));
      if (!silent) showToast(`同期エラー: ${err.message}`, true);
    }
  }

  function setPunchButtonsDisabled(disabled) {
    [
      el.btnClockIn,
      el.btnClockOut,
      el.btnAmHalf,
      el.btnPmHalf,
      el.btnFullOff,
      el.btnOutingStart,
      el.btnOutingReturn,
    ].forEach((b) => {
      b.disabled = disabled;
    });
  }

  async function punch(type) {
    if (isBusy) return;
    isBusy = true;
    setPunchButtonsDisabled(true);

    const now = new Date();
    const settings = loadSettings();
    const resolvedLocation = await resolveLocationForPunch(type);
    manualOverrideAt = 0;

    const payload = {
      type,
      date: todayDateStr(now),
      timestamp: now.toISOString(),
      device: settings.device || detectDefaultDevice(),
      location: resolvedLocation,
    };

    const localResult = applyPunchLocally(payload);
    renderStatus(localResult.status);
    renderPeriodSummary(localResult.periodSummary);
    renderRecentLogs(localResult.recentLogs);

    const locText = resolvedLocation ? ` (${resolvedLocation})` : '';

    if (!settings.gasUrl) {
      updateModeBadge(false);
      showToast(`${localResult.recordedTime} ${TYPE_LABELS[type]}${locText} を記録しました（ローカル）`);
      isBusy = false;
      setPunchButtonsDisabled(false);
      return;
    }

    try {
      const res = await gasPost(payload);
      updateModeBadge(false);
      renderStatus(res.status);
      renderPeriodSummary(res.periodSummary);
      renderRecentLogs(res.recentLogs);
      showToast(`${res.recordedTime} ${res.recordedLabel}${locText} を記録しました`);
      if (isDesktop && window.desktopAPI.updateTrayStatus) {
        window.desktopAPI.updateTrayStatus(res.status);
      }
    } catch (err) {
      const queue = getPendingQueue();
      queue.push(payload);
      setPendingQueue(queue);
      updateModeBadge(true);
      showToast(`オフライン保存しました（後で同期）: ${err.message}`, true);
    } finally {
      isBusy = false;
      setPunchButtonsDisabled(false);
    }
  }

  async function flushPendingQueue() {
    const { gasUrl } = loadSettings();
    const queue = getPendingQueue();
    if (!gasUrl || queue.length === 0) return;

    const remaining = [];
    let syncedCount = 0;

    for (let i = 0; i < queue.length; i++) {
      try {
        await gasPost(queue[i]);
        syncedCount++;
      } catch {
        remaining.push(...queue.slice(i));
        break;
      }
    }

    setPendingQueue(remaining);
    if (syncedCount > 0) {
      showToast(`${syncedCount} 件の未同期打刻を送信しました`);
      await refreshStatus(true);
    } else if (remaining.length > 0) {
      showToast('同期できませんでした。接続を確認してください', true);
    }
  }

  function toggleSettings(forceState) {
    const willOpen = typeof forceState === 'boolean'
      ? forceState
      : el.settingsPanel.classList.contains('hidden');
    el.settingsPanel.classList.toggle('hidden', !willOpen);
    el.settingsBtn.classList.toggle('active', willOpen);
    if (isDesktop && window.desktopAPI.setExpanded) {
      window.desktopAPI.setExpanded(willOpen);
    }
  }

  function exportLocalCsv() {
    const logs = getLocalLogs();
    if (logs.length === 0) {
      showToast('出力する記録がありません', true);
      return;
    }
    const header = ['日付', '時刻', '種別', '場所', '端末', 'タイムスタンプ'];
    const rows = logs.map((r) => [r.date, r.time, r.label, r.meta || '', r.device, r.timestamp]);
    const csv = '\uFEFF' + [header, ...rows]
      .map((cols) => cols.map((c) => `"${String(c || '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `attendance_${todayDateStr()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function setupDesktopIntegration() {
    if (!isDesktop) {
      document.body.classList.add('is-browser');
      return;
    }

    el.pinBtn.classList.remove('hidden');
    el.hideBtn.classList.remove('hidden');
    el.desktopOpts.classList.remove('hidden');
    el.wifiField.classList.remove('hidden');

    const state = await window.desktopAPI.getState();
    el.pinBtn.classList.toggle('active', Boolean(state.alwaysOnTop));
    el.alwaysOnTopCheck.checked = Boolean(state.alwaysOnTop);
    el.autoLaunchCheck.checked = Boolean(state.autoLaunch);

    el.pinBtn.addEventListener('click', async () => {
      const next = await window.desktopAPI.toggleAlwaysOnTop();
      el.pinBtn.classList.toggle('active', next);
      el.alwaysOnTopCheck.checked = next;
      showToast(next ? '常に最前面に表示: ON' : '常に最前面に表示: OFF');
    });

    el.hideBtn.addEventListener('click', () => {
      window.desktopAPI.hideWindow();
    });

    el.alwaysOnTopCheck.addEventListener('change', async () => {
      const next = await window.desktopAPI.setAlwaysOnTop(el.alwaysOnTopCheck.checked);
      el.pinBtn.classList.toggle('active', next);
    });

    el.autoLaunchCheck.addEventListener('change', async () => {
      await window.desktopAPI.setAutoLaunch(el.autoLaunchCheck.checked);
      showToast(el.autoLaunchCheck.checked ? 'PC起動時の自動起動: ON' : 'PC起動時の自動起動: OFF');
    });

    el.detectWifiBtn.addEventListener('click', async () => {
      if (!window.desktopAPI.getCurrentWifiSsid) return;
      const ssid = await window.desktopAPI.getCurrentWifiSsid();
      if (!ssid) {
        showToast('Wi-Fi SSIDを取得できませんでした（有線または権限未許可）', true);
        return;
      }
      const existing = parseCsvList(el.companySsidsInput.value);
      if (!existing.includes(ssid)) existing.push(ssid);
      el.companySsidsInput.value = existing.join(', ');
      showToast(`Wi-Fi取得: ${ssid}`);
    });

    window.desktopAPI.onTrayPunch((type) => {
      punch(type);
    });

    window.desktopAPI.onAlwaysOnTopChanged((val) => {
      el.pinBtn.classList.toggle('active', val);
      el.alwaysOnTopCheck.checked = val;
    });
  }

  function bindEvents() {
    [
      el.btnClockIn,
      el.btnClockOut,
      el.btnAmHalf,
      el.btnPmHalf,
      el.btnFullOff,
      el.btnOutingStart,
      el.btnOutingReturn,
    ].forEach((btn) => {
      btn.addEventListener('click', () => punch(btn.dataset.type));
    });

    el.locationToggleBtn.addEventListener('click', () => {
      const next = manualLocation === '会社' ? '外出先' : '会社';
      manualOverrideAt = Date.now();
      renderLocationPill(next);
      showToast(`次の打刻場所を「${next}」に設定しました`);
    });

    el.refreshBtn.addEventListener('click', () => refreshStatus(false));
    el.settingsBtn.addEventListener('click', () => toggleSettings());
    el.closeSettingsBtn.addEventListener('click', () => toggleSettings(false));
    el.retrySyncBtn.addEventListener('click', () => flushPendingQueue());
    el.exportCsvBtn.addEventListener('click', exportLocalCsv);

    el.detectIpBtn.addEventListener('click', async () => {
      el.detectIpBtn.disabled = true;
      const ip = await fetchPublicIp(3000);
      el.detectIpBtn.disabled = false;
      if (!ip) {
        showToast('グローバルIPの取得に失敗しました', true);
        return;
      }
      const existing = parseCsvList(el.companyIpsInput.value);
      if (!existing.includes(ip)) existing.push(ip);
      el.companyIpsInput.value = existing.join(', ');
      showToast(`現在のIPを追加しました: ${ip}`);
    });

    el.settingsForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const next = {
        gasUrl: el.gasUrlInput.value.trim(),
        token: el.tokenInput.value.trim(),
        device: el.deviceInput.value.trim() || detectDefaultDevice(),
        autoDetectLocation: Boolean(el.autoDetectLocationCheck.checked),
        companyIps: el.companyIpsInput.value.trim(),
        companySsids: el.companySsidsInput.value.trim(),
      };
      saveSettings(next);
      updateModeBadge(false);
      showToast('設定を保存しました');
      await refreshStatus(true);
    });

    el.testConnBtn.addEventListener('click', async () => {
      const temp = {
        gasUrl: el.gasUrlInput.value.trim(),
        token: el.tokenInput.value.trim(),
        device: el.deviceInput.value.trim() || detectDefaultDevice(),
        autoDetectLocation: Boolean(el.autoDetectLocationCheck.checked),
        companyIps: el.companyIpsInput.value.trim(),
        companySsids: el.companySsidsInput.value.trim(),
      };
      saveSettings(temp);
      if (!temp.gasUrl) {
        showToast('GASウェブアプリURLを入力してください', true);
        return;
      }
      try {
        const res = await gasGet('ping');
        showToast(`接続成功: ${res.spreadsheetName || 'OK'} (Ver ${res.version || '1.0'})`);
        updateModeBadge(false);
      } catch (err) {
        showToast(`接続失敗: ${err.message}`, true);
      }
    });

    el.copyShareUrlBtn.addEventListener('click', async () => {
      const gasUrl = el.gasUrlInput.value.trim();
      const token = el.tokenInput.value.trim();
      const companyIps = el.companyIpsInput.value.trim();
      if (!gasUrl) {
        showToast('先にGAS URLを入力してください', true);
        return;
      }
      const base = window.location.protocol.startsWith('http')
        ? `${window.location.origin}${window.location.pathname}`
        : 'https://あなたのWeb公開URL/';
      const params = new URLSearchParams();
      params.set('gasUrl', gasUrl);
      if (token) params.set('token', token);
      if (companyIps) params.set('companyIps', companyIps);
      const shareUrl = `${base}#${params.toString()}`;
      try {
        await navigator.clipboard.writeText(shareUrl);
        showToast('設定入り共有URLをコピーしました');
      } catch {
        prompt('スマホで開く共有URL:', shareUrl);
      }
    });

    el.saveWebhookBtn.addEventListener('click', async () => {
      const { gasUrl } = loadSettings();
      if (!gasUrl) {
        showToast('先にGASウェブアプリURLを保存してください', true);
        return;
      }
      const webhookUrl = el.chatWebhookInput.value.trim();
      try {
        const res = await gasPost({ action: 'save_webhook', webhookUrl });
        showToast(res.message || '通知先を保存しました');
      } catch (err) {
        showToast(`保存エラー: ${err.message}`, true);
      }
    });

    el.runReconcileBtn.addEventListener('click', async () => {
      const { gasUrl } = loadSettings();
      if (!gasUrl) {
        showToast('先にGASウェブアプリURLを保存してください', true);
        return;
      }
      el.runReconcileBtn.disabled = true;
      try {
        const res = await gasPost({ action: 'reconcile_gmail' });
        showToast(res.message || '突合を実行しました');
      } catch (err) {
        showToast(`突合エラー: ${err.message}`, true);
      } finally {
        el.runReconcileBtn.disabled = false;
      }
    });

    el.runForgottenCheckBtn.addEventListener('click', async () => {
      const { gasUrl } = loadSettings();
      if (!gasUrl) {
        showToast('先にGASウェブアプリURLを保存してください', true);
        return;
      }
      el.runForgottenCheckBtn.disabled = true;
      try {
        const res = await gasPost({ action: 'check_forgotten' });
        showToast(res.message || '打刻忘れチェックを実行しました');
      } catch (err) {
        showToast(`チェックエラー: ${err.message}`, true);
      } finally {
        el.runForgottenCheckBtn.disabled = false;
      }
    });

    window.addEventListener('online', () => {
      updateModeBadge(false);
      flushPendingQueue();
    });

    window.addEventListener('offline', () => {
      updateModeBadge(true);
    });
  }

  function registerServiceWorker() {
    if (!isDesktop && 'serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  async function init() {
    const punchOnLaunch = absorbUrlConfig();
    const settings = loadSettings();
    el.gasUrlInput.value = settings.gasUrl;
    el.tokenInput.value = settings.token;
    el.deviceInput.value = settings.device;
    el.autoDetectLocationCheck.checked = settings.autoDetectLocation;
    el.companyIpsInput.value = settings.companyIps;
    el.companySsidsInput.value = settings.companySsids;

    updateClock();
    setInterval(updateClock, 1000);

    await setupDesktopIntegration();
    bindEvents();
    registerServiceWorker();
    renderPendingBanner();
    await refreshStatus(true);
    await flushPendingQueue();

    if (punchOnLaunch && TYPE_LABELS[punchOnLaunch]) {
      await punch(punchOnLaunch);
    }
  }

  init();
})();

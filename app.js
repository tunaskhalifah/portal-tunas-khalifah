(() => {
  const DAYS = ['Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat'];
  const TOKEN_KEY = 'tkis.web.token';

  const cfg = window.TKIS_CONFIG || {};
  const SUPABASE_URL = String(cfg.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const SUPABASE_ANON_KEY = String(cfg.SUPABASE_ANON_KEY || '').trim();
  const isConfigured =
    SUPABASE_URL.startsWith('https://') &&
    !SUPABASE_URL.includes('GANTI-DENGAN') &&
    SUPABASE_ANON_KEY.length > 20 &&
    !SUPABASE_ANON_KEY.includes('GANTI-DENGAN');

  const state = {
    token: null,
    user: null,
    profil: null,
    tarikh: todayMY(),
    slots: [],
    rujukan: { guru: [], kelas: [] },
    myDay: currentWeekdayMY(),
    allDay: 'Semua',
  };

  const $ = (id) => document.getElementById(id);

  function todayMY() {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }).format(new Date());
  }

  function currentWeekdayMY() {
    const map = { Mon: 'Isnin', Tue: 'Selasa', Wed: 'Rabu', Thu: 'Khamis', Fri: 'Jumaat' };
    const wd = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'Asia/Kuala_Lumpur' }).format(new Date());
    return map[wd] || 'Isnin';
  }

  function getSavedToken() {
    return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) || '';
  }

  function saveToken(token, remember) {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    if (remember) localStorage.setItem(TOKEN_KEY, token);
    else sessionStorage.setItem(TOKEN_KEY, token);
  }

  function clearToken() {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  async function callFn(name, payload) {
    if (!isConfigured) {
      throw new Error('Fail config.js belum diisi dengan SUPABASE_URL dan SUPABASE_ANON_KEY.');
    }
    const bodyData = {
      ...(payload || {}),
      action: name === 'tkis-jadual' ? 'jadual' : (payload?.action || 'login'),
    };
    const res = await fetch(`${SUPABASE_URL}/functions/v1/smooth-handler`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      },
      body: JSON.stringify(bodyData),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.ok === false) {
      throw new Error(data.message || `Ralat pelayan (HTTP ${res.status})`);
    }
    return data;
  }

  function showLogin(msg = '') {
    $('appView').hidden = true;
    $('loginView').hidden = false;
    const box = $('loginMsg');
    if (msg) {
      box.textContent = msg;
      box.hidden = false;
    } else {
      box.hidden = true;
    }
  }

  function showApp() {
    $('loginView').hidden = true;
    $('appView').hidden = false;
    $('userGreeting').textContent = `${state.user.name} (${state.user.id})`;
    $('roleBadges').innerHTML = (state.user.roles || [])
      .map((r) => `<span class="badge">${esc(r)}</span>`)
      .join('');
    $('tarikhInput').value = state.tarikh;
  }

  function renderPills(containerId, items, activeVal, onPick) {
    const el = $(containerId);
    el.innerHTML = items
      .map((d) => `<button type="button" class="pill ${d === activeVal ? 'active' : ''}" data-val="${esc(d)}">${esc(d)}</button>`)
      .join('');
    el.querySelectorAll('.pill').forEach((btn) => {
      btn.addEventListener('click', () => onPick(btn.dataset.val));
    });
  }

  function renderStats() {
    const myId = String(state.user?.id_guru || '').trim();
    const mySlots = myId ? state.slots.filter((s) => s.id_guru === myId) : [];
    const todayName = currentWeekdayMY();
    const myToday = mySlots.filter((s) => String(s.hari).toLowerCase() === todayName.toLowerCase());
    $('statMySlots').textContent = myId ? mySlots.length : 'Tiada ID Guru';
    $('statTodaySlots').textContent = myId ? myToday.length : '-';
    $('statAllSlots').textContent = state.slots.length;
  }

  function renderMySchedule() {
    renderPills('myDayPills', ['Semua', ...DAYS], state.myDay, (val) => {
      state.myDay = val;
      renderMySchedule();
    });

    const wrap = $('myScheduleWrap');
    const myId = String(state.user?.id_guru || '').trim();
    if (!myId) {
      wrap.innerHTML = '<div class="empty-box">Akaun ini tiada ID Guru terpaut. Gunakan tab <strong>Jejak Guru (Sekolah)</strong> untuk melihat jadual keseluruhan.</div>';
      return;
    }

    const list = state.slots.filter(
      (s) => s.id_guru === myId && (state.myDay === 'Semua' || String(s.hari).toLowerCase() === state.myDay.toLowerCase())
    );

    if (!list.length) {
      wrap.innerHTML = `<div class="empty-box">Tiada slot jadual untuk hari <strong>${esc(state.myDay)}</strong> pada tarikh ${esc(state.tarikh)}.</div>`;
      return;
    }

    wrap.innerHTML = list
      .map(
        (s) => `
      <article class="slot-card">
        <div class="slot-time">${esc(s.hari)}<br>${esc(s.masa_mula)} – ${esc(s.masa_tamat)}</div>
        <div class="slot-main">
          <div class="slot-title">${esc(s.nama_subjek || s.aktiviti || 'Aktiviti')}</div>
          <div class="slot-sub">${esc(s.aktiviti)}${s.lokasi ? ' · Lokasi: ' + esc(s.lokasi) : ''}</div>
        </div>
        <span class="slot-tag">${esc(s.nama_kelas || '-')}</span>
      </article>`
      )
      .join('');
  }

  function populateFilters() {
    const guruSel = $('filterGuru');
    const kelasSel = $('filterKelas');
    const prevGuru = guruSel.value;
    const prevKelas = kelasSel.value;

    guruSel.innerHTML =
      '<option value="">Semua Guru</option>' +
      (state.rujukan.guru || [])
        .map((g) => `<option value="${esc(g.id)}">${esc(g.nama)}${g.inisial ? ' (' + esc(g.inisial) + ')' : ''}</option>`)
        .join('');

    kelasSel.innerHTML =
      '<option value="">Semua Kelas</option>' +
      (state.rujukan.kelas || [])
        .map((k) => `<option value="${esc(k.id)}">${esc(k.nama)}</option>`)
        .join('');

    guruSel.value = prevGuru;
    kelasSel.value = prevKelas;
  }

  function renderAllSchedule() {
    renderPills('allDayPills', ['Semua', ...DAYS], state.allDay, (val) => {
      state.allDay = val;
      renderAllSchedule();
    });

    const fGuru = $('filterGuru').value;
    const fKelas = $('filterKelas').value;
    const q = $('filterSearch').value.trim().toLowerCase();

    const filtered = state.slots.filter((s) => {
      if (state.allDay !== 'Semua' && String(s.hari).toLowerCase() !== state.allDay.toLowerCase()) return false;
      if (fGuru && s.id_guru !== fGuru) return false;
      if (fKelas && s.id_kelas !== fKelas) return false;
      if (q) {
        const hay = `${s.nama_subjek} ${s.aktiviti} ${s.nama_guru} ${s.nama_kelas} ${s.lokasi}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const tbody = $('allScheduleBody');
    if (!filtered.length) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#5a7188;padding:28px;">Tiada slot sepadan dengan tapisan dipilih.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered
      .map(
        (s) => `
      <tr>
        <td>${esc(s.hari)}</td>
        <td><strong>${esc(s.masa_mula)}–${esc(s.masa_tamat)}</strong></td>
        <td>${esc(s.nama_kelas || '-')}</td>
        <td>${esc(s.nama_subjek || s.aktiviti || '-')}</td>
        <td>${esc(s.nama_guru || '-')}</td>
        <td>${esc(s.lokasi || '-')}</td>
      </tr>`
      )
      .join('');
  }

  function renderProfile() {
    const u = state.user || {};
    const p = state.profil || {};
    const rows = [
      ['Nama Penuh', p.nama_penuh || u.name || '-'],
      ['ID Pengguna (SPS)', u.id || '-'],
      ['ID Guru', u.id_guru || '-'],
      ['Peranan Aktif', (u.roles || []).join(', ') || '-'],
      ['Jawatan', p.jawatan || '-'],
      ['Bidang Kepakaran', p.bidang_kepakaran || '-'],
      ['E-mel', p.emel || '-'],
      ['No. Telefon', p.no_telefon || '-'],
    ];
    $('profileGrid').innerHTML = rows
      .map(([k, v]) => `<div class="profile-item"><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`)
      .join('');
  }

  async function loadJadual() {
    $('appError').hidden = true;
    $('syncInfo').textContent = 'Memuatkan jadual dari Supabase...';
    try {
      const data = await callFn('tkis-jadual', { token: state.token, tarikh: state.tarikh });
      state.slots = data.slots || [];
      state.profil = data.profil || null;
      state.rujukan = data.rujukan || { guru: [], kelas: [] };
      $('syncInfo').textContent = `${state.slots.length} slot aktif pada ${data.tarikh}`;
      populateFilters();
      renderStats();
      renderMySchedule();
      renderAllSchedule();
      renderProfile();
    } catch (err) {
      if (String(err.message).toLowerCase().includes('sesi')) {
        clearToken();
        showLogin(err.message);
        return;
      }
      $('appError').textContent = err.message;
      $('appError').hidden = false;
      $('syncInfo').textContent = 'Gagal memuatkan jadual.';
    }
  }

  // Event listeners
  $('togglePw').addEventListener('click', () => {
    const inp = $('pw');
    const isPw = inp.type === 'password';
    inp.type = isPw ? 'text' : 'password';
    $('togglePw').textContent = isPw ? 'Sorok' : 'Lihat';
  });

  $('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('loginBtn');
    const msg = $('loginMsg');
    msg.hidden = true;
    btn.disabled = true;
    btn.textContent = 'Mengesahkan...';
    try {
      const res = await callFn('tkis-auth', {
        action: 'login',
        id: $('uid').value.trim(),
        password: $('pw').value,
      });
      state.token = res.token;
      state.user = res.user;
      saveToken(res.token, $('rememberMe').checked);
      $('pw').value = '';
      showApp();
      await loadJadual();
    } catch (err) {
      msg.textContent = err.message;
      msg.hidden = false;
    } finally {
      btn.disabled = false;
      btn.textContent = 'Log Masuk →';
    }
  });

  $('logoutBtn').addEventListener('click', async () => {
    const tk = state.token;
    clearToken();
    state.token = null;
    state.user = null;
    showLogin('');
    if (tk) {
      try { await callFn('tkis-auth', { action: 'logout', token: tk }); } catch (_) {}
    }
  });

  document.querySelectorAll('.nav-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.nav-tab').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      const target = tab.dataset.tab;
      document.querySelectorAll('.tab-panel').forEach((p) => {
        p.hidden = p.id !== `tab-${target}`;
      });
    });
  });

  $('tarikhInput').addEventListener('change', () => {
    if ($('tarikhInput').value) {
      state.tarikh = $('tarikhInput').value;
      loadJadual();
    }
  });
  $('refreshBtn').addEventListener('click', loadJadual);
  $('filterGuru').addEventListener('change', renderAllSchedule);
  $('filterKelas').addEventListener('change', renderAllSchedule);
  $('filterSearch').addEventListener('input', renderAllSchedule);

  // Boot
  (async function init() {
    if (!isConfigured) $('configWarn').hidden = false;
    const saved = getSavedToken();
    if (!saved || !isConfigured) {
      showLogin();
      return;
    }
    try {
      const res = await callFn('tkis-auth', { action: 'me', token: saved });
      state.token = saved;
      state.user = res.user;
      showApp();
      await loadJadual();
    } catch (_) {
      clearToken();
      showLogin();
    }
  })();
})();

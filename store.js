/**
 * Wiaje — login con Google y conexión con la planilla.
 *
 * Planilla "Wiaje":
 *  - Pestaña "Tareas", una fila por tarea:
 *    A ID · B Lista · C Tarea · D Para cuándo (AAAA-MM-DD) · E Nota · F Hecha · G Hecha el · H Actualizado (ms)
 *  - Pestaña "Viaje": B1 Destino · B2 Ida · B3 Vuelta · B4 Actualizado (ms) · B5 Nombre del viaje
 *  - Pestaña "Horarios", uno por fila:
 *    A ID · B Tipo · C Qué · D Fecha (AAAA-MM-DD) · E Hora (HH:MM) · F Lugar · G Nota · H Tarea (ID) · I Actualizado (ms) · J Llega (HH:MM)
 *
 * El login es el mismo de WASTOS y Witácora (mismo sitio, mismo cliente, misma clave `mf_token`):
 * si entrás en una, las otras quedan abiertas durante una hora.
 * Además de la ventana de Google, Wiaje puede entrar por redirección (sin ventana), para los
 * navegadores que no dejan abrir ventanas. Para eso, https://guadiazul.github.io/wiaje/ tiene que
 * estar en "URI de redireccionamiento autorizados" del cliente OAuth en Google Cloud.
 */
(function () {
  const SCOPE = 'https://www.googleapis.com/auth/spreadsheets';
  const BASE = 'https://sheets.googleapis.com/v4/spreadsheets/';
  const enc = encodeURIComponent;
  const sid = () => CONFIG.SPREADSHEET_ID;

  /* ================= LOGIN ================= */
  let token = null, tokenExp = 0, tokenClient = null, esperando = null;

  function guardarToken(t, segs) {
    token = t; tokenExp = Date.now() + (Number(segs) || 3600) * 1000;
    try { localStorage.setItem('mf_token', JSON.stringify({ token: token, exp: tokenExp })); } catch (e) {}
  }
  function leerToken() {
    try {
      const t = JSON.parse(localStorage.getItem('mf_token') || 'null');
      if (t && t.exp > Date.now() + 60000) { token = t.token; tokenExp = t.exp; return true; }
    } catch (e) {}
    return false;
  }

  // Vuelta de la redirección: el token viene en la dirección (#access_token=…)
  let errorRedir = '';
  (function () {
    const h = location.hash.slice(1);
    if (!h) return;
    const p = new URLSearchParams(h);
    if (p.get('state') !== 'wiaje') return;
    if (p.get('access_token')) guardarToken(p.get('access_token'), p.get('expires_in'));
    else if (p.get('error')) errorRedir = p.get('error') === 'access_denied' ? 'No diste permiso a Google' : 'No se pudo iniciar sesión';
    history.replaceState(null, '', location.pathname + location.search);
  })();
  leerToken();

  function initAuth() {
    if (tokenClient || !window.google || !google.accounts) return !!tokenClient;
    tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: CONFIG.CLIENT_ID,
      scope: SCOPE,
      callback: function (r) {
        const p = esperando; esperando = null;
        if (r.error) { if (p) p.rej(new Error(r.error)); return; }
        guardarToken(r.access_token, r.expires_in);
        if (p) p.res(token);
      },
      error_callback: function (err) {
        const p = esperando; esperando = null;
        const t = err && err.type;
        if (t === 'popup_failed_to_open') { redireccion(); return; }
        if (p) p.rej(new Error(t === 'popup_closed' ? 'Cerraste la ventana de Google' : 'No se pudo iniciar sesión'));
      },
    });
    return true;
  }
  // Entra sin ventana: va a Google y vuelve a Wiaje con el token
  function redireccion() {
    const vuelta = location.origin + location.pathname;
    location.href = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
      client_id: CONFIG.CLIENT_ID, redirect_uri: vuelta, response_type: 'token',
      scope: SCOPE, include_granted_scopes: 'true', state: 'wiaje', prompt: 'select_account',
    });
  }
  // Se llama desde un toque. Si el navegador no deja abrir la ventana, pasa a la redirección.
  function login() {
    if (!initAuth()) { redireccion(); return new Promise(() => {}); }
    return new Promise(function (res, rej) {
      esperando = { res: res, rej: rej };
      tokenClient.requestAccessToken({ prompt: '' });
    });
  }
  function logueado() { if (!token || tokenExp <= Date.now() + 30000) leerToken(); return !!token && tokenExp > Date.now() + 30000; }
  function logout() {
    try { if (token && window.google && google.accounts) google.accounts.oauth2.revoke(token, function () {}); } catch (e) {}
    token = null; tokenExp = 0; try { localStorage.removeItem('mf_token'); } catch (e) {}
  }

  /* ================= HTTP ================= */
  class AuthError extends Error { constructor() { super('Tenés que volver a entrar con Google'); this.auth = true; } }
  async function req(method, url, body) {
    if (!logueado()) throw new AuthError();
    const r = await fetch(url, {
      method: method,
      headers: Object.assign({ Authorization: 'Bearer ' + token }, body ? { 'Content-Type': 'application/json' } : {}),
      body: body ? JSON.stringify(body) : undefined,
    });
    if (r.status === 401) { token = null; try { localStorage.removeItem('mf_token'); } catch (e) {} throw new AuthError(); }
    if (!r.ok) {
      let msg = 'Error ' + r.status;
      try { const j = await r.json(); msg = (j.error && j.error.message) || msg; } catch (e) {}
      if (r.status === 403) msg = 'Tu cuenta no tiene permiso sobre la planilla (' + msg + ')';
      throw new Error(msg);
    }
    return r.status === 204 ? {} : r.json();
  }

  /* ================= FILAS ================= */
  const si = v => v === true || /^(true|verdadero|si|sí|1|x)$/i.test(String(v == null ? '' : v).trim());
  const txt = v => String(v == null ? '' : v).trim();
  function fecha(v) {
    // Acepta AAAA-MM-DD, DD/MM/AAAA o el número de serie de la planilla
    if (v === '' || v == null) return '';
    if (typeof v === 'number') { const d = new Date(Date.UTC(1899, 11, 30) + v * 864e5); return d.toISOString().slice(0, 10); }
    const s = txt(v);
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
    if (m) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    return '';
  }
  const pad = n => String(n).padStart(2, '0');
  function hora(v) {
    // Acepta 13:00, 13.00, 13 h, 1:05 PM o la fracción de día de la planilla
    if (v === '' || v == null) return '';
    if (typeof v === 'number') { const m = Math.round((v % 1) * 1440); return pad(Math.floor(m / 60)) + ':' + pad(m % 60); }
    const m = txt(v).toLowerCase().match(/^(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|h|hs)?/);
    if (!m) return '';
    let hh = Number(m[1]); const mm = Number(m[2] || 0);
    if (m[3] === 'pm' && hh < 12) hh += 12; if (m[3] === 'am' && hh === 12) hh = 0;
    return hh < 24 && mm < 60 ? pad(hh) + ':' + pad(mm) : '';
  }
  function legible(ms) { if (!ms) return ''; const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; }

  async function cargar() {
    const j = await req('GET', BASE + sid() + '/values:batchGet?ranges=' + enc('Tareas!A2:H') + '&ranges=' + enc('Viaje!B1:B5') + '&ranges=' + enc('Horarios!A2:J') + '&valueRenderOption=UNFORMATTED_VALUE');
    const [rt, rv, rh] = j.valueRanges || [];
    const tasks = (rt.values || []).filter(r => r && txt(r[2])).map(r => ({
      id: txt(r[0]), cat: txt(r[1]), t: txt(r[2]), d: fecha(r[3]), n: txt(r[4]),
      done: si(r[5]), doneAt: r[6] ? (Date.parse(txt(r[6]).replace(' ', 'T')) || null) : null, u: Number(r[7]) || 0,
    }));
    const v = (rv && rv.values) || [];
    const trip = { dest: txt(v[0] && v[0][0]), start: fecha(v[1] && v[1][0]), end: fecha(v[2] && v[2][0]), u: Number(v[3] && v[3][0]) || 0, name: txt(v[4] && v[4][0]) };
    const hor = ((rh && rh.values) || []).filter(r => r && txt(r[2])).map(r => ({
      id: txt(r[0]), tipo: txt(r[1]), t: txt(r[2]), d: fecha(r[3]), h: hora(r[4]), l: txt(r[5]), n: txt(r[6]), task: txt(r[7]), u: Number(r[8]) || 0, ll: hora(r[9]),
    }));
    return { tasks, trip, hor };
  }

  // Escribe todo de nuevo (son pocas filas): borra las tareas y vuelve a cargarlas.
  async function guardarTodo(tasks, trip, hor) {
    const filas = tasks.map(t => [t.id, t.cat, t.t, t.d || '', t.n || '', !!t.done, legible(t.doneAt), String(t.u || 0)]);
    const filasH = (hor || []).map(h => [h.id, h.tipo, h.t, h.d || '', h.h || '', h.l || '', h.n || '', h.task || '', String(h.u || 0), h.ll || '']);
    await req('POST', BASE + sid() + '/values:batchClear', { ranges: ['Tareas!A2:H', 'Horarios!A2:J'] });
    await req('POST', BASE + sid() + '/values:batchUpdate', {
      valueInputOption: 'RAW',
      data: [
        { range: 'Tareas!A2', values: filas.length ? filas : [['']] },
        { range: 'Viaje!B1:B5', values: [[trip.dest], [trip.start], [trip.end], [String(trip.u || 0)], [trip.name || '']] },
        { range: 'Horarios!A2', values: filasH.length ? filasH : [['']] },
      ],
    });
  }

  const urlPlanilla = () => 'https://docs.google.com/spreadsheets/d/' + sid() + '/edit';

  window.Store = { login, redireccion, logueado, logout, cargar, guardarTodo, urlPlanilla, errorRedir: () => errorRedir };
})();

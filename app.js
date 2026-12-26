(() => {
  const $ = (id) => document.getElementById(id);

  // Base de l'API : relative sur le serveur (funnel/local), absolue depuis GitHub Pages.
  const API =
    location.hostname.endsWith('github.io')
      ? 'https://che-mini-pc.tailca7b67.ts.net'
      : '';
  const STORAGE_KEY = 'bl_access_code';

  /*------------------------------ Portail ------------------------------*/
  const gate = $('gate');
  const site = $('site');
  const gateForm = $('gate-form');
  const gateInput = $('gate-code');
  const gateError = $('gate-error');

  function openSite() {
    gate.hidden = true;
    gate.style.display = 'none';
    site.hidden = false;
    document.body.classList.remove('locked');
    loadBookings();
  }

  function code() {
    return localStorage.getItem(STORAGE_KEY) || '';
  }

  async function checkCode(candidate) {
    try {
      const res = await fetch(`${API}/api/check`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Access-Code': candidate },
        body: '{}',
      });
      return res.ok;
    } catch (e) {
      return false;
    }
  }

  gateForm.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    gateError.hidden = true;
    const val = gateInput.value.trim();
    if (!val) return;
    const btn = $('gate-submit');
    btn.disabled = true;
    btn.textContent = 'Vérification…';
    const ok = await checkCode(val);
    btn.disabled = false;
    btn.textContent = 'Entrer';
    if (ok) {
      localStorage.setItem(STORAGE_KEY, val);
      openSite();
    } else {
      gateError.hidden = false;
      gateInput.select();
    }
  });

  document.body.classList.add('locked');

  if (code()) {
    // Revalide silencieusement au chargement (le code a pu changer).
    checkCode(code()).then((ok) => {
      if (ok) openSite();
    });
  }

  /*------------------------------ Réservation ------------------------------*/
  const form = $('booking-form');
  const startEl = $('start');
  const endEl = $('end');
  const statusBox = $('status');
  const statusText = $('status-text');
  const submitBtn = $('submit');
  const counter = $('counter');
  const nightsTotal = $('nights-total');
  const nightsRestricted = $('nights-restricted');
  const bookedList = $('booked-list');

  let state = { ok: false };

  $('year').textContent = new Date().getFullYear();

  const today = new Date();
  const iso = (d) => d.toISOString().slice(0, 10);
  startEl.min = iso(today);
  endEl.min = iso(today);

  const fmt = (s) => {
    const d = new Date(s + 'T12:00:00');
    return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  function headers(extra) {
    return Object.assign({ 'X-Access-Code': code() }, extra || {});
  }

  function setStatus(msg, kind) {
    statusText.textContent = msg;
    statusBox.dataset.state = kind || 'idle';
  }

  function localCount(startS, endS) {
    if (!startS || !endS) return null;
    const s = new Date(startS + 'T12:00:00');
    const e = new Date(endS + 'T12:00:00');
    if (e <= s) return null;
    let total = 0, restricted = 0;
    for (let d = new Date(s); d < e; d.setDate(d.getDate() + 1)) {
      total++;
      const m = d.getMonth() + 1;
      if (m === 7 || m === 8) restricted++;
    }
    return { total, restricted };
  }

  function refreshCounter() {
    const c = localCount(startEl.value, endEl.value);
    if (!c) {
      counter.hidden = true;
      return null;
    }
    counter.hidden = false;
    nightsTotal.textContent = c.total;
    nightsRestricted.textContent = c.restricted;
    nightsRestricted.style.color = c.restricted > 14 ? '#c65a48' : '';
    return c;
  }

  async function checkAvailability() {
    const start = startEl.value;
    const end = endEl.value;
    state.ok = false;
    submitBtn.disabled = true;
    const c = refreshCounter();

    if (!start || !end) {
      setStatus('Sélectionnez vos dates d’arrivée et de départ.', 'idle');
      return;
    }
    if (c && c.total <= 0) {
      setStatus('La date de départ doit être après la date d’arrivée.', 'err');
      return;
    }
    if (c && c.restricted > 14) {
      setStatus(`En juillet–août, maximum 14 nuits consécutives — ce séjour en compte ${c.restricted}.`, 'err');
      return;
    }

    setStatus('Vérification des disponibilités…', 'load');
    try {
      const res = await fetch(`${API}/api/availability?start=${start}&end=${end}`, {
        headers: headers(),
      });
      const data = await res.json();
      if (!data.available) {
        setStatus(data.error || 'Ces dates ne sont pas disponibles.', 'err');
        return;
      }
      state.ok = true;
      submitBtn.disabled = false;
      let msg = `Disponible — ${data.nights} nuit${data.nights > 1 ? 's' : ''}`;
      if (data.restricted_nights > 0) {
        msg += ` (dont ${data.restricted_nights} en juillet–août)`;
      }
      setStatus(msg + '.', 'ok');
    } catch (err) {
      setStatus('Impossible de vérifier les disponibilités. Réessayez.', 'err');
    }
  }

  async function loadBookings() {
    try {
      const res = await fetch(`${API}/api/bookings`, { headers: headers() });
      if (res.status === 401) { localStorage.removeItem(STORAGE_KEY); location.reload(); return; }
      const data = await res.json();
      bookedList.innerHTML = '';
      if (!data.bookings || !data.bookings.length) {
        const li = document.createElement('li');
        li.className = 'muted';
        li.textContent = 'Aucun séjour réservé pour le moment.';
        bookedList.appendChild(li);
        return;
      }
      for (const b of data.bookings) {
        const li = document.createElement('li');
        const left = document.createElement('span');
        left.textContent = `${fmt(b.start_date)} → ${fmt(b.end_date)}`;
        const right = document.createElement('span');
        right.textContent = `${b.nights} nuit${b.nights > 1 ? 's' : ''}`;
        li.append(left, right);
        bookedList.appendChild(li);
      }
    } catch (err) {
      bookedList.innerHTML = '<li class="muted">Liste indisponible.</li>';
    }
  }

  startEl.addEventListener('change', () => {
    if (startEl.value) {
      const minEnd = new Date(startEl.value + 'T12:00:00');
      minEnd.setDate(minEnd.getDate() + 1);
      endEl.min = iso(minEnd);
      if (endEl.value && endEl.value <= startEl.value) endEl.value = '';
    }
    checkAvailability();
  });
  endEl.addEventListener('change', checkAvailability);

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (!state.ok) return;
    const payload = {
      name: $('name').value.trim(),
      email: $('email').value.trim(),
      phone: $('phone').value.trim(),
      message: $('message').value.trim(),
      start: startEl.value,
      end: endEl.value,
    };
    submitBtn.disabled = true;
    submitBtn.textContent = 'Envoi…';
    setStatus('Enregistrement de votre réservation…', 'load');
    try {
      const res = await fetch(`${API}/api/book`, {
        method: 'POST',
        headers: headers({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setStatus(data.error || 'La réservation n’a pas abouti.', 'err');
        submitBtn.disabled = false;
        submitBtn.textContent = 'Réserver ces dates';
        return;
      }
      let done = `C’est réservé ! ${data.nights} nuit${data.nights > 1 ? 's' : ''} du ${fmt(payload.start)} au ${fmt(payload.end)}.`;
      if (data.calendar_link) done += ' L’événement est dans le calendrier.';
      else if (data.calendar_warning) done += ' (Calendrier non mis à jour — le propriétaire est prévenu.)';
      setStatus(done, 'ok');
      form.reset();
      counter.hidden = true;
      startEl.min = iso(today);
      endEl.min = iso(today);
      submitBtn.textContent = 'Réservation enregistrée ✓';
      state.ok = false;
      loadBookings();
    } catch (err) {
      setStatus('Erreur réseau. Réessayez.', 'err');
      submitBtn.disabled = false;
      submitBtn.textContent = 'Réserver ces dates';
    }
  });
})();

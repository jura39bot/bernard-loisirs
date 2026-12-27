(() => {
  const $ = (id) => document.getElementById(id);

  // Base de l'API : relative sur le serveur (funnel), absolue depuis GitHub Pages.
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
    loadGallery();
    loadStats();
    startChat();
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
    checkCode(code()).then((ok) => {
      if (ok) openSite();
    });
  }

  /*------------------------------ Calendrier ------------------------------*/
  const grid = $('cal-grid');
  const calTitle = $('cal-title');
  const pickedText = $('picked-text');
  const clearBtn = $('clear-dates');
  const startInput = $('start');
  const endInput = $('end');
  const form = $('booking-form');
  const adultsSel = $('adults');
  const childrenSel = $('children');
  const statusBox = $('status');
  const statusText = $('status-text');
  const submitBtn = $('submit');
  const counter = $('counter');
  const nightsTotal = $('nights-total');
  const nightsRestricted = $('nights-restricted');
  const bookedList = $('booked-list');

  let bookings = [];              // [{start_date, end_date, nights}]
  let selStart = null;            // 'YYYY-MM-DD'
  let selEnd = null;
  const today = new Date(); today.setHours(12, 0, 0, 0);
  let view = new Date(today.getFullYear(), today.getMonth(), 1, 12);
  let state = { ok: false };

  $('year').textContent = new Date().getFullYear();

  const iso = (d) => {
    const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), dd = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${dd}`;
  };
  const fromIso = (s) => new Date(s + 'T12:00:00');
  const fmt = (s) => fromIso(s).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const monthTitle = (d) => cap(d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }));

  function bookingOn(isoDate) {
    return bookings.find((b) => b.start_date <= isoDate && isoDate < b.end_date);
  }
  function isBooked(isoDate) {
    return !!bookingOn(isoDate);
  }
  function shortName(name) {
    const n = (name || '').trim().split(/\s+/)[0] || '';
    return n.length > 5 ? n.slice(0, 5) + '…' : n;
  }

  function isPast(isoDate) {
    return isoDate < iso(today);
  }

  function inSelection(isoDate) {
    return selStart && selEnd && isoDate >= selStart && isoDate < selEnd;
  }

  function buildCalendar() {
    calTitle.textContent = monthTitle(view);
    grid.innerHTML = '';
    const first = new Date(view.getFullYear(), view.getMonth(), 1, 12);
    const startOffset = (first.getDay() + 6) % 7; // lundi = 0
    const cellsStart = new Date(first);
    cellsStart.setDate(1 - startOffset);

    for (let i = 0; i < 42; i++) {
      const d = new Date(cellsStart);
      d.setDate(cellsStart.getDate() + i);
      const key = iso(d);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cal-day';
      btn.dataset.date = key;
      btn.textContent = d.getDate();
      if (d.getMonth() !== view.getMonth()) btn.classList.add('other');
      if (isPast(key)) btn.classList.add('past');
      const bk = bookingOn(key);
      if (bk) {
        btn.classList.add('booked');
        btn.title = 'Réservé — ' + bk.name;
        const who = document.createElement('span');
        who.className = 'who';
        who.textContent = shortName(bk.name);
        btn.appendChild(who);
      }
      if (key === iso(today)) btn.classList.add('today');
      if (key === selStart) btn.classList.add('sel-start');
      if (key === selEnd) btn.classList.add('sel-end');
      if (inSelection(key)) btn.classList.add('in-range');
      if (key === selStart || key === selEnd || inSelection(key)) btn.disabled = false;
      btn.addEventListener('click', () => pick(key));
      grid.appendChild(btn);
    }
  }

  function pick(key) {
    if (isPast(key) || isBooked(key)) return;
    if (!selStart || (selStart && selEnd)) {
      selStart = key; selEnd = null;
    } else if (key > selStart) {
      // si la plage traverse un jour réservé, on refuse
      let blocked = false;
      for (let d = fromIso(selStart); iso(d) < key; d.setDate(d.getDate() + 1)) {
        if (isBooked(iso(d))) { blocked = true; break; }
      }
      if (blocked) { selStart = key; selEnd = null; }
      else selEnd = key;
    } else if (key < selStart) {
      selStart = key; selEnd = null;
    } else {
      selEnd = null;
    }
    syncSelection();
  }

  function shaSelection() {
    startInput.value = selStart || '';
    endInput.value = selEnd || '';
  }

  function syncSelection() {
    shaSelection();
    buildCalendar();
    const c = localCount(selStart, selEnd);
    if (!selStart) {
      pickedText.textContent = 'Cliquez une date d’arrivée, puis une date de départ.';
      clearBtn.hidden = true;
    } else if (!selEnd) {
      pickedText.textContent = `Arrivée : ${fmt(selStart)} — choisissez la date de départ.`;
      clearBtn.hidden = false;
    } else {
      pickedText.textContent = `${fmt(selStart)} → ${fmt(selEnd)}`;
      clearBtn.hidden = false;
    }
    refreshCounter(c);
    checkAvailability(c);
  }

  clearBtn.addEventListener('click', () => {
    selStart = null; selEnd = null; syncSelection();
  });

  $('cal-prev').addEventListener('click', () => {
    view = new Date(view.getFullYear(), view.getMonth() - 1, 1, 12);
    buildCalendar();
  });
  $('cal-next').addEventListener('click', () => {
    view = new Date(view.getFullYear(), view.getMonth() + 1, 1, 12);
    buildCalendar();
  });

  function localCount(startS, endS) {
    if (!startS || !endS) return null;
    const s = fromIso(startS), e = fromIso(endS);
    if (e <= s) return null;
    let total = 0, restricted = 0;
    for (let d = new Date(s); d < e; d.setDate(d.getDate() + 1)) {
      total++;
      const m = d.getMonth() + 1;
      if (m === 7 || m === 8) restricted++;
    }
    return { total, restricted };
  }

  function refreshCounter(c) {
    if (!c) { counter.hidden = true; return; }
    counter.hidden = false;
    nightsTotal.textContent = c.total;
    nightsRestricted.textContent = c.restricted;
    nightsRestricted.style.color = c.restricted > 14 ? '#c65a48' : '';
  }

  function setStatus(msg, kind) {
    statusText.textContent = msg;
    statusBox.dataset.state = kind || 'idle';
  }

  function headers(extra) {
    return Object.assign({ 'X-Access-Code': code() }, extra || {});
  }

  function peopleCount() {
    return Number(adultsSel.value) + Number(childrenSel.value);
  }

  async function checkAvailability(c) {
    state.ok = false;
    submitBtn.disabled = true;
    if (peopleCount() > 8) {
      setStatus(`Maximum 8 personnes au total — ${peopleCount()} sélectionnées.`, 'err');
      return;
    }
    if (!selStart || !selEnd) {
      setStatus('Sélectionnez deux dates pour vérifier les disponibilités.', 'idle');
      return;
    }
    if (c && c.restricted > 14) {
      setStatus(`En juillet–août, maximum 14 nuits consécutives — ce séjour en compte ${c.restricted}.`, 'err');
      return;
    }
    setStatus('Vérification des disponibilités…', 'load');
    try {
      const res = await fetch(`${API}/api/availability?start=${selStart}&end=${selEnd}`, { headers: headers() });
      const data = await res.json();
      if (!data.available) {
        setStatus(data.error || 'Ces dates ne sont pas disponibles.', 'err');
        return;
      }
      state.ok = true;
      submitBtn.disabled = false;
      let msg = `Disponible — ${data.nights} nuit${data.nights > 1 ? 's' : ''}`;
      if (data.restricted_nights > 0) msg += ` (dont ${data.restricted_nights} en juillet–août)`;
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
      bookings = data.bookings || [];
      bookedList.innerHTML = '';
      if (!bookings.length) {
        const li = document.createElement('li');
        li.className = 'muted';
        li.textContent = 'Aucun séjour réservé pour le moment.';
        bookedList.appendChild(li);
      } else {
        for (const b of bookings) {
          const li = document.createElement('li');
          li.className = 'booked-row';
          const main = document.createElement('div');
          main.className = 'booked-main';
          const top = document.createElement('div');
          top.className = 'booked-top';
          const who = document.createElement('strong');
          who.textContent = b.name;
          const dates = document.createElement('span');
          dates.textContent = `${fmt(b.start_date)} → ${fmt(b.end_date)}`;
          top.append(who, dates);
          const sub = document.createElement('div');
          sub.className = 'booked-sub';
          const parts = [`${b.nights} nuit${b.nights > 1 ? 's' : ''}`,
                         `${b.adults || 0} adulte${(b.adults || 0) > 1 ? 's' : ''}`,
                         `${b.children || 0} enfant${(b.children || 0) > 1 ? 's' : ''}`];
          if (b.amount > 0) parts.push(`${Number(b.amount).toFixed(2)} €`);
          sub.textContent = parts.join(' · ');
          main.append(top, sub);
          const del = document.createElement('button');
          del.type = 'button';
          del.className = 'booked-del';
          del.title = 'Supprimer cette réservation';
          del.textContent = '✕';
          del.addEventListener('click', () => deleteBooking(b));
          li.append(main, del);
          bookedList.appendChild(li);
        }
      }
      buildCalendar();
    } catch (err) {
      bookedList.innerHTML = '<li class="muted">Liste indisponible.</li>';
      buildCalendar();
    }
  }

  function updateCapacityNote() {
    const note = $('capacity-note');
    if (note) note.hidden = Number(adultsSel.value) < 7;
  }
  adultsSel.addEventListener('change', () => { updateCapacityNote(); checkAvailability(); });
  childrenSel.addEventListener('change', () => checkAvailability());

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (!state.ok) return;
    const name = $('name').value.trim();
    if (!name) { $('name').focus(); return; }
    submitBtn.disabled = true;
    submitBtn.textContent = 'Envoi…';
    setStatus('Enregistrement de votre réservation…', 'load');
    try {
      const res = await fetch(`${API}/api/book`, {
        method: 'POST',
        headers: headers({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          name,
          adults: Number($('adults').value),
          children: Number($('children').value),
          amount: Number($('amount').value || 0),
          start: selStart,
          end: selEnd,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setStatus(data.error || 'La réservation n’a pas abouti.', 'err');
        submitBtn.disabled = false;
        submitBtn.textContent = 'Réserver ces dates';
        return;
      }
      let done = `C’est réservé pour ${name} ! ${data.nights} nuit${data.nights > 1 ? 's' : ''} du ${fmt(selStart)} au ${fmt(selEnd)}.`;
      if (data.calendar_link) done += ' L’événement est dans le calendrier.';
      else if (data.calendar_warning) done += ' (Calendrier non mis à jour — le propriétaire est prévenu.)';
      setStatus(done, 'ok');
      $('name').value = '';
      selStart = null; selEnd = null;
      shaSelection();
      counter.hidden = true;
      submitBtn.textContent = 'Réservation enregistrée ✓';
      state.ok = false;
      loadBookings();
    } catch (err) {
      setStatus('Erreur réseau. Réessayez.', 'err');
      submitBtn.disabled = false;
      submitBtn.textContent = 'Réserver ces dates';
    }
  });

  buildCalendar();

  async function deleteBooking(b) {
    const label = `${b.name} — ${fmt(b.start_date)} → ${fmt(b.end_date)}`;
    if (!window.confirm(`Supprimer la réservation ${label} ?\nL’événement du Google Agenda sera supprimé aussi.`)) return;
    try {
      const res = await fetch(`${API}/api/bookings/${b.id}`, {
        method: 'DELETE',
        headers: headers(),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        window.alert(data.error || 'Suppression impossible.');
        return;
      }
      loadBookings();
      loadStats();
    } catch (err) {
      window.alert('Erreur réseau.');
    }
  }

  /*------------------------------ Galerie ------------------------------*/
  const galleryGrid = $('gallery-grid');

  async function loadGallery() {
    try {
      const res = await fetch(`${API}/api/photos`, { headers: headers() });
      const data = await res.json();
      const photos = data.photos || [];
      galleryGrid.innerHTML = '';
      if (!photos.length) {
        galleryGrid.innerHTML = '<p class="muted">Aucune photo pour l’instant — ajoutez la première !</p>';
        return;
      }
      for (const ph of photos) {
        const fig = document.createElement('figure');
        fig.className = 'gallery-item';
        const a = document.createElement('a');
        a.href = `${API}/uploads/${ph.filename}`;
        a.target = '_blank';
        a.rel = 'noopener';
        const img = document.createElement('img');
        img.src = `${API}/uploads/${ph.thumb}`;
        img.loading = 'lazy';
        img.alt = ph.caption || 'Photo Marseillan Plage';
        a.appendChild(img);
        fig.appendChild(a);
        const cap = document.createElement('figcaption');
        cap.textContent = [ph.caption, ph.author ? `— ${ph.author}` : ''].filter(Boolean).join(' ') || 'Marseillan Plage';
        fig.appendChild(cap);
        galleryGrid.appendChild(fig);
      }
    } catch (err) {
      galleryGrid.innerHTML = '<p class="muted">Galerie indisponible.</p>';
    }
  }

  $('upload-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const file = $('photo-file').files[0];
    if (!file) return;
    const status = $('upload-status');
    const btn = $('upload-btn');
    status.textContent = 'Envoi en cours…';
    btn.disabled = true;
    const fd = new FormData();
    fd.append('photo', file);
    fd.append('caption', $('photo-caption').value.trim());
    fd.append('author', $('photo-author').value.trim());
    try {
      const res = await fetch(`${API}/api/photos`, {
        method: 'POST',
        headers: headers(),
        body: fd,
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        status.textContent = data.error || 'Échec de l’envoi.';
      } else {
        status.textContent = 'Photo ajoutée ✓';
        $('upload-form').reset();
        loadGallery();
      }
    } catch (err) {
      status.textContent = 'Erreur réseau.';
    } finally {
      btn.disabled = false;
    }
  });

  /*------------------------------ Chat ------------------------------*/
  let chatLastId = 0;
  let chatTimer = null;
  const chatBox = $('chat-messages');

  function addChatMessages(messages) {
    for (const m of messages) {
      if (m.id <= chatLastId) continue;
      chatLastId = m.id;
      const empty = chatBox.querySelector('.muted');
      if (empty) empty.remove();
      const row = document.createElement('div');
      row.className = 'chat-row';
      const who = document.createElement('span');
      who.className = 'chat-who';
      who.textContent = m.name;
      const txt = document.createElement('span');
      txt.className = 'chat-txt';
      txt.textContent = m.text;
      const when = document.createElement('time');
      when.className = 'chat-when';
      const d = new Date(m.created_at);
      when.textContent = d.toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
      row.append(who, txt, when);
      chatBox.appendChild(row);
      chatBox.scrollTop = chatBox.scrollHeight;
    }
  }

  async function pollChat() {
    try {
      const res = await fetch(`${API}/api/chat?after=${chatLastId}`, { headers: headers() });
      const data = await res.json();
      if (data.messages && data.messages.length) addChatMessages(data.messages);
    } catch (err) { /* silencieux */ }
  }

  function startChat() {
    pollChat();
    if (chatTimer) clearInterval(chatTimer);
    chatTimer = setInterval(pollChat, 5000);
  }

  $('chat-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const name = $('chat-name').value.trim();
    const text = $('chat-text').value.trim();
    if (!name || !text) return;
    const status = $('chat-status');
    status.textContent = '';
    try {
      const res = await fetch(`${API}/api/chat`, {
        method: 'POST',
        headers: headers({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ name, text }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        status.textContent = data.error || 'Message refusé.';
        return;
      }
      $('chat-text').value = '';
      // mémorise le nom pour la prochaine fois
      localStorage.setItem('bl_chat_name', name);
      addChatMessages([data]);
    } catch (err) {
      status.textContent = 'Erreur réseau.';
    }
  });

  /*------------------------------ Fréquentation ------------------------------*/
  async function loadStats() {
    const totalsEl = $('stats-totals');
    const body = $('stats-body');
    try {
      const res = await fetch(`${API}/api/stats`, { headers: headers() });
      const data = await res.json();
      const t = data.totals;
      totalsEl.innerHTML = '';
      const cards = [
        [t.bookings, 'réservations'],
        [t.nights, 'nuits réservées'],
        [t.adults, 'adultes'],
        [t.children, 'enfants'],
        [`${Number(t.amount || 0).toFixed(0)} €`, 'montant total'],
      ];
      for (const [val, label] of cards) {
        const card = document.createElement('div');
        card.className = 'stat-card';
        const strong = document.createElement('strong');
        strong.textContent = val;
        const span = document.createElement('span');
        span.textContent = label;
        card.append(strong, span);
        totalsEl.appendChild(card);
      }
      body.innerHTML = '';
      if (!data.years.length) {
        const tr = document.createElement('tr');
        const td = document.createElement('td');
        td.colSpan = 7;
        td.className = 'muted';
        td.textContent = 'Aucune réservation enregistrée.';
        tr.appendChild(td);
        body.appendChild(tr);
        return;
      }
      for (const y of data.years) {
        const tr = document.createElement('tr');
        for (const v of [y.year, y.bookings, y.nights, y.adults, y.children, y.people_nights,
                         Number(y.amount || 0).toFixed(2) + ' €']) {
          const td = document.createElement('td');
          td.textContent = v;
          tr.appendChild(td);
        }
        body.appendChild(tr);
      }
    } catch (err) {
      totalsEl.innerHTML = '';
      body.innerHTML = '<tr><td colspan="7" class="muted">Statistiques indisponibles.</td></tr>';
    }
  }

})();

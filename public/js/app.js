/**
 * ApplyTrack – frontend logic (vanilla JavaScript).
 *
 * All data comes from the Express backend via fetch(). User-provided text is
 * always inserted with textContent, never innerHTML, to avoid XSS.
 */
(() => {
  const $ = (id) => document.getElementById(id);
  const STATUS_ORDER = ['wishlist', 'applied', 'interview', 'offer', 'rejected'];
  const STATUS_LABELS = { wishlist: 'Wishlist', applied: 'Applied', interview: 'Interview', offer: 'Offer', rejected: 'Rejected' };

  let applications = [];
  let editingId = null;
  let draggedId = null;

  /** Create an element with optional class and text. */
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  /** Fetch JSON; throw an Error with the server's message on HTTP errors. */
  async function api(url, options) {
    const res = await fetch(url, options);
    if (res.status === 204) return null;
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  }
  const send = (method, url, body) => api(url, {
    method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body),
  });

  /** "2026-05-04" -> "04.05.2026" (German date format). */
  function formatDate(iso) {
    if (!iso) return '';
    const [y, m, d] = iso.split('-');
    return `${d}.${m}.${y}`;
  }

  // ------------------------------------------------------------------ board
  function renderBoard() {
    document.querySelectorAll('.column').forEach((col) => {
      const status = col.dataset.status;
      const list = col.querySelector('.cards');
      const items = applications.filter((a) => a.status === status);
      col.querySelector('.count').textContent = `(${items.length})`;
      list.replaceChildren();
      if (items.length === 0) list.append(el('li', 'muted small', 'Nothing here yet.'));
      items.forEach((a) => list.append(renderCard(a)));
    });
  }

  function renderCard(a) {
    const li = el('li', 'card');
    li.draggable = true;
    li.dataset.id = a.id;

    const main = el('button', 'card-main');
    main.type = 'button';
    main.append(el('div', 'card-title', a.position), el('div', 'card-sub', a.company),
      el('div', 'card-sub', [a.city, a.source].filter(Boolean).join(' · ')));
    main.addEventListener('click', () => openDialog(a));

    const chips = el('div', 'chips');
    if (a.followUp === 'overdue') chips.append(el('span', 'chip overdue', `Overdue ${formatDate(a.followUpDate)}`));
    else if (a.followUp === 'soon') chips.append(el('span', 'chip soon', `Follow up ${formatDate(a.followUpDate)}`));
    const docs = [a.docCv, a.docLetter, a.docCerts].filter(Boolean).length;
    if (a.status !== 'wishlist') chips.append(el('span', docs === 3 ? 'chip docs-ok' : 'chip', `Documents ${docs}/3`));

    const actions = el('div', 'card-actions');
    const idx = STATUS_ORDER.indexOf(a.status);
    const left = el('button', 'move', '←');
    const right = el('button', 'move', '→');
    left.type = right.type = 'button';
    left.setAttribute('aria-label', 'Move to the previous status');
    right.setAttribute('aria-label', 'Move to the next status');
    left.disabled = idx === 0;
    right.disabled = idx === STATUS_ORDER.length - 1;
    left.addEventListener('click', () => move(a.id, STATUS_ORDER[idx - 1]));
    right.addEventListener('click', () => move(a.id, STATUS_ORDER[idx + 1]));
    actions.append(left, right);

    li.append(main, chips, actions);
    li.addEventListener('dragstart', (e) => {
      draggedId = a.id;
      li.classList.add('dragging');
      if (e.dataTransfer) { e.dataTransfer.setData('text/plain', String(a.id)); e.dataTransfer.effectAllowed = 'move'; }
    });
    li.addEventListener('dragend', () => { li.classList.remove('dragging'); draggedId = null; });
    return li;
  }

  /** Change the status of an application on the server, then refresh. */
  async function move(id, status) {
    try {
      await send('PATCH', `/api/applications/${id}/status`, { status });
      await refresh();
    } catch (err) {
      alert(err.message);
    }
  }

  // Drag and drop between columns
  document.querySelectorAll('.column').forEach((col) => {
    col.addEventListener('dragover', (e) => { if (draggedId !== null) { e.preventDefault(); col.classList.add('drop'); } });
    col.addEventListener('dragleave', () => col.classList.remove('drop'));
    col.addEventListener('drop', (e) => {
      e.preventDefault();
      col.classList.remove('drop');
      const app = applications.find((a) => a.id === draggedId);
      if (app && app.status !== col.dataset.status) move(app.id, col.dataset.status);
    });
  });

  // ------------------------------------------------------------------ stats
  async function loadStats() {
    const s = await api('/api/stats');
    $('statTotal').textContent = s.total;
    $('statInterview').textContent = s.byStatus.interview;
    $('statOffer').textContent = s.byStatus.offer;
    $('statRate').textContent = s.responseRate === null ? '–' : `${s.responseRate}%`;
    $('statOverdue').textContent = s.overdueCount;
    $('avgDays').textContent = s.avgDaysToResponse === null ? '–' : `${s.avgDaysToResponse} days`;

    const fu = $('followUps');
    fu.replaceChildren();
    if (s.followUps.length === 0) fu.append(el('li', 'muted', 'No follow-ups due in the next 7 days.'));
    s.followUps.forEach((f) => {
      const li = el('li');
      li.append(el('span', '', `${f.company} – ${f.position}`),
        el('span', `chip ${f.state}`, f.state === 'overdue' ? `Overdue ${formatDate(f.followUpDate)}` : formatDate(f.followUpDate)));
      fu.append(li);
    });

    const bars = $('sourceBars');
    bars.replaceChildren();
    const max = Math.max(1, ...s.bySource.map((x) => x.count));
    s.bySource.forEach((x) => {
      const li = el('li');
      const label = el('div', 'bar-label');
      label.append(el('span', '', x.source), el('strong', '', String(x.count)));
      const meter = el('div', 'meter');
      const fill = el('span');
      fill.style.width = `${(x.count / max) * 100}%`;
      meter.append(fill);
      li.append(label, meter);
      bars.append(li);
    });
  }

  // ------------------------------------------------------------------- list
  async function loadApplications() {
    const params = new URLSearchParams({ q: $('q').value.trim(), source: $('sourceFilter').value });
    applications = (await api(`/api/applications?${params}`)).applications;
    renderBoard();
  }
  const refresh = () => Promise.all([loadApplications(), loadStats()]);

  // ----------------------------------------------------------------- dialog
  const dialog = $('appDialog');

  function openDialog(a) {
    editingId = a ? a.id : null;
    $('dialogTitle').textContent = a ? 'Edit application' : 'New application';
    $('deleteBtn').hidden = !a;
    $('formMsg').textContent = '';
    $('fCompany').value = a ? a.company : '';
    $('fPosition').value = a ? a.position : '';
    $('fCity').value = a ? a.city : '';
    $('fSource').value = a ? a.source : 'Company website';
    $('fStatus').value = a ? a.status : 'wishlist';
    $('fSalary').value = a ? a.salary : '';
    $('fApplied').value = a && a.appliedDate ? a.appliedDate : '';
    $('fFollow').value = a && a.followUpDate ? a.followUpDate : '';
    $('fContact').value = a ? a.contactName : '';
    $('fUrl').value = a ? a.jobUrl : '';
    $('fCv').checked = a ? a.docCv : false;
    $('fLetter').checked = a ? a.docLetter : false;
    $('fCerts').checked = a ? a.docCerts : false;
    $('fNotes').value = a ? a.notes : '';
    dialog.showModal();
    $('fCompany').focus();
  }

  async function saveApplication(event) {
    event.preventDefault();
    const body = {
      company: $('fCompany').value, position: $('fPosition').value, city: $('fCity').value, source: $('fSource').value,
      status: $('fStatus').value, salary: $('fSalary').value, appliedDate: $('fApplied').value || null,
      followUpDate: $('fFollow').value || null, contactName: $('fContact').value, jobUrl: $('fUrl').value,
      docCv: $('fCv').checked, docLetter: $('fLetter').checked, docCerts: $('fCerts').checked, notes: $('fNotes').value,
    };
    $('saveBtn').disabled = true;
    try {
      if (editingId === null) await send('POST', '/api/applications', body);
      else await send('PUT', `/api/applications/${editingId}`, body);
      dialog.close();
      await refresh();
    } catch (err) {
      $('formMsg').textContent = err.message;
    } finally {
      $('saveBtn').disabled = false;
    }
  }

  async function deleteApplication() {
    if (editingId === null || !confirm('Delete this application permanently?')) return;
    try {
      await send('DELETE', `/api/applications/${editingId}`);
      dialog.close();
      await refresh();
    } catch (err) {
      $('formMsg').textContent = err.message;
    }
  }

  // ------------------------------------------------------------------- init
  async function init() {
    const meta = await api('/api/meta');
    meta.sources.forEach((s) => {
      $('sourceFilter').append(new Option(s, s));
      $('fSource').append(new Option(s, s));
    });
    meta.statuses.forEach((s) => $('fStatus').append(new Option(STATUS_LABELS[s], s)));
    await refresh();
  }

  $('newBtn').addEventListener('click', () => openDialog(null));
  $('cancelBtn').addEventListener('click', () => dialog.close());
  $('deleteBtn').addEventListener('click', deleteApplication);
  $('appForm').addEventListener('submit', saveApplication);
  $('filterForm').addEventListener('submit', (e) => { e.preventDefault(); loadApplications(); });
  $('q').addEventListener('input', () => loadApplications());
  $('sourceFilter').addEventListener('change', () => loadApplications());

  init().catch(console.error);
})();

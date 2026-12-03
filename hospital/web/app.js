(() => {
  const state = {
    user: null,
    currentView: 'dashboard',
    currentReport: 'patient',
    patients: [],
    doctors: [],
    appointments: [],
    records: [],
    bills: [],
    reports: null,
    collections: null
  };

  const VIEW_LABELS = {
    dashboard: '3. Main Menu & Flowchart',
    patients: '3. Patient Management',
    doctors: '3. Doctor Management',
    appointments: '3. Appointment Management',
    records: '3. Medical Records',
    billing: '3. Billing Management',
    reports: '3. Reports',
    collections: '3. Java Collections Inspector'
  };

  // ==================== HELPERS ====================
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  async function api(url, options = {}) {
    const res = await fetch(url, {
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  }

  function toast(message, isError = false) {
    const container = $('toast-container');
    const el = document.createElement('div');
    el.className = `toast ${isError ? 'error' : ''}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => el.remove(), 3800);
  }

  function openModal(title, html) {
    $('modal-title').textContent = title;
    $('modal-body').innerHTML = html;
    $('modal-backdrop').classList.remove('hidden');
  }

  function closeModal() {
    $('modal-backdrop').classList.add('hidden');
    $('modal-body').innerHTML = '';
  }

  function pulseDatabaseNode() {
    const pill = $('flow-db-pill');
    const node = $('fc-db-node');
    pill.classList.add('done');
    if (node) {
      node.classList.add('pulse');
      setTimeout(() => node.classList.remove('pulse'), 900);
    }
  }

  // ==================== FIREBASE CLOUD FIRESTORE BRIDGE ====================
  let fbUnsub = null;
  function updateFirebaseUI(st) {
    const pill = $('firebase-status-pill');
    const text = $('firebase-status-text');
    const cardStatus = $('firebase-card-status');
    if (!pill || !text) return;

    pill.classList.remove('connected', 'error');
    if (cardStatus) cardStatus.classList.remove('connected', 'error');

    if (st.syncing) {
      text.textContent = 'Firebase: Syncing...';
      if (cardStatus) cardStatus.textContent = `Syncing with Firestore project ${st.projectId}...`;
    } else if (st.error) {
      pill.classList.add('error');
      text.textContent = 'Firebase: Setup Needed';
      if (cardStatus) {
        cardStatus.classList.add('error');
        cardStatus.textContent = st.error;
      }
    } else if (st.connected) {
      pill.classList.add('connected');
      text.textContent = `Firebase: Connected${st.lastSyncedAt ? ' (' + st.lastSyncedAt + ')' : ''}`;
      if (cardStatus) {
        cardStatus.classList.add('connected');
        cardStatus.textContent = `Connected to Cloud Firestore (${st.projectId})${st.lastSyncedAt ? ' • Last synced at ' + st.lastSyncedAt : ''}.`;
      }
    } else {
      text.textContent = `Firebase: Ready (${st.projectId})`;
      if (cardStatus) cardStatus.textContent = `Initialized for ${st.projectId}. Click "Push All to Firebase" or "Update Database" to sync.`;
    }
  }

  function bindFirebase() {
    if (fbUnsub || !window.FirebaseHMS) return;
    fbUnsub = window.FirebaseHMS.onStatusChange(updateFirebaseUI);
  }
  bindFirebase();
  window.addEventListener('firebase-hms-ready', bindFirebase);

  async function syncFirebaseEntity(kind, id, data) {
    if (!window.FirebaseHMS) return;
    try {
      await window.FirebaseHMS.syncEntity(kind, id, data);
    } catch (err) {
      toast(`Saved locally; Firebase sync note: ${err.message}`, true);
    }
  }

  async function deleteFirebaseEntity(kind, id) {
    if (!window.FirebaseHMS) return;
    try {
      await window.FirebaseHMS.deleteEntity(kind, id);
    } catch (err) {
      toast(`Deleted locally; Firebase sync note: ${err.message}`, true);
    }
  }

  async function pushAllToFirebase(quietOnSuccess = false) {
    if (!window.FirebaseHMS) return;
    try {
      await window.FirebaseHMS.pushAllSnapshot({
        patients: state.patients,
        doctors: state.doctors,
        appointments: state.appointments,
        records: state.records,
        bills: state.bills
      });
      if (!quietOnSuccess) toast('Synced all Java Collections to Firebase Firestore!');
    } catch (err) {
      toast(`Firebase sync warning: ${err.message}`, true);
    }
  }

  async function pullFromFirebase() {
    if (!window.FirebaseHMS) return toast('Firebase SDK is still loading.', true);
    try {
      const snap = await window.FirebaseHMS.pullAllSnapshot();
      const total = (snap.patients?.length || 0) + (snap.doctors?.length || 0) +
        (snap.appointments?.length || 0) + (snap.records?.length || 0) + (snap.bills?.length || 0);
      if (total === 0) {
        toast('Firebase Firestore is currently empty. Push your data first.', true);
        return;
      }
      await api('/api/database/import', { method: 'POST', body: JSON.stringify(snap) });
      await refreshAllData();
      toast(`Pulled ${total} records from Firebase into Java Collections!`);
    } catch (err) {
      toast(`Firebase pull failed: ${err.message}`, true);
    }
  }

  function openFirebaseModal() {
    const st = window.FirebaseHMS ? window.FirebaseHMS.getStatus() : { projectId: 'hospital-management-syst-2af8d' };
    openModal('Firebase Cloud Firestore Connection', `
      <p><strong>Project ID:</strong> <code>${esc(st.projectId)}</code></p>
      <p><strong>Status:</strong> ${st.connected ? '<span class="badge badge-green">Connected</span>' : st.error ? '<span class="badge badge-amber">Action Needed</span>' : '<span class="badge badge-blue">Initialized</span>'}</p>
      ${st.lastSyncedAt ? `<p><strong>Last Synced:</strong> ${esc(st.lastSyncedAt)}</p>` : ''}
      ${st.error ? `<div class="form-error" style="margin-top:10px">${esc(st.error)}</div>
        <p class="subtitle" style="margin-top:8px">In Firebase Console → Build → Firestore Database, ensure a database is created and test rules allow read/write while developing.</p>` : ''}
      <hr style="margin:14px 0;border:none;border-top:1px solid var(--border)">
      <p style="font-size:0.86rem;color:var(--muted);margin-bottom:12px">
        Java Collections (<code>HashMap</code>, <code>ArrayList</code>, <code>HashSet</code>) remain the live backend engine and synchronize with Cloud Firestore collections (<code>hms_patients</code>, <code>hms_doctors</code>, <code>hms_appointments</code>, <code>hms_records</code>, <code>hms_bills</code>).
      </p>
      <div class="btn-group" style="justify-content:flex-end">
        <button type="button" class="btn btn-outline" id="fb-modal-test">Test Connection</button>
        <button type="button" class="btn btn-outline" id="fb-modal-pull">↓ Pull from Firebase</button>
        <button type="button" class="btn btn-primary" id="fb-modal-push">↑ Push All to Firebase</button>
      </div>
    `);
    $('fb-modal-test').addEventListener('click', async () => {
      try {
        await window.FirebaseHMS.testConnection();
        toast('Firebase Cloud Firestore connection succeeded!');
        openFirebaseModal();
      } catch (err) {
        toast(err.message, true);
        openFirebaseModal();
      }
    });
    $('fb-modal-pull').addEventListener('click', async () => {
      await pullFromFirebase();
      closeModal();
    });
    $('fb-modal-push').addEventListener('click', async () => {
      await pushAllToFirebase();
      closeModal();
    });
  }

  $('firebase-status-pill').addEventListener('click', openFirebaseModal);
  $('pull-firebase-btn').addEventListener('click', pullFromFirebase);
  $('fb-card-pull').addEventListener('click', pullFromFirebase);
  $('fb-card-push').addEventListener('click', () => pushAllToFirebase());

  // ==================== LOGIN & SESSION FLOW ====================
  document.querySelectorAll('.pill-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      $('login-username').value = btn.dataset.user;
      $('login-password').value = btn.dataset.pass;
    });
  });

  $('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = $('login-error');
    errBox.classList.add('hidden');
    try {
      const user = await api('/api/login', {
        method: 'POST',
        body: JSON.stringify({
          username: $('login-username').value.trim(),
          password: $('login-password').value
        })
      });
      state.user = user;
      $('user-display-name').textContent = user.name;
      $('user-display-role').textContent = user.role;
      $('user-avatar').textContent = user.name.charAt(0).toUpperCase();

      $('login-screen').classList.add('hidden');
      $('end-screen').classList.add('hidden');
      $('app-shell').classList.remove('hidden');

      await refreshAllData();
      switchView('dashboard');
      toast(`Welcome, ${user.name}! Entered Main Menu.`);
      if (window.FirebaseHMS) {
        window.FirebaseHMS.testConnection().catch(() => {});
      }
    } catch (err) {
      errBox.textContent = err.message;
      errBox.classList.remove('hidden');
    }
  });

  async function endSession() {
    try {
      await api('/api/database/save', {
        method: 'POST',
        body: JSON.stringify({ reason: 'End Session Save' })
      });
    } catch (_) {}
    $('end-summary').innerHTML = `
      <div><strong>Operator:</strong> ${esc(state.user?.name || 'User')}</div>
      <div><strong>Patients in HashMap:</strong> ${state.patients.length}</div>
      <div><strong>Doctors in HashMap:</strong> ${state.doctors.length}</div>
      <div><strong>Appointments in ArrayList:</strong> ${state.appointments.length}</div>
      <div><strong>Medical Records:</strong> ${state.records.length}</div>
      <div><strong>Bills Issued:</strong> ${state.bills.length}</div>
    `;
    $('app-shell').classList.add('hidden');
    $('end-screen').classList.remove('hidden');
  }

  $('end-session-btn').addEventListener('click', endSession);
  $('fc-end-btn').addEventListener('click', endSession);
  $('restart-btn').addEventListener('click', () => {
    $('end-screen').classList.add('hidden');
    $('login-screen').classList.remove('hidden');
  });

  // ==================== NAVIGATION ====================
  function switchView(viewName) {
    state.currentView = viewName;
    document.querySelectorAll('.nav-item').forEach((item) => {
      item.classList.toggle('active', item.dataset.view === viewName);
    });
    document.querySelectorAll('.view').forEach((sec) => {
      sec.classList.toggle('hidden', sec.id !== `view-${viewName}`);
    });
    $('flow-current-module').textContent = VIEW_LABELS[viewName] || viewName;
    renderCurrentView();
  }

  document.querySelectorAll('[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });
  document.querySelectorAll('[data-goto]').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.goto));
  });

  $('save-db-btn').addEventListener('click', async () => {
    try {
      const res = await api('/api/database/save', {
        method: 'POST',
        body: JSON.stringify({ reason: 'Manual Update Database' })
      });
      $('last-saved-label').textContent = `Saved ${res.lastSavedAt}`;
      pulseDatabaseNode();
      await pushAllToFirebase(true);
      await refreshCollectionsOnly();
      renderDashboardOps();
      toast('Database updated! Saved locally and synced to Firebase Firestore.');
    } catch (err) {
      toast(err.message, true);
    }
  });

  // ==================== DATA LOADING ====================
  async function refreshAllData() {
    const [patients, doctors, appointments, records, bills, reports, collections] = await Promise.all([
      api('/api/patients'),
      api('/api/doctors'),
      api('/api/appointments'),
      api('/api/records'),
      api('/api/bills'),
      api('/api/reports'),
      api('/api/collections')
    ]);
    state.patients = patients;
    state.doctors = doctors;
    state.appointments = appointments;
    state.records = records;
    state.bills = bills;
    state.reports = reports;
    state.collections = collections;
    $('last-saved-label').textContent = `Saved: ${collections.lastSavedAt || 'Now'}`;
    pulseDatabaseNode();
    renderCurrentView();
  }

  async function refreshCollectionsOnly() {
    state.collections = await api('/api/collections');
    if (state.currentView === 'collections') renderCollections();
  }

  function renderCurrentView() {
    switch (state.currentView) {
      case 'dashboard': renderDashboard(); break;
      case 'patients': renderPatients(); break;
      case 'doctors': renderDoctors(); break;
      case 'appointments': renderAppointments(); break;
      case 'records': renderRecords(); break;
      case 'billing': renderBills(); break;
      case 'reports': renderReports(); break;
      case 'collections': renderCollections(); break;
    }
  }

  // ==================== 1. DASHBOARD ====================
  function renderDashboard() {
    const s = state.reports?.summary || {};
    $('dashboard-kpis').innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">Registered Patients</div>
        <div class="kpi-value">${s.totalPatients ?? state.patients.length}</div>
        <div class="kpi-foot">HashMap&lt;String, Patient&gt;</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Active Doctors</div>
        <div class="kpi-value">${s.totalDoctors ?? state.doctors.length}</div>
        <div class="kpi-foot">${s.totalSpecializations ?? 0} Specializations (HashSet)</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Scheduled Appointments</div>
        <div class="kpi-value">${s.activeAppointments ?? 0}</div>
        <div class="kpi-foot">ArrayList&lt;Appointment&gt;</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Medical Records</div>
        <div class="kpi-value">${s.totalRecords ?? state.records.length}</div>
        <div class="kpi-foot">HashMap&lt;ID, ArrayList&gt;</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Revenue Collected</div>
        <div class="kpi-value">$${Number(s.totalCollected ?? 0).toFixed(0)}</div>
        <div class="kpi-foot">of $${Number(s.totalBilled ?? 0).toFixed(0)} billed</div>
      </div>
    `;
    renderDashboardOps();
  }

  function renderDashboardOps() {
    const ops = state.collections?.operations || [];
    const html = ops.slice(0, 10).map((op) => `
      <div class="op-item">
        <div class="op-top">
          <span class="op-module">${esc(op.module)} — ${esc(op.action)}</span>
          <span class="op-time">${esc(op.timestamp)}</span>
        </div>
        <div class="op-detail">${esc(op.detail)}</div>
        <div class="op-col">${esc(op.collection)}</div>
      </div>
    `).join('');
    $('dashboard-ops-log').innerHTML = html || '<p class="subtitle">No operations recorded yet.</p>';
  }

  // ==================== 2. PATIENT MANAGEMENT ====================
  function renderPatients() {
    const q = $('patient-search').value.trim().toLowerCase();
    const rows = state.patients.filter((p) =>
      `${p.id} ${p.name} ${p.phone} ${p.bloodGroup} ${p.email}`.toLowerCase().includes(q)
    );
    $('patient-count-pill').textContent = `${rows.length} Patient${rows.length === 1 ? '' : 's'}`;
    $('patients-tbody').innerHTML = rows.map((p) => `
      <tr>
        <td><code>${esc(p.id)}</code></td>
        <td><strong>${esc(p.name)}</strong><br><small style="color:var(--muted)">${esc(p.email)}</small></td>
        <td>${esc(p.age)} yrs / ${esc(p.gender)}</td>
        <td><span class="badge badge-red">${esc(p.bloodGroup)}</span></td>
        <td>${esc(p.phone)}</td>
        <td>${esc(p.registeredDate)}</td>
        <td>
          <div class="btn-group">
            <button class="btn btn-outline btn-sm" data-view-patient="${esc(p.id)}">View</button>
            <button class="btn btn-outline btn-sm" data-edit-patient="${esc(p.id)}">Update</button>
            <button class="btn btn-danger btn-sm" data-del-patient="${esc(p.id)}">Delete</button>
          </div>
        </td>
      </tr>
    `).join('') || '<tr><td colspan="7">No matching patients found.</td></tr>';
  }

  $('patient-search').addEventListener('input', renderPatients);

  $('open-add-patient').addEventListener('click', () => openPatientModal());

  function openPatientModal(existing = null) {
    const isEdit = Boolean(existing);
    openModal(isEdit ? `Update Patient (${existing.id})` : 'Add New Patient', `
      <form id="patient-form">
        <div class="form-group">
          <label>Full Name *</label>
          <input name="name" required value="${esc(existing?.name || '')}" placeholder="e.g. Sophia Patel" />
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Age *</label>
            <input name="age" type="number" min="0" max="130" required value="${esc(existing?.age ?? 30)}" />
          </div>
          <div class="form-group">
            <label>Gender</label>
            <select name="gender">
              ${['Female', 'Male', 'Other'].map((g) => `<option ${existing?.gender === g ? 'selected' : ''}>${g}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Blood Group</label>
            <select name="bloodGroup">
              ${['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((b) => `<option ${existing?.bloodGroup === b ? 'selected' : ''}>${b}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Phone (HashSet Unique) *</label>
            <input name="phone" required value="${esc(existing?.phone || '')}" placeholder="e.g. 555-0199" />
          </div>
        </div>
        <div class="form-group">
          <label>Email</label>
          <input name="email" type="email" value="${esc(existing?.email || '')}" placeholder="patient@mail.com" />
        </div>
        <div class="form-group">
          <label>Address</label>
          <input name="address" value="${esc(existing?.address || '')}" placeholder="Street, City" />
        </div>
        <div class="btn-group" style="justify-content:flex-end">
          <button type="button" class="btn btn-outline" id="modal-cancel">Cancel</button>
          <button type="submit" class="btn btn-primary">${isEdit ? 'Update Patient' : 'Add Patient'}</button>
        </div>
      </form>
    `);
    $('modal-cancel').addEventListener('click', closeModal);
    $('patient-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = Object.fromEntries(new FormData(e.target).entries());
      payload.age = Number(payload.age);
      try {
        if (isEdit) {
          const updated = await api(`/api/patients/${existing.id}`, { method: 'PUT', body: JSON.stringify(payload) });
          await syncFirebaseEntity('patients', updated.id, updated);
          toast(`Updated patient ${existing.id} in HashMap & Firebase.`);
        } else {
          const created = await api('/api/patients', { method: 'POST', body: JSON.stringify(payload) });
          await syncFirebaseEntity('patients', created.id, created);
          toast(`Added patient ${created.id} (${created.name}).`);
        }
        closeModal();
        await refreshAllData();
      } catch (err) {
        toast(err.message, true);
      }
    });
  }

  $('patients-tbody').addEventListener('click', async (e) => {
    const viewId = e.target.dataset.viewPatient;
    const editId = e.target.dataset.editPatient;
    const delId = e.target.dataset.delPatient;
    if (viewId) {
      const p = state.patients.find((x) => x.id === viewId);
      const recs = state.records.filter((r) => r.patientId === viewId);
      openModal(`Patient Profile — ${p.id}`, `
        <p><strong>Name:</strong> ${esc(p.name)}</p>
        <p><strong>Age / Gender:</strong> ${esc(p.age)} / ${esc(p.gender)}</p>
        <p><strong>Blood Group:</strong> ${esc(p.bloodGroup)}</p>
        <p><strong>Phone:</strong> ${esc(p.phone)}</p>
        <p><strong>Email:</strong> ${esc(p.email)}</p>
        <p><strong>Address:</strong> ${esc(p.address)}</p>
        <p><strong>Registered:</strong> ${esc(p.registeredDate)}</p>
        <hr style="margin:14px 0;border:none;border-top:1px solid var(--border)">
        <p><strong>Medical Records (${recs.length}):</strong></p>
        ${recs.map((r) => `<div style="margin-top:6px;padding:8px;background:var(--surface-alt);border-radius:8px;">
          <strong>${esc(r.visitDate)}</strong> — ${esc(r.diagnosis)} (${esc(r.doctorName)})
        </div>`).join('') || '<p class="subtitle">No medical records yet.</p>'}
      `);
    } else if (editId) {
      openPatientModal(state.patients.find((x) => x.id === editId));
    } else if (delId) {
      try {
        await api(`/api/patients/${delId}`, { method: 'DELETE' });
        await deleteFirebaseEntity('patients', delId);
        toast(`Deleted patient ${delId} from HashMap, ArrayList, HashSet & Firebase.`);
        await refreshAllData();
      } catch (err) {
        toast(err.message, true);
      }
    }
  });

  // ==================== 3. DOCTOR MANAGEMENT ====================
  function renderDoctors() {
    const q = $('doctor-search').value.trim().toLowerCase();
    const specFilter = $('doctor-spec-filter').value;
    const specs = [...new Set(state.doctors.map((d) => d.specialization))];
    $('doctor-spec-filter').innerHTML = '<option value="">All Specializations</option>' +
      specs.map((s) => `<option value="${esc(s)}" ${s === specFilter ? 'selected' : ''}>${esc(s)}</option>`).join('');

    const rows = state.doctors.filter((d) =>
      (!specFilter || d.specialization === specFilter) &&
      `${d.id} ${d.name} ${d.specialization} ${d.licenseNumber}`.toLowerCase().includes(q)
    );

    $('doctors-tbody').innerHTML = rows.map((d) => {
      const badgeCls = d.status === 'Available' ? 'badge-green' : d.status === 'In Surgery' ? 'badge-amber' : 'badge-red';
      return `
        <tr>
          <td><code>${esc(d.id)}</code></td>
          <td><strong>${esc(d.name)}</strong><br><small style="color:var(--muted)">${esc(d.email)}</small></td>
          <td><span class="badge badge-blue">${esc(d.specialization)}</span></td>
          <td><code>${esc(d.licenseNumber)}</code></td>
          <td>${esc(d.scheduleDays)}</td>
          <td>$${Number(d.consultationFee).toFixed(2)}</td>
          <td><span class="badge ${badgeCls}">${esc(d.status)}</span></td>
          <td>
            <div class="btn-group">
              <button class="btn btn-outline btn-sm" data-view-doctor="${esc(d.id)}">View</button>
              <button class="btn btn-outline btn-sm" data-edit-doctor="${esc(d.id)}">Update</button>
              <button class="btn btn-danger btn-sm" data-del-doctor="${esc(d.id)}">Delete</button>
            </div>
          </td>
        </tr>
      `;
    }).join('') || '<tr><td colspan="8">No doctors found.</td></tr>';
  }

  $('doctor-search').addEventListener('input', renderDoctors);
  $('doctor-spec-filter').addEventListener('change', renderDoctors);
  $('open-add-doctor').addEventListener('click', () => openDoctorModal());

  function openDoctorModal(existing = null) {
    const isEdit = Boolean(existing);
    openModal(isEdit ? `Update Doctor (${existing.id})` : 'Add New Doctor', `
      <form id="doctor-form">
        <div class="form-group">
          <label>Doctor Name *</label>
          <input name="name" required value="${esc(existing?.name || '')}" placeholder="e.g. Dr. Alan Grant" />
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Specialization *</label>
            <input name="specialization" required value="${esc(existing?.specialization || '')}" placeholder="e.g. Cardiology" />
          </div>
          <div class="form-group">
            <label>License Number (Unique) *</label>
            <input name="licenseNumber" required value="${esc(existing?.licenseNumber || '')}" placeholder="e.g. MED-91044" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Schedule Days</label>
            <input name="scheduleDays" value="${esc(existing?.scheduleDays || 'Mon - Fri')}" />
          </div>
          <div class="form-group">
            <label>Consultation Fee ($)</label>
            <input name="consultationFee" type="number" step="0.01" value="${esc(existing?.consultationFee ?? 150)}" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Phone</label>
            <input name="phone" value="${esc(existing?.phone || '')}" placeholder="555-0290" />
          </div>
          <div class="form-group">
            <label>Status</label>
            <select name="status">
              ${['Available', 'In Surgery', 'On Leave'].map((s) => `<option ${existing?.status === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="btn-group" style="justify-content:flex-end">
          <button type="button" class="btn btn-outline" id="modal-cancel">Cancel</button>
          <button type="submit" class="btn btn-primary">${isEdit ? 'Update Doctor' : 'Add Doctor'}</button>
        </div>
      </form>
    `);
    $('modal-cancel').addEventListener('click', closeModal);
    $('doctor-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = Object.fromEntries(new FormData(e.target).entries());
      payload.consultationFee = Number(payload.consultationFee);
      try {
        if (isEdit) {
          const updated = await api(`/api/doctors/${existing.id}`, { method: 'PUT', body: JSON.stringify(payload) });
          await syncFirebaseEntity('doctors', updated.id, updated);
          toast(`Updated doctor ${existing.id}.`);
        } else {
          const created = await api('/api/doctors', { method: 'POST', body: JSON.stringify(payload) });
          await syncFirebaseEntity('doctors', created.id, created);
          toast(`Added doctor ${created.id} (${created.name}).`);
        }
        closeModal();
        await refreshAllData();
      } catch (err) {
        toast(err.message, true);
      }
    });
  }

  $('doctors-tbody').addEventListener('click', async (e) => {
    const viewId = e.target.dataset.viewDoctor;
    const editId = e.target.dataset.editDoctor;
    const delId = e.target.dataset.delDoctor;
    if (viewId) {
      const d = state.doctors.find((x) => x.id === viewId);
      openModal(`Doctor Details — ${d.id}`, `
        <p><strong>Name:</strong> ${esc(d.name)}</p>
        <p><strong>Specialization:</strong> ${esc(d.specialization)}</p>
        <p><strong>License:</strong> ${esc(d.licenseNumber)}</p>
        <p><strong>Schedule:</strong> ${esc(d.scheduleDays)}</p>
        <p><strong>Consultation Fee:</strong> $${Number(d.consultationFee).toFixed(2)}</p>
        <p><strong>Status:</strong> ${esc(d.status)}</p>
        <p><strong>Email / Phone:</strong> ${esc(d.email)} / ${esc(d.phone)}</p>
      `);
    } else if (editId) {
      openDoctorModal(state.doctors.find((x) => x.id === editId));
    } else if (delId) {
      try {
        await api(`/api/doctors/${delId}`, { method: 'DELETE' });
        await deleteFirebaseEntity('doctors', delId);
        toast(`Removed doctor ${delId}.`);
        await refreshAllData();
      } catch (err) {
        toast(err.message, true);
      }
    }
  });

  // ==================== 4. APPOINTMENT MANAGEMENT ====================
  function renderAppointments() {
    const q = $('appointment-search').value.trim().toLowerCase();
    const st = $('appointment-status-filter').value;
    const rows = state.appointments.filter((a) =>
      (!st || a.status === st) &&
      `${a.id} ${a.patientName} ${a.doctorName} ${a.department} ${a.date}`.toLowerCase().includes(q)
    );
    $('appointments-tbody').innerHTML = rows.map((a) => {
      const badgeCls = a.status === 'Scheduled' ? 'badge-blue' : a.status === 'Completed' ? 'badge-green' : 'badge-red';
      return `
        <tr>
          <td><code>${esc(a.id)}</code></td>
          <td><strong>${esc(a.patientName)}</strong><br><small>${esc(a.patientId)}</small></td>
          <td>${esc(a.doctorName)}<br><small style="color:var(--muted)">${esc(a.department)}</small></td>
          <td>${esc(a.date)}<br><strong>${esc(a.timeSlot)}</strong></td>
          <td>${esc(a.reason)}</td>
          <td><span class="badge ${badgeCls}">${esc(a.status)}</span></td>
          <td>
            <div class="btn-group">
              <button class="btn btn-outline btn-sm" data-view-appt="${esc(a.id)}">View</button>
              ${a.status === 'Scheduled' ? `<button class="btn btn-danger btn-sm" data-cancel-appt="${esc(a.id)}">Cancel</button>` : ''}
            </div>
          </td>
        </tr>
      `;
    }).join('') || '<tr><td colspan="7">No appointments found.</td></tr>';
  }

  $('appointment-search').addEventListener('input', renderAppointments);
  $('appointment-status-filter').addEventListener('change', renderAppointments);

  $('open-book-appointment').addEventListener('click', () => {
    const pOpts = state.patients.map((p) => `<option value="${esc(p.id)}">${esc(p.id)} — ${esc(p.name)}</option>`).join('');
    const dOpts = state.doctors.map((d) => `<option value="${esc(d.id)}">${esc(d.name)} (${esc(d.specialization)})</option>`).join('');
    openModal('Book Appointment', `
      <form id="appt-form">
        <div class="form-group">
          <label>Select Patient *</label>
          <select name="patientId" required>${pOpts}</select>
        </div>
        <div class="form-group">
          <label>Select Doctor *</label>
          <select name="doctorId" required>${dOpts}</select>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Appointment Date *</label>
            <input name="date" type="date" required value="2026-12-05" />
          </div>
          <div class="form-group">
            <label>Time Slot (HashSet Guard) *</label>
            <select name="timeSlot">
              <option>09:30 AM</option>
              <option>10:30 AM</option>
              <option>11:00 AM</option>
              <option>02:00 PM</option>
              <option>03:30 PM</option>
              <option>04:30 PM</option>
            </select>
          </div>
        </div>
        <div class="form-group">
          <label>Reason for Visit</label>
          <input name="reason" placeholder="e.g. Routine Follow-up" />
        </div>
        <div class="btn-group" style="justify-content:flex-end">
          <button type="button" class="btn btn-outline" id="modal-cancel">Cancel</button>
          <button type="submit" class="btn btn-primary">Book Appointment</button>
        </div>
      </form>
    `);
    $('modal-cancel').addEventListener('click', closeModal);
    $('appt-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = Object.fromEntries(new FormData(e.target).entries());
      try {
        const created = await api('/api/appointments', { method: 'POST', body: JSON.stringify(payload) });
        await syncFirebaseEntity('appointments', created.id, created);
        toast(`Booked ${created.id} (${created.date} ${created.timeSlot}).`);
        closeModal();
        await refreshAllData();
      } catch (err) {
        toast(err.message, true);
      }
    });
  });

  $('appointments-tbody').addEventListener('click', async (e) => {
    const viewId = e.target.dataset.viewAppt;
    const cancelId = e.target.dataset.cancelAppt;
    if (viewId) {
      const a = state.appointments.find((x) => x.id === viewId);
      openModal(`Appointment — ${a.id}`, `
        <p><strong>Patient:</strong> ${esc(a.patientName)} (${esc(a.patientId)})</p>
        <p><strong>Doctor:</strong> ${esc(a.doctorName)} — ${esc(a.department)}</p>
        <p><strong>Schedule:</strong> ${esc(a.date)} at ${esc(a.timeSlot)}</p>
        <p><strong>Reason:</strong> ${esc(a.reason)}</p>
        <p><strong>Status:</strong> ${esc(a.status)}</p>
      `);
    } else if (cancelId) {
      try {
        const updated = await api(`/api/appointments/${cancelId}/cancel`, { method: 'POST', body: '{}' });
        await syncFirebaseEntity('appointments', updated.id, updated);
        toast(`Cancelled ${cancelId} and released slot in HashSet.`);
        await refreshAllData();
      } catch (err) {
        toast(err.message, true);
      }
    }
  });

  // ==================== 5. MEDICAL RECORDS ====================
  function renderRecords() {
    const q = $('record-search').value.trim().toLowerCase();
    const pFilter = $('record-patient-filter').value;
    $('record-patient-filter').innerHTML = '<option value="">All Patients</option>' +
      state.patients.map((p) => `<option value="${esc(p.id)}" ${p.id === pFilter ? 'selected' : ''}>${esc(p.name)} (${esc(p.id)})</option>`).join('');

    const rows = state.records.filter((r) =>
      (!pFilter || r.patientId === pFilter) &&
      `${r.id} ${r.patientName} ${r.doctorName} ${r.diagnosis} ${r.prescription}`.toLowerCase().includes(q)
    );
    $('records-tbody').innerHTML = rows.map((r) => `
      <tr>
        <td><code>${esc(r.id)}</code></td>
        <td><strong>${esc(r.patientName)}</strong><br><small>${esc(r.patientId)}</small></td>
        <td>${esc(r.doctorName)}</td>
        <td>${esc(r.visitDate)}</td>
        <td>${esc(r.diagnosis)}</td>
        <td>${esc(r.prescription)}</td>
        <td>
          <div class="btn-group">
            <button class="btn btn-outline btn-sm" data-view-rec="${esc(r.id)}">View</button>
            <button class="btn btn-outline btn-sm" data-edit-rec="${esc(r.id)}">Update</button>
            <button class="btn btn-danger btn-sm" data-del-rec="${esc(r.id)}">Delete</button>
          </div>
        </td>
      </tr>
    `).join('') || '<tr><td colspan="7">No medical records found.</td></tr>';
  }

  $('record-search').addEventListener('input', renderRecords);
  $('record-patient-filter').addEventListener('change', renderRecords);
  $('open-add-record').addEventListener('click', () => openRecordModal());

  function openRecordModal(existing = null) {
    const isEdit = Boolean(existing);
    const pOpts = state.patients.map((p) => `<option value="${esc(p.id)}" ${existing?.patientId === p.id ? 'selected' : ''}>${esc(p.name)} (${esc(p.id)})</option>`).join('');
    const dOpts = state.doctors.map((d) => `<option value="${esc(d.id)}" ${existing?.doctorId === d.id ? 'selected' : ''}>${esc(d.name)}</option>`).join('');
    openModal(isEdit ? `Update Medical Record (${existing.id})` : 'Add Medical Record', `
      <form id="record-form">
        <div class="form-row">
          <div class="form-group">
            <label>Patient</label>
            <select name="patientId" ${isEdit ? 'disabled' : ''}>${pOpts}</select>
          </div>
          <div class="form-group">
            <label>Doctor</label>
            <select name="doctorId" ${isEdit ? 'disabled' : ''}>${dOpts}</select>
          </div>
        </div>
        <div class="form-group">
          <label>Visit Date</label>
          <input name="visitDate" type="date" value="${esc(existing?.visitDate || '2026-12-02')}" />
        </div>
        <div class="form-group">
          <label>Diagnosis *</label>
          <input name="diagnosis" required value="${esc(existing?.diagnosis || '')}" placeholder="e.g. Seasonal Bronchitis" />
        </div>
        <div class="form-group">
          <label>Prescription</label>
          <input name="prescription" value="${esc(existing?.prescription || '')}" placeholder="e.g. Azithromycin 500mg" />
        </div>
        <div class="form-group">
          <label>Clinical Notes</label>
          <textarea name="notes" rows="3">${esc(existing?.notes || '')}</textarea>
        </div>
        <div class="btn-group" style="justify-content:flex-end">
          <button type="button" class="btn btn-outline" id="modal-cancel">Cancel</button>
          <button type="submit" class="btn btn-primary">${isEdit ? 'Update Record' : 'Add Record'}</button>
        </div>
      </form>
    `);
    $('modal-cancel').addEventListener('click', closeModal);
    $('record-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = Object.fromEntries(new FormData(e.target).entries());
      try {
        if (isEdit) {
          const updated = await api(`/api/records/${existing.id}`, { method: 'PUT', body: JSON.stringify(payload) });
          await syncFirebaseEntity('records', updated.id, updated);
          toast(`Updated medical record ${existing.id}.`);
        } else {
          const created = await api('/api/records', { method: 'POST', body: JSON.stringify(payload) });
          await syncFirebaseEntity('records', created.id, created);
          toast(`Added medical record ${created.id}.`);
        }
        closeModal();
        await refreshAllData();
      } catch (err) {
        toast(err.message, true);
      }
    });
  }

  $('records-tbody').addEventListener('click', async (e) => {
    const viewId = e.target.dataset.viewRec;
    const editId = e.target.dataset.editRec;
    const delId = e.target.dataset.delRec;
    if (viewId) {
      const r = state.records.find((x) => x.id === viewId);
      openModal(`Medical Record — ${r.id}`, `
        <p><strong>Patient:</strong> ${esc(r.patientName)} (${esc(r.patientId)})</p>
        <p><strong>Doctor:</strong> ${esc(r.doctorName)}</p>
        <p><strong>Visit Date:</strong> ${esc(r.visitDate)}</p>
        <p><strong>Diagnosis:</strong> ${esc(r.diagnosis)}</p>
        <p><strong>Prescription:</strong> ${esc(r.prescription)}</p>
        <p><strong>Notes:</strong> ${esc(r.notes)}</p>
      `);
    } else if (editId) {
      openRecordModal(state.records.find((x) => x.id === editId));
    } else if (delId) {
      try {
        await api(`/api/records/${delId}`, { method: 'DELETE' });
        await deleteFirebaseEntity('records', delId);
        toast(`Deleted medical record ${delId}.`);
        await refreshAllData();
      } catch (err) {
        toast(err.message, true);
      }
    }
  });

  // ==================== 6. BILLING MANAGEMENT ====================
  function renderBills() {
    const total = state.bills.reduce((acc, b) => acc + Number(b.totalAmount || 0), 0);
    const paid = state.bills.filter((b) => b.paymentStatus === 'Paid').reduce((acc, b) => acc + Number(b.totalAmount || 0), 0);
    const pending = total - paid;

    $('billing-kpis').innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">Total Billed</div>
        <div class="kpi-value">$${total.toFixed(2)}</div>
        <div class="kpi-foot">${state.bills.length} Invoices in HashMap</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Collected Revenue</div>
        <div class="kpi-value" style="color:var(--green)">$${paid.toFixed(2)}</div>
        <div class="kpi-foot">Settled Invoices</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Pending Receivables</div>
        <div class="kpi-value" style="color:var(--amber)">$${pending.toFixed(2)}</div>
        <div class="kpi-foot">Awaiting Payment</div>
      </div>
    `;

    const q = $('bill-search').value.trim().toLowerCase();
    const st = $('bill-status-filter').value;
    const rows = state.bills.filter((b) =>
      (!st || b.paymentStatus === st) &&
      `${b.id} ${b.patientName} ${b.paymentMethod}`.toLowerCase().includes(q)
    );

    $('bills-tbody').innerHTML = rows.map((b) => {
      const badgeCls = b.paymentStatus === 'Paid' ? 'badge-green' : 'badge-amber';
      return `
        <tr>
          <td><code>${esc(b.id)}</code></td>
          <td><strong>${esc(b.patientName)}</strong><br><small>${esc(b.patientId)}</small></td>
          <td>${esc(b.billDate)}</td>
          <td>$${Number(b.consultationFee).toFixed(0)} / $${Number(b.labCharges).toFixed(0)} / $${Number(b.medicineCharges).toFixed(0)}</td>
          <td><strong>$${Number(b.totalAmount).toFixed(2)}</strong></td>
          <td>
            <span class="badge ${badgeCls}">${esc(b.paymentStatus)}</span>
            <small style="display:block;color:var(--muted)">${esc(b.paymentMethod)} ${b.paidDate ? '• ' + esc(b.paidDate) : ''}</small>
          </td>
          <td>
            <div class="btn-group">
              <button class="btn btn-outline btn-sm" data-view-bill="${esc(b.id)}">View Bill</button>
              ${b.paymentStatus !== 'Paid' ? `<button class="btn btn-primary btn-sm" data-pay-bill="${esc(b.id)}">Pay Now</button>` : ''}
            </div>
          </td>
        </tr>
      `;
    }).join('') || '<tr><td colspan="7">No bills found.</td></tr>';
  }

  $('bill-search').addEventListener('input', renderBills);
  $('bill-status-filter').addEventListener('change', renderBills);

  $('open-generate-bill').addEventListener('click', () => {
    const pOpts = state.patients.map((p) => `<option value="${esc(p.id)}">${esc(p.name)} (${esc(p.id)})</option>`).join('');
    openModal('Generate Hospital Bill', `
      <form id="bill-form">
        <div class="form-group">
          <label>Patient *</label>
          <select name="patientId" required>${pOpts}</select>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Consultation Fee ($)</label>
            <input name="consultationFee" type="number" step="0.01" value="150" required />
          </div>
          <div class="form-group">
            <label>Lab Charges ($)</label>
            <input name="labCharges" type="number" step="0.01" value="60" required />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Medicine Charges ($)</label>
            <input name="medicineCharges" type="number" step="0.01" value="40" required />
          </div>
          <div class="form-group">
            <label>Payment Method</label>
            <select name="paymentMethod">
              <option>Card</option><option>Cash</option><option>Insurance</option><option>UPI</option>
            </select>
          </div>
        </div>
        <div class="form-group">
          <label>Payment Status</label>
          <select name="paymentStatus">
            <option value="Pending">Pending</option>
            <option value="Paid">Paid</option>
          </select>
        </div>
        <div class="btn-group" style="justify-content:flex-end">
          <button type="button" class="btn btn-outline" id="modal-cancel">Cancel</button>
          <button type="submit" class="btn btn-primary">Generate Bill</button>
        </div>
      </form>
    `);
    $('modal-cancel').addEventListener('click', closeModal);
    $('bill-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = Object.fromEntries(new FormData(e.target).entries());
      payload.consultationFee = Number(payload.consultationFee);
      payload.labCharges = Number(payload.labCharges);
      payload.medicineCharges = Number(payload.medicineCharges);
      try {
        const created = await api('/api/bills', { method: 'POST', body: JSON.stringify(payload) });
        await syncFirebaseEntity('bills', created.id, created);
        toast(`Generated invoice ${created.id} ($${Number(created.totalAmount).toFixed(2)}).`);
        closeModal();
        await refreshAllData();
      } catch (err) {
        toast(err.message, true);
      }
    });
  });

  $('bills-tbody').addEventListener('click', async (e) => {
    const viewId = e.target.dataset.viewBill;
    const payId = e.target.dataset.payBill;
    if (viewId) {
      const b = state.bills.find((x) => x.id === viewId);
      openModal(`Invoice & Payment Details — ${b.id}`, `
        <p><strong>Patient:</strong> ${esc(b.patientName)} (${esc(b.patientId)})</p>
        <p><strong>Bill Date:</strong> ${esc(b.billDate)}</p>
        <hr style="margin:12px 0;border:none;border-top:1px solid var(--border)">
        <p><strong>Consultation Fee:</strong> $${Number(b.consultationFee).toFixed(2)}</p>
        <p><strong>Lab Charges:</strong> $${Number(b.labCharges).toFixed(2)}</p>
        <p><strong>Medicine Charges:</strong> $${Number(b.medicineCharges).toFixed(2)}</p>
        <p style="font-size:1.1rem;margin-top:8px"><strong>Total Amount:</strong> $${Number(b.totalAmount).toFixed(2)}</p>
        <hr style="margin:12px 0;border:none;border-top:1px solid var(--border)">
        <p><strong>Payment Status:</strong> ${esc(b.paymentStatus)}</p>
        <p><strong>Payment Method:</strong> ${esc(b.paymentMethod)}</p>
        <p><strong>Paid Date:</strong> ${esc(b.paidDate || 'Not settled yet')}</p>
      `);
    } else if (payId) {
      const b = state.bills.find((x) => x.id === payId);
      openModal(`Record Payment — ${b.id}`, `
        <form id="pay-form">
          <p style="margin-bottom:12px">Settling <strong>$${Number(b.totalAmount).toFixed(2)}</strong> for <strong>${esc(b.patientName)}</strong>.</p>
          <div class="form-group">
            <label>Payment Method</label>
            <select name="paymentMethod">
              <option>Card</option><option>Cash</option><option>Insurance</option><option>UPI</option>
            </select>
          </div>
          <div class="btn-group" style="justify-content:flex-end">
            <button type="button" class="btn btn-outline" id="modal-cancel">Cancel</button>
            <button type="submit" class="btn btn-primary">Confirm Payment</button>
          </div>
        </form>
      `);
      $('modal-cancel').addEventListener('click', closeModal);
      $('pay-form').addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const method = new FormData(ev.target).get('paymentMethod');
        try {
          const updated = await api(`/api/bills/${payId}/pay`, {
            method: 'PUT',
            body: JSON.stringify({ paymentStatus: 'Paid', paymentMethod: method })
          });
          await syncFirebaseEntity('bills', updated.id, updated);
          toast(`Payment recorded for ${payId} via ${method}.`);
          closeModal();
          await refreshAllData();
        } catch (err) {
          toast(err.message, true);
        }
      });
    }
  });

  // ==================== 7. REPORTS ====================
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.currentReport = btn.dataset.report;
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
      renderReports();
    });
  });

  function renderBreakdownCard(title, obj) {
    const entries = Object.entries(obj || {});
    const max = Math.max(1, ...entries.map(([, v]) => v));
    return `
      <div class="card" style="margin-bottom:0">
        <h3 style="margin-bottom:12px">${esc(title)}</h3>
        ${entries.map(([k, v]) => `
          <div class="bar-row">
            <div class="bar-label"><span>${esc(k)}</span><span>${v}</span></div>
            <div class="bar-track"><div class="bar-fill" style="width:${(v / max) * 100}%"></div></div>
          </div>
        `).join('') || '<p class="subtitle">No data</p>'}
      </div>
    `;
  }

  function renderReports() {
    const r = state.reports;
    if (!r) return;
    $('report-charts').innerHTML =
      renderBreakdownCard('Patients by Blood Group (HashMap)', r.bloodGroupBreakdown) +
      renderBreakdownCard('Doctors by Specialization (HashSet)', r.specializationBreakdown) +
      renderBreakdownCard('Appointments by Status', r.appointmentStatusBreakdown);

    if (state.currentReport === 'patient') {
      $('report-table-title').textContent = 'Patient Report';
      $('report-count-badge').textContent = `${r.patientReport.length} patients`;
      $('report-thead').innerHTML = '<tr><th>ID</th><th>Name</th><th>Age</th><th>Gender</th><th>Blood</th><th>Phone</th><th>Registered</th></tr>';
      $('report-tbody').innerHTML = r.patientReport.map((p) => `
        <tr><td><code>${esc(p.id)}</code></td><td>${esc(p.name)}</td><td>${esc(p.age)}</td><td>${esc(p.gender)}</td><td>${esc(p.bloodGroup)}</td><td>${esc(p.phone)}</td><td>${esc(p.registeredDate)}</td></tr>
      `).join('');
    } else if (state.currentReport === 'doctor') {
      $('report-table-title').textContent = 'Doctor Report';
      $('report-count-badge').textContent = `${r.doctorReport.length} doctors`;
      $('report-thead').innerHTML = '<tr><th>ID</th><th>Name</th><th>Specialization</th><th>License</th><th>Schedule</th><th>Fee</th><th>Status</th></tr>';
      $('report-tbody').innerHTML = r.doctorReport.map((d) => `
        <tr><td><code>${esc(d.id)}</code></td><td>${esc(d.name)}</td><td>${esc(d.specialization)}</td><td>${esc(d.licenseNumber)}</td><td>${esc(d.scheduleDays)}</td><td>$${Number(d.consultationFee).toFixed(2)}</td><td>${esc(d.status)}</td></tr>
      `).join('');
    } else {
      $('report-table-title').textContent = 'Appointment Report';
      $('report-count-badge').textContent = `${r.appointmentReport.length} appointments`;
      $('report-thead').innerHTML = '<tr><th>ID</th><th>Patient</th><th>Doctor</th><th>Department</th><th>Date</th><th>Time Slot</th><th>Status</th></tr>';
      $('report-tbody').innerHTML = r.appointmentReport.map((a) => `
        <tr><td><code>${esc(a.id)}</code></td><td>${esc(a.patientName)}</td><td>${esc(a.doctorName)}</td><td>${esc(a.department)}</td><td>${esc(a.date)}</td><td>${esc(a.timeSlot)}</td><td>${esc(a.status)}</td></tr>
      `).join('');
    }
  }

  $('export-report-csv').addEventListener('click', () => {
    const r = state.reports;
    if (!r) return;
    const data = state.currentReport === 'patient' ? r.patientReport
      : state.currentReport === 'doctor' ? r.doctorReport : r.appointmentReport;
    if (!data.length) return toast('No rows to export.', true);
    const keys = Object.keys(data[0]);
    const csv = [keys.join(','), ...data.map((row) => keys.map((k) => `"${String(row[k] ?? '').replace(/"/g, '""')}"`).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${state.currentReport}_report.csv`;
    a.click();
    toast(`Exported ${state.currentReport}_report.csv`);
  });

  // ==================== 8. JAVA COLLECTIONS INSPECTOR ====================
  function renderCollections() {
    const snap = state.collections;
    if (!snap) return;
    $('collections-grid').innerHTML = snap.structures.map((c) => `
      <div class="col-card">
        <div class="col-card-head">
          <div class="col-title">${esc(c.name)}</div>
          <span class="badge badge-teal">size: ${c.size}</span>
        </div>
        <div style="margin-bottom:6px"><span class="badge badge-purple">${esc(c.complexity)}</span> <small style="color:var(--muted)">${esc(c.module)}</small></div>
        <div class="col-usage">${esc(c.usage)}</div>
        <div class="col-items">
          ${c.items.map((it) => `<span class="col-chip">${esc(it)}</span>`).join('') || '<span class="col-chip">(empty)</span>'}
        </div>
      </div>
    `).join('');

    $('collections-ops-log').innerHTML = (snap.operations || []).map((op) => `
      <div class="op-item">
        <div class="op-top">
          <span class="op-module">${esc(op.module)} — ${esc(op.action)}</span>
          <span class="op-time">${esc(op.timestamp)}</span>
        </div>
        <div class="op-detail">${esc(op.detail)}</div>
        <div class="op-col">${esc(op.collection)}</div>
      </div>
    `).join('');
  }

  $('refresh-collections-btn').addEventListener('click', refreshCollectionsOnly);

  // Modal close handlers
  $('modal-close-btn').addEventListener('click', closeModal);
  $('modal-backdrop').addEventListener('click', (e) => {
    if (e.target === $('modal-backdrop')) closeModal();
  });
})();

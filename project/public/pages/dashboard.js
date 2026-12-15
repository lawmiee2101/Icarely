// =============================================================================
// iCarely — Shared Role Dashboards Logic (Admin, Receptionist, Doctor, Patient)
// Connects to live RBAC APIs (/api/admin, /api/reception, /api/doctor, /api/patient)
// with graceful preview data when opened locally without Vercel Serverless.
// =============================================================================

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function money(val) {
  return `₱${Number(val || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

async function apiRequest(url, options = {}) {
  const res = await fetch(url, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

function isLocalDevHost() {
  return ['localhost', '127.0.0.1', ''].includes(window.location.hostname);
}

function redirectIfUnauthorizedInProd(err) {
  if (!isLocalDevHost() && (err?.status === 401 || err?.status === 403)) {
    window.location.replace('login.html');
    return true;
  }
  return false;
}

function showBanner(el, message, isSuccess = false) {
  if (!el) return;
  el.textContent = message;
  el.classList.toggle('is-success', isSuccess);
  el.hidden = false;
}

// Wire Sign Out button across all dashboards
document.getElementById('signout-btn')?.addEventListener('click', async () => {
  try {
    await apiRequest('/api/auth/logout', { method: 'POST' });
  } catch (_) {}
  window.location.href = 'login.html';
});

// =============================================================================
// 1. ADMIN DASHBOARD (admin.html)
// =============================================================================
const PREVIEW_ADMIN = {
  user: { user_id: 1, username: 'admin1', role: 'admin' },
  stats: { total_patients: 6, active_appointments: 5, total_revenue: 1490.0, low_stock_count: 1 },
  users: [
    { user_id: 1, username: 'admin1', email: 'admin@icarely.ph', role: 'admin', account_status: 'active' },
    { user_id: 2, username: 'recep1', email: 'recep@icarely.ph', role: 'receptionist', account_status: 'active' },
    { user_id: 3, username: 'doc1', email: 'doc@icarely.ph', role: 'doctor', account_status: 'active' },
    { user_id: 4, username: 'pat1', email: 'pat@icarely.ph', role: 'patient', account_status: 'active' },
    { user_id: 5, username: 'pat2', email: 'pat2@icarely.ph', role: 'patient', account_status: 'active' },
  ],
  doctors: [
    { doctor_id: 1, full_name: 'Dr. Maria Cruz', specialization: 'General Medicine', license_no: 'LIC-001', contact_no: '09170000001' },
  ],
  schedules: [
    { schedule_id: 1, doctor_name: 'Dr. Maria Cruz', session_date: '2026-12-14', start_time: '08:00', end_time: '12:00', max_patients: 10, booked_count: 4, avg_consult_minutes: 15 },
    { schedule_id: 2, doctor_name: 'Dr. Maria Cruz', session_date: '2026-12-14', start_time: '13:00', end_time: '17:00', max_patients: 10, booked_count: 1, avg_consult_minutes: 15 },
    { schedule_id: 3, doctor_name: 'Dr. Maria Cruz', session_date: '2026-12-15', start_time: '08:00', end_time: '12:00', max_patients: 1, booked_count: 1, avg_consult_minutes: 15 },
  ],
  services: [
    { service_id: 1, service_name: 'Consultation', description: 'Outpatient medical consultation', price: 500.0, is_active: 1 },
    { service_id: 2, service_name: 'CBC Lab Test', description: 'Complete Blood Count', price: 350.0, is_active: 1 },
  ],
  suppliers: [{ supplier_id: 1, supplier_name: 'MedSupply Inc.', contact_no: '0281234567' }],
  inventory: [
    { item_id: 2, item_name: 'Surgical gloves', category: 'supply', unit: 'box', qty_on_hand: 8, unit_cost: 150.0, storage_location: 'Shelf B2' },
    { item_id: 1, item_name: 'Paracetamol 500 mg', category: 'medicine', unit: 'tablet', qty_on_hand: 91, unit_cost: 2.5, storage_location: 'Cabinet A1' },
  ],
  notifications: [
    { notification_id: 1, title: 'Low Stock Alert', message: 'Surgical gloves is low on stock (8 remaining).', channel: 'in-app', sent_at: '2026-12-15 11:30' },
  ],
  logs: [
    { log_id: 3, username: 'admin1', action: 'LOGIN', table_name: 'USER_TABLE', record_id: 1, details: 'User admin1 (admin) signed in', logged_at: '2026-12-15 12:00' },
    { log_id: 2, username: 'recep1', action: 'ADD', table_name: 'BILLING_TABLE', record_id: 1, details: 'Issued bill #1 (total 545.00, status paid)', logged_at: '2026-12-15 11:45' },
    { log_id: 1, username: 'recep1', action: 'ADD', table_name: 'QUEUE_TICKET_TABLE', record_id: 1, details: 'Checked in appointment 1 as queue #1', logged_at: '2026-12-15 11:15' },
  ],
};

async function initAdminDashboard() {
  if (!document.getElementById('admin-root')) return;

  const modeBanner = document.getElementById('dash-mode-banner');
  const feedback = document.getElementById('admin-feedback');
  let isLive = false;
  let state = PREVIEW_ADMIN;

  async function loadData() {
    try {
      state = await apiRequest('/api/admin');
      isLive = true;
      if (modeBanner) modeBanner.hidden = true;
    } catch (err) {
      if (redirectIfUnauthorizedInProd(err)) return;
      isLive = false;
      state = structuredClone(PREVIEW_ADMIN);
      if (modeBanner) {
        modeBanner.querySelector('span').textContent =
          err.status === 401 || err.status === 403
            ? 'Preview mode — sign in as an Admin account on Vercel to load & save live TiDB data.'
            : 'Local preview mode — connect Vercel + TiDB env vars to persist changes live.';
        modeBanner.hidden = false;
      }
    }
    render();
  }

  function render() {
    const s = state.stats || {};
    document.getElementById('kpi-patients').textContent = s.total_patients ?? 0;
    document.getElementById('kpi-appointments').textContent = s.active_appointments ?? 0;
    document.getElementById('kpi-revenue').textContent = money(s.total_revenue);
    document.getElementById('kpi-lowstock').textContent = s.low_stock_count ?? 0;

    // Alerts
    const alertWrap = document.getElementById('admin-alerts');
    alertWrap.innerHTML = state.notifications?.length
      ? state.notifications
          .map(
            (n) => `
            <div class="alert-item">
              <div><strong>${esc(n.title)}</strong><span>${esc(n.message)}</span></div>
              <span class="badge badge-warn">${esc(n.channel)}</span>
            </div>`
          )
          .join('')
      : '<p>No unread clinic alerts.</p>';

    // Users table
    document.getElementById('users-tbody').innerHTML = (state.users || [])
      .map(
        (u) => `
        <tr>
          <td><strong>${esc(u.username)}</strong></td>
          <td>${esc(u.email)}</td>
          <td><span class="badge badge-info">${esc(u.role)}</span></td>
          <td><span class="badge ${u.account_status === 'active' ? 'badge-ok' : 'badge-danger'}">${esc(u.account_status)}</span></td>
          <td>
            <button type="button" class="btn-sm is-soft" data-toggle-user="${u.user_id}" data-next-status="${u.account_status === 'active' ? 'inactive' : 'active'}">
              ${u.account_status === 'active' ? 'Deactivate' : 'Activate'}
            </button>
          </td>
        </tr>`
      )
      .join('');

    // Doctor select for schedules
    const docSel = document.getElementById('sched-doctor');
    if (docSel) {
      docSel.innerHTML = (state.doctors || [])
        .map((d) => `<option value="${d.doctor_id}">${esc(d.full_name)} (${esc(d.specialization)})</option>`)
        .join('');
    }

    // Schedules table
    document.getElementById('schedules-tbody').innerHTML = (state.schedules || [])
      .map(
        (sc) => `
        <tr>
          <td><strong>${esc(sc.doctor_name)}</strong></td>
          <td>${esc(sc.session_date)}</td>
          <td>${esc(sc.start_time)} – ${esc(sc.end_time)}</td>
          <td>${esc(sc.booked_count)} / ${esc(sc.max_patients)}</td>
          <td>${esc(sc.avg_consult_minutes)} min</td>
        </tr>`
      )
      .join('');

    // Services table
    document.getElementById('services-tbody').innerHTML = (state.services || [])
      .map(
        (sv) => `
        <tr>
          <td><strong>${esc(sv.service_name)}</strong></td>
          <td>${esc(sv.description || '—')}</td>
          <td><strong>${money(sv.price)}</strong></td>
          <td><span class="badge ${sv.is_active ? 'badge-ok' : 'badge-danger'}">${sv.is_active ? 'Active' : 'Inactive'}</span></td>
        </tr>`
      )
      .join('');

    // Inventory select & table
    const itemSel = document.getElementById('stock-item');
    if (itemSel) {
      itemSel.innerHTML = (state.inventory || [])
        .map((it) => `<option value="${it.item_id}">${esc(it.item_name)} (${esc(it.qty_on_hand)} ${esc(it.unit)})</option>`)
        .join('');
    }
    const supSel = document.getElementById('stock-supplier');
    if (supSel) {
      supSel.innerHTML =
        '<option value="">None (Adjustment)</option>' +
        (state.suppliers || []).map((sp) => `<option value="${sp.supplier_id}">${esc(sp.supplier_name)}</option>`).join('');
    }

    document.getElementById('inventory-tbody').innerHTML = (state.inventory || [])
      .map((it) => {
        const low = Number(it.qty_on_hand) <= 10;
        return `
          <tr>
            <td><strong>${esc(it.item_name)}</strong></td>
            <td>${esc(it.category)}</td>
            <td><span class="badge ${low ? 'badge-danger' : 'badge-ok'}">${esc(it.qty_on_hand)} ${esc(it.unit)}</span></td>
            <td>${money(it.unit_cost)}</td>
            <td>${esc(it.storage_location || '—')}</td>
          </tr>`;
      })
      .join('');

    // Activity Log table
    document.getElementById('logs-tbody').innerHTML = (state.logs || [])
      .map(
        (l) => `
        <tr>
          <td><strong>${esc(l.username)}</strong></td>
          <td><span class="badge badge-info">${esc(l.action)}</span></td>
          <td>${esc(l.table_name)}</td>
          <td>${esc(l.details || '—')}</td>
          <td>${esc(String(l.logged_at || '').slice(0, 16))}</td>
        </tr>`
      )
      .join('');
  }

  // Toggle doctor-only fields when creating a user
  const roleSelect = document.getElementById('new-user-role');
  const docExtra = document.getElementById('doctor-extra-fields');
  roleSelect?.addEventListener('change', () => {
    if (docExtra) docExtra.hidden = roleSelect.value !== 'doctor';
  });

  // Create user form
  document.getElementById('create-user-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = Object.fromEntries(fd.entries());
    payload.action = 'create_user';
    try {
      if (isLive) {
        await apiRequest('/api/admin', { method: 'POST', body: JSON.stringify(payload) });
        await loadData();
      } else {
        state.users.unshift({
          user_id: Date.now(),
          username: payload.username,
          email: payload.email,
          role: payload.role,
          account_status: 'active',
        });
        render();
      }
      e.target.reset();
      if (docExtra) docExtra.hidden = true;
      showBanner(feedback, `Account "${payload.username}" (${payload.role}) created.`, true);
    } catch (err) {
      showBanner(feedback, err.message, false);
    }
  });

  // Toggle user status
  document.getElementById('users-tbody')?.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-toggle-user]');
    if (!btn) return;
    const userId = Number(btn.dataset.toggleUser);
    const nextStatus = btn.dataset.nextStatus;
    try {
      if (isLive) {
        await apiRequest('/api/admin', {
          method: 'POST',
          body: JSON.stringify({ action: 'toggle_user_status', user_id: userId, account_status: nextStatus }),
        });
        await loadData();
      } else {
        const u = state.users.find((x) => x.user_id === userId);
        if (u) u.account_status = nextStatus;
        render();
      }
      showBanner(feedback, `Updated user #${userId} status to ${nextStatus}.`, true);
    } catch (err) {
      showBanner(feedback, err.message, false);
    }
  });

  // Create schedule form
  document.getElementById('create-schedule-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = { action: 'create_schedule', ...Object.fromEntries(fd.entries()) };
    try {
      if (isLive) {
        await apiRequest('/api/admin', { method: 'POST', body: JSON.stringify(payload) });
        await loadData();
      } else {
        const doc = state.doctors.find((d) => String(d.doctor_id) === String(payload.doctor_id));
        state.schedules.unshift({
          schedule_id: Date.now(),
          doctor_name: doc?.full_name || 'Doctor',
          session_date: payload.session_date,
          start_time: payload.start_time,
          end_time: payload.end_time,
          max_patients: Number(payload.max_patients),
          booked_count: 0,
          avg_consult_minutes: Number(payload.avg_consult_minutes || 15),
        });
        render();
      }
      e.target.reset();
      showBanner(feedback, 'Doctor session schedule added.', true);
    } catch (err) {
      showBanner(feedback, err.message, false);
    }
  });

  // Create service form
  document.getElementById('create-service-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = { action: 'create_service', ...Object.fromEntries(fd.entries()) };
    try {
      if (isLive) {
        await apiRequest('/api/admin', { method: 'POST', body: JSON.stringify(payload) });
        await loadData();
      } else {
        state.services.push({
          service_id: Date.now(),
          service_name: payload.service_name,
          description: payload.description,
          price: Number(payload.price),
          is_active: 1,
        });
        render();
      }
      e.target.reset();
      showBanner(feedback, `Service "${payload.service_name}" added.`, true);
    } catch (err) {
      showBanner(feedback, err.message, false);
    }
  });

  // Stock-in / Adjustment form
  document.getElementById('stock-adjust-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = {
      action: 'stock_adjust',
      item_id: Number(fd.get('item_id')),
      supplier_id: fd.get('supplier_id') ? Number(fd.get('supplier_id')) : null,
      txn_type: fd.get('txn_type'),
      quantity: Number(fd.get('quantity')),
      expiry_date: fd.get('expiry_date') || null,
      remarks: fd.get('remarks') || null,
    };
    try {
      if (isLive) {
        await apiRequest('/api/admin', { method: 'POST', body: JSON.stringify(payload) });
        await loadData();
      } else {
        const it = state.inventory.find((x) => x.item_id === payload.item_id);
        if (it) it.qty_on_hand = Math.max(0, Number(it.qty_on_hand) + payload.quantity);
        render();
      }
      e.target.reset();
      showBanner(feedback, 'Inventory stock transaction recorded.', true);
    } catch (err) {
      showBanner(feedback, err.message, false);
    }
  });

  await loadData();
}

// =============================================================================
// 2. RECEPTIONIST DASHBOARD (reception.html)
// =============================================================================
const PREVIEW_RECEPTION = {
  appointments: [
    { appointment_id: 4, schedule_id: 2, patient_name: 'Ana Reyes', doctor_name: 'Dr. Maria Cruz', session_date: '2026-12-14', start_time: '13:00', status: 'booked', queue_no: null, queue_status: null },
    { appointment_id: 1, schedule_id: 1, patient_name: 'Ben Santos', doctor_name: 'Dr. Maria Cruz', session_date: '2026-12-14', start_time: '08:00', status: 'checked-in', queue_no: 1, queue_status: 'serving' },
    { appointment_id: 2, schedule_id: 1, patient_name: 'Carla Lim', doctor_name: 'Dr. Maria Cruz', session_date: '2026-12-14', start_time: '08:00', status: 'checked-in', queue_no: 2, queue_status: 'waiting' },
  ],
  schedules: [
    { schedule_id: 1, doctor_name: 'Dr. Maria Cruz', session_date: '2026-12-14', start_time: '08:00', end_time: '12:00', max_patients: 10, booked_count: 4 },
    { schedule_id: 2, doctor_name: 'Dr. Maria Cruz', session_date: '2026-12-14', start_time: '13:00', end_time: '17:00', max_patients: 10, booked_count: 1 },
  ],
  services: [
    { service_id: 1, service_name: 'Consultation', price: 500 },
    { service_id: 2, service_name: 'CBC Lab Test', price: 350 },
  ],
  inventory: [
    { item_id: 1, item_name: 'Paracetamol 500 mg', unit: 'tablet', qty_on_hand: 91, unit_cost: 5 },
    { item_id: 2, item_name: 'Surgical gloves', unit: 'box', qty_on_hand: 8, unit_cost: 150 },
  ],
  bills: [
    { bill_id: 1, appointment_id: 1, patient_name: 'Ben Santos', subtotal: 545, discount: 0, total_amount: 545, bill_status: 'paid' },
  ],
};

async function initReceptionDashboard() {
  if (!document.getElementById('reception-root')) return;
  const modeBanner = document.getElementById('dash-mode-banner');
  const feedback = document.getElementById('reception-feedback');
  let isLive = false;
  let state = PREVIEW_RECEPTION;

  async function loadData() {
    try {
      state = await apiRequest('/api/reception');
      isLive = true;
      if (modeBanner) modeBanner.hidden = true;
    } catch (err) {
      if (redirectIfUnauthorizedInProd(err)) return;
      isLive = false;
      state = structuredClone(PREVIEW_RECEPTION);
      if (modeBanner) modeBanner.hidden = false;
    }
    render();
  }

  function render() {
    const booked = state.appointments.filter((a) => a.status === 'booked').length;
    const checkedIn = state.appointments.filter((a) => a.status === 'checked-in').length;
    document.getElementById('kpi-booked').textContent = booked;
    document.getElementById('kpi-queue').textContent = checkedIn;
    document.getElementById('kpi-bills').textContent = state.bills.length;

    document.getElementById('walkin-schedule').innerHTML = state.schedules
      .map((s) => `<option value="${s.schedule_id}">${esc(s.doctor_name)} — ${esc(s.session_date)} (${esc(s.start_time)}) [${s.max_patients - s.booked_count} left]</option>`)
      .join('');

    document.getElementById('bill-appointment').innerHTML = state.appointments
      .filter((a) => a.status !== 'cancelled')
      .map((a) => `<option value="${a.appointment_id}">#${a.appointment_id} — ${esc(a.patient_name)} (${esc(a.doctor_name)})</option>`)
      .join('');

    document.getElementById('bill-service').innerHTML =
      '<option value="">None</option>' +
      state.services.map((s) => `<option value="${s.service_id}">${esc(s.service_name)} (${money(s.price)})</option>`).join('');

    document.getElementById('bill-item').innerHTML =
      '<option value="">None</option>' +
      state.inventory.map((i) => `<option value="${i.item_id}">${esc(i.item_name)} (${i.qty_on_hand} left · ${money(i.unit_cost)})</option>`).join('');

    document.getElementById('reception-appts-tbody').innerHTML = state.appointments
      .map(
        (a) => `
        <tr>
          <td><strong>${esc(a.patient_name)}</strong></td>
          <td>${esc(a.doctor_name)}</td>
          <td>${esc(a.session_date)} · ${esc(a.start_time)}</td>
          <td>${a.queue_no ? `<strong>#${a.queue_no}</strong> (${esc(a.queue_status)})` : '—'}</td>
          <td><span class="badge ${a.status === 'checked-in' ? 'badge-ok' : a.status === 'booked' ? 'badge-info' : 'badge-danger'}">${esc(a.status)}</span></td>
          <td>
            ${
              a.status === 'booked'
                ? `<button type="button" class="btn-sm" data-checkin="${a.appointment_id}">Check In</button>`
                : '—'
            }
          </td>
        </tr>`
      )
      .join('');

    document.getElementById('bills-tbody').innerHTML = state.bills
      .map(
        (b) => `
        <tr>
          <td><strong>#${b.bill_id}</strong></td>
          <td>${esc(b.patient_name)}</td>
          <td>${money(b.subtotal)}</td>
          <td>${money(b.discount)}</td>
          <td><strong>${money(b.total_amount)}</strong></td>
          <td><span class="badge ${b.bill_status === 'paid' ? 'badge-ok' : 'badge-warn'}">${esc(b.bill_status)}</span></td>
        </tr>`
      )
      .join('');
  }

  document.getElementById('reception-appts-tbody')?.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-checkin]');
    if (!btn) return;
    const apptId = Number(btn.dataset.checkin);
    try {
      if (isLive) {
        const res = await apiRequest('/api/checkin', { method: 'POST', body: JSON.stringify({ appointment_id: apptId }) });
        showBanner(feedback, `Checked in! Issued Queue #${res.queue_no} (Est. wait ~${res.estimated_wait_minutes} mins).`, true);
        await loadData();
      } else {
        const appt = state.appointments.find((a) => a.appointment_id === apptId);
        if (appt) {
          appt.status = 'checked-in';
          appt.queue_no = state.appointments.filter((a) => a.schedule_id === appt.schedule_id && a.queue_no).length + 1;
          appt.queue_status = 'waiting';
        }
        render();
        showBanner(feedback, `Checked in appointment #${apptId} as Queue #${appt?.queue_no}.`, true);
      }
    } catch (err) {
      showBanner(feedback, err.message, false);
    }
  });

  document.getElementById('walkin-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = { action: 'walkin', ...Object.fromEntries(fd.entries()) };
    try {
      if (isLive) {
        const res = await apiRequest('/api/reception', { method: 'POST', body: JSON.stringify(payload) });
        showBanner(feedback, `Walk-in registered as Queue #${res.queue_no}.`, true);
        await loadData();
      } else {
        state.appointments.unshift({
          appointment_id: Date.now(),
          schedule_id: Number(payload.schedule_id),
          patient_name: payload.full_name,
          doctor_name: 'Dr. Maria Cruz',
          session_date: 'Today',
          start_time: 'Walk-in',
          status: 'checked-in',
          queue_no: 3,
          queue_status: 'waiting',
        });
        render();
        showBanner(feedback, `Walk-in "${payload.full_name}" added to queue.`, true);
      }
      e.target.reset();
    } catch (err) {
      showBanner(feedback, err.message, false);
    }
  });

  document.getElementById('billing-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const items = [];
    if (fd.get('service_id')) items.push({ service_id: Number(fd.get('service_id')), quantity: 1 });
    if (fd.get('item_id')) items.push({ item_id: Number(fd.get('item_id')), quantity: Number(fd.get('item_qty') || 1) });
    const amountPaid = Number(fd.get('amount_paid') || 0);
    const payload = {
      appointment_id: Number(fd.get('appointment_id')),
      discount: Number(fd.get('discount') || 0),
      items,
      payment: amountPaid > 0 ? { amount_paid: amountPaid, payment_method: fd.get('payment_method'), reference_no: fd.get('reference_no') || null } : null,
    };
    try {
      if (isLive) {
        const res = await apiRequest('/api/billing', { method: 'POST', body: JSON.stringify(payload) });
        showBanner(feedback, `Bill #${res.bill_id} issued (${money(res.total_amount)}, ${res.bill_status}). Stock updated.`, true);
        await loadData();
      } else {
        state.bills.unshift({
          bill_id: state.bills.length + 1,
          appointment_id: payload.appointment_id,
          patient_name: 'Patient',
          subtotal: 500,
          discount: payload.discount,
          total_amount: Math.max(0, 500 - payload.discount),
          bill_status: amountPaid >= 500 - payload.discount ? 'paid' : 'partial',
        });
        render();
        showBanner(feedback, 'Preview bill created and inventory deducted.', true);
      }
      e.target.reset();
    } catch (err) {
      showBanner(feedback, err.message, false);
    }
  });

  await loadData();
}

// =============================================================================
// 3. DOCTOR DASHBOARD (doctor.html)
// =============================================================================
const PREVIEW_DOCTOR = {
  doctor: { doctor_id: 1, full_name: 'Dr. Maria Cruz', specialization: 'General Medicine', license_no: 'LIC-001' },
  queue: [
    { ticket_id: 1, appointment_id: 1, queue_no: 1, queue_status: 'serving', patient_name: 'Ana Reyes', sex: 'F', allergies: 'Penicillin, Ibuprofen', session_date: '2026-12-14' },
    { ticket_id: 2, appointment_id: 2, queue_no: 2, queue_status: 'waiting', patient_name: 'Ben Santos', sex: 'M', allergies: null, session_date: '2026-12-14' },
  ],
  medicines: [
    { medicine_id: 1, generic_name: 'Paracetamol', brand_name: 'Biogesic', dosage_form: 'tablet', strength: '500 mg' },
    { medicine_id: 2, generic_name: 'Amoxicillin', brand_name: null, dosage_form: 'capsule', strength: '500 mg' },
  ],
  consultations: [
    { consultation_id: 1, patient_name: 'Ana Reyes', chief_complaint: 'Fever for 3 days', blood_pressure: '120/80', temperature: 38.5, diagnosis: 'Viral infection', consulted_at: '2026-12-14 09:10' },
  ],
};

async function initDoctorDashboard() {
  if (!document.getElementById('doctor-root')) return;
  const modeBanner = document.getElementById('dash-mode-banner');
  const feedback = document.getElementById('doctor-feedback');
  let isLive = false;
  let state = PREVIEW_DOCTOR;

  async function loadData() {
    try {
      state = await apiRequest('/api/doctor');
      isLive = true;
      if (modeBanner) modeBanner.hidden = true;
    } catch (err) {
      if (redirectIfUnauthorizedInProd(err)) return;
      isLive = false;
      state = structuredClone(PREVIEW_DOCTOR);
      if (modeBanner) modeBanner.hidden = false;
    }
    render();
  }

  function updateAllergyBanner(apptId) {
    const banner = document.getElementById('allergy-banner');
    const row = state.queue.find((q) => String(q.appointment_id) === String(apptId));
    if (!banner || !row) return;
    if (row.allergies) {
      banner.classList.remove('is-clear');
      banner.innerHTML = `<strong>Allergy Warning (${esc(row.patient_name)}):</strong> ${esc(row.allergies)} — cross-check before prescribing.`;
    } else {
      banner.classList.add('is-clear');
      banner.innerHTML = `<strong>Allergy Check (${esc(row.patient_name)}):</strong> No known allergies recorded.`;
    }
  }

  function render() {
    if (state.doctor) {
      document.getElementById('doc-heading-name').textContent = state.doctor.full_name;
    }
    document.getElementById('kpi-doc-waiting').textContent = state.queue.filter((q) => q.queue_status === 'waiting').length;
    document.getElementById('kpi-doc-serving').textContent = state.queue.filter((q) => q.queue_status === 'serving').length;
    document.getElementById('kpi-doc-consults').textContent = state.consultations.length;

    const apptSel = document.getElementById('consult-appt');
    apptSel.innerHTML = state.queue
      .map((q) => `<option value="${q.appointment_id}">Queue #${q.queue_no} — ${esc(q.patient_name)} (${esc(q.queue_status)})</option>`)
      .join('');
    if (state.queue.length) updateAllergyBanner(apptSel.value);

    document.getElementById('rx-medicine').innerHTML =
      '<option value="">No prescription</option>' +
      state.medicines
        .map((m) => `<option value="${m.medicine_id}">${esc(m.generic_name)}${m.brand_name ? ` (${esc(m.brand_name)})` : ''} · ${esc(m.strength)}</option>`)
        .join('');

    document.getElementById('doctor-queue-tbody').innerHTML = state.queue
      .map(
        (q) => `
        <tr>
          <td><strong>#${q.queue_no}</strong></td>
          <td><strong>${esc(q.patient_name)}</strong></td>
          <td>${q.allergies ? `<span class="badge badge-danger">${esc(q.allergies)}</span>` : '<span class="badge badge-ok">None</span>'}</td>
          <td><span class="badge ${q.queue_status === 'serving' ? 'badge-ok' : q.queue_status === 'waiting' ? 'badge-info' : 'badge-warn'}">${esc(q.queue_status)}</span></td>
          <td>
            ${q.queue_status === 'waiting' ? `<button type="button" class="btn-sm" data-qstatus="${q.ticket_id}" data-next="serving">Call Now</button>` : ''}
            ${q.queue_status === 'serving' ? `<button type="button" class="btn-sm is-soft" data-qstatus="${q.ticket_id}" data-next="done">Mark Done</button>` : ''}
          </td>
        </tr>`
      )
      .join('');

    document.getElementById('doctor-consults-tbody').innerHTML = state.consultations
      .map(
        (c) => `
        <tr>
          <td><strong>${esc(c.patient_name)}</strong></td>
          <td>${esc(c.chief_complaint)}</td>
          <td>${esc(c.blood_pressure || '—')} / ${c.temperature ? `${esc(c.temperature)}°C` : '—'}</td>
          <td>${esc(c.diagnosis || '—')}</td>
        </tr>`
      )
      .join('');
  }

  document.getElementById('consult-appt')?.addEventListener('change', (e) => updateAllergyBanner(e.target.value));

  document.getElementById('doctor-queue-tbody')?.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-qstatus]');
    if (!btn) return;
    const ticketId = Number(btn.dataset.qstatus);
    const next = btn.dataset.next;
    try {
      if (isLive) {
        await apiRequest('/api/doctor', { method: 'POST', body: JSON.stringify({ action: 'update_queue_status', ticket_id: ticketId, queue_status: next }) });
        await loadData();
      } else {
        const q = state.queue.find((x) => x.ticket_id === ticketId);
        if (q) q.queue_status = next;
        render();
      }
      showBanner(feedback, `Queue ticket #${ticketId} marked as ${next}.`, true);
    } catch (err) {
      showBanner(feedback, err.message, false);
    }
  });

  document.getElementById('consultation-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const rxItems = [];
    if (fd.get('medicine_id')) {
      rxItems.push({
        medicine_id: Number(fd.get('medicine_id')),
        dosage: fd.get('dosage') || '1 tablet',
        frequency: fd.get('frequency') || '3x daily',
        duration_days: Number(fd.get('duration_days') || 3),
        quantity: Number(fd.get('quantity') || 9),
      });
    }
    const payload = {
      action: 'save_consultation',
      appointment_id: Number(fd.get('appointment_id')),
      chief_complaint: fd.get('chief_complaint'),
      blood_pressure: fd.get('blood_pressure'),
      temperature: fd.get('temperature'),
      weight_kg: fd.get('weight_kg'),
      diagnosis: fd.get('diagnosis'),
      doctor_notes: fd.get('doctor_notes'),
      rx_instructions: fd.get('rx_instructions'),
      rx_items: rxItems,
      lab_test_name: fd.get('lab_test_name'),
    };
    try {
      if (isLive) {
        await apiRequest('/api/doctor', { method: 'POST', body: JSON.stringify(payload) });
        await loadData();
      } else {
        state.consultations.unshift({
          consultation_id: Date.now(),
          patient_name: 'Patient',
          chief_complaint: payload.chief_complaint,
          blood_pressure: payload.blood_pressure,
          temperature: payload.temperature,
          diagnosis: payload.diagnosis,
        });
        render();
      }
      e.target.reset();
      showBanner(feedback, 'Consultation, prescription, and lab order saved.', true);
    } catch (err) {
      showBanner(feedback, err.message, false);
    }
  });

  await loadData();
}

// =============================================================================
// 4. PATIENT DASHBOARD (patient.html)
// =============================================================================
const PREVIEW_PATIENT = {
  patient: { full_name: 'Ana Reyes', allergies: 'Penicillin' },
  activeTicket: { queue_no: 2, queue_status: 'waiting', doctor_name: 'Dr. Maria Cruz', session_date: '2026-12-14', waiting_ahead: 1, avg_consult_minutes: 15, estimated_wait_minutes: 15 },
  appointments: [
    { appointment_id: 4, doctor_name: 'Dr. Maria Cruz', specialization: 'General Medicine', session_date: '2026-12-14', start_time: '13:00', status: 'booked' },
    { appointment_id: 1, doctor_name: 'Dr. Maria Cruz', specialization: 'General Medicine', session_date: '2026-12-14', start_time: '08:00', status: 'checked-in' },
  ],
  prescriptions: [
    { generic_name: 'Paracetamol', brand_name: 'Biogesic', strength: '500 mg', dosage: '1 tablet', frequency: '3 times a day', duration_days: 3, instructions: 'Drink plenty of water.' },
  ],
  labs: [{ test_name: 'CBC', lab_status: 'requested', result_summary: null }],
  bills: [{ bill_id: 1, total_amount: 545, bill_status: 'paid', issued_at: '2026-12-14' }],
};

async function initPatientDashboard() {
  if (!document.getElementById('patient-root')) return;
  const modeBanner = document.getElementById('dash-mode-banner');
  const feedback = document.getElementById('patient-feedback');
  let isLive = false;
  let state = PREVIEW_PATIENT;

  async function loadData() {
    try {
      state = await apiRequest('/api/patient');
      isLive = true;
      if (modeBanner) modeBanner.hidden = true;
    } catch (err) {
      if (redirectIfUnauthorizedInProd(err)) return;
      isLive = false;
      state = structuredClone(PREVIEW_PATIENT);
      if (modeBanner) modeBanner.hidden = false;
    }
    render();
  }

  function render() {
    if (state.patient) {
      document.getElementById('pat-name').textContent = state.patient.full_name;
    }
    const ticketCard = document.getElementById('live-ticket-wrap');
    if (state.activeTicket) {
      const t = state.activeTicket;
      ticketCard.innerHTML = `
        <div class="live-ticket-card">
          <div>
            <h3>Live Queue Ticket</h3>
            <p>${esc(t.doctor_name)} · ${esc(t.session_date)} · ${t.waiting_ahead} patient(s) ahead</p>
            <p>Estimated Wait: <strong>~${t.estimated_wait_minutes} minutes</strong> (${t.waiting_ahead} × ${t.avg_consult_minutes} min)</p>
          </div>
          <div class="ticket-big-num">#${String(t.queue_no).padStart(2, '0')}</div>
        </div>`;
    } else {
      ticketCard.innerHTML = '<div class="panel"><p>No active queue ticket. Check in at reception upon arrival to receive your ticket.</p></div>';
    }

    document.getElementById('pat-appts-tbody').innerHTML = state.appointments
      .map(
        (a) => `
        <tr>
          <td><strong>${esc(a.doctor_name)}</strong></td>
          <td>${esc(a.specialization)}</td>
          <td>${esc(a.session_date)} · ${esc(a.start_time)}</td>
          <td><span class="badge ${a.status === 'booked' ? 'badge-info' : a.status === 'checked-in' ? 'badge-ok' : 'badge-danger'}">${esc(a.status)}</span></td>
          <td>${a.status === 'booked' ? `<button type="button" class="btn-sm is-danger" data-cancel-appt="${a.appointment_id}">Cancel</button>` : '—'}</td>
        </tr>`
      )
      .join('');

    document.getElementById('pat-rx-tbody').innerHTML = state.prescriptions
      .map(
        (p) => `
        <tr>
          <td><strong>${esc(p.generic_name)}</strong>${p.brand_name ? ` (${esc(p.brand_name)})` : ''} · ${esc(p.strength)}</td>
          <td>${esc(p.dosage)} · ${esc(p.frequency)} (${esc(p.duration_days)}d)</td>
          <td>${esc(p.instructions || '—')}</td>
        </tr>`
      )
      .join('');

    document.getElementById('pat-bills-tbody').innerHTML = state.bills
      .map(
        (b) => `
        <tr>
          <td><strong>#${b.bill_id}</strong></td>
          <td>${money(b.total_amount)}</td>
          <td><span class="badge ${b.bill_status === 'paid' ? 'badge-ok' : 'badge-warn'}">${esc(b.bill_status)}</span></td>
        </tr>`
      )
      .join('');
  }

  document.getElementById('pat-appts-tbody')?.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-cancel-appt]');
    if (!btn) return;
    const apptId = Number(btn.dataset.cancelAppt);
    try {
      if (isLive) {
        await apiRequest('/api/patient', { method: 'POST', body: JSON.stringify({ action: 'cancel_appointment', appointment_id: apptId }) });
        await loadData();
      } else {
        const a = state.appointments.find((x) => x.appointment_id === apptId);
        if (a) a.status = 'cancelled';
        render();
      }
      showBanner(feedback, `Appointment #${apptId} cancelled.`, true);
    } catch (err) {
      showBanner(feedback, err.message, false);
    }
  });

  await loadData();
}

initAdminDashboard();
initReceptionDashboard();
initDoctorDashboard();
initPatientDashboard();

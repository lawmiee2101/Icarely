// =============================================================================
// iCarely — Shared Clinic Data & Page Interactions (Doctors + Booking)
// Structured directly from DOCTOR_TABLE & SCHEDULE_TABLE in schema.sql
// =============================================================================

let CLINIC_DOCTORS = [
  {
    doctor_id: 1,
    full_name: 'Dr. Elena Santos',
    initials: 'ES',
    specialization: 'General Medicine',
    license_no: 'PRC-0148291',
    contact_no: '0917-412-8801',
    sessions: [
      { schedule_id: 101, session_date: '2026-12-09', label: 'Wed, Dec 9', start_time: '09:00 AM', end_time: '12:00 PM', max_patients: 15, booked_count: 11, avg_consult_minutes: 15 },
      { schedule_id: 102, session_date: '2026-12-10', label: 'Thu, Dec 10', start_time: '01:30 PM', end_time: '04:30 PM', max_patients: 12, booked_count: 5, avg_consult_minutes: 15 },
    ],
  },
  {
    doctor_id: 2,
    full_name: 'Dr. Marco Villanueva',
    initials: 'MV',
    specialization: 'Internal Medicine',
    license_no: 'PRC-0132044',
    contact_no: '0917-554-1920',
    sessions: [
      { schedule_id: 103, session_date: '2026-12-09', label: 'Wed, Dec 9', start_time: '01:00 PM', end_time: '05:00 PM', max_patients: 10, booked_count: 10, avg_consult_minutes: 20 },
      { schedule_id: 104, session_date: '2026-12-11', label: 'Fri, Dec 11', start_time: '09:00 AM', end_time: '12:00 PM', max_patients: 10, booked_count: 4, avg_consult_minutes: 20 },
    ],
  },
  {
    doctor_id: 3,
    full_name: 'Dr. Clara Reyes',
    initials: 'CR',
    specialization: 'Pediatrics',
    license_no: 'PRC-0159832',
    contact_no: '0918-302-7741',
    sessions: [
      { schedule_id: 105, session_date: '2026-12-09', label: 'Wed, Dec 9', start_time: '08:30 AM', end_time: '11:30 AM', max_patients: 14, booked_count: 8, avg_consult_minutes: 15 },
      { schedule_id: 106, session_date: '2026-12-10', label: 'Thu, Dec 10', start_time: '08:30 AM', end_time: '11:30 AM', max_patients: 14, booked_count: 3, avg_consult_minutes: 15 },
    ],
  },
  {
    doctor_id: 4,
    full_name: 'Dr. Sofia Mendoza',
    initials: 'SM',
    specialization: 'OB-GYN',
    license_no: 'PRC-0127610',
    contact_no: '0917-889-4102',
    sessions: [
      { schedule_id: 107, session_date: '2026-12-10', label: 'Thu, Dec 10', start_time: '10:00 AM', end_time: '02:00 PM', max_patients: 12, booked_count: 9, avg_consult_minutes: 20 },
      { schedule_id: 108, session_date: '2026-12-12', label: 'Sat, Dec 12', start_time: '09:00 AM', end_time: '01:00 PM', max_patients: 12, booked_count: 4, avg_consult_minutes: 20 },
    ],
  },
  {
    doctor_id: 5,
    full_name: 'Dr. Rafael Cruz',
    initials: 'RC',
    specialization: 'Dermatology',
    license_no: 'PRC-0164128',
    contact_no: '0919-601-3395',
    sessions: [
      { schedule_id: 109, session_date: '2026-12-09', label: 'Wed, Dec 9', start_time: '02:00 PM', end_time: '05:30 PM', max_patients: 14, booked_count: 6, avg_consult_minutes: 15 },
      { schedule_id: 110, session_date: '2026-12-11', label: 'Fri, Dec 11', start_time: '02:00 PM', end_time: '05:30 PM', max_patients: 14, booked_count: 2, avg_consult_minutes: 15 },
    ],
  },
  {
    doctor_id: 6,
    full_name: 'Dr. Adrian Lim',
    initials: 'AL',
    specialization: 'General Medicine',
    license_no: 'PRC-0151109',
    contact_no: '0917-220-9045',
    sessions: [
      { schedule_id: 111, session_date: '2026-12-10', label: 'Thu, Dec 10', start_time: '08:00 AM', end_time: '11:30 AM', max_patients: 16, booked_count: 7, avg_consult_minutes: 12 },
      { schedule_id: 112, session_date: '2026-12-12', label: 'Sat, Dec 12', start_time: '01:00 PM', end_time: '04:30 PM', max_patients: 16, booked_count: 5, avg_consult_minutes: 12 },
    ],
  },
];

// =============================================================================
// Find a Doctor Page Logic
// =============================================================================

// Escapes dynamic text before injecting into HTML templates (XSS protection)
function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Sends a request to /api/tidb and returns the rows from TiDB
async function callApi(endpoint, params = {}) {
  const res = await fetch('/api/tidb', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ endpoint, params }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.data?.result?.message || json?.error || 'Request failed');
  }
  return json?.data?.rows || [];
}

// Calls dedicated transactional JSON API routes (/api/appointments, /api/auth/login, etc.)
async function callJsonApi(url, payload, method = 'POST') {
  const res = await fetch(url, {
    method,
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: method === 'GET' ? undefined : JSON.stringify(payload || {}),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.error || 'Request failed');
  }
  return json;
}

// Turns '2026-12-14' into 'Mon, Dec 14'
function formatSessionLabel(dateStr) {
  const d = new Date(`${dateStr}T00:00:00`);
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

// Turns '13:00:00' into '01:00 PM'
function formatTime(timeStr) {
  const [h, m] = String(timeStr).split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 || 12;
  return `${String(hour12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${suffix}`;
}

// Turns 'Dr. Maria Cruz' into 'MC'
function getInitials(name) {
  return name.replace(/^Dr\.?\s*/i, '').split(/\s+/).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
}

let usingSampleData = false;

// Gets doctors and sessions from TiDB and replaces the sample data
async function loadClinicData() {
  try {
    const [doctors, schedules] = await Promise.all([callApi('doctors'), callApi('schedules')]);
    usingSampleData = false;
    CLINIC_DOCTORS = doctors.map((doc) => ({
      doctor_id: Number(doc.doctor_id),
      full_name: doc.full_name,
      initials: getInitials(doc.full_name),
      specialization: doc.specialization,
      license_no: doc.license_no,
      contact_no: doc.contact_no,
      sessions: schedules
        .filter((s) => Number(s.doctor_id) === Number(doc.doctor_id))
        .map((s) => ({
          schedule_id: Number(s.schedule_id),
          session_date: s.session_date,
          label: formatSessionLabel(s.session_date),
          start_time: formatTime(s.start_time),
          end_time: formatTime(s.end_time),
          max_patients: Number(s.max_patients),
          booked_count: Number(s.booked_count),
          avg_consult_minutes: Number(s.avg_consult_minutes),
        })),
    }));
  } catch (err) {
    usingSampleData = true;
    console.warn('Could not load from the database. Using sample data.', err);
  }
}

function initDoctorsPage() {
  const grid = document.getElementById('doctor-grid');
  if (!grid) return;

  const searchInput = document.getElementById('doctor-search');
  const pillsWrap = document.getElementById('spec-filters');
  const countEl = document.getElementById('doctor-count');
  let activeSpec = 'All';

  // Pre-fill search input if navigated from the homepage Hero Quick Search (?q=...)
  const initialQuery = new URLSearchParams(window.location.search).get('q');
  if (searchInput && initialQuery) {
    searchInput.value = initialQuery;
  }

  const specializations = ['All', ...new Set(CLINIC_DOCTORS.map((d) => d.specialization))];

  pillsWrap.innerHTML = specializations
    .map(
      (spec) =>
        `<button type="button" class="filter-pill${spec === activeSpec ? ' is-active' : ''}" data-spec="${spec}">${spec}</button>`
    )
    .join('');

  function renderDoctors() {
    const query = (searchInput?.value || '').trim().toLowerCase();
    const filtered = CLINIC_DOCTORS.filter((doc) => {
      const matchesSpec = activeSpec === 'All' || doc.specialization === activeSpec;
      const matchesQuery =
        !query ||
        doc.full_name.toLowerCase().includes(query) ||
        doc.specialization.toLowerCase().includes(query) ||
        doc.license_no.toLowerCase().includes(query);
      return matchesSpec && matchesQuery;
    });

    if (countEl) {
      const baseText = `${filtered.length} ${filtered.length === 1 ? 'doctor' : 'doctors'} available`;
      countEl.textContent = usingSampleData ? `${baseText} (offline preview data)` : baseText;
    }

    if (!filtered.length) {
      grid.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <h3>No doctors match your search</h3>
          <p>Try a different name or switch back to All specializations.</p>
        </div>`;
      return;
    }

    grid.innerHTML = filtered
      .map((doc) => {
        const firstOpen = doc.sessions.find((s) => s.booked_count < s.max_patients);
        const bookHref = firstOpen
          ? `book.html?doctor=${doc.doctor_id}&schedule=${firstOpen.schedule_id}`
          : `book.html?doctor=${doc.doctor_id}`;
        const avgPace = doc.sessions[0]?.avg_consult_minutes ?? 15;

        const sessionsHtml = doc.sessions
          .map((s) => {
            const remaining = s.max_patients - s.booked_count;
            const isFull = remaining <= 0;
            return `
              <div class="session-row">
                <div class="session-time">
                  <strong>${s.label}</strong>
                  <span>${s.start_time} – ${s.end_time}</span>
                </div>
                <span class="slot-status${isFull ? ' is-full' : ''}">
                  ${isFull ? 'Session Full' : `${remaining} / ${s.max_patients} left`}
                </span>
              </div>`;
          })
          .join('');

        return `
          <article class="doctor-card">
            <div class="doctor-top">
              <div class="doctor-monogram" aria-hidden="true">${escapeHtml(doc.initials)}</div>
              <div>
                <h3>${escapeHtml(doc.full_name)}</h3>
                <div class="doctor-spec">${escapeHtml(doc.specialization)}</div>
              </div>
            </div>

            <div class="doctor-details">
              <span class="meta-chip">License <strong>${escapeHtml(doc.license_no)}</strong></span>
              <span class="meta-chip">Pace <strong>~${escapeHtml(avgPace)} min</strong></span>
            </div>

            <div class="doctor-sessions">${sessionsHtml}</div>

            <a class="btn btn-dark" href="${bookHref}">Book Appointment</a>
          </article>`;
      })
      .join('');
  }

  pillsWrap.addEventListener('click', (event) => {
    const btn = event.target.closest('.filter-pill');
    if (!btn) return;
    activeSpec = btn.dataset.spec;
    pillsWrap.querySelectorAll('.filter-pill').forEach((el) => {
      el.classList.toggle('is-active', el === btn);
    });
    renderDoctors();
  });

  searchInput?.addEventListener('input', renderDoctors);
  renderDoctors();
}

// =============================================================================
// Book Appointment Page Logic
// =============================================================================
function initBookingPage() {
  const form = document.getElementById('booking-form');
  if (!form) return;

  const doctorSelect = document.getElementById('doctor-select');
  const sessionPicker = document.getElementById('session-picker');
  const feedbackEl = document.getElementById('booking-feedback');
  const layoutEl = document.getElementById('booking-layout');
  const confirmEl = document.getElementById('booking-confirm');
  const confirmSummaryEl = document.getElementById('confirm-summary');
  const resetBtn = document.getElementById('book-another-btn');

  // Summary targets
  const sumDoctor = document.getElementById('sum-doctor');
  const sumSpec = document.getElementById('sum-spec');
  const sumSession = document.getElementById('sum-session');
  const sumSlots = document.getElementById('sum-slots');
  const sumPace = document.getElementById('sum-pace');

  const params = new URLSearchParams(window.location.search);
  const initialDoctorId = Number(params.get('doctor')) || CLINIC_DOCTORS[0].doctor_id;
  const initialScheduleId = Number(params.get('schedule')) || null;

  let selectedDoctor = CLINIC_DOCTORS.find((d) => d.doctor_id === initialDoctorId) || CLINIC_DOCTORS[0];
  let selectedSession = null;

  // Track submitted bookings in memory to demonstrate no-duplicate-booking rule
  const recentBookings = new Set();

  doctorSelect.innerHTML = CLINIC_DOCTORS.map(
    (doc) =>
      `<option value="${doc.doctor_id}"${doc.doctor_id === selectedDoctor.doctor_id ? ' selected' : ''}>${doc.full_name} — ${doc.specialization}</option>`
  ).join('');

  function updateSummary() {
    sumDoctor.textContent = selectedDoctor.full_name;
    sumSpec.textContent = selectedDoctor.specialization;
    if (selectedSession) {
      const remaining = selectedSession.max_patients - selectedSession.booked_count;
      sumSession.textContent = `${selectedSession.label}, ${selectedSession.start_time}`;
      sumSlots.textContent = `${remaining} of ${selectedSession.max_patients} left`;
      sumPace.textContent = `~${selectedSession.avg_consult_minutes} mins / patient`;
    } else {
      sumSession.textContent = 'Select a session';
      sumSlots.textContent = '—';
      sumPace.textContent = '—';
    }
  }

  function renderSessions(preferredScheduleId = null) {
    const preferred = selectedDoctor.sessions.find(
      (s) => s.schedule_id === preferredScheduleId && s.booked_count < s.max_patients
    );
    const firstAvailable = selectedDoctor.sessions.find((s) => s.booked_count < s.max_patients);
    selectedSession = preferred || firstAvailable || null;

    sessionPicker.innerHTML = selectedDoctor.sessions
      .map((s) => {
        const remaining = s.max_patients - s.booked_count;
        const isFull = remaining <= 0;
        const isSelected = selectedSession && selectedSession.schedule_id === s.schedule_id;
        return `
          <button
            type="button"
            class="session-option${isSelected ? ' is-selected' : ''}"
            data-schedule-id="${s.schedule_id}"
            ${isFull ? 'disabled' : ''}
          >
            <strong>${s.label}</strong>
            <span>${s.start_time} – ${s.end_time}</span>
            <small>${isFull ? 'Session Full (No Overbooking)' : `${remaining} / ${s.max_patients} slots available`}</small>
          </button>`;
      })
      .join('');

    updateSummary();
  }

  doctorSelect.addEventListener('change', () => {
    const id = Number(doctorSelect.value);
    selectedDoctor = CLINIC_DOCTORS.find((d) => d.doctor_id === id) || CLINIC_DOCTORS[0];
    renderSessions();
    if (feedbackEl) feedbackEl.hidden = true;
  });

  sessionPicker.addEventListener('click', (event) => {
    const btn = event.target.closest('.session-option');
    if (!btn || btn.disabled) return;
    const schedId = Number(btn.dataset.scheduleId);
    selectedSession = selectedDoctor.sessions.find((s) => s.schedule_id === schedId) || null;
    sessionPicker.querySelectorAll('.session-option').forEach((el) => {
      el.classList.toggle('is-selected', el === btn);
    });
    updateSummary();
    if (feedbackEl) feedbackEl.hidden = true;
  });

 form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!selectedSession) {
      feedbackEl.textContent = 'Please select an available doctor session before booking.';
      feedbackEl.hidden = false;
      return;
    }

    const formData = new FormData(form);
    const fullName = String(formData.get('full_name') || '').trim();
    const contactNo = String(formData.get('contact_no') || '').trim();
    const birthDate = String(formData.get('birth_date') || '').trim();
    const sex = String(formData.get('sex') || '').trim();
    const allergies = String(formData.get('allergies') || '').trim() || 'None declared';

    const duplicateKey = `${selectedSession.schedule_id}:${fullName.toLowerCase()}:${contactNo}`;
    if (recentBookings.has(duplicateKey)) {
      feedbackEl.textContent = 'You already hold an active booking for this doctor session (duplicate bookings are not allowed).';
      feedbackEl.hidden = false;
      return;
    }

    // Save the booking atomically via POST /api/appointments (FOR UPDATE capacity & duplicate guard)
    let bookedResult;
    try {
      bookedResult = await callJsonApi('/api/appointments', {
        full_name: fullName,
        birth_date: birthDate,
        sex,
        contact_no: contactNo,
        address: String(formData.get('address') || '').trim(),
        allergies: String(formData.get('allergies') || '').trim(),
        schedule_id: selectedSession.schedule_id,
      });
      selectedSession.booked_count = Number(bookedResult.booked_count);
    } catch (err) {
      feedbackEl.textContent = err.message || 'Booking failed. Please try again.';
      feedbackEl.hidden = false;
      return;
    }
    recentBookings.add(duplicateKey);
    feedbackEl.hidden = true;

    const refCode = `IC-${bookedResult.appointment_id || selectedSession.schedule_id}`;
    confirmSummaryEl.innerHTML = `
      <div class="summary-row"><span>Reference</span><strong>${escapeHtml(refCode)}</strong></div>
      <div class="summary-row"><span>Patient</span><strong>${escapeHtml(fullName)} (${escapeHtml(sex)}, ${escapeHtml(birthDate)})</strong></div>
      <div class="summary-row"><span>Doctor</span><strong>${escapeHtml(selectedDoctor.full_name)}</strong></div>
      <div class="summary-row"><span>Session</span><strong>${escapeHtml(selectedSession.label)} · ${escapeHtml(selectedSession.start_time)} – ${escapeHtml(selectedSession.end_time)}</strong></div>
      <div class="summary-row"><span>Allergies</span><strong>${escapeHtml(allergies)}</strong></div>
      <div class="summary-row"><span>Status</span><strong>Booked (Check in at reception for queue ticket)</strong></div>
    `;

    layoutEl.hidden = true;
    confirmEl.hidden = false;
  });

  resetBtn?.addEventListener('click', () => {
    form.reset();
    renderSessions();
    confirmEl.hidden = true;
    layoutEl.hidden = false;
  });

  renderSessions(initialScheduleId);
}

// =============================================================================
// Unified Sign In Page Logic (Patient, Receptionist, Doctor, Admin)
// Matches USER_TABLE (username, email, password_hash, role, account_status)
// =============================================================================
const DEMO_USERS = [
  { username: 'pat1', password: 'password123', role: 'patient' },
  { username: 'recep1', password: 'password123', role: 'receptionist' },
  { username: 'doc1', password: 'password123', role: 'doctor' },
  { username: 'admin1', password: 'password123', role: 'admin' },
];

function initLoginPage() {
  const form = document.getElementById('login-form');
  if (!form) return;

  const identifierInput = document.getElementById('login-identifier');
  const passwordInput = document.getElementById('login-password');
  const toggleBtn = document.getElementById('toggle-password');
  const feedbackEl = document.getElementById('login-feedback');
  const demoButtons = document.querySelectorAll('[data-demo-role]');

  toggleBtn?.addEventListener('click', () => {
    const isPassword = passwordInput.type === 'password';
    passwordInput.type = isPassword ? 'text' : 'password';
    toggleBtn.textContent = isPassword ? 'Hide' : 'Show';
    toggleBtn.setAttribute('aria-pressed', String(isPassword));
  });

  demoButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const user = DEMO_USERS.find((u) => u.role === btn.dataset.demoRole);
      if (!user) return;
      identifierInput.value = user.username;
      passwordInput.value = user.password;
      feedbackEl.hidden = true;
      identifierInput.focus();
    });
  });

    form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const identifier = identifierInput.value.trim();
    const password = passwordInput.value;

    try {
      const { user, redirectTo } = await callJsonApi('/api/auth/login', { identifier, password });
      feedbackEl.classList.add('is-success');
      feedbackEl.textContent = `Signed in as ${user.username} (${user.role}). Opening workspace...`;
      feedbackEl.hidden = false;
      const pageFile = (redirectTo || '').split('/').pop() || 'patient.html';
      window.setTimeout(() => {
        window.location.href = pageFile;
      }, 450);
    } catch (err) {
      // Allow local static preview of role dashboards when /api/auth/login is unavailable (404)
      const demo = DEMO_USERS.find((u) => u.username.toLowerCase() === identifier.toLowerCase() && u.password === password);
      if (demo && /404|Failed to fetch|Request failed/i.test(err.message || '')) {
        const localRoutes = { admin: 'admin.html', receptionist: 'reception.html', doctor: 'doctor.html', patient: 'patient.html' };
        feedbackEl.classList.add('is-success');
        feedbackEl.textContent = `Local preview mode — opening ${demo.role} workspace...`;
        feedbackEl.hidden = false;
        window.setTimeout(() => {
          window.location.href = localRoutes[demo.role] || 'patient.html';
        }, 450);
        return;
      }
      feedbackEl.classList.remove('is-success');
      feedbackEl.textContent = err.message || 'Sign in failed.';
      feedbackEl.hidden = false;
    }
  });
}

// Load doctors and sessions from TiDB first, then start the pages
(async () => {
  if (document.getElementById('doctor-grid') || document.getElementById('booking-form')) {
    await loadClinicData();
  }
  initDoctorsPage();
  initBookingPage();
  initLoginPage();
})();
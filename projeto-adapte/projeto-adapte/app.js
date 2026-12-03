const ROLE_LABELS = {
  student: 'Aluno',
  teacher: 'Professor',
  admin: 'Administrador',
};

async function api(path, options = {}) {
  const response = await fetch(path, {
    credentials: 'same-origin',
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  });
  const contentType = response.headers.get('content-type') || '';
  const result = contentType.includes('application/json')
    ? await response.json()
    : null;
  if (!response.ok) {
    throw new Error(result?.error || 'Não foi possível concluir a solicitação.');
  }
  return result;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

function showMessage(message, kind = 'notice') {
  let box = document.getElementById('backendMessage');
  if (!box) {
    box = document.createElement('div');
    box.id = 'backendMessage';
    box.className = kind;
    const main = document.querySelector('main.main');
    if (main) main.prepend(box);
    else (document.querySelector('.login-form') || document.body).append(box);
  }
  box.className = kind;
  box.style.marginBottom = '16px';
  box.textContent = message;
  if (message.includes('Faça login')) {
    const link = document.createElement('a');
    link.href = 'login.html';
    link.textContent = ' Entrar';
    link.style.fontWeight = '800';
    link.style.marginLeft = '6px';
    box.append(link);
  }
}

function dateLabel(value, includeYear = true) {
  if (!value) return '—';
  const parsed = new Date(`${value}T00:00:00`);
  return Number.isNaN(parsed.getTime())
    ? value
    : parsed.toLocaleDateString('pt-BR', includeYear
      ? { timeZone: 'UTC' }
      : { day: '2-digit', month: '2-digit', timeZone: 'UTC' });
}

function statusLabel(status) {
  const pending = status === 'pending';
  return `<span class="status${pending ? ' pending' : ''}">${pending ? 'Em análise' : 'Concluída'}</span>`;
}

function setTableRows(table, rows, emptyMessage = 'Nenhum registro encontrado.') {
  if (!table) return;
  const body = table.querySelector('tbody');
  if (!body) return;
  body.innerHTML = rows.length
    ? rows.join('')
    : `<tr><td class="empty" colspan="${table.querySelectorAll('thead th').length || 1}">${escapeHtml(emptyMessage)}</td></tr>`;
}

function setStats(values) {
  document.querySelectorAll('.stats .stat-value').forEach((element, index) => {
    if (values[index] !== undefined) element.textContent = values[index];
  });
}

function insertLogout(user) {
  const topActions = document.querySelector('.top-actions');
  if (!topActions || document.getElementById('logoutButton')) return;
  const userName = topActions.querySelector('.user-mini strong');
  const roleName = topActions.querySelector('.user-mini small');
  if (userName) userName.textContent = user.name;
  if (roleName) roleName.textContent = ROLE_LABELS[user.role];
  const button = document.createElement('button');
  button.id = 'logoutButton';
  button.className = 'btn light';
  button.type = 'button';
  button.textContent = 'Sair';
  topActions.append(button);
}

function renderStudentEvaluations(records) {
  const tables = [...document.querySelectorAll('.main table')];
  const listTable = tables.find((table) => table.querySelectorAll('thead th').length >= 5);
  const historyTable = tables.find((table) =>
    [...table.querySelectorAll('thead th')].some((cell) => cell.textContent.includes('INDICADOR')));
  const dashboardTable = tables.find((table) =>
    table.querySelectorAll('thead th').length === 3);

  if (listTable) {
    setTableRows(listTable, records.map((record) => `<tr>
      <td>${escapeHtml(record.evaluation_type)}</td>
      <td>${escapeHtml(dateLabel(record.evaluation_date))}</td>
      <td>${escapeHtml(record.teacher_name)}</td>
      <td>${statusLabel(record.status)}</td>
      <td>${record.status === 'completed' ? '<a class="green" href="aluno-historico.html">Consultar →</a>' : '—'}</td>
    </tr>`));
  }
  if (dashboardTable) {
    setTableRows(dashboardTable, records.slice(0, 3).map((record) => `<tr>
      <td>${escapeHtml(record.evaluation_type)}</td>
      <td>${escapeHtml(dateLabel(record.evaluation_date))}</td>
      <td>${statusLabel(record.status)}</td>
    </tr>`));
  }
  if (historyTable) {
    const latest = new Map();
    records.forEach((record) => {
      if (!latest.has(record.evaluation_type)) latest.set(record.evaluation_type, record);
    });
    setTableRows(historyTable, [...latest.values()].map((record) => `<tr>
      <td>${escapeHtml(record.evaluation_type)}</td>
      <td>${record.status === 'pending' ? 'Em análise' : `${escapeHtml(record.result)} ${escapeHtml(record.unit)}`.trim()}</td>
      <td>${escapeHtml(dateLabel(record.evaluation_date))}</td>
      <td>${escapeHtml(record.observations || 'Histórico registrado')}</td>
    </tr>`));
  }
}

async function initializeLogin() {
  const form = document.getElementById('loginForm');
  if (!form) return;
  const demoNote = document.querySelector('.login-note');
  if (demoNote) {
    demoNote.textContent = 'Demonstração: aluno@exemplo.com / Aluno@2026 • professor@exemplo.com / Professor@2026 • admin@exemplo.com / Admin@2026';
  }
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
    const fields = form.querySelectorAll('input');
    const button = form.querySelector('button[type="submit"]');
    if (button) button.disabled = true;
    try {
      const result = await api('/api/login', {
        method: 'POST',
        body: JSON.stringify({
          email: fields[0]?.value.trim(),
          password: fields[1]?.value,
        }),
      });
      const destinations = {
        student: 'aluno.html',
        teacher: 'professor.html',
        admin: 'admin.html',
      };
      window.location.assign(destinations[result.user.role]);
    } catch (error) {
      showMessage(error.message, 'notice');
    } finally {
      if (button) button.disabled = false;
    }
  }, true);
}

async function initializeEvaluationForm() {
  const form = document.getElementById('evaluationForm');
  if (!form) return;
  const fields = form.querySelectorAll('select, input');
  const classSelect = fields[0];
  const studentSelect = fields[1];
  const typeSelect = fields[2];
  const dateInput = fields[3];
  const resultInput = fields[4];
  const unitSelect = fields[5];
  const observationInput = fields[6];

  try {
    const { classes } = await api('/api/classes');
    classSelect.innerHTML = '<option value="">Selecione uma turma</option>' +
      classes.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`).join('');
  } catch (error) {
    showMessage(error.message === 'Autenticação necessária.'
      ? 'Faça login como professor para registrar avaliações.'
      : error.message);
  }

  classSelect.addEventListener('change', async () => {
    studentSelect.innerHTML = '<option value="">Carregando alunos...</option>';
    if (!classSelect.value) {
      studentSelect.innerHTML = '<option value="">Selecione um aluno</option>';
      return;
    }
    try {
      const { students } = await api(`/api/classes/${encodeURIComponent(classSelect.value)}/students`);
      studentSelect.innerHTML = '<option value="">Selecione um aluno</option>' +
        students.map((student) => `<option value="${escapeHtml(student.id)}">${escapeHtml(student.name)}</option>`).join('');
    } catch (error) {
      studentSelect.innerHTML = '<option value="">Não foi possível carregar</option>';
      showMessage(error.message);
    }
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
    try {
      await api('/api/evaluations', {
        method: 'POST',
        body: JSON.stringify({
          class_id: classSelect.value,
          student_id: studentSelect.value,
          evaluation_type: typeSelect.value,
          evaluation_date: dateInput.value,
          result: resultInput.value.trim().replace(',', '.'),
          unit: unitSelect.value === 'Selecione' ? '' : unitSelect.value,
          observations: observationInput.value.trim(),
        }),
      });
      showMessage('Avaliação registrada com sucesso.');
      form.reset();
      studentSelect.innerHTML = '<option value="">Selecione um aluno</option>';
    } catch (error) {
      showMessage(error.message);
    }
  }, true);
}

async function loadUserList() {
  const table = document.getElementById('usersTable');
  if (!table) return;
  try {
    const { users } = await api('/api/users');
    setTableRows(table, users.map((user) => `<tr>
      <td>${escapeHtml(user.name)}</td>
      <td>${escapeHtml(user.email)}</td>
      <td>${escapeHtml(user.role_name)}</td>
      <td><span class="status${user.status === 'active' ? '' : ' pending'}">${user.status === 'active' ? 'Ativo' : 'Inativo'}</span></td>
      <td>${escapeHtml(user.registration || '—')}</td>
    </tr>`));
    const search = document.getElementById('userSearch');
    if (search) search.addEventListener('input', () => {
      table.querySelectorAll('tbody tr').forEach((row) => {
        row.style.display = row.textContent.toLowerCase().includes(search.value.toLowerCase()) ? '' : 'none';
      });
    });
  } catch (error) {
    setTableRows(table, [], error.message);
    showMessage(error.message === 'Autenticação necessária.'
      ? 'Faça login como administrador para consultar os usuários.'
      : error.message);
  }
}

async function loadClasses() {
  const table = document.querySelector('.main table');
  if (!table || ![...table.querySelectorAll('thead th')].some((cell) => cell.textContent.includes('TURMA'))) return;
  try {
    const { classes } = await api('/api/classes');
    setTableRows(table, classes.map((item) => `<tr>
      <td><strong>${escapeHtml(item.name)}</strong></td>
      <td>${item.student_count}</td>
      <td>${item.evaluation_count}</td>
      <td>${item.school_year}</td>
      <td><a class="green" href="nova-avaliacao.html">Avaliar →</a></td>
    </tr>`));
    const badge = document.querySelector('.main .status.info');
    if (badge) badge.textContent = `${classes.length} turmas ativas`;
  } catch (error) {
    setTableRows(table, [], error.message);
    showMessage(error.message);
  }
}

async function loadStudentPages(user) {
  const hasStudentContent = location.pathname.endsWith('aluno.html') ||
    location.pathname.endsWith('aluno-avaliacoes.html') ||
    location.pathname.endsWith('aluno-historico.html') ||
    location.pathname.endsWith('perfil.html');
  if (!hasStudentContent || user.role !== 'student') return;
  try {
    const [{ evaluations }, { summary }] = await Promise.all([
      api('/api/evaluations'),
      api('/api/dashboard'),
    ]);
    renderStudentEvaluations(evaluations);
    const uniqueTypes = new Set(evaluations.map((item) => item.evaluation_type)).size;
    if (location.pathname.endsWith('aluno.html')) {
      setStats([
        summary.total,
        summary.latest_date ? dateLabel(summary.latest_date, false) : '—',
        uniqueTypes,
        summary.latest_date ? summary.latest_date.slice(0, 4) : new Date().getFullYear(),
      ]);
      const heading = document.querySelector('.welcome h1');
      if (heading) heading.textContent = `Olá, ${user.name}!`;
    }
    if (location.pathname.endsWith('aluno-historico.html')) {
      setStats([evaluations.length, summary.latest_date?.slice(0, 4) || '—']);
    }
    if (location.pathname.endsWith('perfil.html')) {
      const inputs = document.querySelectorAll('.main input');
      if (inputs[0]) inputs[0].value = user.name;
      if (inputs[1]) inputs[1].value = user.class_name || 'Sem turma vinculada';
      if (inputs[2]) inputs[2].value = user.email;
      if (inputs[3]) inputs[3].value = user.registration || '—';
    }
  } catch (error) {
    showMessage(error.message);
  }
}

async function loadTeacherDashboard(user) {
  if (!location.pathname.endsWith('professor.html') || user.role !== 'teacher') return;
  try {
    const { summary, recent_evaluations: records } = await api('/api/dashboard');
    setStats([summary.students, summary.classes, summary.evaluations, summary.pending]);
    const table = document.querySelector('.main table');
    if (table) setTableRows(table, records.slice(0, 8).map((record) => `<tr>
      <td>${escapeHtml(record.student_name)}</td>
      <td>${escapeHtml(record.class_name)}</td>
      <td>${escapeHtml(record.evaluation_type)}</td>
      <td>${escapeHtml(dateLabel(record.evaluation_date))}</td>
      <td>${statusLabel(record.status)}</td>
    </tr>`));
  } catch (error) {
    showMessage(error.message);
  }
}

async function loadAdminPages(user) {
  if (user.role !== 'admin') return;
  if (location.pathname.endsWith('admin.html')) {
    try {
      const { summary } = await api('/api/dashboard');
      const counts = summary.users;
      setStats([
        Object.values(counts).reduce((total, count) => total + count, 0),
        counts.student || 0,
        counts.teacher || 0,
        counts.admin || 0,
      ]);
      const { users: recentUsers } = await api('/api/users');
      const table = document.querySelector('.main table');
      if (table) setTableRows(table, recentUsers.slice(0, 5).map((item) => `<tr>
        <td>${escapeHtml(item.name)}</td>
        <td>${escapeHtml(item.role_name)}</td>
        <td>${escapeHtml(dateLabel(item.created_at.slice(0, 10)))}</td>
        <td><span class="status${item.status === 'active' ? '' : ' pending'}">${item.status === 'active' ? 'Ativo' : 'Inativo'}</span></td>
      </tr>`));
    } catch (error) {
      showMessage(error.message);
    }
  }
  if (location.pathname.endsWith('configuracoes.html')) {
    try {
      const { settings } = await api('/api/settings');
      const inputs = document.querySelectorAll('#settingsForm input');
      if (inputs[0]) inputs[0].value = settings.institution_name || '';
      if (inputs[1]) inputs[1].value = settings.school_year || '';
      if (inputs[2]) inputs[2].value = settings.contact_name || '';
      const protocolSelect = document.querySelector('.main .field select');
      if (protocolSelect) protocolSelect.value = settings.protocol === 'PROESP'
        ? protocolSelect.options[0].value
        : protocolSelect.options[1].value;
    } catch (error) {
      showMessage(error.message);
    }
  }
}

async function initializeSettingsForm() {
  const form = document.getElementById('settingsForm');
  if (!form) return;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
    const fields = form.querySelectorAll('input');
    try {
      await api('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({
          institution_name: fields[0].value.trim(),
          school_year: fields[1].value.trim(),
          contact_name: fields[2].value.trim(),
          protocol: document.querySelector('.main .field select')?.value.startsWith('PROESP')
            ? 'PROESP'
            : 'Outro protocolo',
        }),
      });
      showMessage('Configurações salvas com sucesso.');
    } catch (error) {
      showMessage(error.message);
    }
  }, true);
}

async function loadReports(user) {
  if (!location.pathname.endsWith('relatorios.html') || user.role !== 'teacher') return;
  const selects = document.querySelectorAll('.main .field select');
  const periodSelect = selects[0];
  const classSelect = selects[1];
  try {
    const { classes } = await api('/api/classes');
    classSelect.innerHTML = '<option value="">Todas as turmas</option>' +
      classes.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`).join('');
    const refresh = async () => {
      const periodText = periodSelect.value;
      const period = periodText.includes('30') ? '30' : periodText.includes('90') ? '90' : 'year';
      const params = new URLSearchParams({ period });
      if (classSelect.value) params.set('class_id', classSelect.value);
      const { summary, by_month: months } = await api(`/api/reports?${params}`);
      setStats([summary.total, summary.completed, summary.pending]);
      const bars = document.querySelectorAll('.chart .bar');
      const max = Math.max(1, ...months.map((month) => month.count));
      const countsByMonth = new Map(
        months.map((month) => [Number(month.month.slice(5, 7)), month.count]),
      );
      bars.forEach((bar, index) => {
        const value = countsByMonth.get(index + 6) || 0;
        bar.style.height = `${Math.max(8, value / max * 95)}%`;
        bar.title = `${value} avaliações`;
      });
    };
    periodSelect.addEventListener('change', () => refresh().catch((error) => showMessage(error.message)));
    classSelect.addEventListener('change', () => refresh().catch((error) => showMessage(error.message)));
    await refresh();
  } catch (error) {
    showMessage(error.message);
  }
}

async function createUser() {
  const name = window.prompt('Nome completo:');
  if (!name) return;
  const email = window.prompt('E-mail:');
  if (!email) return;
  const roleInput = window.prompt('Perfil (Aluno, Professor ou Administrador):', 'Aluno');
  if (!roleInput) return;
  const roles = {
    aluno: 'student',
    professor: 'teacher',
    administrador: 'admin',
  };
  const role = roles[roleInput.trim().toLowerCase()];
  if (!role) {
    showMessage('Perfil inválido. Use Aluno, Professor ou Administrador.');
    return;
  }
  const password = window.prompt('Senha inicial (mínimo 8 caracteres):');
  if (!password) return;
  let classIds = [];
  if (role === 'student' || role === 'teacher') {
    let classes;
    try {
      ({ classes } = await api('/api/classes'));
    } catch (error) {
      showMessage(error.message);
      return;
    }
    const choices = classes.map((item, index) => `${index + 1}. ${item.name}`).join('\n');
    const selected = window.prompt(
      `${role === 'student' ? 'Número da turma' : 'Números das turmas, separados por vírgula'} (opcional):\n${choices}`,
      role === 'student' ? '1' : '',
    );
    if (selected) {
      const indexes = selected.split(',').map((value) => Number(value.trim()) - 1);
      if (indexes.some((index) => !Number.isInteger(index) || !classes[index])) {
        showMessage('Seleção de turma inválida.');
        return;
      }
      classIds = indexes.map((index) => classes[index].id);
    }
  }
  const registration = role === 'student' ? window.prompt('Matrícula (opcional):', '') : '';
  try {
    await api('/api/users', {
      method: 'POST',
      body: JSON.stringify({
        name,
        email,
        role,
        password,
        registration: registration || null,
        class_ids: classIds,
      }),
    });
    showMessage('Usuário criado com sucesso.');
    await loadUserList();
  } catch (error) {
    showMessage(error.message);
  }
}

function initializePageActions() {
  document.addEventListener('click', async (event) => {
    const target = event.target.closest('button, a');
    if (!target) return;
    if (target.id === 'logoutButton') {
      event.preventDefault();
      try {
        await api('/api/logout', { method: 'POST' });
        window.location.assign('login.html');
      } catch (error) {
        showMessage(error.message);
      }
    } else if (target.textContent.includes('Novo usuário')) {
      event.preventDefault();
      event.stopImmediatePropagation();
      await createUser();
    } else if (target.textContent.includes('Exportar relatório')) {
      event.preventDefault();
      event.stopImmediatePropagation();
      try {
        const selects = document.querySelectorAll('.main .field select');
        const periodText = selects[0]?.value || '';
        const params = new URLSearchParams({
          period: periodText.includes('30') ? '30' : periodText.includes('90') ? '90' : 'year',
        });
        if (selects[1]?.value) params.set('class_id', selects[1].value);
        const response = await fetch(`/api/reports/export.csv?${params}`, { credentials: 'same-origin' });
        if (!response.ok) {
          const result = await response.json();
          throw new Error(result.error || 'Não foi possível exportar o relatório.');
        }
        const blob = await response.blob();
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = 'relatorio-avaliacoes.csv';
        link.click();
        URL.revokeObjectURL(link.href);
      } catch (error) {
        showMessage(error.message);
      }
    }
  }, true);
}

async function initializeBackendIntegration() {
  initializeLogin();
  initializeEvaluationForm();
  initializeSettingsForm();
  initializePageActions();
  const userListTable = document.getElementById('usersTable');
  if (userListTable) loadUserList();
  const classPage = location.pathname.endsWith('turmas.html');
  if (classPage) loadClasses();
  if (document.getElementById('evaluationForm')) {
    const notice = document.querySelector('main.main .notice');
    if (notice) {
      notice.textContent = 'Os resultados são persistidos no SQLite. A classificação PROESP ainda não é calculada porque o formulário não coleta os dados demográficos e protocolares exigidos pelas faixas normativas.';
    }
  }
  if (userListTable) {
    const actionHeader = userListTable.querySelector('thead th:last-child');
    if (actionHeader) actionHeader.textContent = 'MATRÍCULA';
  }

  try {
    const { user } = await api('/api/me');
    insertLogout(user);
    await Promise.all([
      loadStudentPages(user),
      loadTeacherDashboard(user),
      loadAdminPages(user),
      loadReports(user),
    ]);
  } catch (error) {
    if (error.message === 'Autenticação necessária.' && !location.pathname.endsWith('login.html')) {
      showMessage('Faça login para consultar dados reais da plataforma.');
    } else if (error.message !== 'Autenticação necessária.') {
      showMessage(error.message);
    }
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initializeBackendIntegration);
} else {
  initializeBackendIntegration();
}

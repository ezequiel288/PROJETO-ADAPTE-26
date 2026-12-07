const ROLE_LABELS = {
  student: 'Aluno',
  teacher: 'Professor',
  admin: 'Administrador',
};

async function api(path, options = {}) {
  if (location.protocol === 'file:') {
    throw new Error(
      'Abra o sistema por http://127.0.0.1:5000 para carregar os dados e editar alunos.',
    );
  }
  const response = await fetch(path, {
    credentials: 'same-origin',
    cache: 'no-store',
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

function showMessage(message, kind = 'notice', link = null) {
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
  if (link) {
    const anchor = document.createElement('a');
    anchor.href = link.href;
    anchor.textContent = link.text;
    anchor.className = 'green';
    anchor.style.fontWeight = '800';
    anchor.style.marginLeft = '6px';
    box.append(anchor);
  }
  if (message.includes('Faça login')) {
    const link = document.createElement('a');
    link.href = 'login.html';
    link.textContent = ' Entrar';
    link.style.fontWeight = '800';
    link.style.marginLeft = '6px';
    box.append(link);
  }
}

function initializeThemeToggle() {
  const storageKey = 'adapte-theme';
  const stylesheet = document.createElement('link');
  stylesheet.rel = 'stylesheet';
  stylesheet.href = 'theme.css';
  document.head.append(stylesheet);

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'theme-toggle';
  button.addEventListener('click', () => {
    const isDark = document.documentElement.dataset.theme !== 'dark';
    document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
    localStorage.setItem(storageKey, isDark ? 'dark' : 'light');
    updateThemeButton(button, isDark);
  });

  const isDark = localStorage.getItem(storageKey) === 'dark';
  document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
  updateThemeButton(button, isDark);
  const topActions = document.querySelector('.top-actions');
  const loginSubmit = document.querySelector('#loginForm button[type="submit"]');
  if (topActions) {
    topActions.append(button);
  } else if (loginSubmit) {
    const row = document.createElement('div');
    row.className = 'login-submit-row';
    loginSubmit.parentNode.insertBefore(row, loginSubmit);
    row.append(loginSubmit, button);
  } else {
    document.body.append(button);
  }
}

function updateThemeButton(button, isDark) {
  button.textContent = isDark ? '☀️ Tema claro' : '🌙 Tema escuro';
  button.setAttribute('aria-label', isDark ? 'Ativar tema claro' : 'Ativar tema escuro');
  button.setAttribute('aria-pressed', String(isDark));
}

function initializeHelpNavigation() {
  if (location.pathname.endsWith('ajuda.html')) return;

  const link = document.createElement('a');
  link.href = 'ajuda.html';
  link.textContent = 'Ajuda PROESP';

  const sideBottom = document.querySelector('.side-bottom');
  if (sideBottom) {
    link.className = 'nav-link';
    sideBottom.prepend(link);
    return;
  }

  link.className = 'help-entry';
  const footer = document.querySelector('.footer');
  if (footer) {
    footer.append(link);
    return;
  }

  const loginNote = document.querySelector('.login-note');
  if (loginNote) loginNote.insertAdjacentElement('afterend', link);
}

function initializePasswordVisibility() {
  const inputs = document.querySelectorAll(
    '#loginForm input[type="password"], #userPasswordInput',
  );
  inputs.forEach((input) => {
    if (input.dataset.visibilityToggleBound) return;
    const wrapper = document.createElement('div');
    wrapper.className = 'password-input-wrap';
    input.parentNode.insertBefore(wrapper, input);
    wrapper.append(input);

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'password-visibility-toggle';
    button.textContent = 'Mostrar';
    button.setAttribute('aria-label', 'Mostrar senha');
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => {
      const isVisible = input.type === 'password';
      input.type = isVisible ? 'text' : 'password';
      button.textContent = isVisible ? 'Ocultar' : 'Mostrar';
      button.setAttribute('aria-label', isVisible ? 'Ocultar senha' : 'Mostrar senha');
      button.setAttribute('aria-pressed', String(isVisible));
    });
    wrapper.append(button);
    input.dataset.visibilityToggleBound = 'true';
  });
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
  return `<span class="status${pending ? ' pending' : ''}">${pending ? 'Rascunho' : 'Publicada'}</span>`;
}

function setTableRows(table, rows, emptyMessage = 'Nenhum registro encontrado.') {
  if (!table) return;
  const body = table.querySelector('tbody');
  if (!body) return;
  body.innerHTML = rows.length
    ? rows.join('')
    : `<tr><td class="empty" colspan="${table.querySelectorAll('thead th').length || 1}">${escapeHtml(emptyMessage)}</td></tr>`;
}

function measurementNumber(measurement) {
  const value = Number(String(measurement?.result ?? '').replace(',', '.'));
  return Number.isFinite(value) ? value : null;
}

const PROESP_HEALTH_CUTOFFS = {
  bmi: {
    male: [17.7, 17.8, 19.2, 19.3, 20.7, 22.1, 22.2, 22, 22.2, 23, 24, 25.4],
    female: [17, 17.1, 18.2, 19.1, 20.9, 22.3, 22.6, 22, 22, 22.4, 24, 24],
  },
  flexibility: {
    male: [29, 29, 32.5, 29, 29.5, 29.5, 29.5, 26.5, 30.5, 31, 34.5, 34],
    female: [40.5, 40.5, 39.5, 35, 36.5, 34.5, 39.5, 38.5, 38.5, 38.5, 39.5, 39.5],
  },
  abdominal: {
    male: [18, 18, 24, 26, 31, 37, 41, 42, 43, 45, 46, 47],
    female: [18, 18, 18, 20, 26, 30, 30, 33, 34, 34, 34, 34],
  },
  run6: {
    male: [675, 730, 768, 820, 856, 930, 966, 995, 1060, 1130, 1190, 1190],
    female: [630, 683, 715, 745, 790, 840, 900, 940, 985, 1005, 1070, 1110],
  },
  medicineBall: {
    male: [147, 168.7, 190, 210, 232, 260, 290, 335, 400, 440, 480, 500],
    female: [125, 140, 158.1, 175, 202, 228, 260, 280, 290, 306, 310, 315],
  },
};

const PROESP_PERFORMANCE_CUTOFFS = {
  horizontalJump: {
    male: [
      [100.1, 111.6, 125.7, 158],
      [107.5, 119, 133, 164.2],
      [114.7, 126.3, 140.2, 170.7],
      [122.2, 134, 147.9, 178.1],
      [129.6, 141.6, 155.8, 185.9],
      [136.6, 148.9, 163.3, 193.4],
      [143.1, 155.9, 170.6, 201.2],
      [152.6, 166.2, 181.9, 213.9],
      [164, 178.9, 195.8, 230],
      [175.3, 191.4, 209.5, 245.6],
      [182.6, 199.4, 218.2, 255.3],
      [188.5, 205.9, 225.1, 262.6],
    ],
    female: [
      [88.3, 99.3, 112.9, 143.2],
      [96.2, 107.4, 120.9, 151.1],
      [103.5, 114.7, 128.4, 158.5],
      [110.8, 122.2, 136, 166.3],
      [117.7, 129.3, 143.4, 174.1],
      [123.9, 135.9, 150.4, 181.8],
      [128, 140.4, 155.4, 187.7],
      [130.8, 143.8, 159.4, 193.1],
      [132, 145.7, 162, 197.4],
      [131.8, 146.3, 163.6, 200.8],
      [131.2, 146.3, 164.4, 203.3],
      [130.5, 146.3, 165.2, 205.7],
    ],
  },
  agility: {
    male: [
      [6.2, 7.1, 7.6, 8.07],
      [6.01, 6.9, 7.39, 7.85],
      [5.85, 6.71, 7.2, 7.65],
      [5.69, 6.53, 7, 7.45],
      [5.54, 6.35, 6.81, 7.25],
      [5.37, 6.15, 6.6, 7.02],
      [5.22, 5.98, 6.41, 6.82],
      [5.08, 5.8, 6.22, 6.62],
      [4.93, 5.62, 6.03, 6.42],
      [4.76, 5.42, 5.81, 6.19],
      [4.62, 5.24, 5.62, 5.99],
      [4.47, 5.07, 5.43, 5.79],
    ],
    female: [
      [6.67, 7.67, 8.26, 8.85],
      [6.32, 7.35, 7.93, 8.47],
      [6.09, 7.09, 7.64, 8.15],
      [5.97, 6.87, 7.37, 7.85],
      [5.81, 6.66, 7.14, 7.6],
      [5.67, 6.49, 6.95, 7.39],
      [5.61, 6.37, 6.82, 7.27],
      [5.47, 6.25, 6.7, 7.15],
      [5.32, 6.11, 6.58, 7.05],
      [5.21, 6, 6.48, 6.97],
      [5.12, 5.92, 6.42, 6.92],
      [5.02, 5.84, 6.36, 6.88],
    ],
  },
};

const PROESP_PERFORMANCE_LEVELS = [
  'Fraco',
  'Razoável',
  'Bom',
  'Muito bom',
  'Excelência',
];

function normalizedMeasurementType(measurement) {
  return String(measurement?.evaluation_type || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function parseIsoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return null;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value
    ? null
    : parsed;
}

function getAgeAtDate(birthDate, evaluationDate) {
  const birth = parseIsoDate(birthDate);
  const evaluated = parseIsoDate(evaluationDate);
  if (!birth || !evaluated || evaluated < birth) return null;
  let age = evaluated.getUTCFullYear() - birth.getUTCFullYear();
  if (
    evaluated.getUTCMonth() < birth.getUTCMonth()
    || (evaluated.getUTCMonth() === birth.getUTCMonth()
      && evaluated.getUTCDate() < birth.getUTCDate())
  ) age -= 1;
  return age;
}

function studentAge(student, evaluationDate) {
  return getAgeAtDate(
    student?.student_birth_date || student?.birth_date,
    evaluationDate,
  );
}

function getBmiAssessment(measurements = [], student, evaluationDate) {
  const bmiMeasurement = measurements.find((measurement) =>
    /^imc\b/i.test(String(measurement.evaluation_type || '').trim()));
  let value = bmiMeasurement ? measurementNumber(bmiMeasurement) : null;

  if (!(value > 0)) {
    const weight = measurements.find((measurement) =>
      /^peso\b/i.test(String(measurement.evaluation_type || '').trim()));
    const height = measurements.find((measurement) =>
      /^altura\b/i.test(String(measurement.evaluation_type || '').trim()));
    const weightKg = weight ? measurementNumber(weight) : null;
    const heightValue = height ? measurementNumber(height) : null;
    const heightCm = heightValue && String(height.unit).toLowerCase() === 'm'
      ? heightValue * 100
      : heightValue;
    if (weightKg > 0 && heightCm > 0) {
      value = weightKg / ((heightCm / 100) ** 2);
    }
  }

  if (!(value > 0) || !Number.isFinite(value)) return null;
  const unroundedValue = value;
  value = Math.round(value * 100) / 100;
  const age = studentAge(student, evaluationDate);
  const sex = student?.student_proesp_sex || student?.proesp_sex;
  let healthy = null;
  let label;
  if (age >= 6 && age <= 17 && sex && PROESP_HEALTH_CUTOFFS.bmi[sex]) {
    const minimumBmi = age < 10 ? 13.5 : age < 14 ? 14 : 15;
    healthy = unroundedValue >= minimumBmi
      && unroundedValue <= PROESP_HEALTH_CUTOFFS.bmi[sex][age - 6];
    label = healthy
      ? 'Zona saudável (PROESP)'
      : 'Zona de risco (PROESP)';
  } else if (age >= 18) {
    healthy = unroundedValue >= 18.5 && unroundedValue < 25;
    label = healthy ? 'Saudável (IMC adulto)' : 'Fora da faixa saudável (IMC adulto)';
  } else if (age === null) {
    label = 'Sem idade cadastrada';
  } else if (age >= 6 && age <= 17) {
    label = 'Sem sexo para classificação PROESP';
  } else {
    label = 'Sem faixa normativa para esta idade';
  }
  return {
    value,
    healthy,
    label,
    age,
  };
}

function bmiStatusMarkup(assessment) {
  if (!assessment) return '';
  const label = healthZoneLabel(assessment);
  if (!label) return '—';
  const status = assessment.healthy ? 'healthy' : 'attention';
  return `<span class="bmi-status ${status}">${label}</span>`;
}

function healthZoneLabel(assessment) {
  if (assessment?.healthy === true) return 'Zona saudável';
  if (assessment?.healthy === false) return 'Zona de risco';
  return '';
}

function setZoneStatus(id, assessment, fallback = '—') {
  const element = document.getElementById(id);
  if (!element) return;
  element.textContent = healthZoneLabel(assessment) || fallback;
  element.classList.toggle('healthy', assessment?.healthy === true);
  element.classList.toggle('attention', assessment?.healthy === false);
}

function getRestingHeartRateAssessment(measurement, student, evaluationDate) {
  const age = studentAge(student, evaluationDate);
  const value = measurementNumber(measurement);
  if (age === null || !(value > 0)) return null;
  const [minimum, maximum] = age < 6
    ? [80, 120]
    : age === 6
      ? [75, 115]
      : age < 10
        ? [70, 110]
        : [60, 100];
  return { healthy: value >= minimum && value <= maximum, age };
}

function getBloodPressureAssessment(measurements, student, evaluationDate) {
  const age = studentAge(student, evaluationDate);
  if (age === null) return null;

  const systolic = measurements.find((item) =>
    normalizedMeasurementType(item).includes('pressao arterial sistolica'));
  const diastolic = measurements.find((item) =>
    normalizedMeasurementType(item).includes('pressao arterial diastolica'));
  const systolicValue = systolic ? measurementNumber(systolic) : null;
  const diastolicValue = diastolic ? measurementNumber(diastolic) : null;
  if (!(systolicValue > 0) || !(diastolicValue > 0)) {
    return null;
  }

  const ranges = age < 6
    ? { systolic: [80, 110], diastolic: [50, 70] }
    : age < 10
      ? { systolic: [85, 115], diastolic: [50, 75] }
      : age < 13
        ? { systolic: [90, 119], diastolic: [55, 79] }
        : { systolic: [90, 119], diastolic: [60, 79] };
  const healthy = systolicValue >= ranges.systolic[0]
    && systolicValue <= ranges.systolic[1]
    && diastolicValue >= ranges.diastolic[0]
    && diastolicValue <= ranges.diastolic[1];
  return { healthy, age };
}

function getGripStrengthAssessment(measurement, student, evaluationDate) {
  const age = studentAge(student, evaluationDate);
  if (age === null) return null;
  const sex = student?.student_proesp_sex || student?.proesp_sex;
  if (!sex || !['male', 'female'].includes(sex)) return null;
  if (!['kg', 'kgf'].includes(String(measurement.unit || '').trim().toLowerCase())) return null;
  const value = measurementNumber(measurement);
  if (!(value > 0)) return null;
  const cutoff = age < 10
    ? (sex === 'male' ? 8 : 7)
    : age < 14
      ? (sex === 'male' ? 15 : 12)
      : age < 18
        ? (sex === 'male' ? 25 : 18)
        : (sex === 'male' ? 27 : 16);
  return { healthy: value >= cutoff, age };
}

function getBodyFatAssessment(measurement, student, evaluationDate) {
  const age = studentAge(student, evaluationDate);
  const sex = student?.student_proesp_sex || student?.proesp_sex;
  const value = measurementNumber(measurement);
  if (
    age === null
    || !['male', 'female'].includes(sex)
    || String(measurement.unit || '').trim() !== '%'
    || !(value > 0)
  ) return null;

  const ranges = age < 18
    ? (sex === 'male' ? [8, 25] : [16, 32])
    : age < 40
      ? (sex === 'male' ? [6, 24] : [14, 31])
      : age < 60
        ? (sex === 'male' ? [11, 25] : [23, 34])
        : (sex === 'male' ? [13, 27] : [24, 36]);
  return { healthy: value >= ranges[0] && value <= ranges[1], age };
}

function getVo2MaxAssessment(measurement, student, evaluationDate) {
  const age = studentAge(student, evaluationDate);
  const sex = student?.student_proesp_sex || student?.proesp_sex;
  const value = measurementNumber(measurement);
  if (
    age === null
    || !['male', 'female'].includes(sex)
    || String(measurement.unit || '').trim().toLowerCase() !== 'ml/kg/min'
    || !(value > 0)
  ) return null;

  const cutoff = age < 13
    ? (sex === 'male' ? 40 : 35)
    : age < 18
      ? (sex === 'male' ? 42 : 35)
      : age < 40
        ? (sex === 'male' ? 35 : 27)
        : age < 60
          ? (sex === 'male' ? 30 : 25)
          : (sex === 'male' ? 25 : 20);
  return { healthy: value >= cutoff, age };
}

function getMuscleMassAssessment(measurement, measurements, student, evaluationDate) {
  const age = studentAge(student, evaluationDate);
  const sex = student?.student_proesp_sex || student?.proesp_sex;
  const muscleMass = measurementNumber(measurement);
  const weight = measurements.find((item) =>
    normalizedMeasurementType(item).startsWith('peso'));
  const bodyMass = weight ? measurementNumber(weight) : null;
  if (
    age === null
    || !['male', 'female'].includes(sex)
    || String(measurement.unit || '').trim().toLowerCase() !== 'kg'
    || String(weight?.unit || '').trim().toLowerCase() !== 'kg'
    || !(muscleMass > 0)
    || !(bodyMass > 0)
  ) return null;

  const ratio = muscleMass / bodyMass * 100;
  const range = age < 18
    ? (sex === 'male' ? [35, 65] : [25, 55])
    : (sex === 'male' ? [38, 65] : [28, 55]);
  return { healthy: ratio >= range[0] && ratio <= range[1], age };
}

function measurementsWithCalculatedIndicators(measurements = []) {
  let result = [...measurements];
  if (measurements.some((measurement) =>
    /^imc\b/i.test(String(measurement.evaluation_type || '').trim()))) {
    result = [...measurements];
  } else {
    const assessment = getBmiAssessment(measurements);
    if (assessment) {
      result.push({
        evaluation_type: 'IMC (calculado)',
        result: assessment.value,
        unit: 'kg/m²',
      });
    }
  }

  if (result.some((measurement) => normalizedMeasurementType(measurement).startsWith('rce'))) {
    return result;
  }
  const waist = result.find((measurement) => {
    const type = normalizedMeasurementType(measurement);
    return type.includes('circunferencia abdominal') || type.includes('perimetro da cintura');
  });
  const height = result.find((measurement) =>
    normalizedMeasurementType(measurement).startsWith('altura'));
  const waistValue = waist ? measurementNumber(waist) : null;
  const heightValue = height ? measurementNumber(height) : null;
  const waistCm = waistValue && String(waist.unit).toLowerCase() === 'm'
    ? waistValue * 100
    : waistValue;
  const heightCm = heightValue && String(height.unit).toLowerCase() === 'm'
    ? heightValue * 100
    : heightValue;
  if (waistCm > 0 && heightCm > 0) {
    result.push({
      evaluation_type: 'RCE (calculada)',
      result: (waistCm / heightCm).toFixed(2),
      unit: 'razão',
    });
  }
  return result;
}

function getProespHealthAssessment(measurement, student, evaluationDate) {
  const type = normalizedMeasurementType(measurement);
  const value = measurementNumber(measurement);
  if (value === null) return null;

  if (type.startsWith('rce') || type.includes('razao cintura-estatura')) {
    const healthy = value < 0.5;
    return {
      healthy,
      label: healthy ? 'Zona saudável (PROESP)' : 'Risco cardiometabólico (PROESP)',
      age: studentAge(student, evaluationDate),
    };
  }

  const performanceType = type.includes('salto horizontal')
    ? 'horizontalJump'
    : type.includes('agilidade') || type.includes('quadrado 4x4')
      ? 'agility'
      : null;
  if (performanceType) {
    const age = studentAge(student, evaluationDate);
    const sex = student?.student_proesp_sex || student?.proesp_sex;
    if (age === null || age < 6 || age > 17) {
      return { healthy: null, label: 'Sem faixa etária PROESP', age };
    }
    if (!sex || !PROESP_PERFORMANCE_CUTOFFS[performanceType][sex]) {
      return { healthy: null, label: 'Sem sexo para classificação PROESP', age };
    }
    let normalizedValue = value;
    if (
      performanceType === 'horizontalJump'
      && String(measurement.unit).toLowerCase() === 'm'
    ) {
      normalizedValue *= 100;
    }
    const cutoffs = PROESP_PERFORMANCE_CUTOFFS[performanceType][sex][age - 6];
    let levelIndex;
    if (performanceType === 'horizontalJump') {
      levelIndex = cutoffs.reduce(
        (level, cutoff, index) => normalizedValue >= cutoff ? index + 1 : level,
        0,
      );
    } else {
      const cutoffIndex = cutoffs.findIndex((cutoff) => normalizedValue <= cutoff);
      levelIndex = cutoffIndex === -1 ? 0 : PROESP_PERFORMANCE_LEVELS.length - 1 - cutoffIndex;
    }
    return {
      healthy: levelIndex >= 2,
      age,
    };
  }

  const cutoffType = type.includes('flexibilidade') || type.includes('sentar e alcancar')
    ? 'flexibility'
    : type.includes('resistencia abdominal') || type.includes('abdominais')
      ? 'abdominal'
      : type.includes('corrida/caminhada 6 min') || type.includes('corrida 6 min')
        ? 'run6'
        : type.includes('arremesso medicine ball')
          ? 'medicineBall'
          : null;
  if (!cutoffType) return null;

  const age = studentAge(student, evaluationDate);
  const sex = student?.student_proesp_sex || student?.proesp_sex;
  if (age === null || age < 6 || age > 17) {
    return { healthy: null, label: 'Sem faixa etária PROESP', age };
  }
  if (!sex || !PROESP_HEALTH_CUTOFFS[cutoffType][sex]) {
    return { healthy: null, label: 'Sem sexo para classificação PROESP', age };
  }
  let normalizedValue = value;
  if (cutoffType === 'medicineBall' && String(measurement.unit).toLowerCase() === 'm') {
    normalizedValue *= 100;
  }
  const cutoff = PROESP_HEALTH_CUTOFFS[cutoffType][sex][age - 6];
  const healthy = cutoffType === 'medicineBall'
    ? normalizedValue >= cutoff
    : cutoffType === 'flexibility' || cutoffType === 'abdominal' || cutoffType === 'run6'
      ? normalizedValue >= cutoff
      : false;
  return {
    healthy,
    label: healthy ? 'Zona saudável (PROESP)' : 'Zona de risco (PROESP)',
    age,
  };
}

function getMeasurementAssessment(measurement, measurements, student, evaluationDate) {
  if (/^imc\b/i.test(String(measurement.evaluation_type || '').trim())) {
    return getBmiAssessment(measurements, student, evaluationDate);
  }
  const type = normalizedMeasurementType(measurement);
  if (type.startsWith('peso') || type.startsWith('altura')) {
    return getBmiAssessment(measurements, student, evaluationDate);
  }
  if (type.includes('circunferencia abdominal') || type.includes('perimetro da cintura')) {
    const ratio = measurements.find((item) =>
      normalizedMeasurementType(item).startsWith('rce'));
    return ratio ? getProespHealthAssessment(ratio, student, evaluationDate) : null;
  }
  if (type.includes('gordura corporal')) {
    return getBodyFatAssessment(measurement, student, evaluationDate);
  }
  if (type.includes('massa muscular')) {
    return getMuscleMassAssessment(measurement, measurements, student, evaluationDate);
  }
  if (type.includes('fc de repouso') || type.includes('frequencia cardiaca de repouso')) {
    return getRestingHeartRateAssessment(measurement, student, evaluationDate);
  }
  if (type.includes('pressao arterial sistolica') || type.includes('pressao arterial diastolica')) {
    return getBloodPressureAssessment(measurements, student, evaluationDate);
  }
  if (type.includes('forca de preensao manual')) {
    return getGripStrengthAssessment(measurement, student, evaluationDate);
  }
  if (type.includes('vo') && type.includes('max')) {
    return getVo2MaxAssessment(measurement, student, evaluationDate);
  }
  const assessment = getProespHealthAssessment(measurement, student, evaluationDate);
  if (assessment || measurementNumber(measurement) === null) return assessment;
  return {
    healthy: null,
    label: 'Sem corte de saúde PROESP',
    age: studentAge(student, evaluationDate),
  };
}

function getOverallHealthAssessment(measurements = [], student, evaluationDate) {
  const classified = measurements
    .map((measurement) =>
      getMeasurementAssessment(measurement, measurements, student, evaluationDate))
    .filter((assessment) => assessment && typeof assessment.healthy === 'boolean');
  if (!classified.length) return null;
  const healthyCount = classified.filter((assessment) => assessment.healthy).length;
  const riskCount = classified.length - healthyCount;
  return { healthy: riskCount <= healthyCount };
}

function setStats(values) {
  document.querySelectorAll('.stats .stat-value').forEach((element, index) => {
    if (values[index] !== undefined) element.textContent = values[index];
  });
}

function setStatNotes(values) {
  document.querySelectorAll('.stats .stat-note').forEach((element, index) => {
    if (values[index] !== undefined) element.textContent = values[index];
  });
}

function userInitials(name) {
  return String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase() || 'A';
}

function insertLogout(user) {
  const topActions = document.querySelector('.top-actions');
  if (!topActions || !ROLE_LABELS[user?.role] || document.getElementById('logoutButton')) return;
  const userName = topActions.querySelector('.user-mini strong');
  const roleName = topActions.querySelector('.user-mini small');
  const avatar = topActions.querySelector('.user-mini .avatar');
  if (userName) userName.textContent = user.name;
  if (roleName) roleName.textContent = ROLE_LABELS[user.role];
  if (avatar) avatar.textContent = userInitials(user.name);
  const button = document.createElement('button');
  button.id = 'logoutButton';
  button.className = 'btn light';
  button.type = 'button';
  button.textContent = 'Sair';
  topActions.append(button);
}

function removeLogout() {
  document.getElementById('logoutButton')?.remove();
}

function renderStudentEvaluations(records) {
  const tables = [...document.querySelectorAll('.main table')];
  const listTable = tables.find((table) => table.querySelectorAll('thead th').length >= 5);
  const historyTable = tables.find((table) =>
    [...table.querySelectorAll('thead th')].some((cell) => cell.textContent.includes('INDICADOR')));
  const dashboardTable = document.getElementById('studentLatestEvaluationsTable');

  if (listTable) {
    setTableRows(listTable, records.map((record) => `<tr>
      <td>${escapeHtml(record.evaluation_type)}</td>
      <td>${escapeHtml(dateLabel(record.evaluation_date))}</td>
      <td>${escapeHtml(record.teacher_name || '—')}</td>
      <td>${statusLabel(record.status)}</td>
      <td><a class="green" href="aluno-relatorio.html?id=${encodeURIComponent(record.assessment_id || record.id)}">Ver relatório →</a></td>
    </tr>`), 'Nenhuma avaliação publicada pelos professores.');
  }
  if (dashboardTable) {
    setTableRows(dashboardTable, records.slice(0, 3).map((record) => `<tr>
      <td><a class="green" href="aluno-relatorio.html?id=${encodeURIComponent(record.assessment_id || record.id)}">${escapeHtml(record.evaluation_type)}</a></td>
      <td>${escapeHtml(dateLabel(record.evaluation_date))}</td>
      <td>${statusLabel(record.status)}</td>
    </tr>`), 'Nenhuma avaliação publicada pelos professores.');
  }
  if (historyTable) {
    const latest = new Map();
    records.forEach((record) => {
      (record.measurements || [{
        evaluation_type: record.evaluation_type,
        result: record.result,
        unit: record.unit,
      }]).forEach((measurement) => {
        if (!latest.has(measurement.evaluation_type)) {
          latest.set(measurement.evaluation_type, {
            ...measurement,
            evaluation_date: record.evaluation_date,
            observations: record.observations,
            status: record.status,
          });
        }
      });
    });
    setTableRows(historyTable, [...latest.values()].map((record) => `<tr>
      <td>${escapeHtml(record.evaluation_type)}</td>
      <td>${record.status === 'pending' ? 'Rascunho' : `${escapeHtml(record.result)} ${escapeHtml(record.unit)}`.trim()}</td>
      <td>${escapeHtml(dateLabel(record.evaluation_date))}</td>
      <td>${escapeHtml(record.observations || '—')}</td>
    </tr>`), 'Nenhum indicador registrado em avaliações publicadas.');
  }
}

async function loadStudentReport(user) {
  if (!location.pathname.endsWith('aluno-relatorio.html')) return;
  const table = document.getElementById('studentReportTable');
  const meta = document.getElementById('studentReportMeta');
  if (user?.role === 'teacher') {
    document.getElementById('reportBrandLink').href = 'relatorios.html';
    document.getElementById('reportAreaLabel').textContent = 'Área do professor';
    document.getElementById('teacherReportsNav').hidden = false;
    document.querySelectorAll('.sidebar .nav-link:not(#teacherReportsNav)').forEach((link) => {
      link.hidden = true;
    });
  }
  try {
    const assessmentId = new URLSearchParams(location.search).get('id');
    if (!assessmentId) throw new Error('O identificador da avaliação não foi informado.');
    const { evaluation } = await api(
      `/api/evaluations/${encodeURIComponent(assessmentId)}`,
    );
    const setText = (id, value) => {
      const element = document.getElementById(id);
      if (element) element.textContent = value || '—';
    };
    const title = document.getElementById('studentReportTitle');
    if (title) title.textContent = `Relatório — ${evaluation.evaluation_type || 'Avaliação física'}`;
    if (meta) {
      meta.textContent = `${dateLabel(evaluation.evaluation_date)} • ${evaluation.class_name || 'Turma não informada'}`;
    }
    setText('studentReportStudent', evaluation.student_name);
    setText('studentReportTeacher', evaluation.teacher_name);
    setText('studentReportClass', evaluation.class_name);
    setText('studentReportDate', dateLabel(evaluation.evaluation_date));
    setText('studentReportObservations', evaluation.observations || 'Sem observações.');
    setText('studentReportStatus', evaluation.status === 'pending' ? 'Rascunho' : 'Publicada');
    const measurements = measurementsWithCalculatedIndicators(evaluation.measurements);
    const age = studentAge(evaluation, evaluation.evaluation_date);
    const bmiAssessment = getBmiAssessment(
      measurements, evaluation, evaluation.evaluation_date,
    );
    const overallAssessment = getOverallHealthAssessment(
      measurements, evaluation, evaluation.evaluation_date,
    );
    const bmiValue = bmiAssessment
      ? `${bmiAssessment.value.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} kg/m²${bmiAssessment.healthy === null ? '' : ` — ${bmiAssessment.healthy ? 'Zona saudável' : 'Zona de risco'}`}`
      : 'Não calculado (informe peso e altura)';
    setText('studentReportBmi', bmiValue);
    setZoneStatus('studentReportOverall', overallAssessment, 'Sem resultados classificáveis');
    setText('studentReportAge', age === null ? 'Não informado' : `${age} anos na data da avaliação`);
    setText('studentReportCount', String(measurements.length));
    const publishButton = document.getElementById('publishStudentReportButton');
    if (publishButton) {
      publishButton.dataset.assessmentId = evaluation.assessment_id;
      publishButton.hidden = user?.role !== 'teacher' || evaluation.status !== 'pending';
    }
    setTableRows(table, measurements.map((measurement) => {
      const numericResult = Number(measurement.result);
      const result = Number.isFinite(numericResult)
        ? numericResult.toLocaleString('pt-BR', { maximumFractionDigits: 2 })
        : measurement.result;
      const classification = getMeasurementAssessment(
        measurement, measurements, evaluation, evaluation.evaluation_date,
      );
      return `<tr>
        <td>${escapeHtml(measurement.evaluation_type)}</td>
        <td>${escapeHtml(result)}</td>
        <td>${escapeHtml(measurement.unit || '—')}</td>
        <td>${classification ? bmiStatusMarkup(classification) : '—'}</td>
      </tr>`;
    }), 'Esta avaliação ainda não possui resultados.');
  } catch (error) {
    if (meta) meta.textContent = error.message;
    setTableRows(table, [], error.message);
    showMessage(error.message);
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
      const message = error instanceof TypeError
        ? 'Não foi possível conectar ao servidor. Verifique se o backend está em execução e abra a aplicação pelo endereço servido por ele.'
        : error.message;
      showMessage(message, 'notice');
    } finally {
      if (button) button.disabled = false;
    }
  }, true);
}

async function initializeEvaluationForm() {
  const form = document.getElementById('evaluationForm');
  if (!form) return;
  const classSelect = form.querySelector('[name="class_id"]');
  const studentSelect = form.querySelector('[name="student_id"]');
  const dateInput = form.querySelector('[name="evaluation_date"]');
  const observationInput = form.querySelector('[name="observations"]');
  const submitButton = form.querySelector('button[type="submit"]');
  const weightInput = form.querySelector('#weight');
  const heightInput = form.querySelector('#height');
  const bmiPreview = document.getElementById('bmiPreview');
  const liveOverall = document.getElementById('liveOverallAssessment');
  const measurementInputs = [...form.querySelectorAll('[data-measurement]')];
  const editId = new URLSearchParams(location.search).get('edit');
  const studentProfiles = new Map();
  const feedbackByInput = new Map();
  measurementInputs.forEach((input) => {
    const feedback = document.createElement('small');
    feedback.className = 'assessment-feedback';
    feedback.setAttribute('aria-live', 'polite');
    input.closest('.field').append(feedback);
    feedbackByInput.set(input, feedback);
  });
  const updateBmiPreview = () => {
    const weight = Number(String(weightInput.value).replace(',', '.'));
    const height = Number(String(heightInput.value).replace(',', '.'));
    if (!(weight > 0) || !(height > 0)) {
      bmiPreview.textContent = 'Informe peso, altura e selecione o aluno para calcular o IMC e a classificação etária.';
      return;
    }
    const bmi = weight / ((height / 100) ** 2);
    const student = studentProfiles.get(studentSelect.value);
    const assessment = getBmiAssessment([
      { evaluation_type: 'IMC', result: bmi },
    ], student, dateInput.value);
    const age = studentAge(student, dateInput.value);
    const ageLabel = age === null ? 'idade não cadastrada' : `${age} anos`;
    const zone = assessment.healthy === null
      ? ''
      : assessment.healthy ? 'Zona saudável' : 'Zona de risco';
    const zoneLabel = zone ? ` — ${zone}` : '';
    bmiPreview.textContent = `IMC calculado: ${bmi.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} kg/m²${zoneLabel}. Idade na avaliação: ${ageLabel}.`;
  };
  const getMissingAssessmentMessage = (measurement, measurements, student) => {
    const type = normalizedMeasurementType(measurement);
    const hasWeight = measurements.some((item) =>
      normalizedMeasurementType(item).startsWith('peso'));
    const hasHeight = measurements.some((item) =>
      normalizedMeasurementType(item).startsWith('altura'));
    const hasSystolic = measurements.some((item) =>
      normalizedMeasurementType(item).includes('pressao arterial sistolica'));
    const hasDiastolic = measurements.some((item) =>
      normalizedMeasurementType(item).includes('pressao arterial diastolica'));
    if ((type.startsWith('peso') || type.startsWith('altura')) && !(hasWeight && hasHeight)) {
      return 'Informe peso e altura para classificar pelo IMC.';
    }
    if (
      (type.includes('circunferencia abdominal') || type.includes('perimetro da cintura'))
      && !hasHeight
    ) return 'Informe altura para calcular a RCE.';
    if (
      (type.includes('pressao arterial sistolica') || type.includes('pressao arterial diastolica'))
      && !(hasSystolic && hasDiastolic)
    ) return 'Informe pressão sistólica e diastólica.';
    if (type.includes('massa muscular') && !hasWeight) {
      return 'Informe o peso para comparar a massa muscular.';
    }
    if (!student) return 'Selecione o aluno para classificar.';

    const age = studentAge(student, dateInput.value);
    if (age === null) return 'Cadastre o nascimento e informe a data da avaliação.';
    const sex = student.student_proesp_sex || student.proesp_sex;
    const hasSex = ['male', 'female'].includes(sex);
    const needsSex = type.includes('gordura corporal')
      || type.includes('massa muscular')
      || type.includes('forca de preensao manual')
      || (type.includes('vo') && type.includes('max'))
      || ((type.startsWith('peso') || type.startsWith('altura') || type.startsWith('imc'))
        && age >= 6 && age <= 17)
      || (age >= 6 && age <= 17 && (
        type.includes('flexibilidade')
        || type.includes('sentar e alcancar')
        || type.includes('resistencia abdominal')
        || type.includes('abdominais')
        || type.includes('corrida')
        || type.includes('arremesso medicine ball')
        || type.includes('salto horizontal')
        || type.includes('agilidade')
      ));
    if (needsSex && !hasSex) return 'Cadastre o sexo do aluno para classificar.';
    if (age < 6 && !type.startsWith('rce')) {
      return 'Sem faixa de classificação configurada para essa idade.';
    }
    if (age > 17 && (
      type.includes('flexibilidade')
      || type.includes('sentar e alcancar')
      || type.includes('resistencia abdominal')
      || type.includes('abdominais')
      || type.includes('corrida')
      || type.includes('arremesso medicine ball')
      || type.includes('salto horizontal')
      || type.includes('agilidade')
    )) return 'Esta faixa do PROESP atende alunos de 6 a 17 anos.';
    return 'Dados insuficientes para classificar.';
  };
  const updateLiveAssessments = () => {
    const currentMeasurements = measurementInputs
      .filter((input) => input.value.trim())
      .map((input) => ({
        evaluation_type: input.dataset.measurement,
        result: input.value.trim().replace(',', '.'),
        unit: input.dataset.unit,
      }));
    const displayMeasurements = measurementsWithCalculatedIndicators(currentMeasurements);
    const student = studentProfiles.get(studentSelect.value);
    measurementInputs.forEach((input) => {
      const feedback = feedbackByInput.get(input);
      if (!input.value.trim()) {
        feedback.textContent = '';
        feedback.className = 'assessment-feedback';
        return;
      }
      const measurement = currentMeasurements.find(
        (item) => item.evaluation_type === input.dataset.measurement,
      );
      const assessment = getMeasurementAssessment(
        measurement, displayMeasurements, student, dateInput.value,
      );
      const label = healthZoneLabel(assessment);
      if (label) {
        feedback.textContent = label;
        feedback.className = `assessment-feedback ${assessment.healthy ? 'healthy' : 'attention'}`;
      } else {
        feedback.textContent = getMissingAssessmentMessage(
          measurement, currentMeasurements, student,
        );
        feedback.className = 'assessment-feedback pending';
      }
    });

    if (liveOverall) {
      const overall = getOverallHealthAssessment(
        displayMeasurements, student, dateInput.value,
      );
      liveOverall.textContent = healthZoneLabel(overall) || 'Aguardando dados classificáveis.';
      liveOverall.className = `assessment-overall-result${overall
        ? overall.healthy ? ' healthy' : ' attention'
        : ''}`;
    }
  };
  const updateEvaluationFeedback = () => {
    updateBmiPreview();
    updateLiveAssessments();
  };
  measurementInputs.forEach((input) =>
    input.addEventListener('input', updateEvaluationFeedback));
  [studentSelect, dateInput].forEach((input) =>
    input.addEventListener('change', updateEvaluationFeedback));
  updateEvaluationFeedback();

  try {
    const { classes } = await api('/api/classes');
    classSelect.innerHTML = '<option value="">Selecione uma turma</option>' +
      classes.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`).join('');
  } catch (error) {
    showMessage(error.message === 'Autenticação necessária.'
      ? 'Faça login como professor para registrar avaliações.'
      : error.message);
  }

  const loadStudentsForClass = async () => {
    studentSelect.innerHTML = '<option value="">Carregando alunos...</option>';
    studentProfiles.clear();
    updateEvaluationFeedback();
    if (!classSelect.value) {
      studentSelect.innerHTML = '<option value="">Selecione um aluno</option>';
      updateEvaluationFeedback();
      return;
    }
    try {
      const { students } = await api(`/api/classes/${encodeURIComponent(classSelect.value)}/students`);
      students.forEach((student) => studentProfiles.set(student.id, student));
      studentSelect.innerHTML = '<option value="">Selecione um aluno</option>' +
        students.map((student) => `<option value="${escapeHtml(student.id)}">${escapeHtml(student.name)}</option>`).join('');
      updateEvaluationFeedback();
    } catch (error) {
      studentSelect.innerHTML = '<option value="">Não foi possível carregar</option>';
      updateEvaluationFeedback();
      showMessage(error.message);
    }
  };
  classSelect.addEventListener('change', loadStudentsForClass);

  if (editId) {
    try {
      const { evaluation } = await api(
        `/api/evaluations/${encodeURIComponent(editId)}`,
      );
      if (submitButton) submitButton.textContent = 'Salvar alterações';
      const heading = document.querySelector('.welcome h1');
      if (heading) heading.textContent = 'Editar avaliação';
      classSelect.value = evaluation.class_id;
      await loadStudentsForClass();
      dateInput.value = evaluation.evaluation_date;
      observationInput.value = evaluation.observations || '';
      studentSelect.value = evaluation.student_id;
      evaluation.measurements.forEach((measurement) => {
        const input = [...form.querySelectorAll('[data-measurement]')]
          .find((item) => item.dataset.measurement === measurement.evaluation_type);
        if (input) input.value = measurement.result;
      });
      updateEvaluationFeedback();
    } catch (error) {
      showMessage(error.message);
    }
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
    const measurements = [...form.querySelectorAll('[data-measurement]')]
      .filter((input) => input.value.trim())
      .map((input) => ({
        evaluation_type: input.dataset.measurement,
        result: input.value.trim().replace(',', '.'),
        unit: input.dataset.unit,
      }));
    const weight = Number(String(weightInput.value).replace(',', '.'));
    const height = Number(String(heightInput.value).replace(',', '.'));
    if (weight > 0 && height > 0) {
      measurements.push({
        evaluation_type: 'IMC (calculado)',
        result: (weight / ((height / 100) ** 2)).toFixed(2),
        unit: 'kg/m²',
      });
    }
    if (!measurements.length) {
      showMessage('Preencha pelo menos um resultado antes de salvar.');
      return;
    }

    if (submitButton) submitButton.disabled = true;
    try {
      const path = editId
        ? `/api/evaluations/${encodeURIComponent(editId)}`
        : '/api/evaluations';
      const { evaluation } = await api(path, {
        method: editId ? 'PUT' : 'POST',
        body: JSON.stringify({
          class_id: classSelect.value,
          student_id: studentSelect.value,
          evaluation_date: dateInput.value,
          measurements,
          observations: observationInput.value.trim(),
        }),
      });
      showMessage(
        `Avaliação salva como rascunho para ${studentSelect.options[studentSelect.selectedIndex]?.textContent || 'o aluno selecionado'} (${evaluation.measurements.length} indicadores). Use “Enviar ao aluno” para publicar.`,
        'notice',
        { href: 'relatorios.html', text: 'Abrir relatórios →' },
      );
      localStorage.setItem(
        'adapte-evaluations-updated',
        `${Date.now()}-${evaluation.assessment_id}`,
      );
      form.reset();
      studentSelect.innerHTML = '<option value="">Selecione um aluno</option>';
      updateEvaluationFeedback();
    } catch (error) {
      showMessage(error.message);
    } finally {
      if (submitButton) submitButton.disabled = false;
    }
  }, true);
}

async function loadUserList() {
  const table = document.getElementById('usersTable');
  if (!table) return;
  try {
    const { users } = await api('/api/users');
    const now = new Date();
    const today = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0'),
    ].join('-');
    setTableRows(table, users.map((user) => {
      const isStudent = user.role === 'student';
      const age = isStudent ? getAgeAtDate(user.birth_date, today) : null;
      const sex = user.proesp_sex === 'female'
        ? 'Feminino'
        : user.proesp_sex === 'male' ? 'Masculino' : '—';
      return `<tr>
        <td>${escapeHtml(user.name)}</td>
        <td>${escapeHtml(user.email)}</td>
        <td>${escapeHtml(user.role_name)}</td>
        <td><span class="status${user.status === 'active' ? '' : ' pending'}">${user.status === 'active' ? 'Ativo' : 'Inativo'}</span></td>
        <td>${isStudent ? escapeHtml(dateLabel(user.birth_date)) : '—'}</td>
        <td>${age === null ? '—' : `${age} ${age === 1 ? 'ano' : 'anos'}`}</td>
        <td>${isStudent ? sex : '—'}</td>
        <td>${escapeHtml(user.registration || '—')}</td>
        <td>${user.class_ids?.length ? `${user.class_ids.length} turma(s)` : '—'}</td>
        <td>${isStudent
          ? `<div style="display:flex;gap:6px;align-items:center">
              <button class="btn light edit-student-button" type="button"
                data-user-id="${escapeHtml(user.id)}"
                data-user-name="${escapeHtml(user.name)}"
                data-user-email="${escapeHtml(user.email)}"
                data-user-registration="${escapeHtml(user.registration || '')}"
                data-user-birth-date="${escapeHtml(user.birth_date || '')}"
                data-user-proesp-sex="${escapeHtml(user.proesp_sex || '')}"
                data-user-class-ids="${escapeHtml(JSON.stringify(user.class_ids || []))}">Editar</button>
              <button class="btn light delete-student-button" type="button"
                style="color:#a52a2a;border-color:#e4caca"
                data-user-id="${escapeHtml(user.id)}"
                data-user-name="${escapeHtml(user.name)}">Apagar</button>
            </div>`
          : '—'}</td>
      </tr>`;
    }));
    const search = document.getElementById('userSearch');
    if (search && !search.dataset.filterBound) {
      search.dataset.filterBound = 'true';
      search.addEventListener('input', () => {
      table.querySelectorAll('tbody tr').forEach((row) => {
        row.style.display = row.textContent.toLowerCase().includes(search.value.toLowerCase()) ? '' : 'none';
      });
      });
    }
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

function renderStudentEvolution(evaluations) {
  const chart = document.getElementById('studentEvolutionChart');
  const caption = document.getElementById('studentEvolutionCaption');
  if (!chart) return;

  const monthlyCounts = new Map();
  evaluations.forEach((evaluation) => {
    const month = String(evaluation.evaluation_date || '').slice(0, 7);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return;
    monthlyCounts.set(month, (monthlyCounts.get(month) || 0) + 1);
  });
  const months = [...monthlyCounts.entries()]
    .sort(([firstMonth], [secondMonth]) => firstMonth.localeCompare(secondMonth))
    .slice(-6);
  const totalLabel = `${evaluations.length} ${
    evaluations.length === 1 ? 'avaliação concluída' : 'avaliações concluídas'
  }`;
  if (caption) caption.textContent = `${totalLabel} • até 6 meses com registros`;
  if (!months.length) {
    chart.innerHTML = '<p class="empty">Nenhuma avaliação concluída para exibir.</p>';
    return;
  }

  const maxCount = Math.max(...months.map(([, count]) => count));
  chart.innerHTML = months.map(([month, count], index) => {
    const date = new Date(`${month}-01T00:00:00Z`);
    const label = date.toLocaleDateString('pt-BR', {
      month: 'short',
      year: '2-digit',
      timeZone: 'UTC',
    }).replace(/\.$/, '');
    const countLabel = count === 1 ? 'avaliação' : 'avaliações';
    const height = Math.round(count / maxCount * 100);
    return `<div class="bar-group" title="${count} ${countLabel} em ${escapeHtml(label)}">
      <strong style="font-size:10px">${count}</strong>
      <div class="bar${index === months.length - 1 ? ' current' : ''}"
        style="height:${height}%"></div>
      <small>${escapeHtml(label)}</small>
    </div>`;
  }).join('');
}

async function loadStudentPages(user) {
  const hasStudentContent = location.pathname.endsWith('aluno.html') ||
    location.pathname.endsWith('aluno-avaliacoes.html') ||
    location.pathname.endsWith('aluno-historico.html') ||
    location.pathname.endsWith('perfil.html');
  if (!hasStudentContent || user.role !== 'student') return;
  if (location.pathname.endsWith('perfil.html')) {
    const now = new Date();
    const today = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0'),
    ].join('-');
    const age = getAgeAtDate(user.birth_date, today);
    const profileValues = {
      studentProfileNameInput: user.name,
      studentProfileClassInput: user.class_name || 'Sem turma vinculada',
      studentProfileEmailInput: user.email,
      studentProfileRegistrationInput: user.registration || 'Não informada',
      studentProfileBirthDateInput: user.birth_date
        ? dateLabel(user.birth_date)
        : 'Não informada',
      studentProfileAgeInput: age === null
        ? 'Não informado'
        : `${age} ${age === 1 ? 'ano' : 'anos'}`,
      studentProfileSexInput: user.proesp_sex === 'female'
        ? 'Feminino'
        : user.proesp_sex === 'male'
          ? 'Masculino'
          : 'Não informado',
    };
    Object.entries(profileValues).forEach(([id, value]) => {
      const input = document.getElementById(id);
      if (input) input.value = value;
    });
    const displayName = document.getElementById('studentProfileDisplayName');
    if (displayName) displayName.textContent = user.name;
    const summary = document.getElementById('studentProfileSummary');
    if (summary) {
      summary.textContent = user.class_name
        ? `Aluno • ${user.class_name}`
        : 'Aluno • Sem turma vinculada';
    }
    const avatar = document.getElementById('studentProfileAvatar');
    if (avatar) avatar.textContent = userInitials(user.name);
  }
  try {
    const { evaluations } = await api('/api/evaluations');
    renderStudentEvaluations(evaluations);
    const latestDate = evaluations[0]?.evaluation_date || null;
    const latestYear = latestDate?.slice(0, 4) || '—';
    const uniqueTypes = new Set(evaluations.flatMap((item) =>
      (item.measurements || []).map((measurement) => measurement.evaluation_type),
    )).size;
    const evaluationCount = document.getElementById('studentEvaluationsCount');
    if (evaluationCount) {
      evaluationCount.textContent = `${evaluations.length} ${
        evaluations.length === 1 ? 'avaliação publicada' : 'avaliações publicadas'
      }`;
    }
    if (location.pathname.endsWith('aluno.html')) {
      renderStudentEvolution(evaluations);
      setStats([
        evaluations.length,
        latestDate ? dateLabel(latestDate, false) : '—',
        uniqueTypes,
        latestYear,
      ]);
      setStatNotes([
        'Publicadas pelos professores',
        latestDate ? 'Data da avaliação mais recente' : 'Sem avaliações publicadas',
        'Tipos de indicadores registrados',
        latestDate ? 'Ano da avaliação mais recente' : 'Sem histórico disponível',
      ]);
      const heading = document.querySelector('.welcome h1');
      if (heading) heading.textContent = `Olá, ${user.name}! 👋`;
      document.title = `Olá, ${user.name}! | Projeto Adapte`;
      if (evaluations.length) {
        const latest = evaluations[0];
        const notice = document.createElement('div');
        notice.className = 'notice';
        notice.style.marginBottom = '18px';
        notice.innerHTML =
          `<strong>Nova avaliação disponível:</strong> ${escapeHtml(latest.evaluation_type)} ` +
          `— ${escapeHtml(dateLabel(latest.evaluation_date))}. ` +
          `<a class="green" href="aluno-relatorio.html?id=${encodeURIComponent(latest.assessment_id || latest.id)}">Ver relatório →</a>`;
        const main = document.querySelector('main.main');
        const firstGrid = main?.querySelector('.grid');
        if (main && firstGrid) main.insertBefore(notice, firstGrid);
      }
    }
    if (location.pathname.endsWith('aluno-historico.html')) {
      setStats([evaluations.length, latestYear]);
      setStatNotes([
        'Avaliações publicadas pelos professores',
        latestDate ? 'Ano da avaliação mais recente' : 'Sem histórico disponível',
      ]);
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

function periodFromText(text) {
  if (text.includes('Todo')) return 'all';
  if (text.includes('30')) return '30';
  if (text.includes('90')) return '90';
  return 'year';
}

function groupEvaluationsByMonth(evaluations) {
  const groups = new Map();
  evaluations.forEach((evaluation) => {
    const key = String(evaluation.evaluation_date || '').slice(0, 7);
    if (!key) return;
    if (!groups.has(key)) {
      groups.set(key, { month: key, count: 0, assessment_count: 0, evaluations: [] });
    }
    const group = groups.get(key);
    group.assessment_count += 1;
    group.count += (evaluation.measurements || []).length || 1;
    group.evaluations.push(evaluation);
  });
  return [...groups.values()].sort((a, b) => a.month.localeCompare(b.month));
}

async function loadReports(user) {
  if (!location.pathname.endsWith('relatorios.html') || user.role !== 'teacher') return;
  const selects = document.querySelectorAll('.main .field select');
  const periodSelect = selects[0];
  const classSelect = selects[1];
  const reportTable = document.getElementById('reportTable');
  const reportMeta = document.getElementById('report-print-meta');
  try {
    const { classes } = await api('/api/classes');
    classSelect.innerHTML = '<option value="">Todas as turmas</option>' +
      classes.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`).join('');
    const refresh = async () => {
      const periodText = periodSelect.value;
      const period = periodFromText(periodText);
      const params = new URLSearchParams({ period });
      if (classSelect.value) params.set('class_id', classSelect.value);
      const data = await api(`/api/reports?${params}`);
      const evaluations = Array.isArray(data.evaluations) ? data.evaluations : [];
      const summary = data.summary || {
        total: evaluations.length,
        completed: evaluations.filter((item) => item.status !== 'pending').length,
        pending: evaluations.filter((item) => item.status === 'pending').length,
      };
      const months = Array.isArray(data.by_month) && data.by_month.length
        ? data.by_month
        : groupEvaluationsByMonth(evaluations);
      setTableRows(reportTable, evaluations.map((record) => {
        const measurementList = record.measurements || (record.evaluation_type
          ? [{ evaluation_type: record.evaluation_type, result: record.result, unit: record.unit }]
          : []);
        const displayMeasurements = measurementsWithCalculatedIndicators(measurementList);
        const bmiAssessment = getBmiAssessment(
          displayMeasurements, record, record.evaluation_date,
        );
        const overallAssessment = getOverallHealthAssessment(
          displayMeasurements, record, record.evaluation_date,
        );
        const resultDetails = displayMeasurements.map((measurement) => {
          const numericResult = Number(measurement.result);
          const result = Number.isFinite(numericResult)
            ? numericResult.toLocaleString('pt-BR', { maximumFractionDigits: 2 })
            : measurement.result;
          const classification = getMeasurementAssessment(
            measurement, displayMeasurements, record, record.evaluation_date,
          );
          return `<div><strong>${escapeHtml(measurement.evaluation_type)}:</strong> ${escapeHtml(`${result} ${measurement.unit || ''}`.trim())} ${classification ? bmiStatusMarkup(classification) : ''}</div>`;
        }).join('');
        const resultSummary = [
          overallAssessment
            ? `Geral ${bmiStatusMarkup(overallAssessment)}`
            : 'Geral —',
          bmiAssessment
            ? `IMC ${escapeHtml(bmiAssessment.value.toLocaleString('pt-BR', { maximumFractionDigits: 2 }))} ${bmiStatusMarkup(bmiAssessment)}`
            : `${displayMeasurements.length} indicador(es)`,
        ].join(' · ');
        const observation = String(record.observations || '').trim();
        const observationMarkup = observation.length > 72
          ? `<details class="report-observation"><summary>${escapeHtml(`${observation.slice(0, 69)}…`)}</summary><p>${escapeHtml(observation)}</p></details>`
          : escapeHtml(observation || '—');
        return `<tr>
          <td>${escapeHtml(dateLabel(record.evaluation_date))}</td>
          <td>${escapeHtml(record.student_name)}</td>
          <td>${escapeHtml(record.class_name)}</td>
          <td>${escapeHtml(record.teacher_name || '—')}</td>
          <td>
            <strong>${escapeHtml(record.evaluation_type)}</strong>
            <details class="report-actions">
              <summary>Ações</summary>
              <div class="evaluation-actions">
                <button class="btn light generate-evaluation-pdf-button" type="button" data-assessment-id="${escapeHtml(record.assessment_id)}">Gerar PDF</button>
                <button class="btn light view-evaluation-button" type="button" data-assessment-id="${escapeHtml(record.assessment_id)}">Visualizar</button>
                <button class="btn light edit-evaluation-button" type="button" data-assessment-id="${escapeHtml(record.assessment_id)}">Editar</button>
                ${record.status === 'pending'
                  ? `<button class="btn publish-evaluation-button" type="button" data-assessment-id="${escapeHtml(record.assessment_id)}">Enviar ao aluno</button>`
                  : ''}
                <button class="btn light delete-evaluation-button" type="button" data-assessment-id="${escapeHtml(record.assessment_id)}">Apagar</button>
              </div>
            </details>
          </td>
          <td>
            <div class="report-result-summary">${resultSummary}</div>
            <details class="report-result-details">
              <summary>Ver ${displayMeasurements.length} resultado(s)</summary>
              <div class="report-result-list">${resultDetails || '<span>Sem resultados</span>'}</div>
            </details>
          </td>
          <td>${statusLabel(record.status)}</td>
          <td>${observationMarkup}</td>
        </tr>`;
      }), 'Sem avaliações no período selecionado.');
      setStats([summary.total, summary.completed, summary.pending]);
      const statNotes = document.querySelectorAll('.stats .stat-note');
      if (statNotes[0]) statNotes[0].textContent = 'Avaliações nos filtros selecionados';
      if (statNotes[1]) {
        const completionRate = summary.total
          ? Math.round(summary.completed / summary.total * 100)
          : 0;
        statNotes[1].textContent = `${completionRate}% do total`;
      }
      if (statNotes[2]) statNotes[2].textContent = 'Aguardando conclusão';
      const max = Math.max(1, ...months.map((month) => month.count));
      const chart = document.querySelector('.chart');
      chart.innerHTML = months.length
        ? months.map((month) => {
          const date = new Date(`${month.month}-01T00:00:00Z`);
          const label = date.toLocaleDateString('pt-BR', {
            month: 'short',
            year: '2-digit',
            timeZone: 'UTC',
          });
          return `<div class="bar-group">
            <div class="bar" style="height:${Math.max(8, month.count / max * 95)}%"
              title="${month.count} indicadores avaliados em ${month.assessment_count} avaliação(ões)"></div>
            <strong>${month.count}</strong>
            <small>${escapeHtml(label)}</small>
          </div>`;
        }).join('')
        : '<p class="empty">Sem avaliações no período selecionado.</p>';
      const monthlyDetails = document.getElementById('monthlyEvaluationDetails');
      if (monthlyDetails) {
        monthlyDetails.innerHTML = months.length
          ? months.map((month) => {
            const date = new Date(`${month.month}-01T00:00:00Z`);
            const label = date.toLocaleDateString('pt-BR', {
              month: 'long',
              year: 'numeric',
              timeZone: 'UTC',
            });
            const evaluations = (month.evaluations || []).map((evaluation) => {
              const measurements = measurementsWithCalculatedIndicators(evaluation.measurements || []);
              const bmiAssessment = getBmiAssessment(
                measurements, evaluation, evaluation.evaluation_date,
              );
              const overallAssessment = getOverallHealthAssessment(
                measurements, evaluation, evaluation.evaluation_date,
              );
              const age = studentAge(evaluation, evaluation.evaluation_date);
              const resultDetails = measurements.map((measurement) => {
                const numericResult = Number(measurement.result);
                const result = Number.isFinite(numericResult)
                  ? numericResult.toLocaleString('pt-BR', { maximumFractionDigits: 2 })
                  : measurement.result;
                const classification = getMeasurementAssessment(
                  measurement, measurements, evaluation, evaluation.evaluation_date,
                );
                return `<div><strong>${escapeHtml(measurement.evaluation_type)}:</strong> ${escapeHtml(`${result} ${measurement.unit || ''}`.trim())} ${classification ? bmiStatusMarkup(classification) : ''}</div>`;
              }).join('');
              const summaryItems = [
                overallAssessment ? `Geral ${bmiStatusMarkup(overallAssessment)}` : '',
                bmiAssessment
                  ? `IMC ${escapeHtml(bmiAssessment.value.toLocaleString('pt-BR', { maximumFractionDigits: 2 }))} ${bmiStatusMarkup(bmiAssessment)}`
                  : '',
              ].filter(Boolean);
              return `<details class="monthly-evaluation">
                <summary class="monthly-evaluation-summary">
                  <span class="monthly-evaluation-person">
                  <strong>${escapeHtml(evaluation.student_name)}</strong>
                    <small>${escapeHtml(dateLabel(evaluation.evaluation_date))} • ${measurements.length} indicador(es) • ${age === null ? 'idade não informada' : `${age} anos`}</small>
                  </span>
                  <span class="monthly-evaluation-status">
                    ${statusLabel(evaluation.status)}
                  ${summaryItems.length
                    ? `<small>${summaryItems.join(' · ')}</small>`
                    : ''}
                  </span>
                  <span class="monthly-evaluation-expand">Detalhes</span>
                </summary>
                <div class="monthly-evaluation-content">
                  <div class="monthly-evaluation-results">${resultDetails || '<span>Sem resultados</span>'}</div>
                  <div class="monthly-evaluation-actions">
                    <button class="btn light view-evaluation-button" type="button" data-assessment-id="${escapeHtml(evaluation.assessment_id)}">Visualizar</button>
                    <button class="btn light edit-evaluation-button" type="button" data-assessment-id="${escapeHtml(evaluation.assessment_id)}">Editar</button>
                    <button class="btn light generate-evaluation-pdf-button" type="button" data-assessment-id="${escapeHtml(evaluation.assessment_id)}">Baixar PDF</button>
                    ${evaluation.status === 'pending'
                      ? `<button class="btn publish-evaluation-button" type="button" data-assessment-id="${escapeHtml(evaluation.assessment_id)}">Enviar ao aluno</button>`
                      : ''}
                    <button class="btn light delete-evaluation-button" type="button" data-assessment-id="${escapeHtml(evaluation.assessment_id)}">Apagar</button>
                  </div>
                </div>
              </details>`;
            }).join('');
            return `<article class="monthly-record">
              <div><strong>${escapeHtml(label)}</strong><span>${month.assessment_count} avaliação(ões) • ${month.count} indicador(es)</span></div>
              <div class="monthly-evaluations">${evaluations || '<p class="empty">Sem avaliações no período selecionado.</p>'}</div>
            </article>`;
          }).join('')
          : '<p class="empty">Sem avaliações no período selecionado.</p>';
      }
      if (reportMeta) {
        const classText = classSelect.options[classSelect.selectedIndex].textContent;
        const generatedDate = dateLabel(new Date().toISOString().slice(0, 10));
        reportMeta.textContent =
          `Período: ${periodText} • Turma: ${classText} • Gerado em: ${generatedDate}`;
      }
      const exportButton = [...document.querySelectorAll('.main button')]
        .find((button) => button.textContent.includes('Exportar relatório'));
      if (exportButton) {
        exportButton.id = 'exportReportCsvButton';
        exportButton.disabled = false;
      }
      const pdfButton = document.getElementById('generateReportPdfButton');
      if (pdfButton) pdfButton.disabled = false;
    };
    periodSelect.addEventListener('change', () => refresh().catch((error) => showMessage(error.message)));
    classSelect.addEventListener('change', () => refresh().catch((error) => showMessage(error.message)));
    await refresh();
  } catch (error) {
    showMessage(error.message);
  }
}

async function createUser() {
  try {
    const user = await requestUserForm('create');
    if (!user) return;
    await api('/api/users', {
      method: 'POST',
      body: JSON.stringify(user),
    });
    showMessage('Usuário criado com sucesso.');
    await loadUserList();
  } catch (error) {
    showMessage(error.message);
  }
}

async function requestUserForm(mode, user = null) {
  const { classes } = await api('/api/classes');
  const dialog = document.getElementById('userDialog');
  const form = document.getElementById('userDialogForm');
  const title = document.getElementById('userDialogTitle');
  const cancelButton = document.getElementById('cancelUserDialogButton');
  const passwordLabel = document.querySelector('label[for="userPasswordInput"]');
  const nameInput = document.getElementById('userNameInput');
  const emailInput = document.getElementById('userEmailInput');
  const roleInput = document.getElementById('userRoleInput');
  const passwordInput = document.getElementById('userPasswordInput');
  const registrationInput = document.getElementById('userRegistrationInput');
  const classIdsInput = document.getElementById('userClassIdsInput');
  const birthDateInput = document.getElementById('userBirthDateInput');
  const proespSexInput = document.getElementById('userProespSexInput');
  const roleField = document.getElementById('userRoleField');
  const passwordField = document.getElementById('userPasswordField');
  const registrationField = document.getElementById('userRegistrationField');
  const classesField = document.getElementById('userClassesField');
  const birthDateField = document.getElementById('userBirthDateField');
  const proespSexField = document.getElementById('userProespSexField');
  if (
    !dialog || !form || !title || !cancelButton || !passwordLabel || !nameInput || !emailInput
    || !roleInput || !passwordInput || !registrationInput || !classIdsInput
    || !birthDateInput || !proespSexInput || !roleField || !passwordField
    || !registrationField || !classesField || !birthDateField || !proespSexField
  ) {
    throw new Error('O formulário de usuário não está disponível.');
  }
  if (dialog.open) throw new Error('O formulário de dados PROESP já está aberto.');

  const now = new Date();
  birthDateInput.max = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
  form.reset();
  classIdsInput.innerHTML = classes.map((item) =>
    `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`).join('');
  nameInput.value = user?.name || '';
  emailInput.value = user?.email || '';
  roleInput.value = user?.role || 'student';
  registrationInput.value = user?.registration || '';
  birthDateInput.value = user?.birth_date || '';
  proespSexInput.value = user?.proesp_sex || '';
  const selectedClassIds = new Set(user?.class_ids || []);
  [...classIdsInput.options].forEach((option) => {
    option.selected = selectedClassIds.has(option.value);
  });
  title.textContent = mode === 'edit'
    ? `Editar aluno — ${user.name}`
    : 'Cadastrar usuário';
  roleField.style.display = mode === 'edit' ? 'none' : '';
  passwordField.style.display = '';
  passwordLabel.textContent = mode === 'edit'
    ? 'NOVA SENHA (OPCIONAL)'
    : 'SENHA INICIAL';
  passwordInput.required = mode === 'create';
  passwordInput.value = '';
  passwordInput.type = 'password';
  const visibilityButton = passwordInput.parentElement.querySelector(
    '.password-visibility-toggle',
  );
  if (visibilityButton) {
    visibilityButton.textContent = 'Mostrar';
    visibilityButton.setAttribute('aria-label', 'Mostrar senha');
    visibilityButton.setAttribute('aria-pressed', 'false');
  }

  const updateRoleFields = () => {
    const isStudent = roleInput.value === 'student';
    const hasClasses = isStudent || roleInput.value === 'teacher';
    registrationField.style.display = isStudent ? '' : 'none';
    classesField.style.display = hasClasses ? '' : 'none';
    birthDateField.style.display = isStudent ? '' : 'none';
    proespSexField.style.display = isStudent ? '' : 'none';
    birthDateInput.required = isStudent;
    proespSexInput.required = isStudent;
  };
  if (!roleInput.dataset.changeBound) {
    roleInput.dataset.changeBound = 'true';
    roleInput.addEventListener('change', updateRoleFields);
  }
  updateRoleFields();

  return new Promise((resolve) => {
    let result = null;
    const handleSubmit = (event) => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      const role = mode === 'edit' ? 'student' : roleInput.value;
      const hasClasses = role === 'student' || role === 'teacher';
      const isStudent = role === 'student';
      result = {
        name: nameInput.value.trim(),
        email: emailInput.value.trim(),
        role,
        registration: isStudent ? registrationInput.value.trim() || null : null,
        class_ids: hasClasses
          ? [...classIdsInput.selectedOptions].map((option) => option.value)
          : [],
        birth_date: isStudent ? birthDateInput.value : null,
        proesp_sex: isStudent ? proespSexInput.value : null,
      };
      if (passwordInput.value) result.password = passwordInput.value;
      dialog.close();
    };
    const handleCancel = () => dialog.close();
    const handleClose = () => {
      form.removeEventListener('submit', handleSubmit);
      cancelButton.removeEventListener('click', handleCancel);
      resolve(result);
    };
    form.addEventListener('submit', handleSubmit);
    cancelButton.addEventListener('click', handleCancel);
    dialog.addEventListener('close', handleClose, { once: true });
    dialog.showModal();
  });
}

async function editStudent(button) {
  try {
    const classIds = JSON.parse(button.dataset.userClassIds || '[]');
    const user = await requestUserForm('edit', {
      id: button.dataset.userId,
      name: button.dataset.userName,
      email: button.dataset.userEmail,
      registration: button.dataset.userRegistration,
      birth_date: button.dataset.userBirthDate,
      proesp_sex: button.dataset.userProespSex,
      class_ids: classIds,
    });
    if (!user) return;
    await api(`/api/users/${encodeURIComponent(button.dataset.userId)}`, {
      method: 'PUT',
      body: JSON.stringify(user),
    });
    showMessage('Dados do aluno atualizados.');
    await loadUserList();
  } catch (error) {
    showMessage(error.message);
  }
}

async function deleteStudent(button) {
  if (!window.confirm(`Apagar o aluno ${button.dataset.userName}? Esta ação não pode ser desfeita.`)) {
    return;
  }
  try {
    await api(`/api/users/${encodeURIComponent(button.dataset.userId)}`, {
      method: 'DELETE',
    });
    showMessage('Aluno apagado.');
    await loadUserList();
  } catch (error) {
    showMessage(error.message);
  }
}

function initializePageActions() {
  document.addEventListener('click', async (event) => {
    const target = event.target.closest('button, a');
    if (!target) return;
    if (target.id === 'publishStudentReportButton') {
      event.preventDefault();
      event.stopImmediatePropagation();
      try {
        await api(`/api/evaluations/${encodeURIComponent(target.dataset.assessmentId)}/publish`, {
          method: 'POST',
        });
        document.getElementById('studentReportStatus').textContent = 'Publicada';
        target.hidden = true;
        showMessage('Avaliação publicada e enviada ao aluno.');
        localStorage.setItem('adapte-evaluations-updated', `${Date.now()}-published`);
      } catch (error) {
        showMessage(error.message);
      }
    } else if (target.classList.contains('delete-evaluation-button')) {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!window.confirm('Deseja apagar esta avaliação? Esta ação não pode ser desfeita.')) return;
      try {
        await api(`/api/evaluations/${encodeURIComponent(target.dataset.assessmentId)}`, {
          method: 'DELETE',
        });
        showMessage('Avaliação apagada.');
        localStorage.setItem('adapte-evaluations-updated', `${Date.now()}-deleted`);
        window.location.reload();
      } catch (error) {
        showMessage(error.message);
      }
    } else if (target.classList.contains('view-evaluation-button')) {
      event.preventDefault();
      window.open(`aluno-relatorio.html?id=${encodeURIComponent(target.dataset.assessmentId)}`, '_blank');
    } else if (target.classList.contains('edit-evaluation-button')) {
      event.preventDefault();
      window.location.assign(`nova-avaliacao.html?edit=${encodeURIComponent(target.dataset.assessmentId)}`);
    } else if (target.classList.contains('publish-evaluation-button')) {
      event.preventDefault();
      event.stopImmediatePropagation();
      try {
        await api(`/api/evaluations/${encodeURIComponent(target.dataset.assessmentId)}/publish`, {
          method: 'POST',
        });
        showMessage('Avaliação publicada e enviada ao aluno.');
        localStorage.setItem('adapte-evaluations-updated', `${Date.now()}-published`);
        window.location.reload();
      } catch (error) {
        showMessage(error.message);
      }
    } else if (target.classList.contains('generate-evaluation-pdf-button')) {
      event.preventDefault();
      event.stopImmediatePropagation();
      const printSection = document.getElementById('evaluationPdfPrint');
      try {
        const { evaluation } = await api(
          `/api/evaluations/${encodeURIComponent(target.dataset.assessmentId)}`,
        );
        const reportMeasurements = measurementsWithCalculatedIndicators(evaluation.measurements);
        const bmiAssessment = getBmiAssessment(
          reportMeasurements, evaluation, evaluation.evaluation_date,
        );
        const overallAssessment = getOverallHealthAssessment(
          reportMeasurements, evaluation, evaluation.evaluation_date,
        );
        const measurements = reportMeasurements.map((measurement) => {
          const numericResult = Number(measurement.result);
          const result = Number.isFinite(numericResult)
            ? numericResult.toLocaleString('pt-BR', { maximumFractionDigits: 2 })
            : measurement.result;
          const classification = getMeasurementAssessment(
            measurement, reportMeasurements, evaluation, evaluation.evaluation_date,
          );
          return `<tr>
            <td>${escapeHtml(measurement.evaluation_type)}</td>
            <td>${escapeHtml(result)}</td>
            <td>${escapeHtml(measurement.unit || '—')}</td>
            <td>${classification ? bmiStatusMarkup(classification) : '—'}</td>
          </tr>`;
        }).join('');
        const age = studentAge(evaluation, evaluation.evaluation_date);
        if (printSection) {
          printSection.innerHTML = `
            <header class="evaluation-pdf-header">
              <div class="eyebrow">PROJETO ADAPTE • RELATÓRIO DA AVALIAÇÃO</div>
              <h1>${escapeHtml(evaluation.evaluation_type || 'Avaliação física')}</h1>
              <p>${escapeHtml(dateLabel(evaluation.evaluation_date))} • ${escapeHtml(evaluation.class_name || 'Turma não informada')}</p>
            </header>
            <section class="evaluation-pdf-details">
              <div><strong>Aluno</strong><span>${escapeHtml(evaluation.student_name || '—')}</span></div>
              <div><strong>Professor responsável</strong><span>${escapeHtml(evaluation.teacher_name || '—')}</span></div>
              <div><strong>Turma</strong><span>${escapeHtml(evaluation.class_name || '—')}</span></div>
              <div><strong>Data</strong><span>${escapeHtml(dateLabel(evaluation.evaluation_date))}</span></div>
              <div><strong>Idade na avaliação</strong><span>${age === null ? 'Não informada' : `${age} anos`}</span></div>
              <div><strong>Status</strong><span>${evaluation.status === 'pending' ? 'Rascunho' : 'Publicada'}</span></div>
              <div><strong>Indicadores avaliados</strong><span>${reportMeasurements.length}</span></div>
              <div><strong>Resultado geral</strong><span>${overallAssessment ? bmiStatusMarkup(overallAssessment) : 'Sem resultados classificáveis'}</span></div>
              <div><strong>Classificação pelo IMC</strong><span>${bmiAssessment ? `${bmiAssessment.healthy === null ? '' : `${bmiAssessment.healthy ? 'Zona saudável' : 'Zona de risco'} — `}${bmiAssessment.value.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} kg/m²` : 'Não calculado'}</span></div>
              <div class="full"><strong>Observações do avaliador</strong><span>${escapeHtml(evaluation.observations || 'Sem observações.')}</span></div>
              <div class="full"><strong>Referência</strong><span>O resultado geral fica em risco somente quando há mais indicadores classificáveis em risco do que saudáveis; em caso de empate, fica saudável. Indicadores sem dados suficientes não entram no resumo. IMC = peso/altura²; cintura é avaliada pela RCE. Para indicadores sem faixa oficial disponível, usam-se limites aproximados por idade/sexo; são apenas indicativos, não diagnóstico clínico. Salto e agilidade são testes de desempenho. Consulte um profissional para interpretar os resultados.</span></div>
            </section>
            <table class="evaluation-pdf-table">
              <thead><tr><th>Indicador avaliado</th><th>Resultado</th><th>Unidade</th><th>Classificação</th></tr></thead>
              <tbody>${measurements}</tbody>
            </table>`;
        }
        document.body.classList.add('evaluation-pdf-mode');
        window.print();
        document.body.classList.remove('evaluation-pdf-mode');
      } catch (error) {
        showMessage(error.message);
      }
    } else if (target.id === 'generateReportPdfButton'
      || target.id === 'generateStudentReportPdfButton') {
      event.preventDefault();
      window.print();
    } else if (target.id === 'logoutButton') {
      event.preventDefault();
      try {
        await api('/api/logout', { method: 'POST' });
        window.location.assign('login.html');
      } catch (error) {
        showMessage(error.message);
      }
    } else if (target.id === 'newUserButton') {
      event.preventDefault();
      event.stopImmediatePropagation();
      await createUser();
    } else if (target.classList.contains('edit-student-button')) {
      event.preventDefault();
      event.stopImmediatePropagation();
      await editStudent(target);
    } else if (target.classList.contains('delete-student-button')) {
      event.preventDefault();
      event.stopImmediatePropagation();
      await deleteStudent(target);
    } else if (target.id === 'exportReportCsvButton'
      || target.textContent.includes('Exportar relatório')) {
      event.preventDefault();
      event.stopImmediatePropagation();
      try {
        const selects = document.querySelectorAll('.main .field select');
        const periodText = selects[0]?.value || '';
        const params = new URLSearchParams({
          period: periodFromText(periodText),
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
  if (location.pathname.endsWith('aluno.html')) {
    const heading = document.querySelector('.welcome h1');
    if (heading) heading.textContent = 'Olá, aluno! 👋';
    document.title = 'Área do aluno | Projeto Adapte';
  }
  if (location.pathname.endsWith('relatorios.html')) {
    window.addEventListener('storage', (event) => {
      if (event.key === 'adapte-evaluations-updated') window.location.reload();
    });
  }
  initializeThemeToggle();
  initializeHelpNavigation();
  initializePasswordVisibility();
  initializeLogin();
  initializeEvaluationForm();
  initializeSettingsForm();
  initializePageActions();
  const reportCard = document.getElementById('report-details-card');
  const mainContent = document.querySelector('main.main');
  if (reportCard && mainContent) mainContent.append(reportCard);
  if (location.pathname.endsWith('relatorios.html')) {
    setStats([0, 0, 0]);
    document.querySelectorAll('.stats .stat-note').forEach((note) => {
      note.textContent = 'Aguardando dados reais.';
    });
    const reportMeta = document.getElementById('report-print-meta');
    if (reportMeta) reportMeta.textContent = 'Faça login como professor para consultar os registros.';
    const pdfButton = document.getElementById('generateReportPdfButton');
    if (pdfButton) pdfButton.disabled = true;
    const exportButton = [...document.querySelectorAll('.main button')]
      .find((button) => button.textContent.includes('Exportar relatório'));
    if (exportButton) exportButton.disabled = true;
    const chart = document.querySelector('.chart');
    if (chart) chart.innerHTML = '<p class="empty">Entre como professor para consultar os registros.</p>';
  }
  const userListTable = document.getElementById('usersTable');
  if (userListTable) loadUserList();
  const classPage = location.pathname.endsWith('turmas.html');
  if (classPage) loadClasses();
  if (document.getElementById('evaluationForm')) {
    const notice = document.getElementById('evaluationInfoNotice');
    if (notice) {
      notice.textContent = 'Cada indicador é classificado em tempo real como “Zona saudável” ou “Zona de risco”. O resultado geral provisório fica em risco somente quando há mais indicadores classificáveis em risco do que saudáveis; em caso de empate, fica saudável. O IMC usa PROESP-Br 2021 dos 6 aos 17 anos e a faixa adulta a partir dos 18; outras faixas aproximadas são indicativas, não um diagnóstico.';
    }
  }
  try {
    const { user } = await api('/api/me');
    insertLogout(user);
    await Promise.all([
      loadStudentPages(user),
      loadStudentReport(user),
      loadTeacherDashboard(user),
      loadAdminPages(user),
      loadReports(user),
    ]);
  } catch (error) {
    removeLogout();
    if (error.message === 'Autenticação necessária.'
      && !location.pathname.endsWith('login.html')
      && !location.pathname.endsWith('ajuda.html')) {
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

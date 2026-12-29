import { createSheet } from './sheet.js';
import { initVideoDemos } from './video.js';
import { readBatch, validateBatch, exportRecords, exportIssues } from './validator.js';
import { errorSample, validSample } from './sample.js';
import { initTutorial } from './tutorial.js';
import { initWorkspace } from './workspace.js';
import { play, setupSound } from './sound.js';
initWorkspace();
initVideoDemos();
initTutorial();
const $ = (selector) => document.querySelector(selector);
setupSound($('#sound'));
const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char],
  );
let schema,
  rows = [],
  report,
  filter = 'all',
  history = [],
  editIndex,
  origin;
const sheet = createSheet($('#file-preview'), {
  onEdit(row, field, value) {
    const before = report.summary.errors;
    history.push(structuredClone(rows));
    if (history.length > 20) history.shift();
    rows[row - 2] = { ...rows[row - 2], [field]: value };
    updateReport();
    play(report.summary.errors < before ? 'pen' : 'tick');
    if (before && !report.summary.errors) toast('No quedó ningún error. Ya la podés descargar.');
  },
  onOpen: (row) => editRow(row),
  onPick: (row, field) => mark(row, field),
});
// El perfil llega por HTTP. Ninguna acción de datos debe adelantarse a esa carga.
const controls = [...document.querySelectorAll('button,input')].filter(
  (control) => !control.closest('#tutorial-dialog') && control.id !== 'open-tutorial',
);
controls.forEach((control) => (control.disabled = true));
function toast(message) {
  $('#toast').textContent = message;
  $('#toast').classList.add('visible');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => $('#toast').classList.remove('visible'), 4500);
}
function updateReport(reset) {
  report = validateBatch(rows, schema, $('#normalize').checked);
  sheet.draw(rows, schema, report.issues, reset);
  render();
}
function loadText(text, name) {
  rows = readBatch(text, schema);
  history = [];
  filter = 'all';
  $('#search').value = '';
  $('#file-label').textContent = `${name}, ${rows.length} filas`;
  updateReport(true);
}
// Cada tipo de problema tiene su resaltador
const kind = (issue) =>
  issue.severity === 'warning' ? 'look' : issue.code === 'REQUIRED' ? 'missing' : issue.code === 'DUPLICATE' ? 'repeated' : 'format';
const label = (issue) =>
  issue.field
    .split('+')
    .map((key) => schema.fields.find((field) => field.key === key)?.label || key)
    .join(' y ');
function filteredIssues() {
  const needle = $('#search').value.trim().toLocaleLowerCase('es');
  return report.issues.filter(
    (issue) =>
      (filter === 'all' || kind(issue) === filter) &&
      (!needle ||
        `${label(issue)} ${issue.value} ${issue.message} ${issue.row} ${rows[issue.row - 2]?.material}`
          .toLocaleLowerCase('es')
          .includes(needle)),
  );
}
function mark(row, field) {
  document.querySelectorAll('#issues button').forEach((button) =>
    button.toggleAttribute('data-current', Number(button.dataset.row) === row && button.dataset.field.split('+').includes(field)),
  );
}
function render() {
  const { summary } = report;
  const errors = new Set(report.issues.filter((issue) => issue.severity === 'error').map((issue) => issue.row));
  const warnings = new Set(report.issues.map((issue) => issue.row));
  $('#results-title').innerHTML = errors.size
    ? `<b>${errors.size}</b> ${errors.size === 1 ? 'fila' : 'filas'} para corregir`
    : 'Está todo bien. Ya la podés descargar';
  $('#summary').textContent = errors.size
    ? summary.accepted === 1 ? 'La otra está bien.' : `Las otras ${summary.accepted} están bien.`
    : `Revisamos ${summary.rows} filas y no encontramos errores.`;
  $('#batch-visual').innerHTML = rows
    .slice(0, 120)
    .map((_, index) => `<i class="${errors.has(index + 2) ? 'bad' : warnings.has(index + 2) ? 'look' : ''}"></i>`)
    .join('');
  $('#undo').disabled = !history.length;
  $('#export-accepted').disabled = !summary.accepted;
  $('#export-accepted').textContent = `Descargar ${summary.accepted} ${summary.accepted === 1 ? 'fila' : 'filas'}`;
  $('#export-issues').disabled = !report.issues.length;
  document
    .querySelectorAll('[data-filter]')
    .forEach((button) => {
      const name = button.dataset.filter;
      button.setAttribute('aria-pressed', String(name === filter));
      button.querySelector('[data-total]').textContent = report.issues.filter((issue) => name === 'all' || kind(issue) === name).length;
    });
  const list = filteredIssues();
  $('#issues').innerHTML = list
    .slice(0, 200)
    .map(
      (issue) =>
        `<li><button type="button" class="${kind(issue)}" data-row="${issue.row}" data-field="${escape(issue.field)}"><b>${issue.row}</b><span><strong>${escape(label(issue))}</strong>${escape(issue.message)}</span></button></li>`,
    )
    .join('');
  $('#empty').hidden = !!list.length;
  $('#empty-title').textContent = report.issues.length ? 'No encontramos nada' : 'Sin errores';
  $('#empty-text').textContent = report.issues.length
    ? 'Probá con otro color o buscá otra cosa.'
    : 'Ojo: el sistema donde la cargues puede pedir otras cosas.';
}
$('#issues').addEventListener('click', (event) => {
  const button = event.target.closest('[data-row]');
  if (!button) return;
  play('tick');
  sheet.focus(Number(button.dataset.row), button.dataset.field.split('+')[0]);
});
function openDialog(dialog) {
  origin = document.activeElement;
  dialog.showModal();
}
function closeDialog(dialog) {
  dialog.close();
}
for (const dialog of document.querySelectorAll('dialog:not(#tutorial-dialog)')) {
  dialog.addEventListener('close', () => {
    const row = dialog.id === 'editor' && $(`#file-preview [data-open-row="${editIndex + 2}"]`);
    (row || (origin?.isConnected && origin) || $('#results-title')).focus({ preventScroll: true });
  });
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
  });
}
function editRow(rowNumber) {
  if (!Number.isInteger(rowNumber) || rowNumber < 2 || rowNumber >= rows.length + 2) return;
  editIndex = rowNumber - 2;
  $('#editor-title').textContent = `Fila ${rowNumber}`;
  $('#editor-fields').innerHTML =
    '<div class="field-group">' +
    schema.fields
      .map(
        (field) =>
          `<label>${escape(field.label)}<input aria-label="${escape(field.label)}" aria-describedby="hint-${field.key}" name="${field.key}" value="${escape(rows[editIndex][field.key])}" autocomplete="off" maxlength="2000"><small id="hint-${field.key}">${escape(field.hint)}</small></label>`,
      )
      .join('') +
    '</div>';
  openDialog($('#editor'));
}
const menu = $('.menu');
menu.addEventListener('click', (event) => {
  if (event.target.closest('button:not(#sound), a')) menu.open = false;
});
document.addEventListener('click', (event) => {
  if (!menu.contains(event.target)) menu.open = false;
});
menu.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !menu.open) return;
  menu.open = false;
  menu.querySelector('summary').focus();
});

$('#editor-form').addEventListener('submit', (event) => {
  event.preventDefault();
  history.push(structuredClone(rows));
  if (history.length > 20) history.shift();
  rows[editIndex] = Object.fromEntries(
    schema.fields.map((field) => [field.key, event.target.elements[field.key].value]),
  );
  updateReport();
  closeDialog($('#editor'));
  play('pen');
  toast('Listo, fila guardada.');
});
$('#undo').addEventListener('click', () => {
  if (history.length) {
    rows = history.pop();
    updateReport();
    if (!history.length) $('#results-title').focus();
    toast('Se deshizo la última corrección.');
  }
});
$('#close-editor').addEventListener('click', () => closeDialog($('#editor')));
$('#cancel-edit').addEventListener('click', () => closeDialog($('#editor')));
$('#show-rules').addEventListener('click', () => openDialog($('#rules-dialog')));
$('#close-rules').addEventListener('click', () => closeDialog($('#rules-dialog')));
$('#normalize').addEventListener('change', () => {
  updateReport();
  toast(
    $('#normalize').checked
      ? 'Listo. Te marqué lo que cambió para que lo revises.'
      : 'Ahora se revisa tal como vino.',
  );
});
document.querySelectorAll('[data-filter]').forEach((button) =>
  button.addEventListener('click', () => {
    filter = button.dataset.filter;
      render();
  }),
);
$('#search').addEventListener('input', () => {
  render();
});
$('#sample-errors').addEventListener('click', () => {
  loadText(errorSample, 'Ejemplo con errores');
  toast('Ejemplo con errores cargado.');
});
$('#sample-valid').addEventListener('click', () => {
  loadText(validSample, 'Ejemplo válido');
  toast('Ejemplo válido cargado.');
});
async function importFile(file) {
  if (!file) return;
  if (!schema) {
    toast('Esperá a que termine de cargar el perfil de revisión.');
    return;
  }
  try {
    if (/\.(xlsx?|ods)$/i.test(file.name))
      throw new Error('Exportá tu planilla como CSV. Lote no abre archivos XLSX, XLS ni ODS.');
    if (file.size > 2_000_000) throw new Error('El archivo supera 2 MB.');
    loadText(await file.text(), file.name);
    toast('Archivo revisado en este navegador.');
  } catch (error) {
    toast(error.message);
  }
}
$('#file').addEventListener('change', async (event) => {
  await importFile(event.target.files[0]);
  event.target.value = '';
});
// Se puede soltar un archivo en cualquier parte de la pantalla
addEventListener('dragover', (event) => {
  event.preventDefault();
  document.body.classList.add('dragging');
});
addEventListener('dragleave', (event) => {
  if (!event.relatedTarget) document.body.classList.remove('dragging');
});
addEventListener('drop', async (event) => {
  event.preventDefault();
  document.body.classList.remove('dragging');
  await importFile(event.dataTransfer.files[0]);
});
function download(contents, name, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
$('#export-accepted').addEventListener('click', () => {
  download(exportRecords(report.accepted, schema), 'lote-materiales-validos.csv');
  toast(`${report.accepted.length} filas exportadas. Revisá las advertencias antes de la carga.`);
});
$('#export-issues').addEventListener('click', () =>
  download(exportIssues(report.issues), 'lote-incidencias.csv'),
);
$('#export-json').addEventListener('click', () =>
  download(
    JSON.stringify(
      {
        createdAt: new Date().toISOString(),
        profile: schema.name,
        normalized: $('#normalize').checked,
        ...report,
      },
      null,
      2,
    ),
    'lote-reporte.json',
    'application/json',
  ),
);
try {
  const response = await fetch('rules.json');
  if (!response.ok) throw new Error('No se pudo cargar el perfil.');
  schema = await response.json();
  $('#rules-list').innerHTML = schema.fields
    .map(
      (field) =>
        `<article class="rule"><strong>${escape(field.label)}</strong><small>${field.key}</small><p>${escape(field.hint)}</p></article>`,
    )
    .join('');
  controls.forEach((control) => (control.disabled = false));
  loadText(errorSample, 'Ejemplo con errores');
} catch (error) {
  toast(error.message);
  $('#results-title').textContent = 'No se pudo iniciar la revisión';
  controls.forEach((control) => (control.disabled = true));
}

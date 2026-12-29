// La planilla completa. Cada celda es un campo: se escribe encima y se vuelve a revisar todo.
const WINDOW = 200;
const wide = { material: 13, descripcion: 26, tipo: 7, unidad: 7.5, grupo: 7, centro: 7.5, precio: 10, moneda: 8.5 };

export function createSheet(container, { onEdit, onOpen, onPick }) {
  let limit = WINDOW;
  let last;
  container.addEventListener('change', (event) => {
    const input = event.target.closest('input[data-field]');
    if (input) onEdit(Number(input.dataset.row), input.dataset.field, input.value);
  });
  container.addEventListener('focusin', (event) => {
    const input = event.target.closest('input[data-field]');
    if (input) onPick(Number(input.dataset.row), input.dataset.field);
  });
  container.addEventListener('click', (event) => {
    const row = event.target.closest('button[data-open-row]');
    if (row) onOpen(Number(row.dataset.openRow));
    if (event.target.closest('[data-more]')) { limit += WINDOW; draw(...last); }
  });
  // Flechas y Enter se mueven entre filas, como en cualquier planilla
  container.addEventListener('keydown', (event) => {
    const input = event.target.closest('input[data-field]');
    if (!input) return;
    const step = event.key === 'ArrowDown' || (event.key === 'Enter' && !event.shiftKey) ? 1 : event.key === 'ArrowUp' || event.key === 'Enter' ? -1 : 0;
    if (event.key === 'Escape') { input.value = input.defaultValue; input.select(); return; }
    if (!step) return;
    event.preventDefault();
    const { row, field } = input.dataset;
    input.blur();
    focus(Number(row) + step, field);
  });

  function focus(row, field) {
    if (row - 1 > limit && last) { limit = Math.ceil(row / WINDOW) * WINDOW; draw(...last); }
    const input = container.querySelector(`input[data-row="${row}"][data-field="${field}"]`);
    if (!input) return false;
    input.focus({ preventScroll: true });
    input.select();
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    input.scrollIntoView({ block: 'center', inline: 'center', behavior: still ? 'instant' : 'smooth' });
    return true;
  }

  function draw(rows, schema, issues) {
    last = [rows, schema, issues];
    const marks = new Map();
    for (const issue of issues)
      for (const key of issue.field.split('+')) {
        const id = `${issue.row}/${key}`;
        if (!marks.has(id) || issue.severity === 'error') marks.set(id, issue);
      }
    const old = new Set([...container.querySelectorAll('td.error, td.warning')].map((cell) => cell.dataset.cell));
    const scroller = container.querySelector('.sheet-scroll');
    const place = scroller && [scroller.scrollLeft, scroller.scrollTop];
    const active = document.activeElement?.closest?.('input[data-field]')?.dataset;
    const keep = active && { ...active };

    const table = document.createElement('table');
    const head = table.createTHead().insertRow();
    const corner = document.createElement('th');
    corner.scope = 'col';
    corner.textContent = 'Fila';
    head.append(corner);
    for (const field of schema.fields) {
      const th = document.createElement('th');
      th.scope = 'col';
      th.style.width = `${wide[field.key] || 9}rem`;
      th.textContent = field.label;
      th.title = field.hint;
      head.append(th);
    }
    const body = table.createTBody();
    let n = 0;
    rows.slice(0, limit).forEach((row, index) => {
      const number = index + 2;
      const line = body.insertRow();
      const name = document.createElement('th');
      name.scope = 'row';
      const open = document.createElement('button');
      open.type = 'button';
      open.dataset.openRow = String(number);
      open.setAttribute('aria-label', `Abrir la fila ${number} completa`);
      open.textContent = String(number);
      name.append(open);
      line.append(name);
      for (const field of schema.fields) {
        const cell = line.insertCell();
        const input = document.createElement('input');
        input.value = input.defaultValue = row[field.key] ?? '';
        input.dataset.row = String(number);
        input.dataset.field = field.key;
        input.maxLength = 2000;
        input.autocomplete = 'off';
        input.spellcheck = false;
        input.setAttribute('aria-label', `${field.label}, fila ${number}`);
        const id = `${number}/${field.key}`;
        const issue = marks.get(id);
        cell.dataset.cell = id;
        if (field.kind === 'price') cell.classList.add('number');
        if (issue) {
          cell.classList.add(issue.severity, issue.severity === 'warning' ? 'look' : issue.code === 'REQUIRED' ? 'missing' : issue.code === 'DUPLICATE' ? 'repeated' : 'format');
          if (!old.has(id)) { cell.classList.add('fresh'); cell.style.setProperty('--n', String(n++)); }
          input.title = issue.message;
          input.setAttribute('aria-invalid', String(issue.severity === 'error'));
          if (!input.value) input.placeholder = 'falta';
        } else if (old.has(id)) cell.classList.add('fixed');
        cell.append(input);
      }
    });
    const scroll = document.createElement('div');
    scroll.className = 'sheet-scroll';
    scroll.append(table);
    if (rows.length > limit) {
      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'more-rows';
      more.dataset.more = '';
      more.textContent = `Mostrar más filas (${limit} de ${rows.length})`;
      scroll.append(more);
    }
    container.replaceChildren(scroll);
    if (place) [scroll.scrollLeft, scroll.scrollTop] = place;
    if (keep) container.querySelector(`input[data-row="${keep.row}"][data-field="${keep.field}"]`)?.focus({ preventScroll: true });
  }
  return { draw(rows, schema, issues, reset) { if (reset) { limit = WINDOW; container.replaceChildren(); } draw(rows, schema, issues); }, focus };
}

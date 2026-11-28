import { Storage, escapeHtml } from './storage.js';

export function initTodos() {
  const formEl = document.getElementById('todo-form');
  const inputEl = document.getElementById('todo-input');
  const listEl = document.getElementById('todo-list');
  const clearBtn = document.getElementById('btn-todo-clear');
  const progText = document.getElementById('todo-progress-text');
  const progBar = document.getElementById('todo-progress-bar');

  let todos = [];

  Storage.get('auraTodos', []).then((saved) => {
    if (Array.isArray(saved)) todos = saved;
    render();
  });

  async function save() {
    await Storage.set('auraTodos', todos);
  }

  formEl.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = inputEl.value.trim();
    if (!text) return;
    todos.unshift({ id: Date.now(), text, done: false });
    inputEl.value = '';
    await save();
    render();
  });

  clearBtn.addEventListener('click', async () => {
    todos = todos.filter((t) => !t.done);
    await save();
    render();
  });

  listEl.addEventListener('change', async (e) => {
    const chk = e.target.closest('.todo-check');
    if (!chk) return;
    const li = chk.closest('.todo-item');
    const id = Number(li?.dataset.id);
    const item = todos.find((t) => t.id === id);
    if (item) item.done = chk.checked;
    await save();
    render();
  });

  listEl.addEventListener('click', async (e) => {
    const del = e.target.closest('.todo-del');
    if (!del) return;
    const li = del.closest('.todo-item');
    const id = Number(li?.dataset.id);
    todos = todos.filter((t) => t.id !== id);
    await save();
    render();
  });

  function render() {
    const total = todos.length;
    const done = todos.filter((t) => t.done).length;
    progText.textContent = `${done}/${total}`;
    progBar.style.width = total > 0 ? `${Math.round((done / total) * 100)}%` : '0%';

    if (!todos.length) {
      listEl.innerHTML = '<li class="muted-text">No tasks yet. Add one above!</li>';
      return;
    }

    listEl.innerHTML = todos
      .map(
        (t) => `
        <li class="todo-item ${t.done ? 'done' : ''}" data-id="${t.id}">
          <input type="checkbox" class="todo-check" ${t.done ? 'checked' : ''} aria-label="Mark task done" />
          <span class="todo-text">${escapeHtml(t.text)}</span>
          <button type="button" class="todo-del" title="Delete">✕</button>
        </li>
      `
      )
      .join('');
  }
}

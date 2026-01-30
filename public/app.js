let boardData = { tasks: [], columns: [], columnLabels: {} };
let editingTaskId = null;

// --- API ---

// Base path detection (works at / or /board/)
const BASE = window.location.pathname.replace(/\/$/, '') || '';
const api = (path) => `${BASE}${path}`;

async function fetchBoard() {
  const res = await fetch(api('/api/board'));
  boardData = await res.json();
  render();
}

async function createTask(task) {
  const res = await fetch(api('/api/tasks'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(task)
  });
  return res.json();
}

async function updateTask(id, updates) {
  const res = await fetch(api(`/api/tasks/${id}`), {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updates)
  });
  return res.json();
}

async function removeTask(id) {
  await fetch(api(`/api/tasks/${id}`), { method: 'DELETE' });
}

async function reorderTasks(column, taskIds) {
  await fetch(api('/api/reorder'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ column, taskIds })
  });
}

// --- Render ---

function render() {
  const board = document.getElementById('board');
  board.innerHTML = '';

  for (const col of boardData.columns) {
    const tasks = boardData.tasks
      .filter(t => t.column === col)
      .sort((a, b) => (a.order || 0) - (b.order || 0));

    const colEl = document.createElement('div');
    colEl.className = 'column';
    colEl.dataset.column = col;

    colEl.innerHTML = `
      <div class="column-header">
        <span class="column-title">${boardData.columnLabels[col] || col}</span>
        <span class="column-count">${tasks.length}</span>
      </div>
      <div class="column-body" data-column="${col}"></div>
      <div class="quick-add">
        <input type="text" placeholder="+ Add task..." data-column="${col}">
      </div>
    `;

    const body = colEl.querySelector('.column-body');

    // Drop zone events
    body.addEventListener('dragover', e => {
      e.preventDefault();
      body.classList.add('drag-over');
    });

    body.addEventListener('dragleave', e => {
      if (!body.contains(e.relatedTarget)) {
        body.classList.remove('drag-over');
      }
    });

    body.addEventListener('drop', async e => {
      e.preventDefault();
      body.classList.remove('drag-over');
      const taskId = e.dataTransfer.getData('text/plain');
      if (!taskId) return;

      // Find drop position
      const cards = [...body.querySelectorAll('.card:not(.dragging)')];
      const afterEl = cards.find(card => {
        const rect = card.getBoundingClientRect();
        return e.clientY < rect.top + rect.height / 2;
      });

      // Build new order
      const columnTasks = boardData.tasks
        .filter(t => t.column === col && t.id !== taskId)
        .sort((a, b) => (a.order || 0) - (b.order || 0));

      const task = boardData.tasks.find(t => t.id === taskId);
      if (!task) return;

      const insertIdx = afterEl
        ? columnTasks.findIndex(t => t.id === afterEl.dataset.id)
        : columnTasks.length;

      columnTasks.splice(insertIdx, 0, task);
      task.column = col;

      const taskIds = columnTasks.map(t => t.id);
      await reorderTasks(col, taskIds);
      await fetchBoard();
    });

    // Render cards
    for (const task of tasks) {
      const card = document.createElement('div');
      card.className = 'card';
      card.dataset.id = task.id;
      card.draggable = true;

      card.addEventListener('dragstart', e => {
        card.classList.add('dragging');
        e.dataTransfer.setData('text/plain', task.id);
        e.dataTransfer.effectAllowed = 'move';
      });

      card.addEventListener('dragend', () => {
        card.classList.remove('dragging');
        document.querySelectorAll('.drag-over').forEach(el => el.classList.remove('drag-over'));
      });

      // Click to edit
      card.addEventListener('click', () => openEditModal(task));

      const assigneeHtml = task.assignee
        ? `<span class="badge badge-assignee">${task.assignee === 'irfrit' ? '🔥 Irfrit' : '👤 Henry'}</span>`
        : '';

      const priorityHtml = task.priority !== 'normal'
        ? `<span class="badge badge-priority-${task.priority}">${task.priority}</span>`
        : '';

      const descHtml = task.description
        ? `<div class="card-description">${escapeHtml(task.description)}</div>`
        : '';

      const timeAgo = formatTimeAgo(task.updatedAt || task.createdAt);

      card.innerHTML = `
        <div class="card-title">${escapeHtml(task.title)}</div>
        ${descHtml}
        <div class="card-meta">
          ${priorityHtml}
          ${assigneeHtml}
          <span class="card-time">${timeAgo}</span>
        </div>
      `;

      body.appendChild(card);
    }

    // Quick add handler
    const input = colEl.querySelector('.quick-add input');
    input.addEventListener('keydown', async e => {
      if (e.key === 'Enter' && input.value.trim()) {
        await createTask({
          title: input.value.trim(),
          column: col,
          createdBy: 'henry'
        });
        input.value = '';
        await fetchBoard();
      }
    });

    board.appendChild(colEl);
  }
}

// --- Modal ---

function openNewModal() {
  editingTaskId = null;
  document.getElementById('modalTitle').textContent = 'New Task';
  document.getElementById('taskId').value = '';
  document.getElementById('title').value = '';
  document.getElementById('description').value = '';
  document.getElementById('priority').value = 'normal';
  document.getElementById('assignee').value = '';
  document.getElementById('deleteBtn').classList.add('hidden');

  // Populate column select
  const colSelect = document.getElementById('column');
  colSelect.innerHTML = boardData.columns
    .map(c => `<option value="${c}">${boardData.columnLabels[c] || c}</option>`)
    .join('');
  colSelect.value = 'inbox';

  document.getElementById('modal').classList.remove('hidden');
  setTimeout(() => document.getElementById('title').focus(), 50);
}

function openEditModal(task) {
  editingTaskId = task.id;
  document.getElementById('modalTitle').textContent = 'Edit Task';
  document.getElementById('taskId').value = task.id;
  document.getElementById('title').value = task.title;
  document.getElementById('description').value = task.description || '';
  document.getElementById('priority').value = task.priority || 'normal';
  document.getElementById('assignee').value = task.assignee || '';
  document.getElementById('deleteBtn').classList.remove('hidden');

  const colSelect = document.getElementById('column');
  colSelect.innerHTML = boardData.columns
    .map(c => `<option value="${c}">${boardData.columnLabels[c] || c}</option>`)
    .join('');
  colSelect.value = task.column;

  document.getElementById('modal').classList.remove('hidden');
  setTimeout(() => document.getElementById('title').focus(), 50);
}

function closeModal() {
  document.getElementById('modal').classList.add('hidden');
  editingTaskId = null;
}

async function deleteTask() {
  if (!editingTaskId) return;
  if (!confirm('Delete this task?')) return;
  await removeTask(editingTaskId);
  closeModal();
  await fetchBoard();
}

// --- Form Submit ---

document.getElementById('taskForm').addEventListener('submit', async e => {
  e.preventDefault();

  const payload = {
    title: document.getElementById('title').value.trim(),
    description: document.getElementById('description').value.trim(),
    column: document.getElementById('column').value,
    priority: document.getElementById('priority').value,
    assignee: document.getElementById('assignee').value || null
  };

  if (!payload.title) return;

  if (editingTaskId) {
    await updateTask(editingTaskId, payload);
  } else {
    payload.createdBy = 'henry';
    await createTask(payload);
  }

  closeModal();
  await fetchBoard();
});

// --- Header button ---
document.getElementById('addTaskBtn').addEventListener('click', openNewModal);

// --- Keyboard shortcut ---
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeModal();
  if (e.key === 'n' && !e.ctrlKey && !e.metaKey && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA') {
    e.preventDefault();
    openNewModal();
  }
});

// --- Helpers ---

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function formatTimeAgo(iso) {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'now';
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return new Date(iso).toLocaleDateString();
}

// --- Polling for live updates ---
setInterval(fetchBoard, 15000);

// --- Init ---
fetchBoard();

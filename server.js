const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const app = express();
const PORT = process.env.KANBAN_PORT || 18850;
const DATA_FILE = path.join(__dirname, 'data.json');

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// --- Data helpers ---

function readData() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
  } catch {
    return {
      tasks: [],
      columns: ['inbox', 'irfrit', 'henry', 'in-progress', 'done'],
      columnLabels: {
        inbox: 'Inbox',
        irfrit: 'Irfrit 🔥',
        henry: 'Henry',
        'in-progress': 'In Progress',
        done: 'Done ✓'
      }
    };
  }
}

function writeData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

// --- API Routes ---

// Get all data
app.get('/api/board', (req, res) => {
  res.json(readData());
});

// Create task
app.post('/api/tasks', (req, res) => {
  const data = readData();
  const task = {
    id: crypto.randomUUID(),
    title: req.body.title || 'Untitled',
    description: req.body.description || '',
    column: req.body.column || 'inbox',
    priority: req.body.priority || 'normal', // low, normal, high, urgent
    assignee: req.body.assignee || null, // 'henry', 'irfrit', or null
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    createdBy: req.body.createdBy || 'henry',
    order: data.tasks.filter(t => t.column === (req.body.column || 'inbox')).length
  };
  data.tasks.push(task);
  writeData(data);
  res.status(201).json(task);
});

// Update task
app.patch('/api/tasks/:id', (req, res) => {
  const data = readData();
  const idx = data.tasks.findIndex(t => t.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Task not found' });

  const allowed = ['title', 'description', 'column', 'priority', 'assignee', 'order'];
  for (const key of allowed) {
    if (req.body[key] !== undefined) {
      data.tasks[idx][key] = req.body[key];
    }
  }
  data.tasks[idx].updatedAt = new Date().toISOString();
  writeData(data);
  res.json(data.tasks[idx]);
});

// Move task (convenience endpoint)
app.post('/api/tasks/:id/move', (req, res) => {
  const data = readData();
  const idx = data.tasks.findIndex(t => t.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Task not found' });

  data.tasks[idx].column = req.body.column;
  if (req.body.order !== undefined) data.tasks[idx].order = req.body.order;
  data.tasks[idx].updatedAt = new Date().toISOString();
  writeData(data);
  res.json(data.tasks[idx]);
});

// Delete task
app.delete('/api/tasks/:id', (req, res) => {
  const data = readData();
  const idx = data.tasks.findIndex(t => t.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Task not found' });

  data.tasks.splice(idx, 1);
  writeData(data);
  res.status(204).send();
});

// Reorder tasks within a column
app.post('/api/reorder', (req, res) => {
  const data = readData();
  const { column, taskIds } = req.body;
  taskIds.forEach((id, i) => {
    const task = data.tasks.find(t => t.id === id);
    if (task) {
      task.column = column;
      task.order = i;
      task.updatedAt = new Date().toISOString();
    }
  });
  writeData(data);
  res.json({ ok: true });
});

app.listen(PORT, '127.0.0.1', () => {
  console.log(`Kanban board running at http://127.0.0.1:${PORT}`);
});

import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { orchestrator } from './src/server/agentOrchestrator';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = parseInt(process.env.PORT || '3000', 10);
const isProd = process.env.NODE_ENV === 'production';

let systemSettings = {
  autonomyLevel: 'human_approval', // 'full_auto' | 'human_approval' | 'read_only'
  modelProvider: 'Standard Inference Engine',
  model: 'model-v1',
  maxTokens: 1048576,
  contextCaching: true,
  theme: 'deep_dark',
  fontScale: '100%',
};

orchestrator.setAutonomyLevel('human_approval');

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  // -------------------------------------------------------------
  // Agentic API Endpoints
  // -------------------------------------------------------------

  // 1. Create agent task
  app.post('/api/agent/task', async (req, res) => {
    try {
      const { prompt, mode = 'task' } = req.body;
      if (!prompt || typeof prompt !== 'string') {
        return res.status(400).json({ error: 'Prompt is required.' });
      }

      const task = await orchestrator.createTask(prompt.trim(), mode);
      res.json(task);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // 2. Get all agent tasks
  app.get('/api/agent/tasks', (_req, res) => {
    res.json(orchestrator.getTasks());
  });

  // 3. Get single task
  app.get('/api/agent/tasks/:id', (req, res) => {
    const task = orchestrator.getTask(req.params.id);
    if (!task) return res.status(404).json({ error: 'Task not found.' });
    res.json(task);
  });

  // 4. SSE Stream for real-time agent execution updates
  app.get('/api/agent/stream/:id', (req, res) => {
    const { id } = req.params;
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    const sendUpdate = (task: any) => {
      if (task.id === id) {
        res.write(`data: ${JSON.stringify(task)}\n\n`);
      }
    };

    const currentTask = orchestrator.getTask(id);
    if (currentTask) {
      res.write(`data: ${JSON.stringify(currentTask)}\n\n`);
    }

    orchestrator.on('task:update', sendUpdate);

    req.on('close', () => {
      orchestrator.off('task:update', sendUpdate);
    });
  });

  // 5. Approve or Deny agent step
  app.post('/api/agent/approve', async (req, res) => {
    try {
      const { taskId, stepId, approved } = req.body;
      const success = await orchestrator.approveStep(taskId, stepId, approved !== false);
      res.json({ success });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // -------------------------------------------------------------
  // Workspace Endpoints (via WorkspaceProvider port)
  // -------------------------------------------------------------

  app.get('/api/workspace/tree', async (_req, res) => {
    try {
      const tree = await orchestrator.workspace.getFileTree();
      res.json(tree);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/workspace/file', async (req, res) => {
    try {
      const filePath = req.query.path as string;
      if (!filePath) return res.status(400).json({ error: 'path is required' });

      const startLine = req.query.start ? parseInt(req.query.start as string, 10) : undefined;
      const endLine = req.query.end ? parseInt(req.query.end as string, 10) : undefined;

      const clip = await orchestrator.workspace.readFile(filePath, startLine, endLine);
      res.json(clip);
    } catch (err: any) {
      res.status(404).json({ error: err.message });
    }
  });

  // -------------------------------------------------------------
  // Terminal Execution (via ShellProvider port)
  // -------------------------------------------------------------

  app.post('/api/workspace/terminal', async (req, res) => {
    try {
      const { command } = req.body;
      if (!command) return res.status(400).json({ error: 'Command is required' });

      const result = await orchestrator.shell.executeCommand(command);
      res.json(result);
    } catch (err: any) {
      res.json({
        stdout: '',
        stderr: err.message,
        exitCode: 1,
      });
    }
  });

  // -------------------------------------------------------------
  // Diagnostics
  // -------------------------------------------------------------

  app.get('/api/workspace/diagnostics', async (_req, res) => {
    try {
      const result = await orchestrator.shell.executeCommand('npx tsc --noEmit');
      if (result.exitCode === 0) {
        res.json({ success: true, output: 'Zero TypeScript errors detected across codebase.' });
      } else {
        res.json({ success: false, output: result.stderr || result.stdout || 'Type errors found.' });
      }
    } catch (err: any) {
      res.json({ success: false, output: err.message });
    }
  });

  // -------------------------------------------------------------
  // SQLite Persistence Endpoints (Library, Scheduled, Images, Daily Brief)
  // -------------------------------------------------------------

  // Library
  app.get('/api/library', (_req, res) => {
    try {
      const items = orchestrator.storage.getLibraryItems();
      res.json(items);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/library', (req, res) => {
    try {
      const { title, category, content } = req.body;
      if (!title || !content) return res.status(400).json({ error: 'Title and content required.' });
      const item = {
        id: `lib-${Date.now()}-${Math.random().toString(36).substring(7)}`,
        title,
        category: category || 'General',
        content,
        created_at: new Date().toISOString(),
      };
      orchestrator.storage.addLibraryItem(item);
      res.json(item);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.delete('/api/library/:id', (req, res) => {
    try {
      orchestrator.storage.deleteLibraryItem(req.params.id);
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Scheduled Tasks
  app.get('/api/scheduled', (_req, res) => {
    try {
      const tasks = orchestrator.storage.getScheduledTasks();
      res.json(tasks);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/scheduled', (req, res) => {
    try {
      const { title, cron_schedule, command } = req.body;
      if (!title || !command) return res.status(400).json({ error: 'Title and command required.' });
      const task = {
        id: `sched-${Date.now()}-${Math.random().toString(36).substring(7)}`,
        title,
        cron_schedule: cron_schedule || '0 0 * * *',
        command,
        enabled: 1,
        last_run: 'Never',
        last_status: 'Pending',
      };
      orchestrator.storage.addScheduledTask(task);
      res.json(task);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.patch('/api/scheduled/:id', (req, res) => {
    try {
      orchestrator.storage.updateScheduledTask(req.params.id, req.body);
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.delete('/api/scheduled/:id', (req, res) => {
    try {
      orchestrator.storage.deleteScheduledTask(req.params.id);
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Run scheduled task on demand via hardened shell
  app.post('/api/scheduled/:id/run', async (req, res) => {
    try {
      const tasks = orchestrator.storage.getScheduledTasks();
      const task = tasks.find((t) => t.id === req.params.id);
      if (!task) return res.status(404).json({ error: 'Scheduled task not found.' });

      const result = await orchestrator.shell.executeCommand(task.command);
      const status = result.exitCode === 0 ? 'Passed' : 'Failed';
      orchestrator.storage.updateScheduledTask(task.id, {
        last_run: new Date().toLocaleTimeString(),
        last_status: status,
      });

      res.json({ success: true, result, status });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Images & Assets
  app.get('/api/images', (_req, res) => {
    try {
      const items = orchestrator.storage.getImages();
      res.json(items);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/images', (req, res) => {
    try {
      const { name, data_url, size_kb } = req.body;
      if (!name || !data_url) return res.status(400).json({ error: 'Name and data_url required.' });
      const img = {
        id: `img-${Date.now()}-${Math.random().toString(36).substring(7)}`,
        name,
        data_url,
        created_at: new Date().toISOString(),
        size_kb: size_kb || 1.0,
      };
      orchestrator.storage.addImage(img);
      res.json(img);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.delete('/api/images/:id', (req, res) => {
    try {
      orchestrator.storage.deleteImage(req.params.id);
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Daily Brief
  app.get('/api/daily-brief', (_req, res) => {
    try {
      const brief = orchestrator.storage.getDailyBrief();
      res.json(brief);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // -------------------------------------------------------------
  // System settings endpoints
  // -------------------------------------------------------------

  app.get('/api/system/settings', (_req, res) => {
    res.json(systemSettings);
  });

  app.post('/api/system/settings', (req, res) => {
    systemSettings = { ...systemSettings, ...req.body };
    if (systemSettings.autonomyLevel) {
      orchestrator.setAutonomyLevel(systemSettings.autonomyLevel as any);
    }
    res.json(systemSettings);
  });

  // -------------------------------------------------------------
  // Vite Integration (Dev middleware or Prod static serve)
  // -------------------------------------------------------------

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(PORT, '127.0.0.1', () => {
    console.log(`[K.O.S Backend Server] listening on http://127.0.0.1:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[K.O.S Server] Fatal boot error:', err);
  process.exit(1);
});

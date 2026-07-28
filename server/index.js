import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import http from 'http';
import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';

dotenv.config();

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.use(cors());
app.use(express.json());

const users = [];
const projects = [];
const tasks = [];
const comments = [];

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret';

const authMiddleware = (req, res, next) => {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  if (!token) return res.status(401).json({ error: 'Unauthorized' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid token' });
  }
};

app.post('/api/auth/signup', async (req, res) => {
  const { username, password, name } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Username and password required' });
  const exists = users.find((user) => user.username === username);
  if (exists) return res.status(400).json({ error: 'User already exists' });
  const hashed = await bcrypt.hash(password, 10);
  const user = { id: uuidv4(), username, name: name || username, password: hashed };
  users.push(user);
  const token = jwt.sign({ id: user.id, username: user.username, name: user.name }, JWT_SECRET);
  res.json({ token, user: { id: user.id, username, name: user.name } });
});

app.post('/api/auth/login', async (req, res) => {
  const { username, password } = req.body;
  const user = users.find((entry) => entry.username === username);
  if (!user) return res.status(401).json({ error: 'Invalid credentials' });
  const valid = await bcrypt.compare(password, user.password);
  if (!valid) return res.status(401).json({ error: 'Invalid credentials' });
  const token = jwt.sign({ id: user.id, username: user.username, name: user.name }, JWT_SECRET);
  res.json({ token, user: { id: user.id, username, name: user.name } });
});

app.get('/api/projects', authMiddleware, (req, res) => {
  const userProjects = projects.filter((project) => project.ownerId === req.user.id || project.members.includes(req.user.id));
  res.json(userProjects);
});

app.post('/api/projects', authMiddleware, (req, res) => {
  const { title, description } = req.body;
  if (!title) return res.status(400).json({ error: 'Title required' });
  const project = { id: uuidv4(), title, description: description || '', ownerId: req.user.id, members: [req.user.id] };
  projects.push(project);
  io.emit('project-update', { message: `Project ${title} was created`, projectId: project.id });
  res.status(201).json(project);
});

app.get('/api/projects/:projectId/tasks', authMiddleware, (req, res) => {
  const projectTasks = tasks.filter((task) => task.projectId === req.params.projectId);
  res.json(projectTasks.map((task) => ({ ...task, assigneeName: users.find((user) => user.id === task.assigneeId)?.name || 'Unassigned' })));
});

app.post('/api/projects/:projectId/tasks', authMiddleware, (req, res) => {
  const { title, description, assigneeId, status } = req.body;
  if (!title) return res.status(400).json({ error: 'Title required' });
  const task = { id: uuidv4(), projectId: req.params.projectId, title, description: description || '', assigneeId: assigneeId || '', status: status || 'todo', createdBy: req.user.id };
  tasks.push(task);
  io.emit('task-update', { message: `Task ${title} was created`, projectId: req.params.projectId, taskId: task.id });
  res.status(201).json({ ...task, assigneeName: users.find((user) => user.id === task.assigneeId)?.name || 'Unassigned' });
});

app.get('/api/tasks/:taskId/comments', authMiddleware, (req, res) => {
  const taskComments = comments.filter((comment) => comment.taskId === req.params.taskId);
  res.json(taskComments.map((comment) => ({ ...comment, authorName: users.find((user) => user.id === comment.userId)?.name || 'Someone' })));
});

app.post('/api/tasks/:taskId/comments', authMiddleware, (req, res) => {
  const { text } = req.body;
  if (!text) return res.status(400).json({ error: 'Comment text required' });
  const comment = { id: uuidv4(), taskId: req.params.taskId, text, userId: req.user.id };
  comments.push(comment);
  const task = tasks.find((entry) => entry.id === req.params.taskId);
  io.emit('comment-added', { message: `New comment on ${task?.title || 'task'}`, projectId: task?.projectId, taskId: req.params.taskId });
  res.status(201).json({ ...comment, authorName: req.user.name });
});

io.on('connection', (socket) => {
  socket.on('join', (userId) => {
    socket.join(userId);
  });
});

server.listen(4000, () => {
  console.log('Server running on http://localhost:4000');
});

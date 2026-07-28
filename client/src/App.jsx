import { useEffect, useState } from 'react';
import { Link, Route, Routes, useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';

const apiBase = '/api';

function App() {
  const [auth, setAuth] = useState(() => JSON.parse(localStorage.getItem('auth') || 'null'));
  const [projects, setProjects] = useState([]);
  const [selectedProject, setSelectedProject] = useState(null);
  const [boards, setBoards] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [comments, setComments] = useState([]);
  const [form, setForm] = useState({ username: '', password: '', name: '', title: '', description: '', assignee: '', status: 'todo' });
  const [mode, setMode] = useState('login');
  const [message, setMessage] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    if (!auth) return;
    fetchProjects();
    const socket = io({ path: '/socket.io' });
    socket.on('connect', () => socket.emit('join', auth.user.id));
    socket.on('project-update', (payload) => {
      setMessage(payload.message);
      fetchProjects();
    });
    socket.on('task-update', (payload) => {
      setMessage(payload.message);
      if (selectedProject?.id === payload.projectId) fetchTasks(payload.projectId);
    });
    socket.on('comment-added', (payload) => {
      setMessage(payload.message);
      if (selectedProject?.id === payload.projectId) fetchComments(payload.taskId);
    });
    return () => socket.disconnect();
  }, [auth, selectedProject?.id]);

  const fetchProjects = async () => {
    const res = await fetch(`${apiBase}/projects`, { headers: authHeaders() });
    if (res.ok) {
      const data = await res.json();
      setProjects(data);
      if (!selectedProject && data[0]) setSelectedProject(data[0]);
    }
  };

  const fetchTasks = async (projectId) => {
    const res = await fetch(`${apiBase}/projects/${projectId}/tasks`, { headers: authHeaders() });
    if (res.ok) {
      const data = await res.json();
      setTasks(data);
    }
  };

  const fetchComments = async (taskId) => {
    const res = await fetch(`${apiBase}/tasks/${taskId}/comments`, { headers: authHeaders() });
    if (res.ok) {
      const data = await res.json();
      setComments(data);
    }
  };

  const authHeaders = () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${auth?.token}` });

  const login = async (e) => {
    e.preventDefault();
    const res = await fetch(`${apiBase}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: form.username, password: form.password })
    });
    const data = await res.json();
    if (!res.ok) return setMessage(data.error || 'Login failed');
    localStorage.setItem('auth', JSON.stringify(data));
    setAuth(data);
    setMessage('Signed in');
    navigate('/');
  };

  const signup = async (e) => {
    e.preventDefault();
    const res = await fetch(`${apiBase}/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: form.username, password: form.password, name: form.name })
    });
    const data = await res.json();
    if (!res.ok) return setMessage(data.error || 'Signup failed');
    localStorage.setItem('auth', JSON.stringify(data));
    setAuth(data);
    setMessage('Account created');
    navigate('/');
  };

  const createProject = async (e) => {
    e.preventDefault();
    const res = await fetch(`${apiBase}/projects`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ title: form.title, description: form.description })
    });
    const data = await res.json();
    if (!res.ok) return setMessage(data.error || 'Unable to create project');
    setProjects([data, ...projects]);
    setSelectedProject(data);
    setMessage('Project created');
  };

  const createTask = async (e) => {
    e.preventDefault();
    const res = await fetch(`${apiBase}/projects/${selectedProject.id}/tasks`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ title: form.title, description: form.description, assigneeId: form.assignee, status: form.status })
    });
    const data = await res.json();
    if (!res.ok) return setMessage(data.error || 'Unable to create task');
    setTasks([data, ...tasks]);
    setMessage('Task created');
  };

  const addComment = async (e, taskId) => {
    e.preventDefault();
    const text = e.target.comment.value;
    const res = await fetch(`${apiBase}/tasks/${taskId}/comments`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ text })
    });
    const data = await res.json();
    if (!res.ok) return setMessage(data.error || 'Unable to comment');
    setComments([data, ...comments]);
    setMessage('Comment added');
  };

  const logout = () => {
    localStorage.removeItem('auth');
    setAuth(null);
    setProjects([]);
    setTasks([]);
    setComments([]);
    navigate('/login');
  };

  if (!auth) {
    return (
      <div className="shell">
        <div className="card auth-card">
          <h1>CollabFlow</h1>
          <p>Coordinate projects, tasks, and conversations in one place.</p>
          <div className="toggle-row">
            <button className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>Log in</button>
            <button className={mode === 'signup' ? 'active' : ''} onClick={() => setMode('signup')}>Sign up</button>
          </div>
          {mode === 'login' ? (
            <form onSubmit={login}>
              <input placeholder="Username" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
              <input type="password" placeholder="Password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
              <button type="submit">Continue</button>
            </form>
          ) : (
            <form onSubmit={signup}>
              <input placeholder="Full name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <input placeholder="Username" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
              <input type="password" placeholder="Password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
              <button type="submit">Create account</button>
            </form>
          )}
          {message && <p className="message">{message}</p>}
        </div>
      </div>
    );
  }

  return (
    <div className="shell app-shell">
      <aside className="sidebar">
        <div>
          <h2>CollabFlow</h2>
          <p>Team workspace</p>
        </div>
        <div className="panel">
          <h3>Create project</h3>
          <form onSubmit={createProject}>
            <input placeholder="Project title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            <textarea placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            <button type="submit">Save project</button>
          </form>
        </div>
        <div className="panel">
          <h3>Projects</h3>
          {projects.map((project) => (
            <button key={project.id} className={selectedProject?.id === project.id ? 'project-item active' : 'project-item'} onClick={() => { setSelectedProject(project); fetchTasks(project.id); }}>
              {project.title}
            </button>
          ))}
        </div>
        <button className="logout" onClick={logout}>Log out</button>
      </aside>
      <main className="main-content">
        {selectedProject ? (
          <>
            <header className="hero">
              <div>
                <h1>{selectedProject.title}</h1>
                <p>{selectedProject.description}</p>
              </div>
              <span className="pill">Live collaboration</span>
            </header>
            <section className="panel">
              <h3>New task</h3>
              <form onSubmit={createTask} className="task-form">
                <input placeholder="Task title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
                <textarea placeholder="Details" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                <select value={form.assignee} onChange={(e) => setForm({ ...form, assignee: e.target.value })}>
                  <option value="">Unassigned</option>
                  <option value="1">Alex</option>
                  <option value="2">Jamie</option>
                </select>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                  <option value="todo">To do</option>
                  <option value="doing">Doing</option>
                  <option value="done">Done</option>
                </select>
                <button type="submit">Add task</button>
              </form>
            </section>
            <section className="board-grid">
              {['todo', 'doing', 'done'].map((status) => (
                <div className="board-column" key={status}>
                  <h3>{status.toUpperCase()}</h3>
                  {tasks.filter((task) => task.status === status).map((task) => (
                    <div className="task-card" key={task.id}>
                      <h4>{task.title}</h4>
                      <p>{task.description}</p>
                      <small>Assignee: {task.assigneeName || 'Unassigned'}</small>
                      <form onSubmit={(e) => addComment(e, task.id)} className="comment-form">
                        <input name="comment" placeholder="Comment..." />
                        <button type="submit">Send</button>
                      </form>
                      <div className="comment-list">
                        {comments.filter((comment) => comment.taskId === task.id).slice(0, 3).map((comment) => (
                          <div key={comment.id} className="comment-item">
                            <strong>{comment.authorName}</strong>
                            <span>{comment.text}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </section>
          </>
        ) : (
          <p>Select a project</p>
        )}
        {message && <p className="message">{message}</p>}
      </main>
    </div>
  );
}

export default App;

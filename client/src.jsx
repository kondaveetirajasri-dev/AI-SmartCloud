import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';

const API = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/$/, '');

function App() {
  const [token, setToken] = useState(() => localStorage.getItem('token') || '');
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [files, setFiles] = useState([]);
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState('');
  const [shareLink, setShareLink] = useState('');
  const [shareName, setShareName] = useState('');
  const [copyStatus, setCopyStatus] = useState('');
  const [publicStatus, setPublicStatus] = useState('');
  const [publicFile, setPublicFile] = useState(null);
  const [publicBusy, setPublicBusy] = useState(false);
  const [shareToken] = useState(() => new URLSearchParams(window.location.search).get('share') || '');

  function N(message) { setNotice(message); }

  async function request(path, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (token && !path.startsWith('/api/public/')) headers.Authorization = 'Bearer ' + token;
    const response = await fetch(API + path, { ...options, headers });
    if (!response.ok) {
      let message = 'Request failed (' + response.status + ')';
      try {
        const data = await response.json();
        message = data.message || data.error || message;
      } catch {}
      throw new Error(message);
    }
    return response;
  }

  async function load() {
    const data = await (await request('/api/files')).json();
    setFiles(Array.isArray(data) ? data : (data.files || []));
  }

  useEffect(() => {
    if (!shareToken && token) load().catch(e => N(e.message));
  }, [token, shareToken]);

  function save(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename || 'shared-file';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  function filenameFrom(response, fallback) {
    const header = response.headers.get('content-disposition') || '';
    const utf = header.match(/filename\*=UTF-8''([^;]+)/i);
    if (utf) {
      try { return decodeURIComponent(utf[1]); } catch {}
    }
    const plain = header.match(/filename="?([^";]+)"?/i);
    return plain ? plain[1] : fallback;
  }

  async function downloadPublic() {
    setPublicBusy(true);
    setPublicStatus('Downloading…');
    try {
      const response = await request('/api/public/' + encodeURIComponent(shareToken));
      const blob = await response.blob();
      const name = filenameFrom(response, 'shared-file');
      setPublicFile({ blob, name });
      save(blob, name);
      setPublicStatus('Download started. If it did not start, click Download again.');
    } catch (e) {
      setPublicStatus(e.message);
    } finally {
      setPublicBusy(false);
    }
  }

  useEffect(() => {
    if (shareToken) downloadPublic();
  }, [shareToken]);

  async function action(fn) {
    if (busy) return;
    setBusy(true);
    setNotice('');
    try { await fn(); }
    catch (e) { N(e.message); }
    finally { setBusy(false); }
  }

  function logout() {
    localStorage.removeItem('token');
    setToken('');
    setFiles([]);
    setShareLink('');
    setShareName('');
    setSummary('');
    N('Logged out.');
  }

  function auth(e) {
    e.preventDefault();
    action(async () => {
      const response = await request('/api/' + mode, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      const data = await response.json();
      if (data.token) {
        localStorage.setItem('token', data.token);
        setToken(data.token);
        setPassword('');
        N('Login successful.');
      } else {
        setMode('login');
        N(data.message || 'Registration successful. Please login.');
      }
    });
  }

  function upload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const input = e.currentTarget;
    action(async () => {
      const form = new FormData();
      form.append('file', file);
      await request('/api/files', { method: 'POST', body: form });
      input.value = '';
      await load();
      N('File uploaded successfully.');
    });
  }

  function fileName(f) { return f.name || f.originalName || f.filename || 'File'; }
  function fileId(f) { return f.id || f._id; }

  function download(f) {
    action(async () => {
      const response = await request('/api/files/' + encodeURIComponent(fileId(f)) + '/download');
      save(await response.blob(), filenameFrom(response, fileName(f)));
      N('Download started.');
    });
  }

  function share(f) {
    action(async () => {
      setShareLink('');
      setShareName(fileName(f));
      setCopyStatus('');
      const response = await request('/api/files/' + encodeURIComponent(fileId(f)) + '/share', { method: 'POST' });
      const data = await response.json();
      if (!data.url || typeof data.url !== 'string') {
        throw new Error('Server did not return a share URL. Please check the backend CLIENT_URL configuration.');
      }
      let url;
      try { url = new URL(data.url, window.location.origin).href; }
      catch { throw new Error('Server returned an invalid share URL.'); }
      setShareLink(url);
      N('Share link generated. Copy the URL displayed below.');
      try {
        if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
        await navigator.clipboard.writeText(url);
        setCopyStatus('Link copied successfully.');
      } catch {
        setCopyStatus('Click the URL and press Ctrl + C to copy.');
      }
      try { await load(); } catch { /* Keep the generated URL visible even if refreshing fails. */ }
    });
  }

  async function copyLink() {
    if (!shareLink) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(shareLink);
      setCopyStatus('Link copied successfully.');
    } catch {
      const field = document.getElementById('share-url');
      field?.focus();
      field?.select();
      setCopyStatus('Link selected. Press Ctrl + C to copy.');
    }
  }

  function revoke(f) {
    action(async () => {
      await request('/api/files/' + encodeURIComponent(fileId(f)) + '/share', { method: 'DELETE' });
      setShareLink('');
      setShareName('');
      setCopyStatus('');
      await load();
      N('Sharing revoked.');
    });
  }

  function summarize(f) {
    action(async () => {
      setSummary('');
      N('Generating AI summary…');
      const response = await request('/api/files/' + encodeURIComponent(fileId(f)) + '/summarize', { method: 'POST' });
      const data = await response.json();
      setSummary(data.summary || 'No summary returned.');
      N('AI summary generated.');
    });
  }

  function remove(f) {
    if (!window.confirm('Delete ' + fileName(f) + '?')) return;
    action(async () => {
      await request('/api/files/' + encodeURIComponent(fileId(f)), { method: 'DELETE' });
      setShareLink('');
      setShareName('');
      await load();
      N('File deleted.');
    });
  }

  if (shareToken) {
    return (
      <main style={{ maxWidth: 600, margin: '60px auto', padding: 24 }}>
        <h1>☁ AI SmartCloud</h1>
        <h2>Shared file</h2>
        <p>{publicStatus || 'Preparing download…'}</p>
        <button disabled={publicBusy} onClick={() => publicFile ? save(publicFile.blob, publicFile.name) : downloadPublic()}>
          {publicBusy ? 'Downloading…' : 'Download'}
        </button>
      </main>
    );
  }

  if (!token) {
    return (
      <main className="container">
        <h1>☁ AI SmartCloud</h1>
        <h2>{mode === 'login' ? 'Login' : 'Register'}</h2>
        <form onSubmit={auth}>
          <input type="email" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} required />
          <input type="password" placeholder="Password" value={password} onChange={e => setPassword(e.target.value)} required />
          <button disabled={busy} type="submit">{mode === 'login' ? 'Login' : 'Register'}</button>
        </form>
        <button className="secondary" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setNotice(''); }}>
          {mode === 'login' ? 'Create account' : 'Already have an account? Login'}
        </button>
        {notice && <p role="status">{notice}</p>}
      </main>
    );
  }

  const filtered = files.filter(f => fileName(f).toLowerCase().includes(search.toLowerCase()));

  return (
    <main className="container">
      <header>
        <h1>☁ AI SmartCloud</h1>
        <p>Secure cloud file sharing and AI summaries</p>
        <button className="secondary" onClick={logout}>Logout</button>
      </header>
      <section>
        <h2>Upload file</h2>
        <input type="file" disabled={busy} onChange={upload} />
      </section>
      {notice && <p role="status">{notice}</p>}
      {shareLink && (
        <section style={{ background: '#eaf8ee', border: '1px solid #86c99a', borderRadius: 10, padding: 16, margin: '16px 0', color: '#14532d' }}>
          <h3>🔗 Share link</h3>
          <p>{shareName}</p>
          <input id="share-url" aria-label="Share URL" readOnly value={shareLink} onClick={e => e.currentTarget.select()} style={{ width: '100%', boxSizing: 'border-box', padding: 10, color: '#174ea6', background: 'white' }} />
          <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
            <button type="button" onClick={copyLink}>Copy Link</button>
            <button type="button" className="secondary" onClick={() => { setShareLink(''); setShareName(''); setCopyStatus(''); }}>Close</button>
          </div>
          {copyStatus && <p role="status">{copyStatus}</p>}
          <p>Anyone with this link can download the file until sharing is revoked.</p>
        </section>
      )}
      <section>
        <h2>My files ({files.length})</h2>
        <input placeholder="Search files…" value={search} onChange={e => setSearch(e.target.value)} />
        {filtered.length === 0 && <p>No files found.</p>}
        {filtered.map(f => (
          <article key={fileId(f)} style={{ border: '1px solid #ddd', borderRadius: 8, padding: 14, marginTop: 12 }}>
            <strong>{fileName(f)}</strong>
            <div className="actions" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
              <button disabled={busy} onClick={() => download(f)}>Download</button>
              <button disabled={busy} onClick={() => share(f)}>Share</button>
              <button disabled={busy} onClick={() => revoke(f)}>Revoke</button>
              <button disabled={busy} onClick={() => summarize(f)}>AI Summary</button>
              <button disabled={busy} onClick={() => remove(f)}>Delete</button>
            </div>
          </article>
        ))}
      </section>
      {summary && <section className="summary" style={{ whiteSpace: 'pre-wrap', marginTop: 20 }}><h2>AI Summary</h2>{summary}</section>}
    </main>
  );
}

createRoot(document.getElementById('root')).render(<App />);

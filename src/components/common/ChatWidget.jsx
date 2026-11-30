import { useRef, useState, useEffect } from 'react';
import { Bot, Send, X } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { useApp } from '../../context/AppContext.jsx';
import { API_BASE_URL, apiErrorMessage } from '../../utils/api.js';

function createSessionId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
  else for (let index = 0; index < bytes.length; index += 1) bytes[index] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function sessionFor(user) {
  const owner = user?.id || user?.email || 'anonymous';
  const key = `collabfarm-chat-session:${owner}`;
  try {
    const existing = window.sessionStorage.getItem(key);
    if (existing) return existing;
    const id = createSessionId();
    window.sessionStorage.setItem(key, id);
    return id;
  } catch {
    return createSessionId();
  }
}

export function ChatWidget() {
  const { accessToken, user } = useApp();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [msgs, setMsgs] = useState([{ from: 'bot', text: 'Hello. I am the CollabFarm help assistant. Ask me how funding, verification or repayments work.' }]);
  const [busy, setBusy] = useState(false);
  const [sessionId, setSessionId] = useState(() => sessionFor(user));
  const [error, setError] = useState('');
  const end = useRef(null);
  useEffect(() => { end.current?.scrollIntoView?.({ block: 'end' }); }, [msgs, open]);

  useEffect(() => {
    setSessionId(sessionFor(user));
    setMsgs([{ from: 'bot', text: 'Hello. I am the CollabFarm help assistant. Ask me how funding, verification or repayments work.' }]);
    setError('');
  }, [user?.id, user?.email]);

  const send = async (e) => {
    e.preventDefault();
    const q = text.trim();
    if (!q || busy) return;
    if (!accessToken) { setError('Sign in to chat with the CollabFarm assistant.'); return; }
    setError('');
    setMsgs((messages) => [...messages, { from: 'me', text: q }]);
    setText('');
    setBusy(true);
    try {
      const response = await fetch(`${API_BASE_URL}/chat`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sessionId, message: q }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(apiErrorMessage(payload, `Could not get a response (${response.status}).`));
      const answer = payload?.answer || payload?.data?.answer || payload?.message;
      if (!answer) throw new Error('The assistant returned an empty response. Please try again.');
      setMsgs((messages) => [...messages, { from: 'bot', text: String(answer) }]);
    } catch (cause) {
      setError(cause.message || 'Could not reach the assistant. Please try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      {open && (
        <div className="chat-panel" role="dialog" aria-label="Help assistant">
          <div className="row between" style={{ padding: '14px 16px', background: 'var(--primary-500)', color: '#fff' }}>
            <strong>CollabFarm Assistant</strong>
            <button className="kebab" style={{ color: '#fff' }} onClick={() => setOpen(false)} aria-label="Close assistant"><X size={18} /></button>
          </div>
          <div className="stack-sm" style={{ padding: 16, overflowY: 'auto', flex: 1, minHeight: 200 }}>
            {msgs.map((m, i) => (
              <div key={i} className={`chat-msg chat-msg--${m.from}`}>
                {m.from === 'bot' ? <div className="chat-msg__markdown"><ReactMarkdown>{m.text}</ReactMarkdown></div> : m.text}
              </div>
            ))}
            {busy && <div className="chat-msg chat-msg--bot" role="status">Thinking…</div>}
            {error && <p className="small" role="alert" style={{ color: 'var(--red-700)', margin: 0 }}>{error}</p>}
            <div ref={end} />
          </div>
          <form onSubmit={send} className="row" style={{ padding: 12, borderTop: '1px solid var(--grey-200)' }}>
            <input className="input" style={{ height: 44 }} value={text} onChange={(e) => setText(e.target.value)} placeholder="Type your question" aria-label="Type your question" maxLength={2000} disabled={busy} />
            <button className="btn btn--primary btn--icon" aria-label="Send" disabled={busy || !text.trim()}><Send size={18} /></button>
          </form>
        </div>
      )}
      <button className="chat-fab" onClick={() => setOpen((o) => !o)} aria-label="Open help assistant" aria-expanded={open}>
        <span style={{ width: 52, height: 52, borderRadius: '50%', background: 'linear-gradient(135deg, #6eb489, #1e3928)', display: 'grid', placeItems: 'center', color: '#fff' }}><Bot size={28} /></span>
      </button>
    </>
  );
}

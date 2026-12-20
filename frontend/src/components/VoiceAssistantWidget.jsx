import React, { useEffect, useRef, useState } from 'react';
import { apiFetch, apiJson } from '../utils/api';

export default function VoiceAssistantWidget() {
  const [open, setOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [provider, setProvider] = useState('groq');
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [messages, setMessages] = useState([]);
  const [inputValue, setInputValue] = useState('');
  const [placeholder, setPlaceholder] = useState('Type a message...');
  const [isListening, setIsListening] = useState(false);
  const [fabPos, setFabPos] = useState(null);
  const [isDragging, setIsDragging] = useState(false);

  const fabRef = useRef(null);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const recognitionRef = useRef(null);
  const dragStateRef = useRef({ active: false, moved: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  useEffect(() => {
    apiJson('/assistant/settings')
      .then(({ ok, data }) => {
        if (ok && data.provider) setProvider(data.provider);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    if (open) {
      inputRef.current?.focus();
    }
  }, [open]);

  useEffect(() => {
    function handleMove(e) {
      const ds = dragStateRef.current;
      if (!ds.active) return;
      const point = e.touches ? e.touches[0] : e;
      const dx = point.clientX - ds.startX;
      const dy = point.clientY - ds.startY;
      if (!ds.moved && Math.abs(dx) < 5 && Math.abs(dy) < 5) return;
      ds.moved = true;
      const fabSize = 64;
      const pad = 16;
      const newX = Math.max(pad, Math.min(window.innerWidth - fabSize - pad, ds.origX + dx));
      const newY = Math.max(pad, Math.min(window.innerHeight - fabSize - pad, ds.origY + dy));
      setFabPos({ left: newX, top: newY });
    }

    function handleEnd() {
      const ds = dragStateRef.current;
      if (!ds.active) return;
      ds.active = false;
      setIsDragging(false);
      if (!ds.moved) {
        setOpen((prev) => !prev);
      }
    }

    document.addEventListener('mousemove', handleMove);
    document.addEventListener('mouseup', handleEnd);
    document.addEventListener('touchmove', handleMove, { passive: false });
    document.addEventListener('touchend', handleEnd);
    return () => {
      document.removeEventListener('mousemove', handleMove);
      document.removeEventListener('mouseup', handleEnd);
      document.removeEventListener('touchmove', handleMove);
      document.removeEventListener('touchend', handleEnd);
    };
  }, []);

  function startDrag(e) {
    e.preventDefault();
    const fab = fabRef.current;
    if (!fab) return;
    const rect = fab.getBoundingClientRect();
    if (!fabPos) {
      setFabPos({ left: rect.left, top: rect.top });
    }
    const point = e.touches ? e.touches[0] : e;
    dragStateRef.current = {
      active: true,
      moved: false,
      startX: point.clientX,
      startY: point.clientY,
      origX: rect.left,
      origY: rect.top,
    };
    setIsDragging(true);
  }

  function speakAssistant(text) {
    apiFetch('/assistant/tts', {
      method: 'POST',
      body: JSON.stringify({ text }),
    })
      .then((r) => (r.ok ? r.blob() : Promise.reject()))
      .then((blob) => {
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audio.play();
        audio.onended = () => URL.revokeObjectURL(url);
      })
      .catch(() => {
        if ('speechSynthesis' in window) {
          const utterance = new SpeechSynthesisUtterance(text);
          utterance.rate = 0.9;
          window.speechSynthesis.speak(utterance);
        }
      });
  }

  async function sendMessage(overrideText) {
    const msg = (overrideText !== undefined ? overrideText : inputValue).trim();
    if (!msg) return;
    setInputValue('');

    const thinkingId = Date.now() + Math.random();
    setMessages((prev) => [
      ...prev,
      { id: `${thinkingId}-u`, role: 'user', text: msg },
      { id: thinkingId, role: 'assistant', text: 'Thinking...', thinking: true },
    ]);

    try {
      const { data } = await apiJson('/assistant/chat', {
        method: 'POST',
        body: JSON.stringify({ message: msg, provider }),
      });
      const replyText = data.response || 'No response received.';
      setMessages((prev) =>
        prev.map((m) => (m.id === thinkingId ? { ...m, text: replyText, thinking: false } : m))
      );
      if (autoSpeak) speakAssistant(replyText);
    } catch {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === thinkingId
            ? { ...m, text: "Can't reach assistant. Is Ollama running?", thinking: false }
            : m
        )
      );
    }
  }

  function startVoiceInput() {
    if (!('webkitSpeechRecognition' in window || 'SpeechRecognition' in window)) {
      alert('Speech recognition is not supported in this browser. Please use Chrome or Edge.');
      return;
    }

    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = 'en-US';
    recognitionRef.current = recognition;

    recognition.onstart = () => setIsListening(true);
    recognition.onresult = (event) => {
      const text = event.results[0][0].transcript;
      sendMessage(text);
    };
    recognition.onend = () => setIsListening(false);
    recognition.onerror = (event) => {
      setIsListening(false);
      setInputValue('');
      if (event.error === 'not-allowed') setPlaceholder('Microphone access denied. Check browser permissions.');
      else if (event.error === 'no-speech') setPlaceholder('No speech detected. Try again.');
      else if (event.error === 'network') setPlaceholder('Network error. Check your connection.');
      else setPlaceholder(`Voice error: ${event.error}`);
      setTimeout(() => setPlaceholder('Type a message...'), 4000);
    };

    recognition.start();
  }

  const fabStyle = fabPos
    ? { top: `${fabPos.top}px`, left: `${fabPos.left}px`, bottom: 'auto', right: 'auto' }
    : undefined;

  let panelStyle;
  if (fabPos) {
    const panelRight =
      fabPos.left > window.innerWidth / 2
        ? `${window.innerWidth - fabPos.left + 16}px`
        : 'auto';
    const panelLeft = fabPos.left <= window.innerWidth / 2 ? `${fabPos.left + 80}px` : 'auto';
    const panelBottom = `${Math.max(16, window.innerHeight - fabPos.top + 16)}px`;
    panelStyle = { right: panelRight, left: panelLeft, bottom: panelBottom };
  }

  return (
    <>
      <button
        type="button"
        ref={fabRef}
        className={`assistant-fab ${isDragging ? 'dragging' : ''}`}
        style={fabStyle}
        onMouseDown={startDrag}
        onTouchStart={startDrag}
        aria-label="Open voice assistant"
      >
        <img src="/assets/voice.jpeg" alt="Voice Assistant" />
      </button>

      {open && (
        <div className="assistant-panel" style={panelStyle}>
          <div className="assistant-header">
            <span className="assistant-header-title">NeuroSense Assistant</span>
            <div className="assistant-header-btns">
              <button
                type="button"
                onClick={() => setSettingsOpen((s) => !s)}
                title="Settings"
              >
                ⚙
              </button>
              <button type="button" onClick={() => setOpen(false)} title="Close">
                ✕
              </button>
            </div>
          </div>

          {settingsOpen && (
            <div className="assistant-settings">
              <label htmlFor="assistant-provider">Provider</label>
              <select
                id="assistant-provider"
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
              >
                <option value="groq">Groq (Cloud)</option>
                <option value="ollama">Ollama (Local)</option>
              </select>
              <div className="checkbox-row">
                <input
                  type="checkbox"
                  id="auto-speak"
                  checked={autoSpeak}
                  onChange={(e) => setAutoSpeak(e.target.checked)}
                />
                <label htmlFor="auto-speak" style={{ marginBottom: 0 }}>
                  Auto-speak responses
                </label>
              </div>
            </div>
          )}

          <div className="assistant-messages">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`assistant-msg ${m.role}${m.thinking ? ' thinking' : ''}`}
              >
                {m.text}
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>

          <div className="assistant-input-row">
            <input
              ref={inputRef}
              type="text"
              value={inputValue}
              placeholder={placeholder}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') sendMessage();
              }}
            />
            <button
              type="button"
              className={isListening ? 'mic-active' : ''}
              onClick={startVoiceInput}
              title={isListening ? 'Listening... click to stop' : 'Voice input'}
              aria-label="Voice input"
            >
              🎤
            </button>
            <button type="button" onClick={() => sendMessage()} title="Send">
              ➤
            </button>
          </div>
        </div>
      )}
    </>
  );
}

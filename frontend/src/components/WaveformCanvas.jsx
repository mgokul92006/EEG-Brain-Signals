import React, { useEffect, useRef, useState } from 'react';

export default function WaveformCanvas({ waveData, stats, variant = 'user' }) {
  const canvasRef = useRef(null);
  const waveDataRef = useRef(waveData);
  waveDataRef.current = waveData;

  const [tooltip, setTooltip] = useState({
    visible: false,
    left: 18,
    top: 18,
    value: 'Amplitude 0',
    copy: 'Move over the trace to inspect the waveform.',
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let rafId = null;

    function resizeCanvas() {
      const ratio = window.devicePixelRatio || 1;
      canvas.width = canvas.offsetWidth * ratio;
      canvas.height = canvas.offsetHeight * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    }

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    function drawWaveform() {
      const w = canvas.offsetWidth;
      const h = canvas.offsetHeight;
      ctx.clearRect(0, 0, w, h);

      ctx.save();
      ctx.strokeStyle = variant === 'guardian' ? 'rgba(86, 216, 255, 0.05)' : 'rgba(255,255,255,.08)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 6; i++) {
        ctx.beginPath();
        ctx.moveTo((w / 6) * i, 0);
        ctx.lineTo((w / 6) * i, h);
        ctx.stroke();
      }
      for (let i = 1; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(0, (h / 4) * i);
        ctx.lineTo(w, (h / 4) * i);
        ctx.stroke();
      }
      ctx.restore();

      const data = waveDataRef.current || [];
      if (data.length > 1) {
        ctx.save();
        const gradient = ctx.createLinearGradient(0, 0, w, 0);
        if (variant === 'guardian') {
          gradient.addColorStop(0, '#56d8ff');
          gradient.addColorStop(0.5, '#7d8bff');
          gradient.addColorStop(1, 'rgba(189, 147, 249, 0.2)');
          ctx.shadowColor = 'rgba(86, 216, 255, 0.25)';
          ctx.shadowBlur = 12;
        } else {
          gradient.addColorStop(0, 'rgba(86,216,255,.95)');
          gradient.addColorStop(0.35, 'rgba(74,182,255,.9)');
          gradient.addColorStop(0.7, 'rgba(125,139,255,.85)');
          gradient.addColorStop(1, 'rgba(125,139,255,.2)');
          ctx.shadowColor = 'rgba(86,216,255,.35)';
          ctx.shadowBlur = 18;
        }
        ctx.strokeStyle = gradient;
        ctx.lineWidth = 2.5;
        ctx.beginPath();

        const visible = data.slice(-500);
        visible.forEach((value, index) => {
          const px = (index / (visible.length - 1)) * w;
          const py = h - ((value / 4095) * h * 0.82 + h * 0.09);
          if (index === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.stroke();
        ctx.restore();
      }

      rafId = requestAnimationFrame(drawWaveform);
    }

    rafId = requestAnimationFrame(drawWaveform);
    return () => {
      window.removeEventListener('resize', resizeCanvas);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [variant]);

  function handlePointerMove(event) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = Math.min(Math.max(event.clientX - rect.left, 0), rect.width);
    const data = waveDataRef.current || [];
    const i = data.length > 0 ? Math.round((data.length - 1) * (x / rect.width)) : 0;
    const sample = data[i] || 0;
    const percent = ((sample / 4095) * 100).toFixed(1);

    setTooltip({
      visible: true,
      left: Math.min(rect.width - 240, Math.max(16, x + 12)),
      top: Math.min(rect.height - 90, Math.max(16, event.clientY - rect.top + 12)),
      value: `Amplitude ${sample}`,
      copy: `Sample ${i + 1} of ${data.length} · ${percent}% range`,
    });
  }

  return (
    <div className="card">
      <div className="section-title">
        <div>
          <h2>Live EEG waveform</h2>
          <p>Inspect the EEG trace in real time. Touch or hover the waveform to expose amplitude and sample details.</p>
        </div>
        <div className="status-badge">Live visualization</div>
      </div>

      <div className="waveview">
        <canvas
          ref={canvasRef}
          className="waveform-canvas"
          onPointerMove={handlePointerMove}
          onPointerEnter={() => setTooltip((t) => ({ ...t, visible: true }))}
          onPointerLeave={() => setTooltip((t) => ({ ...t, visible: false }))}
        />
        <div
          className={`wave-tooltip ${tooltip.visible ? 'visible' : ''}`}
          style={{ left: `${tooltip.left}px`, top: `${tooltip.top}px` }}
        >
          <div className="tooltip-label">EEG sample</div>
          <div className="tooltip-value">{tooltip.value}</div>
          <div className="tooltip-copy">{tooltip.copy}</div>
        </div>
      </div>

      <div className="wave-meta">
        <div className="stat-pill">
          <strong>{stats.min}</strong>
          <span>Minimum value in the latest batch.</span>
        </div>
        <div className="stat-pill">
          <strong>{stats.max}</strong>
          <span>Maximum value in the latest batch.</span>
        </div>
        <div className="stat-pill">
          <strong>{stats.std}</strong>
          <span>Standard deviation of waveform variation.</span>
        </div>
      </div>
    </div>
  );
}

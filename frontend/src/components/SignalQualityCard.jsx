import React from 'react';

export default function SignalQualityCard({ quality }) {
  return (
    <div className="card">
      <div className="section-title">
        <div>
          <h2>Signal quality</h2>
          <p>Noise, clipping and artifact indicators to keep the EEG feed reliable.</p>
        </div>
        <div className="status-badge">Quality check</div>
      </div>
      <div className="quality-list">
        <div className="quality-item">
          <span className="quality-label">Noise 50Hz</span>
          <span className="quality-value">
            {quality ? `${quality.noise_50hz ?? 0}%` : '--%'}
          </span>
        </div>
        <div className="quality-item">
          <span className="quality-label">Variance</span>
          <span className="quality-value">
            {quality ? `${quality.std ?? 0}` : '--'}
          </span>
        </div>
        <div className="quality-item">
          <span className="quality-label">Clipping</span>
          <span className="quality-value">
            {quality ? `${quality.clipping ?? 0}` : '--'}
          </span>
        </div>
      </div>
    </div>
  );
}

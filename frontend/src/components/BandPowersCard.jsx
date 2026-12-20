import React from 'react';
import { BANDS } from '../utils/api';

export default function BandPowersCard({ features }) {
  return (
    <div className="card">
      <div className="section-title">
        <div>
          <h2>Frequency band powers</h2>
          <p>Alpha, beta, theta, delta and gamma energy contributions from the live EEG feed.</p>
        </div>
        <div className="status-badge">Frequency overview</div>
      </div>
      <div className="band-grid">
        {BANDS.map((band) => {
          const val = (features && features[band.key]) || 0;
          return (
            <div className="band-line" key={band.key}>
              <div className="band-tooltip">
                <div className="tooltip-label">{band.label}</div>
                <div className="tooltip-value">{band.desc}</div>
              </div>
              <span className="band-badge" style={{ background: band.color }} />
              <span className="band-title">{band.label}</span>
              <div className="band-bar">
                <div
                  className="band-fill"
                  style={{ background: band.color, width: `${Math.min(100, val)}%` }}
                />
              </div>
              <span>{val}%</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

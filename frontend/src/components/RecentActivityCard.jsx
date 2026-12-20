import React from 'react';
import { EMOTIONS } from '../utils/api';

export default function RecentActivityCard({ history }) {
  const items = history && history.length > 0 ? history.slice(0, 6) : null;

  return (
    <div className="card">
      <div className="section-title">
        <div>
          <h2>Recent activity</h2>
          <p>Live history of the latest predictions and signal labels.</p>
        </div>
        <div className="status-badge">Recent log</div>
      </div>
      <div className="history-list">
        {items ? (
          items.map((entry, idx) => {
            const info = EMOTIONS[entry.emotion] || EMOTIONS.unknown;
            const ts = new Date(entry.timestamp);
            const timeText = Number.isNaN(ts.getTime())
              ? '--'
              : ts.toLocaleTimeString('en-IN', { hour12: false });
            return (
              <div className="history-item" key={`${entry.timestamp}-${idx}`}>
                <span className="history-label">
                  <span className="history-badge" />
                  {info.emoji} {info.label}
                </span>
                <span className="history-meta">{timeText}</span>
              </div>
            );
          })
        ) : (
          <div className="history-item">
            <span className="history-label">
              <span className="history-badge" />
              No activity yet
            </span>
            <span className="history-meta">--</span>
          </div>
        )}
      </div>
    </div>
  );
}

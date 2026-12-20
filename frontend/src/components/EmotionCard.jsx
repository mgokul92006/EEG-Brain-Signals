import React from 'react';

export default function EmotionCard({ emoji, name, detail, confidence }) {
  return (
    <div className="card emotion-card">
      <div className="section-title">
        <div>
          <h2>Emotion prediction</h2>
          <p>Current inferred state based on live band power features and model confidence.</p>
        </div>
        <div className="status-badge">AI prediction</div>
      </div>
      <div className="emotion-display">
        <div className="emotion-avatar">
          <span>{emoji}</span>
        </div>
        <h3 className="emotion-name">{name}</h3>
        <p className="emotion-detail">{detail}</p>
        <div className="confidence-ring">
          <div className="confidence-title">Confidence</div>
          <div className="confidence-value">{confidence}</div>
        </div>
      </div>
    </div>
  );
}

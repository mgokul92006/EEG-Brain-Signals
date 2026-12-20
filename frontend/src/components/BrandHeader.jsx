import React from 'react';

export default function BrandHeader({ title, subtitle }) {
  return (
    <div className="brand">
      <img src="/assets/logo.png" className="brand-logo" alt="NeuroSense Logo" />
      <div className="brand-text">
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
    </div>
  );
}

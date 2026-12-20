import React from 'react';
import { EMOTIONS } from '../utils/api';
import WaveformCanvas from './WaveformCanvas';
import SignalQualityCard from './SignalQualityCard';
import RecentActivityCard from './RecentActivityCard';
import BandPowersCard from './BandPowersCard';
import EmotionCard from './EmotionCard';

export function deriveTelemetryView(telemetry, offlineMode = false, serverOffline = false) {
  if (serverOffline) {
    return {
      kpiSignal: 'Offline',
      kpiModel: 'Idle',
      kpiConfidence: '0%',
      kpiQuality: 'Unknown',
      emotionEmoji: '🧠',
      emotionName: 'Server Offline',
      emotionDetail: 'Cannot reach the server. Check if server is running.',
      emotionConfidence: '0%',
      stats: { min: 'Min --', max: 'Max --', std: 'Std --' },
      features: {},
      quality: null,
      history: [],
    };
  }

  if (!telemetry || telemetry.connected === false || offlineMode) {
    return {
      kpiSignal: offlineMode ? 'Offline' : 'No Device',
      kpiModel: 'Idle',
      kpiConfidence: '0%',
      kpiQuality: 'Unknown',
      emotionEmoji: '🧠',
      emotionName: 'No Device',
      emotionDetail: 'ESP32 is not sending data. Reconnect device or check WiFi.',
      emotionConfidence: '0%',
      stats: { min: 'Min --', max: 'Max --', std: 'Std --' },
      features: {},
      quality: null,
      history: telemetry?.history || [],
    };
  }

  const { features, emotion, confidence, quality, samples, history } = telemetry;
  let stats = { min: 'Min 0', max: 'Max 0', std: 'Std 0' };
  if (samples && samples.length > 0) {
    const minVal = Math.min(...samples);
    const maxVal = Math.max(...samples);
    const avg = samples.reduce((sum, x) => sum + x, 0) / samples.length;
    const computedStd = Math.sqrt(samples.reduce((sum, x) => sum + (x - avg) ** 2, 0) / samples.length);
    const stdText = quality && quality.std !== undefined ? quality.std : computedStd.toFixed(1);
    stats = { min: `Min ${minVal}`, max: `Max ${maxVal}`, std: `Std ${stdText}` };
  }

  const goodSignal = quality && quality.quality !== 'bad';
  const current = EMOTIONS[emotion || 'unknown'] || EMOTIONS.unknown;

  return {
    kpiSignal: 'Live',
    kpiModel: 'Active',
    kpiConfidence: goodSignal ? `${confidence || 0}%` : '0%',
    kpiQuality: quality ? String(quality.quality).toUpperCase() : 'Unknown',
    emotionEmoji: goodSignal ? current.emoji : '⚠️',
    emotionName: goodSignal ? current.label : 'Signal Poor',
    emotionDetail: goodSignal
      ? current.desc
      : 'Signal quality is bad. Check electrode connection and placement.',
    emotionConfidence: goodSignal ? `${confidence || 0}%` : '0%',
    stats,
    features: features || {},
    quality: quality || null,
    history: history || [],
  };
}

export default function EegTelemetryView({
  view,
  waveData,
  variant = 'user',
  rightExtras = null,
}) {
  return (
    <>
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Signal flow</div>
          <div className="kpi-value">{view.kpiSignal}</div>
          <div className="kpi-note">Live waveform activity and sample throughput.</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Model state</div>
          <div className="kpi-value">{view.kpiModel}</div>
          <div className="kpi-note">Prediction engine readiness and classification state.</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Confidence</div>
          <div className="kpi-value">{view.kpiConfidence}</div>
          <div className="kpi-note">Model certainty for the last predicted emotion.</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Quality</div>
          <div className="kpi-value">{view.kpiQuality}</div>
          <div className="kpi-note">Signal health score and noise classification.</div>
        </div>
      </div>

      <div className="main-grid">
        <div className="left-stack">
          <WaveformCanvas waveData={waveData} stats={view.stats} variant={variant} />
          <SignalQualityCard quality={view.quality} />
          <RecentActivityCard history={view.history} />
        </div>

        <div className="right-stack">
          <BandPowersCard features={view.features} />
          <EmotionCard
            emoji={view.emotionEmoji}
            name={view.emotionName}
            detail={view.emotionDetail}
            confidence={view.emotionConfidence}
          />
          {rightExtras}
        </div>
      </div>
    </>
  );
}

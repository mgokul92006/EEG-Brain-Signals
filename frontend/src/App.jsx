import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import AuthPage from './pages/AuthPage';
import DevicesPage from './pages/DevicesPage';
import DashboardPage from './pages/DashboardPage';
import CalibratePage from './pages/CalibratePage';
import GuardianAuthPage from './pages/GuardianAuthPage';
import GuardianPeoplePage from './pages/GuardianPeoplePage';
import GuardianPersonPage from './pages/GuardianPersonPage';
import GuardianDashboardPage from './pages/GuardianDashboardPage';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<AuthPage />} />
        <Route path="/devices" element={<DevicesPage />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/calibrate" element={<CalibratePage />} />
        <Route path="/guardian/login" element={<GuardianAuthPage />} />
        <Route path="/guardian/people" element={<GuardianPeoplePage />} />
        <Route path="/guardian/person" element={<GuardianPersonPage />} />
        <Route path="/guardian/dashboard" element={<GuardianDashboardPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Sidebar } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
import { DashboardPage } from './pages/DashboardPage';
import { LiveDetectionPage } from './pages/LiveDetectionPage';
import { AccidentsPage } from './pages/AccidentsPage';
import { AmbulancesPage } from './pages/AmbulancesPage';
import { AlertsPage } from './pages/AlertsPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { SettingsPage } from './pages/SettingsPage';
import { LoginPage } from './pages/LoginPage';

import {
  accidentsApi,
  ambulancesApi,
  analyticsApi,
  notificationsApi,
  detectionApi,
} from './services/api';
import { wsService } from './services/websocket';
import { Accident, Ambulance, DashboardStats, NotificationItem } from './types';
import { ShieldAlert, X, Loader2 } from 'lucide-react';

export const AppContent: React.FC = () => {
  const { user, isAuthenticated, isLoadingAuth } = useAuth();
  const [currentTab, setCurrentTab] = useState('dashboard');
  const [accidents, setAccidents] = useState<Accident[]>([]);
  const [ambulances, setAmbulances] = useState<Ambulance[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [isSimulating, setIsSimulating] = useState(false);
  const [activeAlertTicker, setActiveAlertTicker] = useState<string>('');
  const [popupAlert, setPopupAlert] = useState<{
    id: string;
    address: string;
    severity: string;
    confidence: number;
  } | null>(null);

  const role = user?.role || 'OPERATOR';
  const allowedTabsByRole: Record<string, string[]> = {
    ADMIN: ['dashboard', 'detection', 'accidents', 'ambulances', 'alerts', 'analytics', 'settings'],
    OPERATOR: ['dashboard', 'detection', 'accidents', 'ambulances', 'alerts'],
    AMBULANCE_DRIVER: ['ambulances', 'dashboard'],
  };
  const allowedTabs = allowedTabsByRole[role] || ['dashboard'];

  // Enforce allowed tab when role changes
  useEffect(() => {
    if (!user) return;
    if (user.role === 'AMBULANCE_DRIVER') {
      setCurrentTab('ambulances');
    } else if (!allowedTabs.includes(currentTab)) {
      setCurrentTab('dashboard');
    }
  }, [user?.role]);

  // Fetch initial data once authenticated
  const fetchData = async () => {
    if (!isAuthenticated || !user) return;
    try {
      const canSeeNotifs = user.role === 'ADMIN' || user.role === 'OPERATOR';
      const [accRes, ambRes, statsRes, notifRes] = await Promise.allSettled([
        accidentsApi.getAll(),
        ambulancesApi.getAll(),
        analyticsApi.getDashboardStats(),
        canSeeNotifs ? notificationsApi.getAll() : Promise.resolve({ data: [] as NotificationItem[] }),
      ]);

      if (accRes.status === 'fulfilled') setAccidents(accRes.value.data);
      if (ambRes.status === 'fulfilled') setAmbulances(ambRes.value.data);
      if (statsRes.status === 'fulfilled') setStats(statsRes.value.data);
      if (notifRes.status === 'fulfilled') setNotifications(notifRes.value.data);
    } catch (e) {
      console.error('Error fetching initial data:', e);
    }
  };

  useEffect(() => {
    if (!isAuthenticated) return;

    fetchData();
    wsService.connect();
    const unsubStatus = wsService.onStatusChange((status) => setWsConnected(status));

    const unsubDetected = wsService.subscribe('accident_detected', (data) => {
      setActiveAlertTicker(`CRITICAL: ${data.id} detected at ${data.address} (${data.ai_confidence}%)`);
      setPopupAlert({
        id: data.id,
        address: data.address,
        severity: data.severity,
        confidence: data.ai_confidence,
      });

      setAccidents((prev) => {
        const exists = prev.some((a) => a.id === data.id);
        if (exists) return prev;
        const newAcc: Accident = {
          id: data.id,
          timestamp: data.timestamp || new Date().toISOString(),
          latitude: data.latitude,
          longitude: data.longitude,
          address: data.address,
          severity: data.severity,
          ai_confidence: data.ai_confidence,
          detection_source: 'SIMULATION',
          snapshot_url: data.snapshot_url,
          vehicle_count: data.vehicle_count || 2,
          status: 'VERIFIED',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        return [newAcc, ...prev];
      });

      analyticsApi.getDashboardStats().then((res) => setStats(res.data)).catch(() => {});
    });

    const unsubUpdated = wsService.subscribe('accident_updated', (data) => {
      setAccidents((prev) =>
        prev.map((acc) =>
          acc.id === data.accident_id
            ? {
                ...acc,
                status: data.status || acc.status,
                assigned_ambulance_id: data.assigned_ambulance_id ?? acc.assigned_ambulance_id,
              }
            : acc
        )
      );
    });

    const unsubAmbulance = wsService.subscribe('ambulance_dispatched', (data) => {
      setAmbulances((prev) =>
        prev.map((amb) =>
          amb.id === data.ambulance_id ? { ...amb, status: 'DISPATCHED' } : amb
        )
      );
      setActiveAlertTicker(
        `Ambulance ${data.ambulance_id} dispatched to incident ${data.accident_id} (ETA: ${data.estimated_eta_minutes}m)`
      );
    });

    const unsubAccepted = wsService.subscribe('ambulance_accepted', (data) => {
      setAmbulances((prev) =>
        prev.map((amb) =>
          amb.id === data.ambulance_id ? { ...amb, status: 'EN_ROUTE' } : amb
        )
      );
    });

    const unsubLocation = wsService.subscribe('ambulance_location_updated', (data) => {
      setAmbulances((prev) =>
        prev.map((amb) =>
          amb.id === data.ambulance_id
            ? { ...amb, latitude: data.latitude, longitude: data.longitude }
            : amb
        )
      );
    });

    const unsubNotification = wsService.subscribe('notification_created', (data) => {
      setNotifications((prev) => [data, ...prev]);
    });

    return () => {
      unsubStatus();
      unsubDetected();
      unsubUpdated();
      unsubAmbulance();
      unsubAccepted();
      unsubLocation();
      unsubNotification();
    };
  }, [isAuthenticated, user?.role]);

  if (isLoadingAuth) {
    return (
      <div className="min-h-screen bg-[#0b1120] flex items-center justify-center text-slate-300 gap-2 text-sm">
        <Loader2 className="w-5 h-5 animate-spin text-red-500" />
        <span>Verifying RoadGuard AI session...</span>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LoginPage />;
  }

  const handleSimulateAccident = async () => {
    setIsSimulating(true);
    try {
      const res = await detectionApi.simulate();
      const newAcc = res.data.accident;
      setActiveAlertTicker(
        `SIMULATION: Accident generated at ${newAcc.address}. Nearest ambulance dispatched.`
      );
      await fetchData();
    } catch (e) {
      console.error('Simulation error:', e);
    } finally {
      setIsSimulating(false);
    }
  };

  const activeIncidentsCount = accidents.filter((a) =>
    ['DETECTED', 'VERIFIED', 'AMBULANCE_EN_ROUTE', 'ARRIVED_AT_SCENE', 'PATIENT_TRANSPORTING'].includes(
      a.status
    )
  ).length;

  const availableAmbulancesCount = ambulances.filter((a) => a.status === 'AVAILABLE').length;
  const effectiveTab = allowedTabs.includes(currentTab) ? currentTab : allowedTabs[0];

  return (
    <div className="min-h-screen bg-[#0b1120] text-slate-100 flex font-sans">
      <Sidebar
        currentTab={effectiveTab}
        setCurrentTab={(t) => {
          if (allowedTabs.includes(t)) setCurrentTab(t);
        }}
        activeIncidentsCount={activeIncidentsCount}
        availableAmbulancesCount={availableAmbulancesCount}
      />

      <div className="flex-1 ml-64 flex flex-col min-h-screen">
        <Header
          onSimulateAccident={handleSimulateAccident}
          isSimulating={isSimulating}
          wsConnected={wsConnected}
          activeAlertTicker={activeAlertTicker}
        />

        <main className="flex-1 p-6 mt-16 max-w-7xl mx-auto w-full">
          {effectiveTab === 'dashboard' && (
            <DashboardPage
              stats={stats}
              accidents={accidents}
              ambulances={ambulances}
              onSelectAccident={() => {
                if (allowedTabs.includes('accidents')) setCurrentTab('accidents');
              }}
              onRefresh={fetchData}
            />
          )}

          {effectiveTab === 'detection' && allowedTabs.includes('detection') && (
            <LiveDetectionPage
              onSimulateAccident={handleSimulateAccident}
              onRefresh={fetchData}
            />
          )}

          {effectiveTab === 'accidents' && allowedTabs.includes('accidents') && (
            <AccidentsPage
              accidents={accidents}
              onSelectAccident={() => {}}
              onRefresh={fetchData}
            />
          )}

          {effectiveTab === 'ambulances' && (
            <AmbulancesPage
              ambulances={ambulances}
              accidents={accidents}
              onRefresh={fetchData}
            />
          )}

          {effectiveTab === 'alerts' && allowedTabs.includes('alerts') && (
            <AlertsPage notifications={notifications} onRefresh={fetchData} />
          )}

          {effectiveTab === 'analytics' && allowedTabs.includes('analytics') && <AnalyticsPage />}

          {effectiveTab === 'settings' && allowedTabs.includes('settings') && <SettingsPage />}
        </main>
      </div>

      {popupAlert && (
        <div className="fixed bottom-6 right-6 z-50 max-w-md bg-[#131b2e] border-2 border-red-500 rounded-2xl p-4 shadow-[0_0_25px_rgba(239,68,68,0.4)] animate-bounce text-slate-100 space-y-2">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 font-mono font-bold text-red-400 text-xs">
              <ShieldAlert className="w-4 h-4 text-red-500 animate-ping" />
              HIGH-CONFIDENCE COLLISION FLAGGED
            </span>
            <button
              onClick={() => setPopupAlert(null)}
              className="text-slate-400 hover:text-white p-1 rounded"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs font-semibold text-white">{popupAlert.address}</p>
          <div className="flex items-center justify-between text-xs pt-1 border-t border-[#1f2d4a]">
            <span>
              ID: <strong className="font-mono text-red-400">{popupAlert.id}</strong>
            </span>
            <span>
              AI Conf: <strong className="text-amber-400">{popupAlert.confidence}%</strong>
            </span>
            {allowedTabs.includes('accidents') && (
              <button
                onClick={() => {
                  setPopupAlert(null);
                  setCurrentTab('accidents');
                }}
                className="bg-red-600 hover:bg-red-500 text-white font-bold px-3 py-1 rounded text-[11px] shadow"
              >
                Inspect
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
};

export default App;

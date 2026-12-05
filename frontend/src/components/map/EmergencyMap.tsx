import React, { useEffect, useState, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Circle, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import { Accident, Ambulance } from '../../types';
import { StatusBadge } from '../common/StatusBadge';
import { SeverityBadge } from '../common/SeverityBadge';
import { Navigation } from 'lucide-react';

interface EmergencyMapProps {
  accidents: Accident[];
  ambulances: Ambulance[];
  selectedAccident?: Accident | null;
  onSelectAccident?: (accident: Accident) => void;
  center?: [number, number];
  zoom?: number;
  height?: string;
  showEmergencyRadius?: boolean;
}

const iconCache = new Map<string, L.DivIcon>();

// Cached DivIcon Generators so React re-renders never recreate Leaflet DOM icons unnecessarily
const createAccidentIcon = (severity: string, isSelected: boolean) => {
  const key = `acc:${severity}:${isSelected ? 1 : 0}`;
  const cached = iconCache.get(key);
  if (cached) return cached;

  const isCritical = severity === 'CRITICAL';
  const color = isCritical ? '#ef4444' : severity === 'HIGH' ? '#f59e0b' : '#3b82f6';
  const pulse = isCritical || isSelected ? 'animate-ping' : '';

  const icon = L.divIcon({
    className: 'custom-map-icon',
    html: `
      <div style="position: relative; width: 34px; height: 34px; display: flex; align-items: center; justify-content: center;">
        <span class="${pulse}" style="position: absolute; width: 34px; height: 34px; border-radius: 9999px; background-color: ${color}; opacity: 0.35;"></span>
        <div style="width: 26px; height: 26px; border-radius: 9999px; background-color: #0b1120; border: 2.5px solid ${color}; display: flex; align-items: center; justify-content: center; box-shadow: 0 0 10px ${color};">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/>
            <line x1="12" y1="9" x2="12" y2="13"/>
            <line x1="12" y1="17" x2="12.01" y2="17"/>
          </svg>
        </div>
      </div>
    `,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    popupAnchor: [0, -17],
  });
  iconCache.set(key, icon);
  return icon;
};

const createAmbulanceIcon = (status: string) => {
  const key = `amb:${status}`;
  const cached = iconCache.get(key);
  if (cached) return cached;

  const isEnRoute = status === 'EN_ROUTE' || status === 'DISPATCHED' || status === 'TRANSPORTING';
  const color = isEnRoute ? '#3b82f6' : status === 'AVAILABLE' ? '#10b981' : '#64748b';
  const pulse = isEnRoute ? 'animate-pulse' : '';

  const icon = L.divIcon({
    className: 'custom-map-icon',
    html: `
      <div style="position: relative; width: 32px; height: 32px; display: flex; align-items: center; justify-content: center;">
        <div class="${pulse}" style="width: 24px; height: 24px; border-radius: 8px; background-color: #0b1120; border: 2px solid ${color}; display: flex; align-items: center; justify-content: center; box-shadow: 0 0 8px ${color};">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <rect width="18" height="18" x="3" y="3" rx="2"/>
            <path d="M12 8v8"/>
            <path d="M8 12h8"/>
          </svg>
        </div>
      </div>
    `,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -16],
  });
  iconCache.set(key, icon);
  return icon;
};

// Auto-pan only when target coordinates or zoom actually change
const MapViewUpdater: React.FC<{ lat: number; lng: number; zoom: number }> = ({ lat, lng, zoom }) => {
  const map = useMap();
  const prevRef = useRef<string>(`${lat},${lng},${zoom}`);
  useEffect(() => {
    const nextKey = `${lat},${lng},${zoom}`;
    if (prevRef.current !== nextKey) {
      prevRef.current = nextKey;
      map.flyTo([lat, lng], zoom, { duration: 0.9 });
    }
  }, [lat, lng, zoom, map]);
  return null;
};

const MapResizer: React.FC = () => {
  const map = useMap();
  useEffect(() => {
    map.invalidateSize();
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 250);
    return () => clearTimeout(timer);
  }, [map]);
  return null;
};

const DEFAULT_MUMBAI_CENTER: [number, number] = [19.0760, 72.8777];

const EmergencyMapBase: React.FC<EmergencyMapProps> = ({
  accidents,
  ambulances,
  selectedAccident,
  onSelectAccident,
  center = DEFAULT_MUMBAI_CENTER,
  zoom = 12,
  height = '560px',
  showEmergencyRadius = true,
}) => {
  const [mapTheme, setMapTheme] = useState<'google-roads' | 'google-dark' | 'google-satellite' | 'google-terrain' | 'osm'>('google-roads');

  const googleApiKey =
    localStorage.getItem('roadguard_map_key') ||
    import.meta.env.VITE_GOOGLE_MAPS_API_KEY ||
    '';

  const isCloudKey = googleApiKey.startsWith('AIzaSy');

  // If an accident is selected, find its assigned ambulance to draw dynamic route lines
  const assignedAmbulance = selectedAccident?.assigned_ambulance_id
    ? ambulances.find((a) => a.id === selectedAccident.assigned_ambulance_id)
    : null;

  const ambulanceRoute =
    selectedAccident && assignedAmbulance
      ? [
          [assignedAmbulance.latitude, assignedAmbulance.longitude] as [number, number],
          [selectedAccident.latitude, selectedAccident.longitude] as [number, number],
        ]
      : null;

  const activeCenter: [number, number] = selectedAccident
    ? [selectedAccident.latitude, selectedAccident.longitude]
    : center;

  // Configure high-performance map tiles
  let lyrsType = 'm'; // m = Roadmap, y = Hybrid satellite, p = Terrain
  if (mapTheme === 'google-satellite') {
    lyrsType = 'y';
  } else if (mapTheme === 'google-terrain') {
    lyrsType = 'p';
  }

  let activeTileUrl = `https://mt{s}.google.com/vt/lyrs=${lyrsType}&x={x}&y={y}&z={z}`;
  let tileSubdomains: string[] = ['0', '1', '2', '3'];
  let attribution = '&copy; <a href="https://maps.google.com" target="_blank" rel="noreferrer">Google Maps Platform</a>';

  if (mapTheme === 'osm') {
    activeTileUrl = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
    tileSubdomains = ['a', 'b', 'c'];
    attribution = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
  } else if (isCloudKey) {
    activeTileUrl += `&key=${googleApiKey}`;
  }

  return (
    <div className="relative z-0 isolate rounded-2xl overflow-hidden border border-[#1f2d4a] shadow-2xl bg-[#0b1120]">
      {/* Map Legend Overlay with Google Maps Layer Switcher */}
      <div className="absolute top-4 right-4 z-[400] bg-[#131b2e]/95 backdrop-blur-md border border-[#1f2d4a] p-3 rounded-xl shadow-lg text-xs space-y-2.5 max-w-[280px]">
        <div className="font-semibold text-slate-200 border-b border-slate-700/60 pb-1.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            <span className="text-[11px] font-bold text-white tracking-wide">
              {mapTheme === 'osm' ? 'OPENSTREETMAP' : 'GOOGLE MAPS'}
            </span>
          </div>
          <a
            href={`https://www.google.com/maps/@${activeCenter[0]},${activeCenter[1]},13z`}
            target="_blank"
            rel="noreferrer"
            className="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-400 hover:text-blue-300 font-mono transition-colors flex items-center gap-1"
            title="Open in native Google Maps"
          >
            MUMBAI ↗
          </a>
        </div>

        {/* Map Layer Switcher Buttons */}
        <div>
          <span className="text-[10px] uppercase text-slate-400 font-bold block mb-1">Select Map View:</span>
          <div className="grid grid-cols-5 gap-1 bg-[#0b1120] p-1 rounded-lg border border-[#1f2d4a]">
            <button
              type="button"
              onClick={() => setMapTheme('google-roads')}
              className={`px-1 py-1 rounded text-[9px] font-bold transition-colors ${
                mapTheme === 'google-roads' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
              title="Official Google Maps Roadmap"
            >
              Roads
            </button>
            <button
              type="button"
              onClick={() => setMapTheme('google-dark')}
              className={`px-1 py-1 rounded text-[9px] font-bold transition-colors ${
                mapTheme === 'google-dark' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
              title="Tactical Dark Google Maps"
            >
              Dark
            </button>
            <button
              type="button"
              onClick={() => setMapTheme('google-satellite')}
              className={`px-1 py-1 rounded text-[9px] font-bold transition-colors ${
                mapTheme === 'google-satellite' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
              title="Photorealistic Google Satellite & Roads"
            >
              Sat
            </button>
            <button
              type="button"
              onClick={() => setMapTheme('google-terrain')}
              className={`px-1 py-1 rounded text-[9px] font-bold transition-colors ${
                mapTheme === 'google-terrain' ? 'bg-amber-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
              title="Google Elevation & Topography"
            >
              Terrain
            </button>
            <button
              type="button"
              onClick={() => setMapTheme('osm')}
              className={`px-1 py-1 rounded text-[9px] font-bold transition-colors ${
                mapTheme === 'osm' ? 'bg-purple-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'
              }`}
              title="OpenStreetMap Standard Fallback"
            >
              OSM
            </button>
          </div>
        </div>

        <div className="space-y-1.5 pt-1">
          <div className="flex items-center gap-2 text-slate-300">
            <span className="w-3 h-3 rounded-full bg-red-500 shadow-[0_0_6px_#ef4444]" />
            <span>Accident Incident (Red)</span>
          </div>
          <div className="flex items-center gap-2 text-slate-300">
            <span className="w-3 h-3 rounded bg-blue-500 shadow-[0_0_6px_#3b82f6]" />
            <span>Emergency Ambulance (Blue)</span>
          </div>
        </div>

        {/* API Key Status Pill */}
        <div className="pt-2 text-[10px] text-slate-400 border-t border-slate-700/60 space-y-1">
          <div className="flex items-center justify-between text-emerald-400 font-mono">
            <span>Tile Engine:</span>
            <span className="font-bold">{mapTheme === 'osm' ? 'OpenStreetMap CDN' : 'Google Maps CDN'}</span>
          </div>
          <div className="font-mono text-[9px] text-slate-400">
            {isCloudKey ? (
              <span className="text-emerald-400">Cloud API Key: {googleApiKey.slice(0, 10)}...</span>
            ) : (
              <span className="text-slate-400">Live Global CDN Stream (Active)</span>
            )}
          </div>
        </div>
      </div>

      <MapContainer
        center={activeCenter}
        zoom={zoom}
        style={{ height, width: '100%', background: '#090d16' }}
        scrollWheelZoom={true}
      >
        <MapResizer />
        <MapViewUpdater lat={activeCenter[0]} lng={activeCenter[1]} zoom={selectedAccident ? 13 : zoom} />

        {/* Dynamic Tile Layer */}
        <TileLayer
          key={`${mapTheme}-${activeTileUrl}`}
          attribution={attribution}
          url={activeTileUrl}
          subdomains={tileSubdomains}
          className={mapTheme === 'google-dark' ? 'google-dark-tiles' : ''}
          maxZoom={20}
        />

        {/* Emergency Radius Circle around selected incident */}
        {selectedAccident && showEmergencyRadius && (
          <Circle
            center={[selectedAccident.latitude, selectedAccident.longitude]}
            radius={3500}
            pathOptions={{
              color: '#ef4444',
              fillColor: '#ef4444',
              fillOpacity: 0.08,
              weight: 1.5,
              dashArray: '4, 8',
            }}
          />
        )}

        {/* Dynamic Route: Ambulance to Accident */}
        {ambulanceRoute && (
          <Polyline
            positions={ambulanceRoute}
            pathOptions={{
              color: '#3b82f6',
              weight: 3.5,
              opacity: 0.85,
              dashArray: '6, 6',
            }}
          />
        )}

        {/* Accident Markers */}
        {accidents.map((acc) => {
          const isSelected = selectedAccident?.id === acc.id;
          return (
            <Marker
              key={acc.id}
              position={[acc.latitude, acc.longitude]}
              icon={createAccidentIcon(acc.severity, isSelected)}
              eventHandlers={{
                click: () => onSelectAccident && onSelectAccident(acc),
              }}
            >
              <Popup className="emergency-popup">
                <div className="p-3 bg-[#131b2e] text-slate-100 rounded-lg max-w-xs space-y-2 border border-[#1f2d4a]">
                  <div className="flex items-center justify-between border-b border-slate-700/60 pb-1.5">
                    <span className="font-mono font-bold text-red-400 text-sm">{acc.id}</span>
                    <SeverityBadge severity={acc.severity} size="sm" />
                  </div>
                  <p className="text-xs text-slate-300 font-medium">{acc.address}</p>
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>AI Confidence: <strong className="text-amber-400">{acc.ai_confidence}%</strong></span>
                    <span>Vehicles: {acc.vehicle_count}</span>
                  </div>
                  <div className="pt-1 flex items-center justify-between gap-1.5">
                    <StatusBadge status={acc.status} size="sm" />
                    <div className="flex items-center gap-1.5">
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${acc.latitude},${acc.longitude}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[10px] bg-blue-600/20 hover:bg-blue-600/40 text-blue-300 px-2 py-1 rounded border border-blue-500/40 font-medium transition-colors inline-flex items-center gap-1"
                        title="Open incident in Google Maps"
                      >
                        <Navigation className="w-3 h-3 text-blue-400" />
                        Google Maps
                      </a>
                      {onSelectAccident && (
                        <button
                          onClick={() => onSelectAccident(acc)}
                          className="text-[10px] bg-red-500/20 hover:bg-red-500/30 text-red-300 px-2 py-1 rounded border border-red-500/40 font-medium transition-colors"
                        >
                          Details
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </Popup>
            </Marker>
          );
        })}

        {/* Ambulance Markers */}
        {ambulances.map((amb) => (
          <Marker
            key={amb.id}
            position={[amb.latitude, amb.longitude]}
            icon={createAmbulanceIcon(amb.status)}
          >
            <Popup className="emergency-popup">
              <div className="p-3 bg-[#131b2e] text-slate-100 rounded-lg max-w-xs space-y-2 border border-[#1f2d4a]">
                <div className="flex items-center justify-between border-b border-slate-700/60 pb-1.5">
                  <span className="font-mono font-bold text-blue-400 text-sm">{amb.id}</span>
                  <StatusBadge status={amb.status} size="sm" />
                </div>
                <div className="text-xs space-y-1 text-slate-300">
                  <p><strong>Driver:</strong> {amb.driver_name}</p>
                  <p><strong>Reg:</strong> {amb.registration_number}</p>
                  <p><strong>Contact:</strong> {amb.driver_contact_number}</p>
                  <p><strong>Type:</strong> {amb.ambulance_type}</p>
                </div>
                <div className="pt-1.5 border-t border-slate-700/60 flex justify-end">
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${amb.latitude},${amb.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[10px] bg-blue-600/20 hover:bg-blue-600/40 text-blue-300 px-2 py-1 rounded border border-blue-500/40 font-medium transition-colors inline-flex items-center gap-1"
                  >
                    <Navigation className="w-3 h-3 text-blue-400" />
                    Track on Google Maps
                  </a>
                </div>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
};

export const EmergencyMap = React.memo(EmergencyMapBase);

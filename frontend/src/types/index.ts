export type UserRole = 'ADMIN' | 'OPERATOR' | 'AMBULANCE_DRIVER';

export interface User {
  id: number;
  username: string;
  email: string;
  full_name: string;
  role: UserRole;
  phone_number?: string;
  is_active: boolean;
  created_at: string;
}

export type AccidentSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type AccidentStatus =
  | 'DETECTED'
  | 'VERIFICATION_PENDING'
  | 'VERIFIED'
  | 'AMBULANCE_REQUESTED'
  | 'AMBULANCE_ASSIGNED'
  | 'AMBULANCE_EN_ROUTE'
  | 'ARRIVED_AT_SCENE'
  | 'PATIENT_TRANSPORTING'
  | 'RESOLVED'
  | 'FALSE_ALARM';

export type DetectionSource = 'WEBCAM' | 'CCTV' | 'UPLOAD' | 'DEMO' | 'SIMULATION';

export interface Accident {
  id: string;
  timestamp: string;
  latitude: floatNumber;
  longitude: floatNumber;
  address: string;
  severity: AccidentSeverity;
  ai_confidence: number;
  detection_source: DetectionSource;
  snapshot_url?: string;
  vehicle_count: number;
  status: AccidentStatus;
  assigned_ambulance_id?: string;
  details?: string;
  created_at: string;
  updated_at: string;
  ambulance?: Ambulance;
  dispatches?: Dispatch[];
}

type floatNumber = number;

export type AmbulanceStatus =
  | 'AVAILABLE'
  | 'DISPATCHED'
  | 'EN_ROUTE'
  | 'AT_ACCIDENT_SCENE'
  | 'PATIENT_ONBOARD'
  | 'TRANSPORTING'
  | 'OFFLINE';

export interface Ambulance {
  id: string;
  registration_number: string;
  driver_name: string;
  driver_contact_number: string;
  ambulance_type: string;
  latitude: number;
  longitude: number;
  gps_last_updated: string;
  status: AmbulanceStatus;
  equipment_details?: string;
  distance_km?: number;
  eta_minutes?: number;
}

export interface Dispatch {
  id: number;
  accident_id: string;
  ambulance_id: string;
  dispatched_at: string;
  responded_at?: string;
  arrived_scene_at?: string;
  completed_at?: string;
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'TIMEOUT' | 'COMPLETED';
  rejection_reason?: string;
  estimated_distance_km: number;
  estimated_eta_minutes: number;
}

export interface NotificationItem {
  id: number;
  recipient: string;
  notification_type: 'SMS' | 'EMAIL' | 'BROWSER' | 'WEBSOCKET';
  title: string;
  message: string;
  status: 'SENT' | 'FAILED' | 'SIMULATED';
  incident_id?: string;
  error_message?: string;
  created_at: string;
}

export interface DashboardStats {
  total_accidents_today: number;
  active_emergencies: number;
  available_ambulances: number;
  dispatched_ambulances: number;
  average_response_time_minutes: number;
  demo_mode: boolean;
}

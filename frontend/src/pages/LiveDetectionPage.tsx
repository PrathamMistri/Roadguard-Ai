import React, { useState, useEffect, useRef } from 'react';
import {
  Play,
  Square,
  AlertOctagon,
  CheckCircle2,
  XCircle,
  Video,
  Upload,
  Camera,
  ShieldAlert,
  Zap,
  Loader2,
  Download,
  FileVideo,
  Ambulance,
  Image as ImageIcon,
} from 'lucide-react';
import { accidentsApi, detectionApi } from '../services/api';
import { SeverityBadge } from '../components/common/SeverityBadge';

interface LiveDetectionPageProps {
  onSimulateAccident: () => void;
  onRefresh?: () => void;
}

interface FrameVehicleTelemetry {
  track_id: number;
  label: string;
  bbox: [number, number, number, number];
  speed: number;
  is_stationary: boolean;
}

interface FrameTelemetry {
  time_sec: number;
  confidence: number;
  classification: string;
  signals: {
    overlap_signal: number;
    deceleration_signal: number;
    trajectory_signal: number;
    stationary_signal: number;
  };
  vehicles: FrameVehicleTelemetry[];
}

interface VideoAnalysisResult {
  message: string;
  filename: string;
  video_url: string;
  fps: number;
  analyzed_fps: number;
  duration_seconds: number;
  frames_analyzed: number;
  accident_detected: boolean;
  peak_confidence: number;
  peak_time_sec: number;
  classification: string;
  peak_signals: {
    overlap_signal: number;
    deceleration_signal: number;
    trajectory_signal: number;
    stationary_signal: number;
  };
  vehicle_count: number;
  snapshot_url: string;
  annotated_frames: string[];
  frames_telemetry: FrameTelemetry[];
  timeline_events: { id: string; time: string; event: string; confidence: number; severity: string }[];
  accident?: {
    id: string;
    address: string;
    severity: string;
    ai_confidence: number;
    status: string;
    snapshot_url?: string;
    vehicle_count: number;
  } | null;
  assigned_ambulance?: {
    id: string;
    distance_km: number;
    eta_minutes: number;
  } | null;
}

export const LiveDetectionPage: React.FC<LiveDetectionPageProps> = ({
  onSimulateAccident,
  onRefresh,
}) => {
  const [isRunning, setIsRunning] = useState(true);
  const [sourceType, setSourceType] = useState<'DEMO' | 'WEBCAM' | 'UPLOAD' | 'CCTV'>('UPLOAD');
  const [cctvUrl, setCctvUrl] = useState('rtsp://traffic.mumbai.gov.in/live/cam-weh-andheri-01');
  const [customAddress, setCustomAddress] = useState('');

  // Confidence & signal telemetry
  const [confidenceScore, setConfidenceScore] = useState(88.4);
  const [classification, setClassification] = useState('HIGH_CONFIDENCE_INCIDENT');
  const [signals, setSignals] = useState({
    overlap_signal: 38.5,
    deceleration_signal: 28.0,
    trajectory_signal: 16.5,
    stationary_signal: 20.0,
  });
  const [eventHistory, setEventHistory] = useState<
    { id: string; time: string; event: string; confidence: number; severity: string }[]
  >([
    {
      id: 'EVT-101',
      time: '18:24:12',
      event: 'Abrupt Deceleration Detected (Car #1, 48km/h -> 2km/h)',
      confidence: 74.2,
      severity: 'HIGH',
    },
    {
      id: 'EVT-102',
      time: '18:24:15',
      event: 'Vehicular Overlap & Trajectory Divergence (IoU 0.28)',
      confidence: 89.5,
      severity: 'CRITICAL',
    },
    {
      id: 'EVT-103',
      time: '18:24:18',
      event: 'Stationary Vehicles Post-Impact Persisting > 3s',
      confidence: 94.0,
      severity: 'CRITICAL',
    },
  ]);

  // Video upload & AI analysis state
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [analysisResult, setAnalysisResult] = useState<VideoAnalysisResult | null>(null);
  const [localVideoObjectUrl, setLocalVideoObjectUrl] = useState<string | null>(null);
  const [useAnnotatedFramesFallback, setUseAnnotatedFramesFallback] = useState(false);
  const [annotatedFrameIndex, setAnnotatedFrameIndex] = useState(0);
  const [capturedSnapshotUrl, setCapturedSnapshotUrl] = useState<string | null>(null);
  const [webcamError, setWebcamError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const webcamVideoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Cleanup object URLs
  useEffect(() => {
    return () => {
      if (localVideoObjectUrl) URL.revokeObjectURL(localVideoObjectUrl);
    };
  }, [localVideoObjectUrl]);

  // Simulated DEMO / CCTV canvas loop
  useEffect(() => {
    if (sourceType === 'UPLOAD' || sourceType === 'WEBCAM') return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let frameId: number;
    let tick = 0;

    const render = () => {
      tick++;
      const w = canvas.width;
      const h = canvas.height;

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 4;
      ctx.strokeRect(40, 40, w - 80, h - 80);

      ctx.strokeStyle = '#334155';
      ctx.setLineDash([20, 15]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(w / 2, 40);
      ctx.lineTo(w / 2, h - 40);
      ctx.stroke();
      ctx.setLineDash([]);

      const v1X = w * 0.42;
      const v1Y = h * 0.48;
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(v1X, v1Y, 55, 30);
      ctx.fillStyle = '#334155';
      ctx.fillRect(v1X + 12, v1Y + 4, 30, 22);

      ctx.save();
      ctx.translate(w * 0.49, h * 0.52);
      ctx.rotate(-0.35);
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(-30, -18, 60, 36);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-15, -12, 30, 24);
      ctx.restore();

      const impactPulse = (Math.sin(tick * 0.1) + 1) * 8;
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(w * 0.48, h * 0.51, 24 + impactPulse, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.strokeRect(v1X - 5, v1Y - 5, 65, 40);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(v1X - 5, v1Y - 24, 110, 19);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px monospace';
      ctx.fillText('Car #1 [STATIONARY]', v1X - 2, v1Y - 10);

      ctx.strokeStyle = '#ef4444';
      ctx.strokeRect(w * 0.44, h * 0.45, 75, 55);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(w * 0.44, h * 0.45 - 20, 115, 19);
      ctx.fillStyle = '#ffffff';
      ctx.fillText('SUV #2 [COLLIDED]', w * 0.44 + 3, h * 0.45 - 6);

      const passX = ((tick * 2.5) % (w - 120)) + 60;
      ctx.fillStyle = '#3b82f6';
      ctx.fillRect(passX, 70, 50, 26);
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(passX - 4, 66, 58, 34);
      ctx.fillStyle = '#10b981';
      ctx.fillRect(passX - 4, 50, 75, 16);
      ctx.fillStyle = '#ffffff';
      ctx.font = '10px monospace';
      ctx.fillText('Car #3 42km/h', passX - 1, 62);

      ctx.fillStyle = 'rgba(11, 17, 32, 0.85)';
      ctx.fillRect(0, 0, w, 44);
      ctx.strokeStyle = '#1f2d4a';
      ctx.lineWidth = 1;
      ctx.strokeRect(0, 0, w, 44);

      ctx.fillStyle = '#f1f5f9';
      ctx.font = 'bold 12px Inter, sans-serif';
      ctx.fillText(`ROADGUARD AI VISION | SOURCE: ${sourceType} | CAM-WEH-01`, 15, 26);

      ctx.fillStyle = isRunning ? '#10b981' : '#ef4444';
      ctx.beginPath();
      ctx.arc(w - 30, 22, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#94a3b8';
      ctx.font = '11px monospace';
      ctx.fillText(isRunning ? 'LIVE 30 FPS' : 'PAUSED', w - 110, 26);

      if (isRunning) {
        frameId = requestAnimationFrame(render);
      }
    };

    render();
    return () => cancelAnimationFrame(frameId);
  }, [isRunning, sourceType]);

  // Webcam stream setup
  useEffect(() => {
    if (sourceType !== 'WEBCAM' || !isRunning) return;
    let stream: MediaStream | null = null;
    setWebcamError(null);

    navigator.mediaDevices
      ?.getUserMedia({ video: true })
      .then((s) => {
        stream = s;
        if (webcamVideoRef.current) {
          webcamVideoRef.current.srcObject = s;
        }
      })
      .catch(() => {
        setWebcamError('Camera permission denied or no webcam device found on this machine.');
      });

    return () => {
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, [sourceType, isRunning]);

  // Annotated JPEG frame player loop (used when browser cannot natively decode codec like mp4v/avi)
  useEffect(() => {
    if (
      sourceType !== 'UPLOAD' ||
      !useAnnotatedFramesFallback ||
      !analysisResult?.annotated_frames?.length ||
      !isRunning
    ) {
      return;
    }

    const total = analysisResult.annotated_frames.length;
    const fps = Math.max(8, Math.min(20, analysisResult.analyzed_fps || 12));
    const interval = setInterval(() => {
      setAnnotatedFrameIndex((prev) => {
        const next = (prev + 1) % total;
        // Sync telemetry with current frame position
        const telIdx = Math.min(
          analysisResult.frames_telemetry.length - 1,
          Math.floor((next / total) * analysisResult.frames_telemetry.length)
        );
        const tel = analysisResult.frames_telemetry[telIdx];
        if (tel) {
          setConfidenceScore(tel.confidence);
          setClassification(tel.classification);
          setSignals(tel.signals);
        }
        return next;
      });
    }, 1000 / fps);

    return () => clearInterval(interval);
  }, [sourceType, useAnnotatedFramesFallback, analysisResult, isRunning]);

  // Draw synchronized bounding boxes onto <canvas> over native HTML5 <video>
  const drawVideoOverlay = () => {
    const vid = videoRef.current;
    const canvas = overlayCanvasRef.current;
    if (!vid || !canvas || !analysisResult?.frames_telemetry?.length) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const t = vid.currentTime || 0;
    const telemetry = analysisResult.frames_telemetry;
    // Find closest frame telemetry by time_sec
    let closest = telemetry[0];
    let minDiff = Math.abs(t - closest.time_sec);
    for (let i = 1; i < telemetry.length; i++) {
      const diff = Math.abs(t - telemetry[i].time_sec);
      if (diff < minDiff) {
        minDiff = diff;
        closest = telemetry[i];
      }
    }

    if (!closest) return;

    // Update live telemetry gauges while playing
    setConfidenceScore(closest.confidence);
    setClassification(closest.classification);
    setSignals(closest.signals);

    for (const v of closest.vehicles) {
      const [x1, y1, x2, y2] = v.bbox;
      let color = '#10b981';
      if (
        (closest.classification === 'HIGH_CONFIDENCE_INCIDENT' ||
          closest.classification === 'SUSPICIOUS_INCIDENT') &&
        (v.speed < 2.2 || v.is_stationary)
      ) {
        color = '#ef4444';
      } else if (closest.classification === 'POSSIBLE_INCIDENT' && v.speed < 2.5) {
        color = '#f59e0b';
      }

      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);

      const label = `${v.label} #${v.track_id} [${v.is_stationary ? 'STOPPED' : `${v.speed}px/f`}]`;
      ctx.fillStyle = color;
      ctx.fillRect(x1, Math.max(0, y1 - 20), label.length * 7 + 10, 19);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px monospace';
      ctx.fillText(label, x1 + 4, Math.max(13, y1 - 6));
    }

    // Top HUD strip
    ctx.fillStyle = 'rgba(11, 17, 32, 0.78)';
    ctx.fillRect(0, 0, canvas.width, 36);
    ctx.fillStyle = '#f1f5f9';
    ctx.font = 'bold 11px monospace';
    ctx.fillText(
      `AI VISION LIVE | ${analysisResult.filename} | VEHICLES: ${closest.vehicles.length}`,
      12,
      22
    );
    ctx.fillStyle =
      closest.classification === 'HIGH_CONFIDENCE_INCIDENT'
        ? '#ef4444'
        : closest.classification === 'SUSPICIOUS_INCIDENT'
        ? '#f59e0b'
        : '#10b981';
    ctx.fillText(
      `${closest.classification} (${closest.confidence.toFixed(1)}%)`,
      canvas.width - 255,
      22
    );
  };

  const applyAnalysisResponse = (data: VideoAnalysisResult, previewUrl: string | null) => {
    setAnalysisResult(data);
    setLocalVideoObjectUrl(previewUrl);
    setConfidenceScore(data.peak_confidence);
    setClassification(data.classification);
    setSignals(data.peak_signals);
    setCapturedSnapshotUrl(data.snapshot_url);
    setAnnotatedFrameIndex(0);
    setIsRunning(true);

    if (data.timeline_events && data.timeline_events.length > 0) {
      setEventHistory(data.timeline_events);
    } else {
      setEventHistory([
        {
          id: 'EVT-OK',
          time: `${data.duration_seconds}s`,
          event: `Analyzed ${data.frames_analyzed} frames — Normal roadway flow`,
          confidence: data.peak_confidence,
          severity: 'LOW',
        },
      ]);
    }

    // Use native video when a user uploads a browser-playable file; fallback if OpenCV sample mp4v
    setUseAnnotatedFramesFallback(!previewUrl);

    if (data.accident && onRefresh) {
      onRefresh();
    }
  };

  const handleVideoFileSelected = async (file: File) => {
    if (!file) return;
    setUploadError(null);
    setIsUploading(true);
    setSourceType('UPLOAD');

    if (localVideoObjectUrl) URL.revokeObjectURL(localVideoObjectUrl);
    const objUrl = URL.createObjectURL(file);

    try {
      const resp = await detectionApi.uploadVideo(
        file,
        customAddress.trim() ? { address: customAddress.trim() } : undefined
      );
      applyAnalysisResponse(resp.data, objUrl);
    } catch (err: any) {
      console.error('Upload error:', err);
      setUploadError(
        err?.response?.data?.detail || 'Failed to upload or analyze video. Ensure backend is running.'
      );
    } finally {
      setIsUploading(false);
    }
  };

  const handleAnalyzeSampleVideo = async () => {
    setUploadError(null);
    setIsUploading(true);
    setSourceType('UPLOAD');
    try {
      const resp = await detectionApi.analyzeSample();
      applyAnalysisResponse(resp.data, null);
    } catch (err: any) {
      console.error('Sample video error:', err);
      setUploadError(err?.response?.data?.detail || 'Failed to run sample crash video analysis.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleStart = () => {
    setIsRunning(true);
    if (videoRef.current && sourceType === 'UPLOAD' && !useAnnotatedFramesFallback) {
      videoRef.current.play().catch(() => {});
    }
    detectionApi.start(sourceType, sourceType === 'CCTV' ? cctvUrl : undefined);
  };

  const handleStop = () => {
    setIsRunning(false);
    if (videoRef.current) videoRef.current.pause();
    detectionApi.stop();
  };

  const handleMarkFalseAlarm = async () => {
    setConfidenceScore(12.5);
    setClassification('NORMAL');
    if (analysisResult?.accident?.id) {
      try {
        await accidentsApi.markFalseAlarm(analysisResult.accident.id);
        if (onRefresh) onRefresh();
      } catch (e) {
        console.error(e);
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Controls Bar */}
      <div className="bg-[#131b2e] border border-[#1f2d4a] rounded-2xl p-5 shadow-xl flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Video className="w-5 h-5 text-red-500" />
            AI Video Accident Detection Engine
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Upload any traffic/dashcam video or monitor live feeds for OpenCV multi-signal collision detection
          </p>
        </div>

        {/* Source Selector Tabs */}
        <div className="flex items-center gap-2 bg-[#0b1120] p-1.5 rounded-xl border border-[#1f2d4a]">
          {(['UPLOAD', 'DEMO', 'WEBCAM', 'CCTV'] as const).map((mode) => (
            <button
              key={mode}
              onClick={() => setSourceType(mode)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                sourceType === mode
                  ? 'bg-red-500/20 text-red-300 border border-red-500/40'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {mode}
            </button>
          ))}
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          {isRunning ? (
            <button
              onClick={handleStop}
              className="flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors border border-slate-700"
            >
              <Square className="w-3.5 h-3.5" />
              Stop Detection
            </button>
          ) : (
            <button
              onClick={handleStart}
              className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors shadow-lg"
            >
              <Play className="w-3.5 h-3.5" />
              Start Detection
            </button>
          )}

          <button
            onClick={onSimulateAccident}
            className="flex items-center gap-1.5 bg-gradient-to-r from-red-600 to-rose-700 hover:from-red-500 hover:to-rose-600 text-white px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-[0_0_15px_rgba(239,68,68,0.3)] border border-red-400/40"
          >
            <Zap className="w-3.5 h-3.5" />
            Simulate Accident
          </button>
        </div>
      </div>

      {/* VIDEO UPLOAD & CCTV INPUT BAR */}
      {sourceType === 'UPLOAD' && (
        <div className="bg-[#131b2e] border border-[#1f2d4a] rounded-2xl p-5 shadow-xl space-y-4">
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files?.[0];
                if (file) handleVideoFileSelected(file);
              }}
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 border-2 border-dashed border-[#2a3b61] hover:border-red-500/60 bg-[#0b1120] rounded-xl p-4 cursor-pointer transition-colors flex items-center gap-4"
            >
              <div className="w-11 h-11 rounded-xl bg-red-500/15 border border-red-500/30 flex items-center justify-center text-red-400 shrink-0">
                {isUploading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Upload className="w-5 h-5" />}
              </div>
              <div className="min-w-0">
                <h3 className="text-xs font-bold text-white">
                  {isUploading
                    ? 'Uploading & Analyzing Video Frames with AI...'
                    : 'Drop any Accident / CCTV / Dashcam Video Here or Click to Browse'}
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                  Supports MP4, MOV, AVI, WEBM, MKV — runs vehicle tracking, overlap, deceleration & impact analysis
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="video/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleVideoFileSelected(file);
                }}
              />
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
              <input
                type="text"
                placeholder="Optional Camera Location / Address"
                value={customAddress}
                onChange={(e) => setCustomAddress(e.target.value)}
                className="bg-[#0b1120] border border-[#1f2d4a] rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500/50"
              />
              <button
                type="button"
                onClick={handleAnalyzeSampleVideo}
                disabled={isUploading}
                className="flex items-center justify-center gap-1.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white px-4 py-2.5 rounded-xl text-xs font-bold transition-colors shadow-md"
              >
                <FileVideo className="w-4 h-4" />
                Run Built-in Crash Video
              </button>
              <a
                href="/api/detection/sample-video"
                download="roadguard_sample_accident.mp4"
                className="flex items-center justify-center gap-1.5 bg-[#0b1120] hover:bg-slate-800 text-slate-300 px-3 py-2.5 rounded-xl text-xs font-semibold border border-[#1f2d4a] transition-colors"
                title="Download sample highway collision MP4 to upload manually"
              >
                <Download className="w-3.5 h-3.5" />
                Sample .MP4
              </a>
            </div>
          </div>

          {uploadError && (
            <div className="bg-red-500/15 border border-red-500/40 text-red-300 px-4 py-2.5 rounded-xl text-xs font-semibold">
              {uploadError}
            </div>
          )}

          {analysisResult && (
            <div
              className={`rounded-xl px-4 py-3 border flex flex-wrap items-center justify-between gap-3 text-xs ${
                analysisResult.accident_detected
                  ? 'bg-red-500/10 border-red-500/40 text-red-200'
                  : 'bg-emerald-500/10 border-emerald-500/40 text-emerald-200'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <ShieldAlert
                  className={`w-4 h-4 ${analysisResult.accident_detected ? 'text-red-400' : 'text-emerald-400'}`}
                />
                <span>
                  <strong>{analysisResult.filename}</strong>: {analysisResult.message} (Peak at{' '}
                  <span className="font-mono font-bold">{analysisResult.peak_time_sec}s</span>)
                </span>
              </div>

              <div className="flex items-center gap-3">
                {analysisResult.assigned_ambulance && (
                  <span className="flex items-center gap-1.5 bg-blue-500/20 text-blue-300 border border-blue-500/40 px-2.5 py-1 rounded-lg font-mono text-[11px]">
                    <Ambulance className="w-3.5 h-3.5" />
                    Dispatched: {analysisResult.assigned_ambulance.id} (ETA {analysisResult.assigned_ambulance.eta_minutes}m)
                  </span>
                )}
                {analysisResult.annotated_frames?.length > 0 && localVideoObjectUrl && (
                  <button
                    type="button"
                    onClick={() => setUseAnnotatedFramesFallback(!useAnnotatedFramesFallback)}
                    className="bg-[#0b1120] hover:bg-slate-800 text-slate-200 border border-[#1f2d4a] px-2.5 py-1 rounded-lg text-[11px] font-semibold"
                  >
                    {useAnnotatedFramesFallback ? 'Switch to Native Video + Overlay' : 'View OpenCV Rendered Frames'}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {sourceType === 'CCTV' && (
        <div className="bg-[#131b2e] border border-[#1f2d4a] rounded-2xl p-4 flex items-center gap-3">
          <Camera className="w-4 h-4 text-blue-400 shrink-0" />
          <input
            type="text"
            value={cctvUrl}
            onChange={(e) => setCctvUrl(e.target.value)}
            className="flex-1 bg-[#0b1120] border border-[#1f2d4a] rounded-xl px-3 py-2 text-xs font-mono text-white"
            placeholder="rtsp://..."
          />
          <button
            onClick={handleStart}
            className="bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold px-4 py-2 rounded-xl"
          >
            Connect Feed
          </button>
        </div>
      )}

      {/* Main Vision Display & Telemetry Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Video Canvas Feed (2 Cols) */}
        <div className="lg:col-span-2 space-y-4">
          <div className="relative rounded-2xl overflow-hidden border border-[#1f2d4a] shadow-2xl bg-[#0b1120] aspect-[16/9] flex items-center justify-center">
            {sourceType === 'UPLOAD' ? (
              isUploading ? (
                <div className="text-center space-y-3 p-6">
                  <Loader2 className="w-10 h-10 text-red-500 animate-spin mx-auto" />
                  <p className="text-sm font-bold text-white">Running AI Vehicle Detection & Collision Pipeline...</p>
                  <p className="text-xs text-slate-400">
                    Analyzing bounding box IoU overlap, optical-flow deceleration, trajectory divergence & stationary persistence
                  </p>
                </div>
              ) : analysisResult ? (
                useAnnotatedFramesFallback && analysisResult.annotated_frames?.length ? (
                  <img
                    src={analysisResult.annotated_frames[annotatedFrameIndex]}
                    alt="AI Annotated Frame"
                    className="w-full h-full object-contain bg-black"
                  />
                ) : (
                  <div className="relative w-full h-full bg-black">
                    <video
                      ref={videoRef}
                      src={localVideoObjectUrl || analysisResult.video_url}
                      controls
                      autoPlay
                      loop
                      playsInline
                      onTimeUpdate={drawVideoOverlay}
                      onError={() => setUseAnnotatedFramesFallback(true)}
                      className="w-full h-full object-contain"
                    />
                    <canvas
                      ref={overlayCanvasRef}
                      width={760}
                      height={428}
                      className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                    />
                  </div>
                )
              ) : (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="text-center space-y-3 p-8 cursor-pointer hover:opacity-90 transition-opacity"
                >
                  <FileVideo className="w-12 h-12 text-slate-500 mx-auto" />
                  <h3 className="text-sm font-bold text-slate-200">No Video Loaded Yet</h3>
                  <p className="text-xs text-slate-400 max-w-md mx-auto">
                    Click above to upload any road accident video (.mp4, .avi, .mov, .webm) or click{' '}
                    <strong className="text-blue-400">Run Built-in Crash Video</strong> to test AI detection right away.
                  </p>
                </div>
              )
            ) : sourceType === 'WEBCAM' ? (
              webcamError ? (
                <div className="text-center p-6 space-y-2">
                  <Camera className="w-10 h-10 text-amber-400 mx-auto" />
                  <p className="text-xs text-amber-300 font-semibold">{webcamError}</p>
                </div>
              ) : (
                <video ref={webcamVideoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
              )
            ) : (
              <canvas
                ref={canvasRef}
                width={760}
                height={428}
                className="w-full h-full object-contain"
              />
            )}

            {/* Live Camera Watermark (shown when not overlapping native video controls) */}
            {(sourceType !== 'UPLOAD' || useAnnotatedFramesFallback) && (
              <div className="absolute bottom-4 left-4 bg-black/75 px-3 py-1.5 rounded-lg border border-[#1f2d4a] text-xs font-mono text-slate-300 flex items-center gap-2 pointer-events-none">
                <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
                <span>
                  {sourceType === 'UPLOAD' && analysisResult
                    ? `AI VIDEO FEED: ${analysisResult.filename} (${annotatedFrameIndex + 1}/${analysisResult.annotated_frames.length})`
                    : 'CCTV-MUM-01: WEH ANDHERI NORTHBOUND'}
                </span>
              </div>
            )}
          </div>

          {/* Quick Verification Actions */}
          <div className="bg-[#131b2e] border border-[#1f2d4a] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertOctagon className={`w-5 h-5 ${confidenceScore >= 60 ? 'text-red-500' : 'text-emerald-400'}`} />
              <div>
                <h4 className="text-xs font-bold text-white">
                  {confidenceScore >= 60 ? 'Active Collision Flagged' : 'Monitoring Roadway Corridor'}
                </h4>
                <p className="text-[11px] text-slate-400">
                  {analysisResult
                    ? `Processed ${analysisResult.frames_analyzed} frames at ${analysisResult.analyzed_fps} FPS (Peak: ${analysisResult.peak_confidence}%)`
                    : 'High kinetic deceleration & overlap detected on Lane 2'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={onSimulateAccident}
                className="flex items-center gap-1.5 bg-red-500 hover:bg-red-600 text-white text-xs font-bold px-3.5 py-1.5 rounded-lg shadow-md transition-colors"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Confirm Accident
              </button>
              <button
                onClick={handleMarkFalseAlarm}
                className="flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold px-3 py-1.5 rounded-lg border border-slate-700 transition-colors"
              >
                <XCircle className="w-3.5 h-3.5" />
                Mark False Alarm
              </button>
            </div>
          </div>

          {/* Captured Accident Snapshot Card */}
          {capturedSnapshotUrl && (
            <div className="bg-[#131b2e] border border-[#1f2d4a] rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-white flex items-center gap-2">
                  <ImageIcon className="w-4 h-4 text-amber-400" />
                  Captured Peak-Impact Accident Snapshot
                </h4>
                {analysisResult?.accident && (
                  <span className="font-mono text-[11px] bg-red-500/20 text-red-300 border border-red-500/30 px-2 py-0.5 rounded">
                    Saved as {analysisResult.accident.id}
                  </span>
                )}
              </div>
              <div className="rounded-xl overflow-hidden border border-[#1f2d4a] bg-black max-h-64 flex justify-center">
                <img
                  src={capturedSnapshotUrl}
                  alt="Captured Accident Snapshot"
                  className="h-full max-h-64 object-contain"
                />
              </div>
            </div>
          )}
        </div>

        {/* Right Telemetry & Signals Diagnostic */}
        <div className="space-y-4">
          {/* Composite AI Confidence Score Meter */}
          <div className="bg-[#131b2e] border border-[#1f2d4a] rounded-2xl p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Accident Confidence Score
              </span>
              <span
                className={`font-mono font-bold text-[11px] px-2.5 py-0.5 rounded border ${
                  confidenceScore >= 80
                    ? 'bg-red-500/20 text-red-400 border-red-500/30'
                    : confidenceScore >= 60
                    ? 'bg-amber-500/20 text-amber-400 border-amber-500/30'
                    : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                }`}
              >
                {classification}
              </span>
            </div>

            <div className="text-center py-2">
              <div
                className={`text-5xl font-extrabold font-mono tracking-tight ${
                  confidenceScore >= 80
                    ? 'text-red-400'
                    : confidenceScore >= 60
                    ? 'text-amber-400'
                    : 'text-emerald-400'
                }`}
              >
                {confidenceScore.toFixed(1)}%
              </div>
              <p className="text-[11px] text-slate-400 mt-1">Multi-Signal Composite Score (0–100)</p>
            </div>

            {/* Threshold Progress Bar */}
            <div className="w-full bg-[#0b1120] rounded-full h-3 border border-[#1f2d4a] overflow-hidden relative">
              <div
                className="h-full bg-gradient-to-r from-yellow-500 via-amber-500 to-red-500 transition-all duration-200"
                style={{ width: `${Math.min(100, confidenceScore)}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] text-slate-500 font-mono">
              <span>0% Normal</span>
              <span>40% Possible</span>
              <span>60% Suspicious</span>
              <span>80% Confirmed</span>
            </div>

            {/* Multi-Signal Breakdown */}
            <div className="pt-3 border-t border-[#1f2d4a] space-y-2.5">
              <span className="text-xs font-bold text-slate-300 block">Diagnostic Signals:</span>
              <div className="space-y-2 text-xs">
                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-slate-400">Vehicular Proximity & Overlap (IoU)</span>
                    <span className="font-mono font-bold text-red-400">{signals.overlap_signal.toFixed(1)} / 40.0</span>
                  </div>
                  <div className="w-full bg-[#0b1120] h-1.5 rounded-full overflow-hidden">
                    <div
                      className="bg-red-500 h-full transition-all duration-200"
                      style={{ width: `${Math.min(100, (signals.overlap_signal / 40) * 100)}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-slate-400">Sudden Deceleration Delta</span>
                    <span className="font-mono font-bold text-amber-400">{signals.deceleration_signal.toFixed(1)} / 30.0</span>
                  </div>
                  <div className="w-full bg-[#0b1120] h-1.5 rounded-full overflow-hidden">
                    <div
                      className="bg-amber-500 h-full transition-all duration-200"
                      style={{ width: `${Math.min(100, (signals.deceleration_signal / 30) * 100)}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-slate-400">Trajectory Anomaly Deviation</span>
                    <span className="font-mono font-bold text-yellow-400">{signals.trajectory_signal.toFixed(1)} / 18.0</span>
                  </div>
                  <div className="w-full bg-[#0b1120] h-1.5 rounded-full overflow-hidden">
                    <div
                      className="bg-yellow-500 h-full transition-all duration-200"
                      style={{ width: `${Math.min(100, (signals.trajectory_signal / 18) * 100)}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-slate-400">Post-Collision Stationary State</span>
                    <span className="font-mono font-bold text-emerald-400">{signals.stationary_signal.toFixed(1)} / 20.0</span>
                  </div>
                  <div className="w-full bg-[#0b1120] h-1.5 rounded-full overflow-hidden">
                    <div
                      className="bg-emerald-500 h-full transition-all duration-200"
                      style={{ width: `${Math.min(100, (signals.stationary_signal / 20) * 100)}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Event Timeline */}
          <div className="bg-[#131b2e] border border-[#1f2d4a] rounded-2xl p-5 shadow-xl">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-3 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-400" />
              Event Timeline (Frame Persistence)
            </h4>
            <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
              {eventHistory.map((evt) => (
                <div
                  key={evt.id}
                  className="p-2.5 rounded-xl bg-[#0b1120] border border-[#1f2d4a] text-xs space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-slate-400 text-[10px]">{evt.time}</span>
                    <SeverityBadge severity={evt.severity} size="sm" />
                  </div>
                  <p className="text-slate-300 font-medium text-[11px]">{evt.event}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

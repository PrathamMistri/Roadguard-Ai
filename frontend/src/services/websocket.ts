type WebSocketEventHandler = (data: any) => void;

class WebSocketClient {
  private socket: WebSocket | null = null;
  private listeners: Map<string, Set<WebSocketEventHandler>> = new Map();
  private reconnectTimer: any = null;
  private isConnected = false;
  private onStatusChangeListeners: Set<(connected: boolean) => void> = new Set();

  public connect() {
    if (this.socket && (this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host;
    const wsUrl = `${protocol}//${host}/ws`;

    try {
      this.socket = new WebSocket(wsUrl);

      this.socket.onopen = () => {
        this.isConnected = true;
        this.notifyStatusChange(true);
        if (this.reconnectTimer) {
          clearTimeout(this.reconnectTimer);
          this.reconnectTimer = null;
        }
      };

      this.socket.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          const { event: eventType, data } = payload;
          if (eventType && this.listeners.has(eventType)) {
            this.listeners.get(eventType)?.forEach((handler) => handler(data));
          }
          // Generic catch-all listener
          if (this.listeners.has('*')) {
            this.listeners.get('*')?.forEach((handler) => handler(payload));
          }
        } catch (e) {
          console.error('Error parsing websocket payload:', e);
        }
      };

      this.socket.onclose = () => {
        this.isConnected = false;
        this.notifyStatusChange(false);
        this.scheduleReconnect();
      };

      this.socket.onerror = () => {
        this.isConnected = false;
        this.notifyStatusChange(false);
      };
    } catch (err) {
      this.isConnected = false;
      this.notifyStatusChange(false);
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect() {
    if (!this.reconnectTimer) {
      this.reconnectTimer = setTimeout(() => {
        this.reconnectTimer = null;
        this.connect();
      }, 3000);
    }
  }

  private notifyStatusChange(status: boolean) {
    this.onStatusChangeListeners.forEach((listener) => listener(status));
  }

  public subscribe(eventType: string, handler: WebSocketEventHandler) {
    if (!this.listeners.has(eventType)) {
      this.listeners.set(eventType, new Set());
    }
    this.listeners.get(eventType)?.add(handler);

    return () => {
      this.listeners.get(eventType)?.delete(handler);
    };
  }

  public onStatusChange(callback: (connected: boolean) => void) {
    this.onStatusChangeListeners.add(callback);
    callback(this.isConnected);
    return () => {
      this.onStatusChangeListeners.delete(callback);
    };
  }

  public getStatus(): boolean {
    return this.isConnected;
  }
}

export const wsService = new WebSocketClient();

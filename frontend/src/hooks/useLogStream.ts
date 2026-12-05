import { useCallback, useEffect, useRef, useState } from 'react';
import { API_URL, TOKEN_STORAGE_KEY } from '../api/client';
import type { LogItem } from '../types/log';

export type StreamConnectionStatus =
  | 'connected'
  | 'reconnecting'
  | 'paused'
  | 'disconnected';

interface UseLogStreamOptions {
  applicationId?: string;
  level?: string;
  enabled?: boolean;
  maxBuffer?: number;
  onLogReceived?: (log: LogItem) => void;
}

interface UseLogStreamResult {
  status: StreamConnectionStatus;
  liveLogs: LogItem[];
  lastEventAt: string | null;
  isPaused: boolean;
  pause: () => void;
  resume: () => void;
  togglePause: () => void;
  clearLiveLogs: () => void;
}

function buildStreamUrl(applicationId?: string, level?: string): string {
  const base = API_URL.replace(/\/+$/, '');
  const query = new URLSearchParams();
  if (applicationId && applicationId !== 'ALL') {
    query.set('applicationId', applicationId);
  }
  if (level && level !== 'ALL') {
    query.set('level', level);
  }
  const qs = query.toString();
  return `${base}/logs/stream${qs ? `?${qs}` : ''}`;
}

export function useLogStream(
  options: UseLogStreamOptions = {}
): UseLogStreamResult {
  const {
    applicationId,
    level,
    enabled = true,
    maxBuffer = 50,
    onLogReceived,
  } = options;

  const [status, setStatus] = useState<StreamConnectionStatus>('disconnected');
  const [isPaused, setIsPaused] = useState(false);
  const [liveLogs, setLiveLogs] = useState<LogItem[]>([]);
  const [lastEventAt, setLastEventAt] = useState<string | null>(null);

  const onLogRef = useRef(onLogReceived);
  onLogRef.current = onLogReceived;

  const pause = useCallback(() => {
    setIsPaused(true);
    setStatus('paused');
  }, []);

  const resume = useCallback(() => {
    setIsPaused(false);
  }, []);

  const togglePause = useCallback(() => {
    setIsPaused((prev) => {
      const next = !prev;
      if (next) {
        setStatus('paused');
      }
      return next;
    });
  }, []);

  const clearLiveLogs = useCallback(() => {
    setLiveLogs([]);
  }, []);

  useEffect(() => {
    if (!enabled) {
      setStatus('disconnected');
      return;
    }

    if (isPaused) {
      setStatus('paused');
      return;
    }

    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!token) {
      setStatus('disconnected');
      return;
    }

    let cancelled = false;
    let activeController: AbortController | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;

    const connect = async () => {
      if (cancelled) return;

      activeController = new AbortController();
      const url = buildStreamUrl(applicationId, level);

      try {
        const response = await fetch(url, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'text/event-stream',
          },
          signal: activeController.signal,
        });

        if (response.status === 401 || response.status === 403) {
          if (!cancelled) {
            setStatus('disconnected');
          }
          return;
        }

        if (!response.ok || !response.body) {
          throw new Error(`Stream connection failed (${response.status})`);
        }

        attempt = 0;
        if (!cancelled) {
          setStatus('connected');
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (!cancelled) {
          const { value, done } = await reader.read();
          if (done) {
            break;
          }

          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split(/\r?\n\r?\n/);
          buffer = frames.pop() ?? '';

          for (const frame of frames) {
            if (!frame.trim()) continue;
            let eventName = 'message';
            const dataLines: string[] = [];

            for (const line of frame.split(/\r?\n/)) {
              if (line.startsWith('event:')) {
                eventName = line.slice(6).trim();
              } else if (line.startsWith('data:')) {
                dataLines.push(line.slice(5).trim());
              }
            }

            if (dataLines.length === 0) continue;
            const rawData = dataLines.join('\n');

            if (eventName === 'connected' || eventName === 'heartbeat') {
              if (!cancelled) {
                setStatus('connected');
                setLastEventAt(new Date().toISOString());
              }
              continue;
            }

            if (eventName === 'log') {
              try {
                const parsed = JSON.parse(rawData) as LogItem;
                if (!cancelled) {
                  setLastEventAt(new Date().toISOString());
                  setLiveLogs((prev) => [parsed, ...prev].slice(0, maxBuffer));
                  onLogRef.current?.(parsed);
                }
              } catch {
                // Ignore malformed SSE event payload
              }
            }
          }
        }

        if (!cancelled) {
          throw new Error('SSE stream closed by server');
        }
      } catch (err: unknown) {
        if (
          cancelled ||
          (err instanceof DOMException && err.name === 'AbortError')
        ) {
          return;
        }

        if (!cancelled) {
          setStatus('reconnecting');
          const delayMs = Math.min(15_000, 1500 * Math.pow(2, attempt));
          attempt += 1;
          reconnectTimer = setTimeout(() => {
            void connect();
          }, delayMs);
        }
      }
    };

    void connect();

    return () => {
      cancelled = true;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
      }
      activeController?.abort();
    };
  }, [applicationId, level, enabled, isPaused, maxBuffer]);

  return {
    status,
    liveLogs,
    lastEventAt,
    isPaused,
    pause,
    resume,
    togglePause,
    clearLiveLogs,
  };
}

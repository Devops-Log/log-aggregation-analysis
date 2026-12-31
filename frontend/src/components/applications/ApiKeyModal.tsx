import React, { useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, Copy, KeyRound, Terminal } from 'lucide-react';
import { API_URL } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import type { Application } from '../../types/log';
import { Modal } from '../ui/Modal';

interface ApiKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  application: Application | null;
  apiKey: string | null;
  isRotation?: boolean;
}

export const ApiKeyModal: React.FC<ApiKeyModalProps> = ({
  isOpen,
  onClose,
  application,
  apiKey,
  isRotation = false,
}) => {
  const toast = useToast();
  const keyTextRef = useRef<HTMLDivElement>(null);
  const curlTextRef = useRef<HTMLPreElement>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedCurl, setCopiedCurl] = useState(false);

  const ingestUrl = useMemo(() => {
    const base = API_URL.replace(/\/+$/, '');
    const resolvedBase = base.startsWith('http')
      ? base
      : `${window.location.origin}${base}`;
    return `${resolvedBase}/logs/ingest`;
  }, []);

  const curlSnippet = useMemo(() => {
    if (!apiKey || !application) return '';
    return `curl -X POST "${ingestUrl}" \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: ${apiKey}" \\
  -d '{
    "service": "${application.name}",
    "environment": "${application.environment}",
    "level": "INFO",
    "message": "Service health check succeeded",
    "traceId": "tr-demo-1001",
    "metadata": { "latencyMs": 18, "region": "us-east-1" }
  }'`;
  }, [apiKey, application, ingestUrl]);

  const handleCopy = async (
    value: string,
    target: 'key' | 'curl',
    label: string
  ) => {
    try {
      await navigator.clipboard.writeText(value);
      if (target === 'key') {
        setCopiedKey(true);
        setTimeout(() => setCopiedKey(false), 2000);
      } else {
        setCopiedCurl(true);
        setTimeout(() => setCopiedCurl(false), 2000);
      }
      toast.success(`${label} copied to clipboard.`);
    } catch {
      const element = target === 'key' ? keyTextRef.current : curlTextRef.current;
      const selection = window.getSelection();
      if (element && selection) {
        const range = document.createRange();
        range.selectNodeContents(element);
        selection.removeAllRanges();
        selection.addRange(range);
        toast.error('Automatic copying is unavailable. The text is selected. Press Ctrl+C or use your browser Copy action.');
      } else {
        toast.error('Automatic copying is unavailable. Select the text and copy it manually.');
      }
    }
  };

  if (!application || !apiKey) {
    return null;
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        isRotation
          ? `New API Key Generated — ${application.name}`
          : `Application Registered — ${application.name}`
      }
      description={`Environment: ${application.environment}`}
      size="lg"
      footer={
        <button
          type="button"
          onClick={onClose}
          className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-500"
        >
          I&apos;ve Saved This Key
        </button>
      }
    >
      <div className="space-y-5">
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <div>
            <p className="font-semibold">One-time secret reveal</p>
            <p className="mt-0.5 leading-relaxed opacity-90">
              CentralLog stores only a SHA-256 hash of this key. You will not be
              able to view the full key again after closing this dialog.
            </p>
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              <KeyRound className="h-3.5 w-3.5 text-blue-500" />
              <span>Ingestion API Key (`X-API-Key`)</span>
            </span>
            <button
              type="button"
              onClick={() => void handleCopy(apiKey, 'key', 'API key')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {copiedKey ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy Key</span>
                </>
              )}
            </button>
          </div>
          <div ref={keyTextRef} className="overflow-x-auto rounded-xl border border-slate-300 bg-slate-950 px-4 py-3 font-mono text-xs text-emerald-400 dark:border-slate-700">
            {apiKey}
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              <Terminal className="h-3.5 w-3.5 text-indigo-500" />
              <span>Quick cURL Ingestion Test</span>
            </span>
            <button
              type="button"
              onClick={() => void handleCopy(curlSnippet, 'curl', 'cURL snippet')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {copiedCurl ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy cURL</span>
                </>
              )}
            </button>
          </div>
          <pre ref={curlTextRef} className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-200">
            {curlSnippet}
          </pre>
        </div>
      </div>
    </Modal>
  );
};

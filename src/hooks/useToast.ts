import { useCallback, useEffect, useRef, useState } from 'react';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastState {
  id: number;
  message: string;
  action?: ToastAction;
  onUndo?: () => Promise<boolean>;
}

const DEFAULT_TOAST_DURATION_MS = 6500;

export function useToast() {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timerRef = useRef<number | null>(null);

  const dismissToast = useCallback((expectedId?: number) => {
    if (expectedId !== undefined) {
      setToast((current) => (current?.id === expectedId ? null : current));
      return;
    }
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback(
    (
      message: string,
      onUndo?: () => Promise<boolean>,
      action?: ToastAction
    ) => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
      }
      setToast({ id: Date.now(), message, onUndo, action });
      timerRef.current = window.setTimeout(() => {
        setToast(null);
        timerRef.current = null;
      }, DEFAULT_TOAST_DURATION_MS);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  return { toast, showToast, dismissToast };
}

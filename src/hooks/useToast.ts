import React, { useCallback } from 'react';
import { toast as sonnerToast } from 'sonner';
import { X } from 'lucide-react';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

const DEFAULT_TOAST_DURATION_MS = 6500;

export function useToast() {
  const dismissToast = useCallback((toastId?: string | number) => {
    sonnerToast.dismiss(toastId);
  }, []);

  const showToast = useCallback(
    (
      message: string,
      onUndo?: () => Promise<boolean>,
      action?: ToastAction
    ) => {
      sonnerToast.custom(
        (id) =>
          React.createElement(
            'div',
            { className: 'cozy-sonner-toast', role: 'status', 'aria-live': 'polite' },
            React.createElement('span', { className: 'cozy-sonner-msg' }, message),
            React.createElement(
              'div',
              { className: 'cozy-toast-actions' },
              action
                ? React.createElement(
                    'button',
                    {
                      type: 'button',
                      className: 'cozy-toast-undo',
                      onClick: () => {
                        action.onClick();
                        sonnerToast.dismiss(id);
                      },
                    },
                    action.label
                  )
                : null,
              onUndo
                ? React.createElement(
                    'button',
                    {
                      type: 'button',
                      className: 'cozy-toast-undo',
                      onClick: async () => {
                        if (await onUndo()) {
                          sonnerToast.dismiss(id);
                        }
                      },
                    },
                    'Undo'
                  )
                : null,
              React.createElement(
                'button',
                {
                  type: 'button',
                  className: 'cozy-toast-close',
                  'aria-label': 'Dismiss notification',
                  onClick: () => sonnerToast.dismiss(id),
                },
                React.createElement(X, { size: 14 })
              )
            )
          ),
        {
          duration: DEFAULT_TOAST_DURATION_MS,
        }
      );
    },
    []
  );

  return { showToast, dismissToast };
}

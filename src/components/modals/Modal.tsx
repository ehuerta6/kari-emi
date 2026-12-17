import React, { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { Drawer } from 'vaul';
import { X } from 'lucide-react';
import { useMediaQuery } from '../../hooks/useMediaQuery';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'summary:not([tabindex="-1"])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

interface ModalProps {
  title: string;
  titleId: string;
  maxWidth?: number;
  dismissDisabled?: boolean;
  mobileSheet?: boolean;
  onClose: () => void;
  children: React.ReactNode;
}

export const Modal: React.FC<ModalProps> = ({
  title,
  titleId,
  maxWidth = 530,
  dismissDisabled = false,
  mobileSheet = true,
  onClose,
  children,
}) => {
  const isMobile = useMediaQuery('(max-width: 760px)');
  const useSheet = mobileSheet && isMobile;

  const panelRef = useRef<HTMLDivElement | null>(null);
  const dismiss = () => {
    if (!dismissDisabled) onClose();
  };
  const closeRef = useRef(dismiss);

  useEffect(() => {
    closeRef.current = dismiss;
  });

  useEffect(() => {
    if (useSheet) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;

    // Ensure initial focus lands inside the modal dialog
    if (panel && !panel.contains(document.activeElement)) {
      const explicitTarget = panel.querySelector<HTMLElement>('[data-autofocus]');
      const firstFocusable = panel.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
      (explicitTarget ?? firstFocusable ?? panel).focus();
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (e.defaultPrevented) return;
        e.preventDefault();
        closeRef.current();
        return;
      }

      if (e.key === 'Tab' && panel) {
        const focusables = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
          .filter((element) => !element.matches(':disabled') && element.getClientRects().length > 0);
        if (focusables.length === 0) {
          e.preventDefault();
          panel.focus();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;

        if (e.shiftKey) {
          if (!active || active === first || !panel.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else if (!active || active === last || !panel.contains(active)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      previouslyFocused?.focus?.();
    };
  }, [useSheet]);

  if (useSheet) {
    return (
      <Drawer.Root
        open
        dismissible={!dismissDisabled}
        onOpenChange={(open) => {
          if (!open) dismiss();
        }}
      >
        <Drawer.Portal>
          <Drawer.Overlay className="vaul-overlay" />
          <Drawer.Content
            className="vaul-sheet-content"
            aria-labelledby={titleId}
          >
            <div className="vaul-handle-wrap" aria-hidden="true">
              <span className="vaul-handle" />
            </div>
            <div className="modal-header">
              <Drawer.Title id={titleId} className="modal-title">
                {title}
              </Drawer.Title>
              <button
                type="button"
                className="icon-btn"
                onClick={dismiss}
                aria-label="Close"
                disabled={dismissDisabled}
              >
                <X size={18} />
              </button>
            </div>
            <div className="vaul-sheet-scroll">{children}</div>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    );
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={dismiss}
    >
      <motion.div
        ref={panelRef}
        tabIndex={-1}
        className="modal-panel"
        style={{ maxWidth }}
        initial={{ opacity: 0, y: 12, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 420, damping: 32, mass: 0.8 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2 id={titleId} className="modal-title">
            {title}
          </h2>
          <button
            type="button"
            className="icon-btn"
            onClick={dismiss}
            aria-label="Close"
            disabled={dismissDisabled}
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </motion.div>
    </div>
  );
};

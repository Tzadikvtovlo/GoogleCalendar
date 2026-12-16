import { useEffect } from 'react';

export function useModalEscape(
  open: boolean,
  onClose: () => void,
  disabled: boolean = false
): void {
  useEffect(() => {
    if (!open || disabled) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose, disabled]);
}

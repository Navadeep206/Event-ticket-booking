interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  isConfirming?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

function ConfirmDialogActions({
  confirmLabel,
  isConfirming,
  onCancel,
  onConfirm,
}: Pick<ConfirmDialogProps, 'confirmLabel' | 'isConfirming' | 'onCancel' | 'onConfirm'>) {
  return (
    <div className="mt-6 flex flex-wrap justify-end gap-3">
      <button
        type="button" disabled={isConfirming} onClick={onCancel}
        className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
      >
        Cancel
      </button>
      <button
        type="button" disabled={isConfirming} onClick={onConfirm}
        className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
      >
        {isConfirming ? 'Deleting...' : confirmLabel}
      </button>
    </div>
  );
}

export function ConfirmDialog({
  isOpen, title, description, confirmLabel = 'Confirm Delete', isConfirming = false, onCancel, onConfirm,
}: ConfirmDialogProps) {
  if (!isOpen) return null;

  return (
    <div
      role="dialog" aria-modal="true" aria-labelledby="confirm-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <h3 id="confirm-dialog-title" className="text-lg font-bold text-slate-900">{title}</h3>
        <p className="mt-2 text-sm text-slate-600">{description}</p>
        <ConfirmDialogActions
          confirmLabel={confirmLabel} isConfirming={isConfirming} onCancel={onCancel} onConfirm={onConfirm}
        />
      </div>
    </div>
  );
}

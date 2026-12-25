import { useLayoutEffect, useRef } from 'preact/hooks';

export interface Question {
  title: string;
  body: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
}

/** An in-page confirmation step, used instead of the browser's own pop-ups. */
export function ConfirmDialog({ question, onClose }: { question: Question; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const element = dialog.current!;
    const openedFrom = document.activeElement as HTMLElement | null;
    // showModal keeps focus inside the dialog and makes the rest of the page inert.
    if (typeof element.showModal === 'function') element.showModal();
    else element.setAttribute('open', '');
    cancel.current?.focus();
    return () => {
      if (typeof element.close === 'function') element.close();
      // After the page has updated, put focus back somewhere sensible.
      setTimeout(() => {
        if (openedFrom?.isConnected) openedFrom.focus();
        else if (document.activeElement === document.body) {
          document.querySelector<HTMLElement>('h1')?.focus();
        }
      });
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="dialog-title"
      aria-describedby="dialog-body"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <h2 id="dialog-title">{question.title}</h2>
      <p id="dialog-body">{question.body}</p>
      <div class="row end">
        <button type="button" ref={cancel} onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          class={question.danger ? 'danger' : 'primary'}
          onClick={() => {
            question.onConfirm();
            onClose();
          }}
        >
          {question.confirmLabel}
        </button>
      </div>
    </dialog>
  );
}

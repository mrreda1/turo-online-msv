import { createContext, useCallback, useContext, useRef, useState } from 'react';
import Modal from './Modal.jsx';

const Ctx = createContext(null);
export const useConfirm = () => useContext(Ctx);

export function ConfirmProvider({ children }) {
  const [opts, setOpts] = useState(null);
  const resolver = useRef(null);

  const confirm = useCallback(
    (o) => new Promise((resolve) => { resolver.current = resolve; setOpts(o); }),
    []
  );
  const close = (value) => { resolver.current?.(value); resolver.current = null; setOpts(null); };

  return (
    <Ctx.Provider value={confirm}>
      {children}
      {opts && (
        <Modal title={opts.title} onClose={() => close(false)} small>
          <p className="confirm-text">{opts.message}</p>
          <div className="modal-actions">
            <button className="btn" onClick={() => close(false)}>{opts.cancelLabel || 'Cancel'}</button>
            <button className={`btn ${opts.danger ? 'danger-solid' : 'primary'}`} onClick={() => close(true)}>{opts.confirmLabel || 'Confirm'}</button>
          </div>
        </Modal>
      )}
    </Ctx.Provider>
  );
}

import { useSyncExternalStore } from 'react'
import { Trash2, ShieldQuestion } from 'lucide-react'
import { confirmation } from '../../lib/confirmAction'
import { Sheet } from './Sheet'
export function ConfirmationHost() {
  const active = useSyncExternalStore(confirmation.subscribe, confirmation.snapshot)
  return <Sheet open={!!active} title={active?.title || 'Confirm'} onClose={() => confirmation.resolve(false)} footer={<><button className="secondary" onClick={() => confirmation.resolve(false)}>Cancel</button><button className={active?.destructive ? 'primary destructive-button' : 'primary'} onClick={() => confirmation.resolve(true)}>{active?.confirmLabel || 'Continue'}</button></>}>
    <div className="confirm-symbol" aria-hidden="true">{active?.destructive ? <Trash2 size={23} /> : <ShieldQuestion size={23} />}</div><p className="confirm-copy">{active?.description}</p>
  </Sheet>
}

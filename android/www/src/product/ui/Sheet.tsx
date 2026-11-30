import { transitions } from '../../lib/motion'
import { useRef, useId, type ReactNode } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { AnimatePresence, motion } from 'motion/react'
import { X } from 'lucide-react'
import { useBackHandler } from '../../lib/backNavigation'
import { usePageActive } from '../../app/lifecycle/PageActivity'

export function Sheet({
  open,
  onClose,
  title,
  description,
  children,
  side = false,
  footer,
  className = '',
  closeLabel,
}: {
  open: boolean
  onClose(): void
  title: string
  description?: string
  children: ReactNode
  side?: boolean
  footer?: ReactNode
  className?: string
  closeLabel?: string
}) {
  const active = usePageActive()
  const visible = open && active
  useBackHandler(visible, onClose)
  const descriptionId = useId()
  const previousFocus = useRef<HTMLElement | null>(null)
  return (
    <Dialog.Root
      open={visible}
      onOpenChange={(value) => {
        if (!value) onClose()
      }}
    >
      <AnimatePresence>
        {visible && (
          <Dialog.Portal
            forceMount
            container={document.querySelector<HTMLElement>('.overlay-layer')}
          >
            <Dialog.Overlay asChild forceMount>
              <motion.div
                className="modal-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
              />
            </Dialog.Overlay>
            <Dialog.Content
              forceMount
              asChild
              onOpenAutoFocus={() => {
                previousFocus.current =
                  document.activeElement as HTMLElement | null
              }}
              onCloseAutoFocus={(event) => {
                event.preventDefault()
                if (
                  previousFocus.current?.isConnected &&
                  previousFocus.current.getClientRects().length
                )
                  previousFocus.current.focus()
                else
                  document
                    .querySelector<HTMLElement>('.tab-surface:not([hidden])')
                    ?.focus({ preventScroll: true })
              }}
              aria-describedby={description ? descriptionId : undefined}
            >
              <motion.section
                className={`modal-surface glass-chrome ${side ? 'side' : ''} ${className}`}
                initial={side ? { x: -30, opacity: 0 } : { y: 36, opacity: 0 }}
                animate={{ x: 0, y: 0, opacity: 1 }}
                exit={side ? { x: -20, opacity: 0 } : { y: 24, opacity: 0 }}
                transition={transitions.overlay}
              >
                {!side && <span className="modal-handle" aria-hidden="true" />}
                <div className="modal-heading">
                  <Dialog.Title asChild>
                    <h2>{title}</h2>
                  </Dialog.Title>
                  <Dialog.Close asChild>
                    <button
                      className="icon-button"
                      aria-label={closeLabel || `Close ${title}`}
                    >
                      <X size={20} />
                    </button>
                  </Dialog.Close>
                </div>
                {description && (
                  <Dialog.Description
                    id={descriptionId}
                    className="modal-description"
                  >
                    {description}
                  </Dialog.Description>
                )}
                <div className="modal-body">{children}</div>
                {footer && <div className="modal-footer">{footer}</div>}
              </motion.section>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  )
}

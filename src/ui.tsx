import { useRef, useEffect, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { t } from './i18n'
export function Avatar({ name }: { name: string }) {
  return (
    <span className={'avatar hue' + (name.codePointAt(0)! % 4)}>
      {Array.from(name)[0]?.toUpperCase()}
    </span>
  )
}
export function Modal({
  title,
  children,
  close,
}: {
  title: string
  children: ReactNode
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="panel">
        <header>
          <h2 className="wide">{title}</h2>
          <button aria-label={t('close')} className="icon" onClick={close}>
            <X />
          </button>
        </header>
        <div className="stack">{children}</div>
      </div>
    </dialog>
  )
}

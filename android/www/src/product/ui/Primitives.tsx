import { transitions } from '../../lib/motion'
import { motion } from 'motion/react'
import { ArrowLeft, ChevronRight, Sparkles, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

export function PageHeader({ eyebrow, title, description, action, back }: { eyebrow: string; title: string; description?: string; action?: ReactNode; back?: () => void }) {
  return <header className="product-page-header"><div className="product-page-header-top">{back ? <button className="icon-button" aria-label="Back to Settings" onClick={back}><ArrowLeft size={20} /></button> : <p className="eyebrow">{eyebrow}</p>}{action || <span className="brand-mark" aria-hidden="true">a</span>}</div><h1>{title}</h1>{description && <p>{description}</p>}</header>
}
export function IconTile({ icon: Icon, tone = '' }: { icon: LucideIcon; tone?: string }) { return <span className={`icon-tile ${tone}`} aria-hidden="true"><Icon size={20} strokeWidth={1.7} /></span> }
export function EmptyState({ icon: Icon, title, children, compact = false }: { icon: LucideIcon; title: string; children: ReactNode; compact?: boolean }) {
  return <div className={`empty-state ${compact ? 'compact' : ''}`}><IconTile icon={Icon} /><h3>{title}</h3><p>{children}</p></div>
}
export function Switch({ checked, label, disabled, onChange }: { checked: boolean; label: string; disabled?: boolean; onChange(): void }) {
  return <button className="switch" type="button" role="switch" aria-label={label} aria-checked={checked} disabled={disabled} onClick={onChange}><span className="switch-track"><motion.span className="switch-thumb" initial={false} animate={{ x: checked ? 18 : 0 }} transition={transitions.control} /></span></button>
}
export function SettingRow({ icon, tone, title, detail, onClick, trailing }: { icon?: LucideIcon; tone?: string; title: string; detail?: string; onClick?: () => void; trailing?: ReactNode }) {
  const content = <>{icon && <IconTile icon={icon} tone={tone} />}<span className="setting-copy"><b>{title}</b>{detail && <small>{detail}</small>}</span>{trailing || <ChevronRight size={17} aria-hidden="true" />}</>
  return onClick ? <button className="setting-row" onClick={onClick}>{content}</button> : <div className="setting-row">{content}</div>
}
export function AssistantOrb() {
  return <div className="assistant-seal" aria-hidden="true"><svg viewBox="0 0 56 56" width="42" height="42" fill="none"><path d="M28 9c-9 0-16 8-16 18 0 9 6 16 13 16 9 0 12-10 10-17-2-8-10-12-16-8" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" /><path d="M43 16c-7-7-18-4-23 4-5 8-3 18 3 21 8 4 16-2 18-10 2-8-3-15-9-16" stroke="currentColor" strokeOpacity=".6" strokeWidth="2.3" strokeLinecap="round" /></svg><span><Sparkles size={11} /></span></div>
}
export function Segmented({ value, options, onChange, label, id }: { value: string; options: { value: string; label: string; icon?: LucideIcon }[]; onChange(value: string): void; label: string; id: string }) {
  const index = Math.max(0, options.findIndex(option => option.value === value))
  return <div id={id} className="segmented" role="group" aria-label={label} style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}><motion.span className="segmented-active" aria-hidden="true" style={{ width: `calc((100% - 8px) / ${options.length})` }} initial={false} animate={{ x: `${index * 100}%` }} transition={transitions.navigation} />{options.map(option => <button type="button" key={option.value} aria-pressed={value === option.value} onClick={() => onChange(option.value)}>{option.icon && <option.icon size={16} aria-hidden="true" />}{option.label}</button>)}</div>
}

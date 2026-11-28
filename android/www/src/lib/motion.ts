/** Shared timing; no animation is driven by model events or a synthetic progress timer. */
export const transitions = {
  standard: { duration: .24, ease: [.22, 1, .36, 1] as [number, number, number, number] },
  navigation: { type: 'spring' as const, stiffness: 420, damping: 34 },
  overlay: { type: 'spring' as const, stiffness: 390, damping: 35 },
  control: { type: 'spring' as const, stiffness: 500, damping: 32 },
}

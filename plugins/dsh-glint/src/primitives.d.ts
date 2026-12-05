declare module '@deepseek-ai/dsh-client-ui-primitives' {
  import type { ComponentType, ReactNode } from 'react'

  type Glyph = ComponentType<{ size?: number; 'aria-hidden'?: boolean }>
  export const IconNewChatOutlineRegular: Glyph
  export const IconAppsAddOutlineRegular: Glyph
  export const IconFolderCloseRegular: Glyph
  export const IconEllipsisOutlineMedium: Glyph
  export const IconPluginPinwheelOutlineRegular: Glyph
  export const IconSearchOutlineRegular: Glyph
  export const IconClockOutlineRegular: Glyph
  export const IconSettingsOutlineMedium: Glyph
  export const IconUserOutlineRegular: Glyph
  export const IconSettingsOutlineRegular: Glyph
  export const IconChevronRightOutlineRegular: Glyph
  export const IconQueueOutlineRegular: Glyph
  export const IconProjectAddOutlineRegular: Glyph
  export const IconPinOutlineRegular: Glyph
  export const IconSparkleRegular: Glyph

  export const Button: ComponentType<{
    variant: 'outline'; size: 'sm'; icon?: ReactNode; onClick: () => void; children: ReactNode
  }>
  export const Modal: ComponentType<{
    open: boolean; title: string; onClose: () => void; children: ReactNode
  }>
}

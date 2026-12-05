import React from 'react'
import {
  IconChevronRightOutlineRegular, IconClockOutlineRegular, IconFolderCloseRegular,
  IconNewChatOutlineRegular, IconPinOutlineRegular, IconPluginPinwheelOutlineRegular,
  IconProjectAddOutlineRegular, IconQueueOutlineRegular, IconSearchOutlineRegular,
  IconSettingsOutlineRegular, IconSparkleRegular, IconUserOutlineRegular, IconEllipsisOutlineMedium,
} from '@deepseek-ai/dsh-client-ui-primitives'

const glyphs = {
  spark: IconSparkleRegular,
  workspaces: IconFolderCloseRegular,
  sessions: IconClockOutlineRegular,
  new: IconNewChatOutlineRegular,
  search: IconSearchOutlineRegular,
  account: IconEllipsisOutlineMedium,
  more: IconEllipsisOutlineMedium,
  user: IconUserOutlineRegular,
  panels: IconPluginPinwheelOutlineRegular,
  settings: IconSettingsOutlineRegular,
  preferences: IconSettingsOutlineRegular,
  right: IconChevronRightOutlineRegular,
  addWorkspace: IconProjectAddOutlineRegular,
  archive: IconQueueOutlineRegular,
  pin: IconPinOutlineRegular,
}

export function Icon({ name, size }: { name: keyof typeof glyphs, size?: number }): React.ReactNode {
  const Glyph = glyphs[name]
  return <Glyph size={size ?? (name === 'account' || name === 'more' ? 14 : 18)} aria-hidden />
}

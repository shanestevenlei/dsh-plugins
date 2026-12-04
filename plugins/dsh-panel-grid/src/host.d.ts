declare module '@deepseek-ai/dsh-client-ui-primitives' {
  import type { ComponentType, ReactElement, ReactNode } from 'react';

  export const Tooltip: ComponentType<{
    label: string;
    delayMs: number;
    disabled: boolean;
    portal: boolean;
    children: ReactElement;
  }>;
  export const Menu: ComponentType<{
    anchor: ReactElement;
    open: boolean;
    onClose: () => void;
    portal: boolean;
    autoFocus: boolean;
    items: readonly { id: string; label: string; icon: ReactNode }[];
    onSelect: () => void;
  }>;
  export const IconPinFillRegular: ComponentType<{ size: number; 'aria-hidden': boolean }>;
  export function focusWithoutRing(element: HTMLElement): void;
}

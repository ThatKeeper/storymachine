// src/ui/events/bindViewEvents.js
import { endPointer } from './endPointer';
import { onKeyDown } from './onKeyDown';
import { onPointerDown } from './onPointerDown';
import { onPointerMove } from './onPointerMove';
import { onPointerUp } from './onPointerUp';
import { onVisibilityChange } from './onVisibilityChange';
import { onWheel } from './onWheel';
import { setTouchHint } from './setTouchHint';
import { fitToWindow } from '@/features/navigation';
import { dom } from '@/state';
import { root } from '@/utils';

/** Registra los eventos de la vista del mapa. */
export function bindViewEvents() {
  dom.view.addEventListener('wheel', onWheel, { passive: false });
  dom.view.addEventListener('pointerdown', onPointerDown);
  dom.view.addEventListener('pointermove', onPointerMove);
  dom.view.addEventListener('pointerup', onPointerUp);
  dom.view.addEventListener('pointercancel', endPointer);
  // Se adelanta a los atajos de la aplicación, y solo mientras el mapa está a la vista.
  addEventListener('keydown', (e) => { if (root.isConnected && !document.querySelector('dialog[open]')) onKeyDown(e); }, true);
  new ResizeObserver(() => { if (root.isConnected && dom.view.clientWidth) fitToWindow(); }).observe(dom.view);
  document.addEventListener('visibilitychange', onVisibilityChange);
  setTouchHint();
}

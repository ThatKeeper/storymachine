// src/ui/controls/bindFullscreenButton.js
import { byId, root } from '@/utils';

/** Conecta el botón de pantalla completa. */
export function bindFullscreenButton() {
  const fs = byId('fs');
  if (!root.requestFullscreen) fs.hidden = true;
  fs.onclick = () => {
    document.fullscreenElement
      ? document.exitFullscreen()
      : root.requestFullscreen().catch(() => {});
  };
}

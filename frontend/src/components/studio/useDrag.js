// Lets people pick up words on the canvas with a mouse or a finger.
// A finger on words moves them; a finger anywhere else still scrolls the page.
import { useEffect, useRef } from 'react';

export function useDrag(canvasRef, boxes, handlers) {
  const latest = useRef(handlers);
  latest.current = handlers;

  useEffect(() => {
    const canvas = canvasRef.current;
    let held = null;
    const at = (e) => {
      const r = canvas.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / r.width) * canvas.width, y: ((e.clientY - r.top) / r.height) * canvas.height };
    };
    const find = (p) => [...(boxes.current || [])].reverse().find((b) => p.x >= b.x - 12 && p.x <= b.x + b.w + 12 && p.y >= b.y - 12 && p.y <= b.y + b.h + 12);
    const on = {
      touchstart: (e) => { if (find(at(e.touches[0]))) e.preventDefault(); },
      pointerdown: (e) => {
        const p = at(e);
        const box = find(p);
        held = box && { id: box.id, last: p };
        latest.current.onPick?.(box?.id || null);
        if (box) canvas.setPointerCapture(e.pointerId);
      },
      pointermove: (e) => {
        const p = at(e);
        if (!held) { canvas.style.cursor = find(p) ? 'move' : 'default'; return; }
        latest.current.onMove(held.id, (p.x - held.last.x) / canvas.width, (p.y - held.last.y) / canvas.height);
        held.last = p;
      },
      pointerup: () => { held = null; },
      pointercancel: () => { held = null; },
    };
    Object.entries(on).forEach(([name, fn]) => canvas.addEventListener(name, fn, { passive: false }));
    return () => Object.entries(on).forEach(([name, fn]) => canvas.removeEventListener(name, fn));
  }, [canvasRef, boxes]);
}

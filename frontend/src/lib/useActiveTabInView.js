import { useEffect } from 'react';

/** On narrow screens the tab row scrolls sideways, so bring the open tab into view. */
export function useActiveTabInView(activeTab, ready = true) {
  useEffect(() => {
    if (!ready) return;
    const tab = document.querySelector('[data-tab-row] [aria-current="page"]');
    const row = tab?.closest('[data-tab-row]');
    if (row && row.scrollWidth > row.clientWidth) {
      row.scrollLeft += tab.getBoundingClientRect().left - row.getBoundingClientRect().left - 24;
    }
  }, [activeTab, ready]);
}

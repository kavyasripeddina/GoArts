// Loads support requests and keeps them fresh while the page is visible.
import { useCallback, useEffect, useRef, useState } from 'react';

const POLL_MS = 10000;

export function useTickets(fetcher) {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const turn = ++latest.current;
    try {
      const res = await fetcher();
      if (turn !== latest.current) return; // a newer answer or a change made here wins
      setData(res.data);
      setFailed(false);
    } catch {
      if (turn === latest.current) setFailed(true);
    }
  }, [fetcher]);

  useEffect(() => {
    load();
    const timer = setInterval(() => { if (!document.hidden) load(); }, POLL_MS);
    return () => { clearInterval(timer); latest.current += 1; };
  }, [load]);

  return { data, failed, load };
}

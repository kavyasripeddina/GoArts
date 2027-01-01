// GoArts AI - What the signed-in account may make, and its own bookings or artists to start from
import { useEffect, useState } from 'react';
import { useAuth } from '../../context/useAuth';
import { aiAPI } from '../../lib/api';

export function useStudio() {
  const { user, loading: signingIn } = useAuth();
  const [state, setState] = useState({ loading: true });

  useEffect(() => {
    if (signingIn) return undefined;
    let current = true;
    Promise.all([aiAPI.studio(), user ? aiAPI.myMembership() : { data: null }])
      .then(([studio, plan]) => {
        if (current) setState({ loading: false, ...studio.data, open: user?.role === 'admin' || Boolean(plan.data?.isElite) });
      })
      .catch(() => { if (current) setState({ loading: false, failed: true }); });
    return () => { current = false; };
  }, [user?.id, signingIn]);

  return { user, ...state, loading: signingIn || state.loading };
}

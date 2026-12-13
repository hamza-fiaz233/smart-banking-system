import { useCallback, useEffect, useRef, useState } from 'react';
import api, { apiError } from '../api/client';

/** useFetch('/my/accounts', { params }) -> { data, loading, error, reload } */
export default function useFetch(url, { params, enabled = true } = {}) {
  const [state, setState] = useState({ data: null, loading: enabled, error: null });
  const key = JSON.stringify([url, params]);
  const seq = useRef(0);
  const load = useCallback(async () => {
    if (!enabled || !url) return;
    const my = ++seq.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const r = await api.get(url, { params });
      if (my === seq.current) setState({ data: r.data, loading: false, error: null });
    } catch (e) {
      if (my === seq.current) setState({ data: null, loading: false, error: apiError(e).message });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);
  useEffect(() => { load(); }, [load]);
  return { ...state, reload: load };
}

import { useCallback, useEffect, useState } from 'react';

/**
 * Carga datos al montar la pantalla.
 *   const { data, loading, error, reload } = useAsync(() => eventsApi.list(), []);
 */
export function useAsync(fn, deps) {
  const [state, setState] = useState({ data: null, loading: true, error: null });

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fn, deps);

  const reload = useCallback(() => {
    let active = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    run().then(
      (data) => active && setState({ data, loading: false, error: null }),
      (error) => active && setState({ data: null, loading: false, error }),
    );
    return () => {
      active = false;
    };
  }, [run]);

  useEffect(() => reload(), [reload]);

  return { ...state, reload };
}

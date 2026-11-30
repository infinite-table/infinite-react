import { useEffect, useRef } from 'react';

import type { DevToolsHookFn } from '../types/DevTools';
import {
  disconnectFromDevTools,
  getDevToolsHookFn,
  onDevToolsHookFn,
  warnIfDevToolsCssNotLoaded,
} from '../utils/devToolsConnection';
import { useInfiniteTableSelector } from './useInfiniteTableSelector';

// The extension side (the global hook, the messages) is framework-neutral, in
// utils/devToolsConnection.ts; the Vue and Angular roots connect from
// controller/rootEffects.ts.

export function useDebugMode() {
  const { getState, getDataSourceState, dataSourceActions } =
    useInfiniteTableSelector((ctx) => {
      return {
        getState: ctx.getState,
        getDataSourceState: ctx.getDataSourceState,
        dataSourceActions: ctx.dataSourceActions,
      };
    });

  const state = getState();
  const { domRef, debugId } = state;

  if (debugId) {
    warnIfDevToolsCssNotLoaded(debugId, domRef.current);
  }

  useEffect(() => {
    const dataSourceState = getDataSourceState();
    if (dataSourceState.debugId !== debugId) {
      dataSourceActions.debugId = debugId;
    }
  }, [debugId]);

  return useDevTools();
}

export function useDevTools() {
  const {
    getState,
    getComputed,
    getDataSourceState,
    dataSourceActions,
    actions,
    dataSourceApi,
    api,
  } = useInfiniteTableSelector((ctx) => {
    return {
      getState: ctx.getState,
      getComputed: ctx.getComputed,
      getDataSourceState: ctx.getDataSourceState,
      dataSourceActions: ctx.dataSourceActions,
      actions: ctx.actions,
      dataSourceApi: ctx.dataSourceApi,
      api: ctx.api,
    };
  });

  const state = getState();

  const debugId = state.debugId;

  const debugIdRef = useRef(debugId);
  debugIdRef.current = debugId;

  useEffect(() => {
    const debugId = debugIdRef.current;
    if (!debugId) {
      return;
    }

    const withHookFn = (hookFn: DevToolsHookFn) => {
      hookFn(debugId, {
        getState,
        getDataSourceState,
        getComputed,
        dataSourceActions,
        actions,
        api,
        dataSourceApi,
      });
    };

    // on mount, check if hook fn already exists

    const hookFn = getDevToolsHookFn();
    if (hookFn) {
      // hook fn already exists, so we can call it immediately
      withHookFn(hookFn);
      // and no need to further listen for changes
      return;
    }

    // otherwise wait for devtools hook fn to be setup (and call it)
    return onDevToolsHookFn(withHookFn);
  }, []);

  // also call it after any render
  useEffect(() => {
    const debugId = debugIdRef.current;
    if (!debugId) {
      return;
    }

    const hookFn = getDevToolsHookFn();

    if (hookFn) {
      hookFn(debugId, {
        getState,
        getDataSourceState,
        getComputed,
        dataSourceActions,
        actions,
        api,
        dataSourceApi,
      });
    }
  });

  useEffect(() => {
    if (!debugId) {
      return;
    }

    return () => {
      disconnectFromDevTools(debugId);
    };
  }, [debugId]);

  return debugId;
}

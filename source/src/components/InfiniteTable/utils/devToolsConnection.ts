/**
 * The page side of the Infinite Table DevTools extension, for every UI
 * framework: the global hook the extension's content script talks to, the
 * messages it sends (`DEVTOOLS_MESSAGES`) and the grid snapshots posted back.
 *
 * A grid with a `debugId` connects with `connectToDevTools` - React from
 * hooks/useDebugMode.ts, Vue and Angular from controller/rootEffects.ts.
 */
import { once } from '../../../utils/DeepMap/once';
import type { DebugTimingKey } from '../../DataSource';

import { debug } from '../../../utils/debugPackage';
import { stripVar } from '../../../utils/stripVar';

import { CSS_LOADED_VALUE, ThemeVars } from '../vars.css';
import {
  DataSourceDebugWarningKey,
  ErrorCodeKey,
  DebugWarningPayload,
  DevToolsDataSourceOverrides,
  DevToolsHookFn,
  DevToolsHookFnOptions,
  DevToolsHostPageMessage,
  DevToolsInfiniteOverrides,
  InfiniteTableDebugWarningKey,
} from '../types/DevTools';

import { buildSubscriptionCallback } from '../../utils/buildSubscriptionCallback';
import {
  InfiniteTablePropColumnVisibility,
  InfiniteTablePropGroupRenderStrategy,
} from '../types/InfiniteTableProps';
import {
  DEV_TOOLS_INFINITE_OVERRIDES,
  DEV_TOOLS_DATASOURCE_OVERRIDES,
  DEV_TOOLS_INFINITE_INITIALS,
  DEV_TOOLS_DATASOURCE_INITIALS,
  DEV_TOOLS_CSS_VAR_OVERRIDES,
} from '../../../DEV_TOOLS_OVERRIDES';

import {
  deleteInstanceFromDevTools,
  INSTANCES,
  logDevToolsWarning,
  setDevToolDataSourcePropertyOverride,
  setDevToolInfinitePropertyOverride,
  updateDevToolsForInstance,
} from '../../../utils/debugModeUtils';
import { readThemeVars } from '../../../utils/themeVarsUtils';
import type { DevWarningCode } from '../../../devChecks/devWarning';
import {
  DevToolsOverlay,
  DevToolsOverlayBg,
  DevToolsOverlayText,
} from '../hooks/debugModeDevToolsOverlay.css';

const cssFileLoadedVarName = stripVar(ThemeVars.loaded);

/**
 * The development warnings about grids with a `debugId`, by `debugId`, for
 * the Warnings section of the grid in the extension. Kept from the start of
 * the page, so a grid shows the ones from before the extension connected.
 */
const DEV_WARNINGS_FOR_DEVTOOLS = /* @__PURE__ */ new Map<
  string,
  Map<DevWarningCode, DebugWarningPayload>
>();

if (__DEV_CHECKS__) {
  // devChecks/devWarning.ts: IT:DebugID=<debugId>:DevWarning:<code>
  debug.onLogIntent('IT:*:DevWarning:*', (intent) => {
    const parts = intent.channel.split(':');
    const debugId = parts
      .find((part) => part.startsWith('DebugID='))
      ?.slice('DebugID='.length);
    if (!debugId || debugId === 'undefined') {
      return;
    }
    const code = parts[parts.length - 1] as DevWarningCode;
    let warnings = DEV_WARNINGS_FOR_DEVTOOLS.get(debugId);
    if (!warnings) {
      warnings = new Map();
      DEV_WARNINGS_FOR_DEVTOOLS.set(debugId, warnings);
    }
    warnings.set(code, {
      code,
      message: intent.args[0],
      // a failure, not a mistake
      type: code === 'DS013' ? 'error' : 'warning',
      status: 'new',
      debugId,
    });
    // a grid that isn't connected yet sends them when it connects
    if (INSTANCES.has(debugId)) {
      // some warnings are found while a component renders: update after it
      queueMicrotask(() => updateDevToolsForInstance(debugId));
    }
  });
}
const messageBase = {
  source: 'infinite-table-page',
  target: 'infinite-table-devtools-background',
} as const;

function buildMessageForExtension(
  params: {
    type: Exclude<DevToolsHostPageMessage['type'], 'log'>;
    debugId: string;
  },
  options: DevToolsHookFnOptions | null,
): DevToolsHostPageMessage {
  const { type, debugId } = params;

  if (type === 'unmount') {
    return {
      ...messageBase,
      url: getPageUrlOfWindow(),
      type,
      payload: {
        debugId,
      },
    };
  }

  const opts = options!;
  const computedValues = opts.getComputed();
  const dataSourceState = opts.getDataSourceState();
  const state = opts.getState();

  const message: DevToolsHostPageMessage = {
    ...messageBase,
    url: getPageUrlOfWindow(),
    type,
    payload: {
      debugId,
      columnVisibility: state.columnVisibility,
      columnOrder: computedValues.computedColumnOrder,
      visibleColumnIds: computedValues.computedVisibleColumns.map((c) => c.id),
      selectionMode: dataSourceState.selectionMode,
      columns: Object.fromEntries(
        computedValues.computedVisibleColumns.map((c) => [
          c.id,
          {
            field: c.field,
            dataType: c.computedDataType,
            sortType: c.computedSortType,
            filtered: c.computedFiltered,
            sorted: c.computedSorted,
            width: c.computedWidth,
          },
        ]),
      ),
      groupRenderStrategy: state.groupRenderStrategy,
      groupBy: dataSourceState.groupBy.map((g) =>
        g.field ? `${g.field}` : '<fn>',
      ),
      sortInfo: (dataSourceState.sortInfo || [])
        .filter((sortInfo) => typeof sortInfo.field === 'string')
        .map((s) => {
          return {
            field: `${s.field as string}`,
            dir: s.dir,
            type: Array.isArray(s.type) ? s.type[0] : s.type ?? 'string',
          };
        }),
      multiSort: dataSourceState.multiSort,
      devToolsDetected: state.devToolsDetected,
      debugTimings: Object.fromEntries(dataSourceState.debugTimings) as Record<
        DebugTimingKey,
        number
      >,
      debugWarnings: {
        ...(Object.fromEntries(dataSourceState.debugWarnings) as Record<
          ErrorCodeKey,
          DebugWarningPayload
        >),
        ...(Object.fromEntries(state.debugWarnings) as Record<
          ErrorCodeKey,
          DebugWarningPayload
        >),
        ...(__DEV_CHECKS__
          ? Object.fromEntries(DEV_WARNINGS_FOR_DEVTOOLS.get(debugId) ?? [])
          : null),
      },
      themeVars: readThemeVars(state.domRef.current),
      themeVarOverrides: {
        ...(DEV_TOOLS_CSS_VAR_OVERRIDES.get(debugId) || {}),
      },
    },
  };

  return message;
}
const getPageUrlOfWindow = once(function () {
  const url = new URL(window.location.href);
  return url.origin + url.pathname;
});

function postMessage(message: DevToolsHostPageMessage) {
  window.postMessage(message);
}

const setupHook = once<any, DevToolsHookFn>(() => {
  console.log('Infinite Table DevTools detected!');

  const hookFn: DevToolsHookFn = (
    debugId: string,
    options: null | DevToolsHookFnOptions,
  ) => {
    if (options) {
      INSTANCES.set(debugId, options);
      const { devToolsDetected } = options.getState();

      if (!devToolsDetected) {
        options.actions.devToolsDetected = true;
      }
      const dataSourceState = options.getDataSourceState();
      if (dataSourceState.debugId !== debugId) {
        options.dataSourceActions.debugId = debugId;
      }
      if (!dataSourceState.devToolsDetected) {
        options.dataSourceActions.devToolsDetected = true;
      }

      window.postMessage(
        buildMessageForExtension({ type: 'update', debugId }, options),
      );
    } else {
      deleteInstanceFromDevTools(debugId);
      window.postMessage(
        buildMessageForExtension({ type: 'unmount', debugId }, null),
      );
    }
  };

  (window as any).__INFINITE_TABLE_DEVTOOLS_HOOK__ = hookFn;

  debug.onLogIntent('IT:*', (options) => {
    postMessage({
      ...messageBase,
      url: getPageUrlOfWindow(),
      type: 'log',
      payload: {
        debugId: undefined,
        channel: moveDebugIdFirst(options.channel),
        color: options.color,
        args: options.args.map((arg) => {
          if (typeof arg === 'object' && arg !== null) {
            let str = '';
            try {
              str = JSON.stringify(arg);
            } catch (e) {
              console.error(
                `Cannot stringify arg in global log interceptor`,
                arg,
              );
            }
            return str;
          }
          return String(arg);
        }),
        timestamp: options.timestamp,
      },
    });
  });

  return hookFn;
});
/**
 * The extension finds the grid of a message by the "DebugID=<id>" its channel
 * starts with, and drops the messages without one. In the channels of Infinite
 * Table it comes after "IT:" (`IT:DebugID=<id>:DataSource`, since 7.2.3), so
 * it is moved to the front.
 */
function moveDebugIdFirst(channel: string) {
  const parts = channel.split(':');
  const index = parts.findIndex((part) => part.startsWith('DebugID='));
  if (index > 0) {
    parts.unshift(...parts.splice(index, 1));
  }
  return parts.join(':');
}

const HOOK_FN_SETUP_CALLBACK = buildSubscriptionCallback<DevToolsHookFn>();

const DEVTOOLS_MESSAGES = {
  revertAll: (payload: { debugId: string }) => {
    const instance = INSTANCES.get(payload.debugId);
    if (instance) {
      const infiniteInitials = DEV_TOOLS_INFINITE_INITIALS.get(payload.debugId);

      DEV_TOOLS_INFINITE_INITIALS.delete(payload.debugId);
      DEV_TOOLS_INFINITE_OVERRIDES.delete(payload.debugId);

      if (infiniteInitials) {
        Object.keys(infiniteInitials).forEach((key) => {
          //@ts-ignore
          instance.actions[key] = infiniteInitials[key];
          //@ts-ignore
          delete infiniteInitials[key];
        });
      }

      const dataSourceInitials = DEV_TOOLS_DATASOURCE_INITIALS.get(
        payload.debugId,
      );

      DEV_TOOLS_DATASOURCE_INITIALS.delete(payload.debugId);
      DEV_TOOLS_DATASOURCE_OVERRIDES.delete(payload.debugId);
      if (dataSourceInitials) {
        Object.keys(dataSourceInitials).forEach((key) => {
          //@ts-ignore
          instance.dataSourceActions[key] = dataSourceInitials[key];
          //@ts-ignore
          delete dataSourceInitials[key];
        });
      }
    }
  },
  revertProperty: (payload: {
    property:
      | keyof DevToolsDataSourceOverrides
      | keyof DevToolsInfiniteOverrides;
    debugId: string;
  }) => {
    const instance = INSTANCES.get(payload.debugId);
    if (instance) {
      const property = payload.property;
      const infiniteOverrides = DEV_TOOLS_INFINITE_OVERRIDES.get(
        payload.debugId,
      );
      const infiniteInitials = DEV_TOOLS_INFINITE_INITIALS.get(payload.debugId);
      const dataSourceOverrides = DEV_TOOLS_DATASOURCE_OVERRIDES.get(
        payload.debugId,
      );
      const dataSourceInitials = DEV_TOOLS_DATASOURCE_INITIALS.get(
        payload.debugId,
      );

      const infiniteStateProp = property as keyof DevToolsInfiniteOverrides;
      if (
        infiniteInitials &&
        infiniteOverrides &&
        infiniteOverrides[infiniteStateProp] !== undefined
      ) {
        delete infiniteOverrides[infiniteStateProp];
        // @ts-ignore
        instance.actions[infiniteStateProp] =
          infiniteInitials[infiniteStateProp];

        delete infiniteInitials[infiniteStateProp];
      }

      const dataSourceStateProp = property as keyof DevToolsDataSourceOverrides;
      if (
        dataSourceInitials &&
        dataSourceOverrides &&
        dataSourceOverrides[dataSourceStateProp] !== undefined
      ) {
        const dataSourceInitials =
          DEV_TOOLS_DATASOURCE_INITIALS.get(payload.debugId) || {};

        delete dataSourceOverrides[dataSourceStateProp];

        // @ts-ignore
        instance.dataSourceActions[dataSourceStateProp] =
          dataSourceInitials[dataSourceStateProp];

        delete dataSourceInitials[dataSourceStateProp];
      }
    }
  },

  discardWarning: (payload: { warning: ErrorCodeKey; debugId: string }) => {
    const instance = INSTANCES.get(payload.debugId);

    if (
      __DEV_CHECKS__ &&
      instance &&
      DEV_WARNINGS_FOR_DEVTOOLS.get(payload.debugId)?.delete(
        payload.warning as DevWarningCode,
      )
    ) {
      updateDevToolsForInstance(payload.debugId);
    }

    if (instance) {
      const dsWarningKey = payload.warning as DataSourceDebugWarningKey;

      const dsWarnings = instance.getDataSourceState().debugWarnings;
      const obj = dsWarnings.get(dsWarningKey);

      if (obj) {
        // obj.status = 'discarded';
        dsWarnings.delete(dsWarningKey);
        updateDevToolsForInstance(payload.debugId);
      } else {
        const itWarningKey = payload.warning as InfiniteTableDebugWarningKey;
        const infiniteWarnings = instance.getState().debugWarnings;
        const obj = infiniteWarnings.get(itWarningKey);
        if (obj) {
          // obj.status = 'discarded';
          infiniteWarnings.delete(itWarningKey);
          updateDevToolsForInstance(payload.debugId);
        }
      }
    }
  },
  discardAllWarnings: (payload: { debugId: string }) => {
    const instance = INSTANCES.get(payload.debugId);
    if (instance) {
      if (__DEV_CHECKS__) {
        DEV_WARNINGS_FOR_DEVTOOLS.delete(payload.debugId);
      }
      instance.getDataSourceState().debugWarnings.clear();
      instance.getState().debugWarnings.clear();
      updateDevToolsForInstance(payload.debugId);
    }
  },
  setColumnVisibility: (payload: {
    columnVisibility: InfiniteTablePropColumnVisibility;
    debugId: string;
  }) => {
    setDevToolInfinitePropertyOverride(
      payload.debugId,
      'columnVisibility',
      payload.columnVisibility,
    );
  },
  setGroupBy: (payload: { groupBy: { field: string }[]; debugId: string }) => {
    setDevToolDataSourcePropertyOverride(
      payload.debugId,
      'groupBy',
      payload.groupBy,
    );
  },
  setGroupRenderStrategy: (payload: {
    groupRenderStrategy: InfiniteTablePropGroupRenderStrategy;
    debugId: string;
  }) => {
    setDevToolInfinitePropertyOverride(
      payload.debugId,
      'groupRenderStrategy',
      payload.groupRenderStrategy,
    );
  },
  setSortInfo: (payload: {
    sortInfo: { field: string; dir: 1 | -1 }[];
    debugId: string;
  }) => {
    setDevToolDataSourcePropertyOverride(
      payload.debugId,
      'sortInfo',
      payload.sortInfo,
    );
  },
  setMultiSort: (payload: { multiSort: boolean; debugId: string }) => {
    setDevToolDataSourcePropertyOverride(
      payload.debugId,
      'multiSort',
      payload.multiSort,
    );
  },
  setCssVar: (payload: { debugId: string; name: string; value: string }) => {
    const instance = INSTANCES.get(payload.debugId);
    const domNode = instance?.getState().domRef.current;

    if (!instance || !domNode || !payload.name?.startsWith('--infinite-')) {
      return;
    }

    domNode.style.setProperty(payload.name, payload.value);

    DEV_TOOLS_CSS_VAR_OVERRIDES.set(payload.debugId, {
      ...(DEV_TOOLS_CSS_VAR_OVERRIDES.get(payload.debugId) || {}),
      [payload.name]: payload.value,
    });

    updateDevToolsForInstance(payload.debugId);
  },
  revertCssVar: (payload: { debugId: string; name: string }) => {
    const instance = INSTANCES.get(payload.debugId);
    const domNode = instance?.getState().domRef.current;

    if (!instance || !domNode) {
      return;
    }

    domNode.style.removeProperty(payload.name);

    const overrides = {
      ...(DEV_TOOLS_CSS_VAR_OVERRIDES.get(payload.debugId) || {}),
    };
    delete overrides[payload.name];
    DEV_TOOLS_CSS_VAR_OVERRIDES.set(payload.debugId, overrides);

    updateDevToolsForInstance(payload.debugId);
  },
  revertAllCssVars: (payload: { debugId: string }) => {
    const instance = INSTANCES.get(payload.debugId);
    const domNode = instance?.getState().domRef.current;

    if (!instance || !domNode) {
      return;
    }

    const overrides = DEV_TOOLS_CSS_VAR_OVERRIDES.get(payload.debugId) || {};
    Object.keys(overrides).forEach((name) => {
      domNode.style.removeProperty(name);
    });
    DEV_TOOLS_CSS_VAR_OVERRIDES.delete(payload.debugId);

    updateDevToolsForInstance(payload.debugId);
  },
  highlight: (payload: { debugId: string }) => {
    const instance = INSTANCES.get(payload.debugId);
    if (instance) {
      const domNode = instance.getState().domRef.current;

      if (domNode) {
        const rect = domNode.getBoundingClientRect();

        let overlay = document.querySelector(
          `.${DevToolsOverlay.classNames.base}`,
        ) as HTMLElement;

        if (!overlay) {
          overlay = document.createElement('div');
          overlay.classList.add(DevToolsOverlay.classNames.base);

          overlay.innerHTML = [
            `<div class="${DevToolsOverlayText}"></div>`,
            `<div class="${DevToolsOverlayBg}"></div>`,
          ].join('');
          document.body.appendChild(overlay);
        }
        let textDiv = overlay.firstElementChild!;

        if (overlay) {
          // First set the position and size
          overlay.style.left = `${rect.left}px`;
          overlay.style.top = `${rect.top}px`;
          overlay.style.width = `${rect.width}px`;
          overlay.style.height = `${rect.height}px`;

          textDiv.innerHTML = payload.debugId;

          const overlayBg = overlay.lastElementChild as HTMLElement;

          // Force a reflow to ensure the initial styles are applied
          // overlay.offsetHeight;

          // Remove the active class after the animation ends
          const handleAnimationEnd = () => {
            overlay.classList.remove(
              DevToolsOverlay.classNames.variants.active.true,
            );
            // Remove the listener
            overlayBg.removeEventListener('animationend', handleAnimationEnd);
          };

          overlayBg.addEventListener('animationend', handleAnimationEnd);

          // Add the active class to trigger the show animation
          overlay.classList.add(
            DevToolsOverlay.classNames.variants.active.true,
          );
        }
      }
    }
  },
};

function listenForDevTools() {
  if (typeof window !== 'undefined') {
    window.addEventListener('message', (event) => {
      if (
        event &&
        event.data &&
        typeof event.data.source === 'string' &&
        typeof event.data.target === 'string' &&
        event.data.target === 'infinite-table-page' &&
        event.data.source.startsWith('infinite-table-devtools-contentscript')
      ) {
        if (!(window as any).__INFINITE_TABLE_DEVTOOLS_HOOK__) {
          setupHook();

          // notify others that the hook fn is ready and can be used
          HOOK_FN_SETUP_CALLBACK(
            (window as any).__INFINITE_TABLE_DEVTOOLS_HOOK__,
          );
        }

        if (typeof event.data.type === 'string') {
          const eventType = event.data.type as keyof typeof DEVTOOLS_MESSAGES;
          const fn = DEVTOOLS_MESSAGES[eventType];
          if (fn) {
            fn(event.data.payload);
          }
        }
      }
    });
  }
}

listenForDevTools();

/**
 * Warns (in the devtools, once) when the grid's CSS file isn't loaded.
 */
export function warnIfDevToolsCssNotLoaded(
  debugId: string,
  domNode: HTMLElement | null | undefined,
) {
  if (!domNode) {
    return;
  }
  const value =
    getComputedStyle(domNode).getPropertyValue(cssFileLoadedVarName);

  if (value !== `${CSS_LOADED_VALUE}`) {
    logDevToolsWarning({
      debugId,
      key: 'CSS001',
    });
  }
}

/** The hook fn, once the extension has shown up on the page. */
export function getDevToolsHookFn(): DevToolsHookFn | null {
  return HOOK_FN_SETUP_CALLBACK.get();
}

/** Calls `fn` when the extension shows up; returns the unsubscribe fn. */
export function onDevToolsHookFn(fn: (hookFn: DevToolsHookFn) => void) {
  return HOOK_FN_SETUP_CALLBACK.onChange((hookFn) => {
    if (hookFn) {
      fn(hookFn);
    }
  });
}

/** Tells the extension the grid with this `debugId` is gone. */
export function disconnectFromDevTools(debugId: string) {
  const devtoolsHookFn = (globalThis as any)
    .__INFINITE_TABLE_DEVTOOLS_HOOK__ as DevToolsHookFn | undefined;

  if (devtoolsHookFn) {
    devtoolsHookFn(debugId, null);
  }
}

export type DevToolsConnection = {
  /** sends the grid's current state to the extension (if it's there) */
  update: () => void;
  /** the grid is gone (or its `debugId` changed) */
  disconnect: () => void;
};

/**
 * Connects one grid to the extension: right away when the extension is on
 * the page, otherwise as soon as it shows up. Call `update()` after every
 * change of the grid (React: after every render) and `disconnect()` when
 * the grid is destroyed.
 */
export function connectToDevTools(
  debugId: string,
  options: DevToolsHookFnOptions,
): DevToolsConnection {
  let unsubscribe: VoidFunction | undefined;

  const hookFn = getDevToolsHookFn();
  if (hookFn) {
    hookFn(debugId, options);
  } else {
    unsubscribe = onDevToolsHookFn((hookFn) => hookFn(debugId, options));
  }

  return {
    update: () => {
      getDevToolsHookFn()?.(debugId, options);
    },
    disconnect: () => {
      unsubscribe?.();
      unsubscribe = undefined;
      disconnectFromDevTools(debugId);
    },
  };
}

/**
 * Vue adapter for the managed component state system.
 *
 * All framework-free logic (controlled/uncontrolled resolution, reducer body,
 * generated action setters, prop-diff) lives in ./managedComponentState.ts —
 * the exact same functions the React adapter (./index.tsx) delegates to.
 * This file owns Vue scheduling: shallowRef state, watch-based prop diffing,
 * provide/inject context.
 *
 * Semantics contract (kept in sync with the React adapter, pinned by
 * buildManagedComponent.jestspec.tsx / buildManagedComponentVue.jestspec.ts):
 * - a prop is controlled iff present (value !== undefined); uncontrolled
 *   reads `default${Prop}` at init
 * - setters on controlled props skip the state write but still fire the
 *   callback; interceptActions can veto the callback; mappedCallbacks remap
 *   name and params; the callback receives the RAW value, state receives the
 *   forwardFn-transformed value
 * - same-value setter calls are NOT skipped
 * - props read inside mapPropsToState are tracked; changing them re-derives
 * - prop-diff iterates the union of prev+current keys (defined -> undefined
 *   transitions detected), skips `children`, fires onPropChange/onPropsChange
 *   after the dispatch
 * - parent-state changes re-run the reducer, guarded against double dispatch
 *   when the same flush already dispatched a prop update
 */
import {
  getCurrentInstance,
  inject,
  isRef,
  onBeforeUnmount,
  provide,
  shallowRef,
  unref,
  watch,
} from 'vue';
import type { InjectionKey, ShallowRef } from 'vue';

import {
  initManagedState,
  managedComponentReducer,
  createGeneratedActions,
  applyPropsDiff,
  notifyChange as defaultNotifyChange,
  ForwardPropsToStateFnResult,
  ManagedComponentConfig,
  NotifyChangeFn,
} from './managedComponentState';

import { ComponentStateActions } from './types';

export type VueManagedComponentContextValue<COMPONENT_STATE, ACTIONS_TYPE> = {
  /** reactive handle — .value swaps on every state change */
  state: ShallowRef<COMPONENT_STATE>;
  componentActions: ACTIONS_TYPE;
  getComponentState: () => COMPONENT_STATE;
  replaceState: (state: COMPONENT_STATE) => void;
  assignState: (state: Partial<COMPONENT_STATE>) => void;
  /** convenience accessor mirroring the React contextValue shape */
  readonly componentState: COMPONENT_STATE;
};

export type VueManagedComponentConfig<
  T_PROPS,
  COMPONENT_MAPPED_STATE,
  COMPONENT_SETUP_STATE = {},
  COMPONENT_DERIVED_STATE = {},
  T_PARENT_STATE = {},
> = ManagedComponentConfig<
  T_PROPS,
  COMPONENT_MAPPED_STATE,
  COMPONENT_SETUP_STATE,
  COMPONENT_DERIVED_STATE,
  T_PARENT_STATE
> & {
  injectionKey?: InjectionKey<any>;

  /**
   * Called inside setup; may use inject(). May return a plain value, a Ref,
   * or a getter — refs and getters make parent-state changes observable.
   */
  getParentState?: () => any;
};

/**
 * Vue notification strategy: fires the `on${Prop}Change` function prop (same
 * as React), and ALSO emits `update:${prop}` on the current component
 * instance when the callback follows the standard naming — which makes
 * `v-model:prop` work out of the box.
 */
export function createVueNotifyChange(
  emit?: (event: string, ...args: any[]) => void,
  /** whether the parent listens to an event (`v-model:x`, `@update:x`) */
  hasListener?: (event: string) => boolean,
): NotifyChangeFn {
  return (props, callbackPropName, values) => {
    let listened = defaultNotifyChange(props, callbackPropName, values);

    if (emit) {
      const match = /^on([A-Z].*)Change$/.exec(callbackPropName);
      if (match) {
        const propName = match[1].charAt(0).toLowerCase() + match[1].slice(1);
        const event = `update:${propName}`;
        emit(event, values[0]);
        // without a way to tell, assume someone does
        listened = listened || (hasListener ? hasListener(event) : true);
      }
    }
    return listened;
  };
}

/** `update:sortInfo` -> the vnode props `onUpdate:sortInfo` / `onUpdate:sort-info` */
function hasVueListener(
  vnodeProps: Record<string, unknown> | null | undefined,
) {
  return (event: string) => {
    if (!vnodeProps) {
      return false;
    }
    // compared without the case and the dashes: `onUpdate:sort-info` too
    const normalize = (name: string) => name.replace(/-/g, '').toLowerCase();
    const handler = normalize(`on${event}`);
    return Object.keys(vnodeProps).some(
      (key) => normalize(key) === handler && vnodeProps[key] != null,
    );
  };
}

export function buildManagedVueComponent<
  T_PROPS extends object,
  COMPONENT_MAPPED_STATE extends object,
  COMPONENT_SETUP_STATE extends object = {},
  COMPONENT_DERIVED_STATE extends object = {},
  T_PARENT_STATE = {},
>(
  config: VueManagedComponentConfig<
    T_PROPS,
    COMPONENT_MAPPED_STATE,
    COMPONENT_SETUP_STATE,
    COMPONENT_DERIVED_STATE,
    T_PARENT_STATE
  >,
) {
  type COMPONENT_STATE = COMPONENT_MAPPED_STATE &
    COMPONENT_DERIVED_STATE &
    COMPONENT_SETUP_STATE;
  type ACTIONS_TYPE = ComponentStateActions<COMPONENT_STATE>;

  const injectionKey: InjectionKey<
    VueManagedComponentContextValue<COMPONENT_STATE, ACTIONS_TYPE>
  > = config.injectionKey ?? Symbol('managed-component-state');

  /**
   * Call from a component's setup(), passing the (reactive) props object.
   */
  function useManagedComponent(props: T_PROPS) {
    const instance = getCurrentInstance();

    // snapshot props: keeps everything downstream working on raw values and
    // gives the prop-diff stable prev/current objects to compare
    const snapshotProps = (): T_PROPS => ({ ...props });

    const initialSetupState: COMPONENT_SETUP_STATE = config.initSetupState
      ? config.initSetupState(snapshotProps())
      : ({} as COMPONENT_SETUP_STATE);

    const propsToStateSet = new Set<string>();

    const propsToForward: Partial<
      ForwardPropsToStateFnResult<
        T_PROPS,
        COMPONENT_MAPPED_STATE,
        COMPONENT_SETUP_STATE
      >
    > = config.forwardProps
      ? config.forwardProps(initialSetupState, snapshotProps())
      : {};

    const parentStateSource = config.getParentState
      ? config.getParentState()
      : null;

    const readParentState = (): T_PARENT_STATE | null => {
      if (parentStateSource == null) {
        return null;
      }
      if (isRef(parentStateSource)) {
        return (unref(parentStateSource) as T_PARENT_STATE | null) ?? null;
      }
      if (typeof parentStateSource === 'function') {
        return parentStateSource() ?? null;
      }
      return parentStateSource;
    };

    // rawState is a non-reactive mirror of state.value: getComponentState
    // reads it so imperative getters (getState/getDataSourceState) NEVER set
    // up reactive tracking - the same contract as React, where getState() is
    // a plain getter. Reactive consumers must read `state.value` directly.
    // Without this, every component calling getState() during render (eg
    // each cell) re-renders on EVERY state change.
    let rawState: COMPONENT_STATE = initManagedState<
      T_PROPS,
      COMPONENT_MAPPED_STATE,
      COMPONENT_SETUP_STATE,
      COMPONENT_DERIVED_STATE,
      T_PARENT_STATE
    >({
      props: snapshotProps(),
      initialSetupState,
      propsToForward,
      parentState: readParentState(),
      mapPropsToState: config.mapPropsToState as any,
      propsToStateSet,
    });

    // annotated explicitly: shallowRef's overloads otherwise widen the
    // generic object type
    const state: ShallowRef<COMPONENT_STATE> = shallowRef(rawState);

    const getComponentState = () => rawState;
    const getProps = snapshotProps;

    const dispatch = (action: any) => {
      rawState = managedComponentReducer<
        T_PROPS,
        COMPONENT_STATE,
        T_PARENT_STATE
      >(rawState, action, {
        getProps,
        getParentState: readParentState,
        mapPropsToState: config.mapPropsToState as any,
        concludeReducer: config.concludeReducer as any,
        propsToStateSet,
      });
      state.value = rawState;
    };

    const notify = createVueNotifyChange(
      instance ? (event, ...args) => instance.emit(event, ...args) : undefined,
      // only the development checks ask (PROP002)
      __DEV_CHECKS__ && instance
        ? (event) => hasVueListener(instance.vnode.props)(event)
        : undefined,
    );

    const actions = createGeneratedActions<COMPONENT_STATE, T_PROPS>({
      dispatch,
      getState: getComponentState,
      getProps,
      propsToForward: propsToForward as ForwardPropsToStateFnResult<
        T_PROPS,
        COMPONENT_STATE,
        COMPONENT_SETUP_STATE
      >,
      allowedControlledPropOverrides: config.allowedControlledPropOverrides as
        | Record<keyof T_PROPS, boolean>
        | undefined,
      interceptedActions: config.interceptActions,
      mappedCallbacks: config.mappedCallbacks,
      notify,
    }) as ACTIONS_TYPE;

    // A SINGLE watcher handles both the prop-diff and parent-state changes.
    // In React, effect declaration order guarantees the prop-diff effect runs
    // before the parent-state effect, letting a ref-based guard prevent a
    // double dispatch. Vue post-flush callbacks do NOT guarantee that order
    // (the parent watcher can be queued before the re-render queues the
    // props watcher), so the guard is expressed structurally instead: a
    // parent-state dispatch only happens when the same flush did not already
    // dispatch a prop update (whose reducer run reads the latest parentState
    // anyway).
    watch(
      () => ({ props: snapshotProps(), parentState: readParentState() }),
      (current, prev) => {
        const parentStateChanged = current.parentState !== prev.parentState;

        const dispatchedPropsUpdate = applyPropsDiff<
          T_PROPS,
          COMPONENT_MAPPED_STATE
        >({
          currentProps: current.props,
          prevProps: prev.props,
          state: state.value,
          propsToForward,
          propsToStateSet,
          dispatch,
          actions,
          onPropChange: config.onPropChange,
          onPropsChange: config.onPropsChange,
        });

        if (
          parentStateChanged &&
          current.parentState != null &&
          !dispatchedPropsUpdate
        ) {
          dispatch({
            type: 'PARENT_STATE_CHANGE',
            payload: {},
          });
        }
      },
      { flush: 'post' },
    );

    onBeforeUnmount(() => {
      config.cleanup?.(getComponentState());
    });

    const contextValue: VueManagedComponentContextValue<
      COMPONENT_STATE,
      ACTIONS_TYPE
    > = {
      state,
      componentActions: actions,
      getComponentState,
      replaceState: (newState: COMPONENT_STATE) => {
        dispatch({ type: 'REPLACE_STATE', payload: newState });
      },
      assignState: (newState: Partial<COMPONENT_STATE>) => {
        dispatch({ type: 'ASSIGN_STATE', payload: newState });
      },
      get componentState() {
        return state.value;
      },
    };

    return { contextValue, injectionKey };
  }

  /**
   * setup() helper for the root managed component: wires the state and
   * provides the context for descendants (useManagedComponentState below).
   */
  function provideManagedComponent(props: T_PROPS) {
    const result = useManagedComponent(props);
    provide(injectionKey, result.contextValue);
    return result;
  }

  function useManagedComponentState() {
    return inject(injectionKey)!;
  }

  return {
    useManagedComponent,
    provideManagedComponent,
    useManagedComponentState,
    injectionKey,
  };
}

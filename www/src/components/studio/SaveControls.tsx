'use client';

/*
 * Saving a grid from Studio's top bar, next to its name:
 * - Save, which asks for a name the first time (NamePrompt) and then updates
 *   the saved grid;
 * - "Save as…", which stores the current state under a new name and keeps
 *   the original;
 * - the question asked before leaving a grid with unsaved changes
 *   (LeaveDialog).
 *
 * The state lives in Studio.tsx: these are the controls.
 */

import {
  Dialog,
  DialogBackdrop,
  DialogPanel,
  DialogTitle,
  Menu,
  MenuButton,
  MenuItem,
  MenuItems,
} from '@headlessui/react';
import * as React from 'react';

/** the longest name the API takes (www/worker/src/grids.ts) */
const MAX_NAME_LENGTH = 120;

export type NamePromptState = {
  /** why the name is asked: the heading and the button say it */
  reason: 'first' | 'copy' | 'save-as';
  initial: string;
};

const PROMPT_TEXT: Record<
  NamePromptState['reason'],
  { title: string; hint: string }
> = {
  first: {
    title: 'Name this grid',
    hint: 'It is saved to your account. You can rename it later.',
  },
  copy: {
    title: 'Save a copy',
    hint: 'This grid is someone else’s. The copy is saved to your account.',
  },
  'save-as': {
    title: 'Save as',
    hint: 'A new grid with this name. The original stays as it was last saved.',
  },
};

function NamePrompt(props: {
  prompt: NamePromptState;
  busy: boolean;
  error: string | null;
  onSubmit: (name: string) => void;
  onCancel: () => void;
}) {
  const { prompt, onCancel } = props;
  const [name, setName] = React.useState(prompt.initial);
  const panelRef = React.useRef<HTMLFormElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const titleId = React.useId();
  const hintId = React.useId();
  const errorId = React.useId();
  const busy = React.useRef(props.busy);
  busy.current = props.busy;
  const settled = React.useRef(false);

  React.useEffect(() => {
    const focus = () => {
      inputRef.current?.focus();
      inputRef.current?.select();
    };
    focus();
    // again a frame later: when the panel opens from the dialog's "Save…",
    // the closing dialog hands the focus back to the button that opened it.
    // Until then a blur is that hand-over, not the visitor leaving the panel.
    const frame = requestAnimationFrame(() => {
      focus();
      settled.current = true;
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  // a click anywhere else closes it, like a menu; not while it is saving
  React.useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (busy.current) return;
      if (!panelRef.current?.contains(event.target as Node)) onCancel();
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [onCancel]);

  const text = PROMPT_TEXT[prompt.reason];
  const trimmed = name.trim();
  return (
    <form
      ref={panelRef}
      className="studio-prompt"
      role="dialog"
      aria-labelledby={titleId}
      onSubmit={(event) => {
        event.preventDefault();
        if (trimmed && !props.busy) props.onSubmit(trimmed);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !props.busy) {
          event.stopPropagation();
          onCancel();
        }
      }}
      // Tab out of the panel closes it, as a click outside does: left open
      // behind the focus, Escape would no longer reach it
      onBlur={(event) => {
        if (props.busy || !settled.current) return;
        const next = event.relatedTarget as Node | null;
        if (next && !event.currentTarget.contains(next)) onCancel();
      }}
    >
      <h3 id={titleId}>{text.title}</h3>
      <input
        ref={inputRef}
        className="studio-input"
        value={name}
        maxLength={MAX_NAME_LENGTH}
        aria-label="Grid name"
        aria-describedby={props.error ? `${hintId} ${errorId}` : hintId}
        onChange={(event) => setName(event.target.value)}
      />
      <p id={hintId} className="studio-muted">
        {text.hint}
      </p>
      {props.error ? (
        <p id={errorId} className="studio-error" role="alert">
          {props.error}
        </p>
      ) : null}
      <div className="studio-prompt__actions">
        <button type="button" className="studio-button" onClick={onCancel}>
          Cancel
        </button>
        <button
          type="submit"
          className="studio-button studio-button--primary"
          disabled={!trimmed || props.busy}
        >
          {props.busy ? 'Saving…' : 'Save'}
        </button>
      </div>
    </form>
  );
}

export function SaveControls(props: {
  /** the grid has a saved version that the visitor owns */
  owned: boolean;
  /** the grid is someone else's saved grid */
  foreign: boolean;
  /** the grid differs from what is saved (always true for an unsaved grid) */
  changed: boolean;
  signedIn: boolean;
  saving: boolean;
  prompt: NamePromptState | null;
  promptError: string | null;
  onSave: () => void;
  onSaveAs: () => void;
  onSubmitName: (name: string) => void;
  onCancelName: () => void;
}) {
  const { owned, foreign, changed, saving, prompt, onCancelName } = props;
  // in the accent color while there is something to save, "Saved" is quiet
  const accent = changed ? 'studio-button--primary' : '';
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  const moreRef = React.useRef<HTMLButtonElement>(null);

  // Closing the panel gives the focus back to Save, or to the arrow next to
  // it when Save has nothing to do ("Saved" is disabled and can't take it).
  // Not when the panel closed because the visitor moved on to something else.
  const wasPrompting = React.useRef(false);
  React.useEffect(() => {
    if (wasPrompting.current && !prompt) {
      const active = document.activeElement;
      if (!active || active === document.body) {
        (buttonRef.current?.disabled
          ? moreRef.current
          : buttonRef.current
        )?.focus();
      }
    }
    wasPrompting.current = !!prompt;
  }, [prompt]);

  return (
    <div className="studio-save">
      <button
        ref={buttonRef}
        type="button"
        className={`studio-button ${accent} ${
          owned ? 'studio-save__main' : ''
        }`}
        // an unchanged saved grid has nothing to save; while the name is
        // asked the button waits
        disabled={saving || !changed || !!prompt}
        title={
          !props.signedIn
            ? 'Sign in to save this grid to your account'
            : foreign
            ? 'Save a copy of this grid to your account'
            : undefined
        }
        onClick={props.onSave}
      >
        {saving && !prompt
          ? 'Saving…'
          : !changed
          ? 'Saved'
          : foreign
          ? 'Save a copy'
          : 'Save'}
      </button>
      {owned ? (
        <Menu>
          <MenuButton
            ref={moreRef}
            className={`studio-button ${accent} studio-save__more`}
            aria-label="More ways to save"
            disabled={saving || !!prompt}
          >
            <svg viewBox="0 0 10 6" width="10" height="6" aria-hidden="true">
              <path
                d="M1 1l4 4 4-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </MenuButton>
          <MenuItems
            anchor={{ to: 'bottom start', gap: 6 }}
            className="studio-menu"
            modal={false}
          >
            <MenuItem>
              <button
                type="button"
                className="studio-menu__item"
                onClick={props.onSaveAs}
              >
                <span className="studio-menu__name">Save as…</span>
              </button>
            </MenuItem>
          </MenuItems>
        </Menu>
      ) : null}
      {prompt ? (
        <NamePrompt
          // a new prompt starts from its own name
          key={`${prompt.reason}:${prompt.initial}`}
          prompt={prompt}
          busy={saving}
          error={props.promptError}
          onSubmit={props.onSubmitName}
          onCancel={onCancelName}
        />
      ) : null}
    </div>
  );
}

/**
 * Asked before leaving a grid whose changes aren't saved. It stays mounted and
 * takes `open`: Headless UI makes the rest of the page inert only for a
 * dialog it has seen closed, so one mounted per question was modal just once.
 */
export function LeaveDialog(props: {
  open: boolean;
  /** the grid's name */
  title: string;
  /** the grid has a saved version that the visitor owns */
  owned: boolean;
  /** the grid's pasted rows are too many for its link */
  rowsOmitted: boolean;
  onSave: () => void;
  onDiscard: () => void;
  onCancel: () => void;
}) {
  const name = props.title.trim() || 'this grid';
  return (
    <Dialog
      open={props.open}
      onClose={props.onCancel}
      className="studio-dialog"
    >
      <DialogBackdrop className="studio-dialog__backdrop" />
      <div className="studio-dialog__wrap">
        <DialogPanel className="studio-dialog__panel">
          <DialogTitle className="studio-dialog__title">
            {props.owned
              ? `Save the changes to “${name}”?`
              : `Save “${name}” to your grids?`}
          </DialogTitle>
          <p className="studio-muted">
            {props.owned
              ? 'It has changes that are not saved. Without saving, the grid stays as it was last saved.'
              : props.rowsOmitted
              ? 'It is not saved to your account. Without saving, your browser history keeps its columns and settings, but not the pasted rows: they are too many for a link.'
              : 'It is not saved to your account. Without saving, it stays only in your browser history.'}
          </p>
          <div className="studio-dialog__actions">
            <button
              type="button"
              className="studio-button"
              onClick={props.onCancel}
            >
              Cancel
            </button>
            <button
              type="button"
              className="studio-button"
              onClick={props.onDiscard}
            >
              Don’t save
            </button>
            <button
              type="button"
              className="studio-button studio-button--primary"
              // where the dialog starts: a real control, so focus handed back
              // by the menu that opened it doesn't land behind the dialog
              data-autofocus
              onClick={props.onSave}
            >
              {props.owned ? 'Save' : 'Save…'}
            </button>
          </div>
        </DialogPanel>
      </div>
    </Dialog>
  );
}

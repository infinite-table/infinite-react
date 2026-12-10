'use client';

/*
 * Sharing a saved grid, from Studio's top bar and its Export panel:
 * - the Shared switch of the visitor's own saved grid: on, anyone with the
 *   grid's link can open it (and save a copy); off, only the owner can;
 * - Copy link, which asks first when the link is the one of a private grid
 *   (PrivateLinkPanel): it would open only for the visitor who copies it.
 *
 * The state lives in Studio.tsx: these are the controls.
 */

import * as React from 'react';

import { copyText } from './controls';

/** a small switch, for the Shared button and the menus */
export function SwitchTrack(props: { on: boolean }) {
  return (
    <span
      className={`studio-switch__track ${
        props.on ? 'studio-switch__track--on' : ''
      }`}
      aria-hidden="true"
    />
  );
}

export function SharedSwitch(props: {
  shared: boolean;
  /** a change is on its way, or the grid is being saved */
  busy: boolean;
  onChange: (shared: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={props.shared}
      className="studio-button studio-switch"
      disabled={props.busy}
      title={
        props.shared
          ? 'Anyone with the link can open this grid and save a copy'
          : 'Only you can open this grid. Switch on to share its link.'
      }
      onClick={() => props.onChange(!props.shared)}
    >
      <SwitchTrack on={props.shared} />
      Shared
    </button>
  );
}

function PrivateLinkPanel(props: {
  sharing: boolean;
  error: string | null;
  /** where the panel opens from: clicks there are its own */
  opener: React.RefObject<HTMLElement | null>;
  align: 'start' | 'end';
  onCopy: () => void;
  onShare: () => void;
  onClose: () => void;
}) {
  const { onClose, opener } = props;
  const panelRef = React.useRef<HTMLDivElement>(null);
  const shareRef = React.useRef<HTMLButtonElement>(null);
  const titleId = React.useId();
  const textId = React.useId();
  const sharing = React.useRef(props.sharing);
  sharing.current = props.sharing;

  React.useEffect(() => {
    shareRef.current?.focus();
  }, []);

  // a click anywhere else closes it, like a menu; not while it is sharing
  React.useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (sharing.current) return;
      const target = event.target as Node;
      if (
        panelRef.current?.contains(target) ||
        opener.current?.contains(target)
      ) {
        return;
      }
      onClose();
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [onClose, opener]);

  return (
    <div
      ref={panelRef}
      className={`studio-prompt ${
        props.align === 'end' ? 'studio-prompt--end' : ''
      }`}
      role="dialog"
      aria-labelledby={titleId}
      aria-describedby={textId}
    >
      <h3 id={titleId}>Only you can open this link</h3>
      <p id={textId} className="studio-muted">
        This grid is private. Share it, and anyone with the link can open it and
        save a copy. You can stop sharing it at any time.
      </p>
      {props.error ? (
        <p className="studio-error" role="alert">
          {props.error}
        </p>
      ) : null}
      <div className="studio-prompt__actions">
        <button
          type="button"
          className="studio-button"
          disabled={props.sharing}
          onClick={props.onCopy}
        >
          Copy anyway
        </button>
        <button
          ref={shareRef}
          type="button"
          className="studio-button studio-button--primary"
          // not disabled: the focus stays on it while it shares
          aria-disabled={props.sharing || undefined}
          onClick={() => {
            if (!props.sharing) props.onShare();
          }}
        >
          {props.sharing ? 'Sharing…' : 'Share and copy'}
        </button>
      </div>
    </div>
  );
}

/**
 * Copies the grid's link. The link of a private grid opens only for its
 * owner: the button asks first, and offers to share the grid.
 */
export function CopyLink(props: {
  /** the link, or a promise of it while it is being made */
  link: () => string | Promise<string>;
  /** the link is the one of the visitor's own private grid */
  privateGrid: boolean;
  /** switches sharing on; rejects with the reason it couldn't */
  onShare: () => Promise<void>;
  label: string;
  className?: string;
  /** which edge of the button the question lines up with */
  align?: 'start' | 'end';
}) {
  const { privateGrid } = props;
  const [copied, setCopied] = React.useState(false);
  const [asking, setAsking] = React.useState(false);
  const [sharing, setSharing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  const timer = React.useRef<number | undefined>(undefined);

  React.useEffect(() => () => window.clearTimeout(timer.current), []);

  // shared in the meantime (the switch), there is nothing to ask
  React.useEffect(() => {
    if (!privateGrid) {
      setAsking(false);
      setError(null);
    }
  }, [privateGrid]);

  // closing the question gives the focus back to the button, unless the
  // visitor moved on to something else. A Tab out closes it while the focus
  // is still on its way (on the body), so that case is marked.
  const wasAsking = React.useRef(false);
  const movedOn = React.useRef(false);
  React.useEffect(() => {
    if (wasAsking.current && !asking && !movedOn.current) {
      const active = document.activeElement;
      if (!active || active === document.body) buttonRef.current?.focus();
    }
    wasAsking.current = asking;
    movedOn.current = false;
  }, [asking]);

  const showCopied = () => {
    setCopied(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 1500);
  };

  const close = React.useCallback(() => {
    setAsking(false);
    setError(null);
  }, []);

  const shareAndCopy = () => {
    setSharing(true);
    setError(null);
    const shared = props.onShare();
    // the link goes to the clipboard once the grid is shared, still as part
    // of the click (a promise in a ClipboardItem, for Safari)
    copyText(shared.then(() => props.link())).catch(() => {});
    shared.then(
      () => {
        setSharing(false);
        setAsking(false);
        showCopied();
      },
      (reason: Error) => {
        setSharing(false);
        setError(reason.message);
      },
    );
  };

  return (
    <div
      className="studio-share"
      // the button and its question are one: the focus can go from one to
      // the other (a click on the button closes the question, it doesn't
      // reopen it), Escape in either closes the question, and so does the
      // focus leaving both, as a click outside does (left open behind the
      // focus, Escape would no longer reach it). Not while it is sharing.
      onKeyDown={(event) => {
        if (event.key === 'Escape' && asking && !sharing) {
          event.stopPropagation();
          close();
        }
      }}
      onBlur={(event) => {
        if (!asking || sharing) return;
        const next = event.relatedTarget as Node | null;
        if (next && !event.currentTarget.contains(next)) {
          movedOn.current = true;
          close();
        }
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        className={`studio-button studio-button--sm ${props.className ?? ''}`}
        aria-haspopup={privateGrid ? 'dialog' : undefined}
        aria-expanded={privateGrid ? asking : undefined}
        onClick={() => {
          if (privateGrid) {
            if (!asking) setAsking(true);
            else if (!sharing) close();
            return;
          }
          copyText(props.link()).catch(() => {});
          showCopied();
        }}
      >
        {copied ? 'Copied' : props.label}
      </button>
      {asking && privateGrid ? (
        <PrivateLinkPanel
          sharing={sharing}
          error={error}
          opener={buttonRef}
          align={props.align ?? 'start'}
          onCopy={() => {
            copyText(props.link()).catch(() => {});
            close();
            showCopied();
          }}
          onShare={shareAndCopy}
          onClose={close}
        />
      ) : null}
    </div>
  );
}

/**
 * Angular sibling of InfiniteTableLicenseFooter.
 */
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  ViewEncapsulation,
  afterRenderEffect,
  computed,
  inject,
  input,
  untracked,
} from '@angular/core';

import { join } from '../../../../utils/join';
import { FooterCls } from '../../InfiniteCls.css';
import { rootClassName } from '../../internalProps';
import {
  enforceLicenseFooterStyle,
  getLicenseFooterAttributes,
  getLicenseFooterStyles,
  LICENSE_FOOTER_INVALID_MESSAGE,
  LICENSE_FOOTER_LINK,
} from './licenseFooterShared';

const FOOTER_CLS = {
  missing: join(`${rootClassName}-Footer`, FooterCls),
  invalid: join(
    `${rootClassName}-Footer`,
    `${rootClassName}-Footer--invalid`,
    FooterCls,
  ),
};

/**
 * The "Powered by Infinite Table" footer the grid shows without a valid
 * license. The host is the footer div (same class names, styles and content
 * as React and Vue).
 */
@Component({
  selector: 'div[infiniteLicenseFooter]',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: {
    '[class]': 'invalid() ? footerCls.invalid : footerCls.missing',
    '[style]': 'styles().footer',
    '[attr.role]': 'attributes().role',
    '[attr.aria-label]': "attributes()['aria-label']",
    '[attr.title]': 'attributes().title',
  },
  template: `{{ prefix() }}Powered by
    <a
      [href]="link"
      rel="noopener noreferrer"
      role="link"
      target="_blank"
      [style]="styles().anchor"
      >Infinite Table</a
    >`,
})
export class InfiniteTableLicenseFooter {
  /** true when a license key was given, but it is not valid */
  readonly invalid = input(false);

  protected readonly footerCls = FOOTER_CLS;
  protected readonly link = LICENSE_FOOTER_LINK;
  protected readonly prefix = computed(() =>
    this.invalid() ? `${LICENSE_FOOTER_INVALID_MESSAGE} ` : '',
  );
  protected readonly styles = computed(() =>
    getLicenseFooterStyles(this.invalid()),
  );
  protected readonly attributes = computed(() =>
    getLicenseFooterAttributes(this.invalid()),
  );

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    let stopEnforcing: (() => void) | undefined;

    // after the render (React: a layout effect, Vue: onMounted and a post
    // watch), so before the footer is painted it gets the colours of the
    // grid's mode; again after a render that changed `invalid`. In the
    // browser only (HTML rendered on the server has the light colours until
    // it is hydrated)
    afterRenderEffect(() => {
      const invalid = this.invalid();
      untracked(() => {
        stopEnforcing?.();
        stopEnforcing = enforceLicenseFooterStyle(() => host, invalid);
      });
    });

    // destroyed (a valid key, an unmount): Angular has just taken the footer
    // out of the page, in this same task. The license check stops before its
    // MutationObserver hears of it, so it doesn't put the footer back
    inject(DestroyRef).onDestroy(() => {
      stopEnforcing?.();
      stopEnforcing = undefined;
    });
  }
}

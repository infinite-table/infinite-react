/**
 * Vue sibling of InfiniteTableLicenseFooter.
 */
import { defineComponent, h, onBeforeUnmount, onMounted, watch } from 'vue';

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

export const InfiniteTableLicenseFooter = defineComponent({
  name: 'InfiniteTableLicenseFooter',
  props: {
    // true when a license key was given, but it is not valid
    invalid: { type: Boolean, default: false },
  },
  setup(props) {
    let domNode: HTMLElement | null = null;
    let stopEnforcing: (() => void) | undefined;

    const startEnforcing = () => {
      stopEnforcing?.();
      stopEnforcing = enforceLicenseFooterStyle(() => domNode, props.invalid);
    };

    // once the footer is in the page, before it is painted: it gets the
    // colours of the grid's mode. From onMounted, not an immediate watcher:
    // in server rendering the component is never mounted or unmounted, so an
    // interval started there would never be cleared (and would keep the
    // server process alive). HTML rendered on the server has the light
    // colours until it is hydrated
    onMounted(startEnforcing);
    // after the render that changed the styles
    watch(() => props.invalid, startEnforcing, { flush: 'post' });

    // before Vue takes the footer out of the page (a valid key, an unmount):
    // the license check would put it back
    onBeforeUnmount(() => {
      stopEnforcing?.();
      stopEnforcing = undefined;
    });

    return () => {
      const styles = getLicenseFooterStyles(props.invalid);

      return h(
        'div',
        {
          ref: (el: any) => {
            domNode = (el as HTMLElement) ?? null;
          },
          ...getLicenseFooterAttributes(props.invalid),
          class: join(
            `${rootClassName}-Footer`,
            props.invalid ? `${rootClassName}-Footer--invalid` : null,
            FooterCls,
          ),
          style: styles.footer,
        },
        [
          props.invalid ? `${LICENSE_FOOTER_INVALID_MESSAGE} ` : null,
          'Powered by ',
          h(
            'a',
            {
              href: LICENSE_FOOTER_LINK,
              rel: 'noopener noreferrer',
              role: 'link',
              target: '_blank',
              style: styles.anchor,
            },
            'Infinite Table',
          ),
        ],
      );
    };
  },
});

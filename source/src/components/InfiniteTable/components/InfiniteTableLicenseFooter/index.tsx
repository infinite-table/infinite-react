import * as React from 'react';
import { Ref, useEffect, useLayoutEffect } from 'react';

import { useInternalProps } from '../../hooks/useInternalProps';
import { join } from '../../../../utils/join';

import { FooterCls } from '../../InfiniteCls.css';
import {
  enforceLicenseFooterStyle,
  getLicenseFooterAttributes,
  getLicenseFooterStyles,
  LICENSE_FOOTER_INVALID_MESSAGE,
  LICENSE_FOOTER_LINK,
} from './licenseFooterShared';

// in the browser, a layout effect: a footer rendered in the browser gets the
// colours of the grid's mode before it is painted (HTML rendered on the
// server has the light colours until it is hydrated), and the license check
// stops in its cleanup, which React runs before it takes the footer out of
// the page (a valid key, an unmount): the check would put it back. On the
// server a plain effect, which React skips there (React 18 warns about a
// layout effect on the server)
const useBrowserLayoutEffect =
  typeof document !== 'undefined' ? useLayoutEffect : useEffect;

export type InfiniteTableLicenseFooterProps =
  React.HTMLAttributes<HTMLDivElement> & {
    /**
     * true when a license key was given, but it is not valid
     */
    invalid?: boolean;
  };

export const InfiniteTableLicenseFooter = React.forwardRef(
  function InfiniteTableLicenseFooter(
    props: InfiniteTableLicenseFooterProps,
    ref: Ref<HTMLDivElement>,
  ) {
    const { invalid = false, ...domProps } = props;
    const { rootClassName } = useInternalProps();

    const domRef = React.useRef<HTMLDivElement | null>(null);
    const domCallback = React.useCallback((node: HTMLDivElement | null) => {
      domRef.current = node;
      if (!ref) {
        return;
      }
      if (typeof ref === 'function') {
        ref(node);
      } else {
        (ref as React.MutableRefObject<HTMLDivElement | null>).current = node;
      }
    }, []);

    useBrowserLayoutEffect(() => {
      return enforceLicenseFooterStyle(() => domRef.current, invalid);
    }, [invalid]);

    const styles = getLicenseFooterStyles(invalid);

    return (
      <div
        ref={domCallback}
        {...domProps}
        {...getLicenseFooterAttributes(invalid)}
        className={join(
          `${rootClassName}-Footer`,
          invalid ? `${rootClassName}-Footer--invalid` : null,
          FooterCls,

          domProps.className,
        )}
        style={styles.footer as React.CSSProperties}
      >
        {invalid ? `${LICENSE_FOOTER_INVALID_MESSAGE} ` : null}
        Powered by{' '}
        <a
          href={LICENSE_FOOTER_LINK}
          rel="noopener noreferrer"
          role="link"
          target="_blank"
          style={styles.anchor as React.CSSProperties}
        >
          Infinite Table
        </a>
      </div>
    );
  },
);

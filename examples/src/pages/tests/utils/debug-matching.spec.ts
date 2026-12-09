import { debug, isChannelEnabled } from '@src/utils/debugPackage';
import { test, expect } from '@playwright/test';

type Case = [channel: string, pattern: string, expected: boolean];

function check(cases: Case[]) {
  cases.forEach(([channel, pattern, expected]) => {
    expect(
      isChannelEnabled(channel, pattern),
      `channel "${channel}" with pattern "${pattern}"`,
    ).toBe(expected);
  });
}

export default test.describe.parallel('debug - matching channels', () => {
  test('a token without wildcards matches only that exact channel', () => {
    check([
      ['app', 'app', true],
      ['app:orders', 'app:orders', true],
      ['app:orders', 'app', false],
      ['app', 'app:orders', false],
      ['app:orders:save', 'app:orders', false],
      // not a prefix or a suffix as text
      ['application', 'app', false],
      ['my-app', 'app', false],
      // starts and ends with the token, but is not the token
      ['app:x:app', 'app', false],
      ['app:app', 'app', false],
      // case sensitive
      ['App', 'app', false],
    ]);
  });

  test('the empty pattern matches nothing', () => {
    check([
      ['app', '', false],
      ['app:orders', '', false],
      ['app', ',', false],
      ['app', ' ', false],
      ['app', '-', false],
    ]);
  });

  test('* alone matches every channel', () => {
    check([
      ['app', '*', true],
      ['app:orders', '*', true],
      ['app:orders:save', '*', true],
      ['IT:CSSVariableWatch:TYPE=debug', '*', true],
    ]);
  });

  test('a wildcard at the end matches what is below, not the channel itself', () => {
    check([
      ['app', 'app:*', false],
      ['app:orders', 'app:*', true],
      ['app:orders:save', 'app:*', true],
      ['app:orders:items:save', 'app:*', true],
      ['application:orders', 'app:*', false],
      ['other:orders', 'app:*', false],
      ['other:app:orders', 'app:*', false],
      ['app:orders', 'app:orders:*', false],
      ['app:orders:save', 'app:orders:*', true],
      ['app:customers:save', 'app:orders:*', false],
    ]);
  });

  test('a wildcard at the start', () => {
    check([
      ['app:orders:save', '*:save', true],
      ['app:save', '*:save', true],
      ['save', '*:save', false],
      ['app:orders:autosave', '*:save', false],
      ['app:save:orders', '*:save', false],
    ]);
  });

  test('a wildcard in the middle stands for one or more whole parts', () => {
    check([
      ['app:orders:save', 'app:*:save', true],
      ['app:orders:items:save', 'app:*:save', true],
      // zero parts in place of the wildcard
      ['app:save', 'app:*:save', false],
      // the end is compared part by part, not as text
      ['app:orders:autosave', 'app:*:save', false],
      ['app:orders:save2', 'app:*:save', false],
      ['app:orders:save:done', 'app:*:save', false],
      ['other:orders:save', 'app:*:save', false],
      ['app', 'app:*:save', false],
      // the part after the wildcard is also in the middle of the channel
      ['app:save:save', 'app:*:save', true],
      ['app:save:orders:save', 'app:*:save', true],
      // more than one named part after the wildcard
      ['app:orders:save:done', 'app:*:save:done', true],
      ['app:save:done', 'app:*:save:done', false],
      ['app:orders:save:failed', 'app:*:save:done', false],
    ]);
  });

  test('a token can have more than one wildcard', () => {
    check([
      ['IT:DebugID=a:DevWarning:CSS001', 'IT:*:DevWarning:*', true],
      ['IT:DebugID=a:x:DevWarning:CSS001:more', 'IT:*:DevWarning:*', true],
      ['IT:DevWarning:CSS001', 'IT:*:DevWarning:*', false],
      ['IT:DebugID=a:DevWarning', 'IT:*:DevWarning:*', false],
      ['IT:DebugID=a:Other:CSS001', 'IT:*:DevWarning:*', false],

      ['a:b:c', '*:b:*', true],
      ['a:b', '*:b:*', false],
      ['b:c', '*:b:*', false],
      ['a:x:b:y:c', '*:b:*', true],
      // the first "b" has nothing before it, the second one is used
      ['b:b:c', '*:b:*', true],

      ['a:b', '*:*', true],
      ['a:b:c', '*:*', true],
      ['a', '*:*', false],

      ['a:1:b:2:c', 'a:*:b:*:c', true],
      ['a:1:2:b:3:4:c', 'a:*:b:*:c', true],
      ['a:b:2:c', 'a:*:b:*:c', false],
      ['a:1:b:c', 'a:*:b:*:c', false],
      // needs backtracking: the first "b" is not the one to use
      ['a:1:b:b:2:c', 'a:*:b:*:c', true],
      ['a:1:b:2:c:3:c', 'a:*:b:*:c', true],
      ['a:1:b:2:c:3', 'a:*:b:*:c', false],
    ]);
  });

  test('** stands for zero or more whole parts', () => {
    check([
      // at the end: the channel itself and everything below it
      ['app', 'app:**', true],
      ['app:orders', 'app:**', true],
      ['app:orders:save', 'app:**', true],
      ['application', 'app:**', false],
      ['other:app', 'app:**', false],
      ['other', 'app:**', false],

      // alone: every channel
      ['app', '**', true],
      ['app:orders:save', '**', true],

      // in the middle
      ['app:save', 'app:**:save', true],
      ['app:orders:save', 'app:**:save', true],
      ['app:orders:items:save', 'app:**:save', true],
      ['app:orders:autosave', 'app:**:save', false],
      ['app:save:done', 'app:**:save', false],
      ['app', 'app:**:save', false],
      ['save', 'app:**:save', false],

      // at the start
      ['save', '**:save', true],
      ['app:save', '**:save', true],
      ['app:orders:save', '**:save', true],
      ['app:autosave', '**:save', false],
      ['save:app', '**:save', false],
    ]);
  });

  test('** and * in the same token', () => {
    check([
      // zero or more, then a named part, then one or more
      ['IT:DevWarning:CSS001', 'IT:**:DevWarning:*', true],
      ['IT:DebugID=a:DevWarning:CSS001', 'IT:**:DevWarning:*', true],
      ['IT:DebugID=a:x:DevWarning:CSS001:more', 'IT:**:DevWarning:*', true],
      ['IT:DevWarning', 'IT:**:DevWarning:*', false],
      ['IT:DebugID=a:DevWarning', 'IT:**:DevWarning:*', false],

      ['IT:TYPE=debug', 'IT:**:TYPE=debug', true],
      ['IT:CSSVariableWatch:TYPE=debug', 'IT:**:TYPE=debug', true],
      ['IT:DebugID=a:DataSource:dataParams:TYPE=debug', 'IT:**:TYPE=debug', true],
      ['IT:TYPE=error', 'IT:**:TYPE=debug', false],
      // the same with *, which needs at least one part
      ['IT:TYPE=debug', 'IT:*:TYPE=debug', false],
      ['IT:CSSVariableWatch:TYPE=debug', 'IT:*:TYPE=debug', true],

      // next to each other: together they are "one or more"
      ['a', 'a:**:*', false],
      ['a:b', 'a:**:*', true],
      ['a:b:c', 'a:**:*', true],
      ['a', 'a:*:**', false],
      ['a:b', 'a:*:**', true],
      ['a', 'a:**:**', true],
      ['a:b:c', 'a:**:**', true],

      ['a:b', '**:b:**', true],
      ['b', '**:b:**', true],
      ['a:x:b:y:c', '**:b:**', true],
      ['a:c', '**:b:**', false],
      ['a:b:c', 'a:**:b:**:c', true],
      ['a:1:b:2:3:c', 'a:**:b:**:c', true],
      ['a:b:b:c', 'a:**:b:**:c', true],
      ['a:c', 'a:**:b:**:c', false],
    ]);
  });

  test('** with exclusions and with more specific tokens', () => {
    check([
      ['app', '**,-app:**', false],
      ['app:orders', '**,-app:**', false],
      ['other', '**,-app:**', true],
      // the order does not matter
      ['app:orders', '-app:**,**', false],
      ['other', '-app:**,**', true],

      // a token that names more parts wins
      ['app:orders', '-app:**,app:orders:**', true],
      ['app:orders:save', '-app:**,app:orders:**', true],
      ['app:customers', '-app:**,app:orders:**', false],
      ['app', '-app:**,app:orders:**', false],

      // a token without wildcards wins over **
      ['app', '-app:**,app', true],
      ['app:orders', '-app:**,app', false],
      ['app', 'app:**,-app', false],
      ['app:orders', 'app:**,-app', true],

      // * and ** that name the same number of parts: the exclusion wins
      ['app:orders', 'app:*,-app:**', false],
      ['app:orders', 'app:**,-app:*', false],
      ['app', 'app:**,-app:*', true],
    ]);
  });

  test('three or more stars in a part are not a wildcard', () => {
    check([
      ['app:orders', 'app:***', false],
      ['app:***', 'app:***', true],
    ]);
  });

  test('a * that is only a piece of a part is not a wildcard', () => {
    check([
      ['app:orders', 'app:ord*', false],
      ['app:orders', 'a*:orders', false],
      ['app:ord*', 'app:ord*', true],
    ]);
  });

  test('the channels Infinite Table uses', () => {
    const dataParams = 'IT:DebugID=team:DataSource:dataParams:TYPE=debug';
    const cssVars = 'IT:CSSVariableWatch:TYPE=debug';
    const rerender = 'IT:DataSource:rerender:TYPE=debug';

    check([
      [dataParams, 'IT:*', true],
      [cssVars, 'IT:*', true],
      [rerender, 'IT:*', true],
      [dataParams, 'IT:DebugID=team:*', true],
      [cssVars, 'IT:DebugID=team:*', false],
      [dataParams, 'IT:*:TYPE=debug', true],
      [dataParams, 'IT:*:TYPE=error', false],
      [dataParams, 'IT:*:dataParams:*', true],
      [rerender, 'IT:*:dataParams:*', false],
      [cssVars, 'IT:*,-IT:CSSVariableWatch:*', false],
      [dataParams, 'IT:*,-IT:CSSVariableWatch:*', true],
      ['app:orders', 'IT:*', false],
    ]);
  });

  test('several tokens: any of them can turn a channel on', () => {
    check([
      ['app', 'app,other', true],
      ['other', 'app,other', true],
      ['third', 'app,other', false],
      ['app', 'app,app:*', true],
      ['app:orders', 'app,app:*', true],
      ['app:orders', 'x,y,app:*,z', true],
      ['xyz', 'xyz,app:*,other', true],
    ]);
  });

  test('spaces around tokens and empty tokens are ignored', () => {
    check([
      ['app:orders', 'x, app:orders', true],
      ['app:orders', 'x , app:* ', true],
      ['app:orders', ' app:orders ', true],
      ['app:orders', '*, -app:orders', false],
      ['app:orders', 'x,,app:orders,', true],
      ['app:orders', ',', false],
    ]);
  });

  test('a token that starts with - turns channels off', () => {
    check([
      ['app:orders', '-app:orders', false],
      ['app:orders', '*,-app:orders', false],
      ['app:customers', '*,-app:orders', true],
      ['app', '*,-app:orders', true],
      // an exact exclusion is for that channel only
      ['app:orders:save', '*,-app:orders', true],
      ['app:orders:save', '*,-app:*', false],
      ['app', '*,-app:*', true],
      ['other', '*,-app:*', true],
      // only exclusions: nothing is on
      ['other', '-app:*', false],
      ['other', '-app', false],
    ]);
  });

  test('the order of the tokens does not matter', () => {
    const pairs: [string, string][] = [
      ['*,-app:*', '-app:*,*'],
      ['*,-app:orders', '-app:orders,*'],
      ['app:*,-app:orders', '-app:orders,app:*'],
      ['app:*,-app:orders:*', '-app:orders:*,app:*'],
      ['-app:*,app:orders:*', 'app:orders:*,-app:*'],
      ['-app:*,app:orders', 'app:orders,-app:*'],
      ['app:orders,-app:orders', '-app:orders,app:orders'],
      ['*,-app:*,app:orders:*', 'app:orders:*,*,-app:*'],
    ];
    const channels = [
      'app',
      'app:orders',
      'app:orders:save',
      'app:customers',
      'other',
      'other:orders',
    ];

    pairs.forEach(([one, other]) => {
      channels.forEach((channel) => {
        expect(
          isChannelEnabled(channel, one),
          `channel "${channel}": "${one}" and "${other}" should agree`,
        ).toBe(isChannelEnabled(channel, other));
      });
    });
  });

  test('the most specific matching token decides', () => {
    check([
      // a token without wildcards wins over one with wildcards
      ['app:orders', '-app:*,app:orders', true],
      ['app:customers', '-app:*,app:orders', false],
      ['app:orders', 'app:*,-app:orders', false],
      ['app:orders', '-*,app:orders', true],
      ['app:customers', '-*,app:orders', false],

      // between tokens with wildcards, more named parts win
      ['app:orders', '*,-app:*', false],
      ['app:orders:save', '*,-app:*,app:orders:*', true],
      ['app:customers:save', '*,-app:*,app:orders:*', false],
      ['other', '*,-app:*,app:orders:*', true],
      ['app:orders:save', 'app:*,-app:orders:*', false],
      ['app:customers:save', 'app:*,-app:orders:*', true],
      ['app:orders:save', '-app:*:save,app:orders:*:x', false],
      ['app:a:save', 'app:*,-app:*:save', false],
      ['app:a:load', 'app:*,-app:*:save', true],

      // equally specific: the exclusion wins
      ['app:orders', 'app:orders,-app:orders', false],
      ['app:orders', 'app:*,-app:*', false],
      ['app:orders:save', 'app:*:save,-app:orders:*', false],
      ['app:orders', '*,-*', false],
    ]);
  });

  test('debug.isChannelEnabled is the same function', () => {
    expect(debug.isChannelEnabled).toBe(isChannelEnabled);
    expect(debug.isChannelEnabled('app:orders', 'app:*')).toBe(true);
    expect(debug.isChannelEnabled('app', 'app:*')).toBe(false);
  });

  test('asking again gives the same answer (results are cached)', () => {
    for (let i = 0; i < 3; i++) {
      check([
        ['app:orders', 'app:*,-app:orders', false],
        ['app:customers', 'app:*,-app:orders', true],
      ]);
    }
  });
});

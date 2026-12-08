import { Studio } from '@www/components/studio/Studio';
import { asMeta } from '@www/utils/asMeta';

export const metadata = asMeta(
  {
    title: 'Studio | Infinite Table DataGrid for React, Vue and Angular',
    description:
      'Design a data grid in the browser: pick a framework and some data, set up columns, sorting, grouping, selection and a theme on a live grid, then export the code for React, Vue or Angular.',
  },
  'studio',
);

export default function StudioPage() {
  return <Studio />;
}

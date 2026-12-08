/**
 * The page of Studio's Angular preview (/studio, the Angular framework).
 * Studio shows it in an iframe and sends it the component it generates,
 * compiled like an edited docs demo (src/components/studio/FramePreview.tsx):
 * the preview runs the code that Export shows.
 *
 * What this page itself renders is only there until the first component
 * arrives. Its imports matter: they put the library and every theme in the
 * page, so the generated code finds them.
 */
import '@infinite-table/infinite-angular/index.css';
// the default theme is in index.css
import '@infinite-table/infinite-angular/theme/balsam.css';
import '@infinite-table/infinite-angular/theme/minimalist.css';
import '@infinite-table/infinite-angular/theme/ocean.css';
import '@infinite-table/infinite-angular/theme/paper.css';
import '@infinite-table/infinite-angular/theme/shadcn.css';
import '@infinite-table/infinite-angular/theme/sheet.css';
import '@infinite-table/infinite-angular/theme/terminal.css';

import { Component } from '@angular/core';
import { DataSource, InfiniteTable } from '@infinite-table/infinite-angular';

@Component({
  selector: 'demo-root',
  template: `<div class="studio-preview-waiting"></div>`,
})
export default class StudioPreview {
  // referenced, so the build keeps the library in the page
  protected readonly library = [DataSource, InfiniteTable];
}

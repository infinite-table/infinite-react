import { Component, TemplateRef, viewChild } from '@angular/core';

import { TreeDataSource, TreeGrid } from '@infinite-table/infinite-angular';

type FileSystemNode = {
  name: string;
  type: 'file' | 'folder';
  children?: FileSystemNode[] | null;
  id: string;
};

const nodes: FileSystemNode[] = [
  {
    name: 'Documents',
    type: 'folder',
    id: '1',
    children: [
      { name: 'report.doc', type: 'file', id: '2' },
      {
        name: 'pictures',
        type: 'folder',
        id: '3',
        children: [{ name: 'mountain.jpg', type: 'file', id: '5' }],
      },
      { name: 'last.txt', type: 'file', id: '7' },
    ],
  },
];

const domProps = {
  style: {
    margin: '5px',
    height: '600px',
    border: '1px solid gray',
    position: 'relative' as const,
  },
};

@Component({
  imports: [TreeDataSource, TreeGrid],
  template: `
    <infinite-tree-data-source [data]="nodes" primaryKey="id">
      <infinite-tree-grid [domProps]="domProps" [columns]="columns" />
    </infinite-tree-data-source>

    <ng-template
      #parentIcon
      let-rowInfo="rowInfo"
      let-toggleCurrentTreeNode="toggleCurrentTreeNode"
    >
      <span
        class="parent-icon"
        [attr.data-path]="rowInfo.nodePath.join('/')"
        style="width: 24px; display: inline-block; cursor: pointer"
        (click)="toggleCurrentTreeNode()"
        >{{ rowInfo.nodeExpanded ? 'v' : '>' }}</span
      >
    </ng-template>

    <ng-template #leafIcon let-rowInfo="rowInfo">
      <span
        class="leaf-icon"
        [attr.data-path]="rowInfo.nodePath.join('/')"
        style="width: 24px; display: inline-block"
        >-</span
      >
    </ng-template>

    <ng-template #anyNodeIcon let-rowInfo="rowInfo">
      <span class="any-node-icon" [attr.data-path]="rowInfo.nodePath.join('/')"
        >*</span
      >
    </ng-template>

    <ng-template #typeParentIcon let-rowInfo="rowInfo">
      <span
        class="type-parent-icon"
        [attr.data-path]="rowInfo.nodePath.join('/')"
        >+</span
      >
    </ng-template>
  `,
})
export default class TreeIconForParentAndLeafPage {
  protected readonly nodes = nodes;
  protected readonly domProps = domProps;

  private readonly parentIcon =
    viewChild.required<TemplateRef<unknown>>('parentIcon');
  private readonly leafIcon =
    viewChild.required<TemplateRef<unknown>>('leafIcon');
  private readonly anyNodeIcon =
    viewChild.required<TemplateRef<unknown>>('anyNodeIcon');
  private readonly typeParentIcon =
    viewChild.required<TemplateRef<unknown>>('typeParentIcon');

  // the templates get the render params (rowInfo, toggleCurrentTreeNode, ...)
  protected readonly columns: Record<string, any> = {
    // only the renderers for parent and leaf nodes
    name: {
      field: 'name',
      renderTreeIconForParentNode: () => this.parentIcon(),
      renderTreeIconForLeafNode: () => this.leafIcon(),
    },
    // renderTreeIcon for every node, overridden for the parent nodes
    type: {
      field: 'type',
      renderTreeIcon: () => this.anyNodeIcon(),
      renderTreeIconForParentNode: () => this.typeParentIcon(),
    },
  };
}

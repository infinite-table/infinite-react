<script setup lang="ts">
import { h } from 'vue';

import { TreeDataSource, TreeGrid } from '@infinite-table/infinite-vue';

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

type IconParams = {
  rowInfo: any;
  toggleCurrentTreeNode: () => void;
};

const columns: Record<string, any> = {
  // only the renderers for parent and leaf nodes
  name: {
    field: 'name',
    renderTreeIconForParentNode: ({
      rowInfo,
      toggleCurrentTreeNode,
    }: IconParams) =>
      h(
        'span',
        {
          class: 'parent-icon',
          'data-path': rowInfo.nodePath.join('/'),
          style: { width: '24px', display: 'inline-block', cursor: 'pointer' },
          onClick: toggleCurrentTreeNode,
        },
        rowInfo.nodeExpanded ? 'v' : '>',
      ),
    renderTreeIconForLeafNode: ({ rowInfo }: IconParams) =>
      h(
        'span',
        {
          class: 'leaf-icon',
          'data-path': rowInfo.nodePath.join('/'),
          style: { width: '24px', display: 'inline-block' },
        },
        '-',
      ),
  },
  // renderTreeIcon for every node, overridden for the parent nodes
  type: {
    field: 'type',
    renderTreeIcon: ({ rowInfo }: IconParams) =>
      h(
        'span',
        { class: 'any-node-icon', 'data-path': rowInfo.nodePath.join('/') },
        '*',
      ),
    renderTreeIconForParentNode: ({ rowInfo }: IconParams) =>
      h(
        'span',
        { class: 'type-parent-icon', 'data-path': rowInfo.nodePath.join('/') },
        '+',
      ),
  },
};

const domProps = {
  style: {
    margin: '5px',
    height: '600px',
    border: '1px solid gray',
    position: 'relative' as const,
  },
};
</script>

<template>
  <TreeDataSource :data="nodes" primaryKey="id">
    <TreeGrid :domProps="domProps" :columns="columns" />
  </TreeDataSource>
</template>

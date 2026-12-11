<script setup lang="ts">
import { TreeDataSource, TreeGrid } from '@infinite-table/infinite-vue';
import type { InfiniteTablePropColumns } from '@infinite-table/infinite-vue';

type FileNode = { id: string; name: string; children?: FileNode[] };

// Documents (Private, Public), readme.md
const nodes: FileNode[] = [
  {
    id: '1',
    name: 'Documents',
    children: [
      { id: '10', name: 'Private' },
      { id: '11', name: 'Public' },
    ],
  },
  { id: '2', name: 'readme.md' },
];

const columns: InfiniteTablePropColumns<FileNode> = {
  name: { field: 'name', renderTreeIcon: true },
};
</script>

<template>
  <!-- the spec inserts nodes with the DataSource api -->
  <TreeDataSource primaryKey="id" :data="nodes" nodesKey="children">
    <TreeGrid :columns="columns" style="height: 400px" />
  </TreeDataSource>
</template>

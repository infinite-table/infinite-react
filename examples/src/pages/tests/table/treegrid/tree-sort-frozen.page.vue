<script setup lang="ts">
import { TreeDataSource, TreeGrid } from '@infinite-table/infinite-vue';

import { columns, domProps, exposeData, nodes } from './tree-sort-frozen.data';

exposeData();
</script>

<template>
  <TreeDataSource :data="nodes" primaryKey="id" nodesKey="children">
    <TreeGrid
      :domProps="domProps"
      :columns="columns"
      :columnDefaultWidth="250"
    />
  </TreeDataSource>
</template>

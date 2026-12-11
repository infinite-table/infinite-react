<script setup lang="ts">
import { TreeDataSource, TreeGrid } from '@infinite-table/infinite-vue';

import { nodes, columns, domProps } from './same-batch-order.data';
</script>

<template>
  <TreeDataSource :data="nodes" primaryKey="id" nodesKey="children">
    <TreeGrid :domProps="domProps" :columns="columns" />
  </TreeDataSource>
</template>

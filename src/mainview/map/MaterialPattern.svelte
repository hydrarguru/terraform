<script lang="ts">
  import type { Material } from "../../core/map/vector";

  let { id, material }: { id: string; material: Material } = $props();
</script>

<defs>
  <pattern {id} patternUnits="userSpaceOnUse" width={material.size} height={material.size}>
    <image href={material.tile} width={material.size} height={material.size} />
  </pattern>
</defs>

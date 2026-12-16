<script lang="ts">
  import { api } from "../state/api";
</script>

<div class="window-controls electrobun-webkit-app-region-no-drag">
  <button onclick={() => api.minimizeWindow({})} aria-label="Minimize">
    <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true"><path d="M0 5.5h10" /></svg>
  </button>
  <button onclick={() => api.toggleMaximizeWindow({})} aria-label="Maximize">
    <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true"><rect x="0.5" y="0.5" width="9" height="9" /></svg>
  </button>
  <button class="close" onclick={() => api.closeWindow({})} aria-label="Close">
    <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true"><path d="M0 0l10 10M10 0L0 10" /></svg>
  </button>
</div>

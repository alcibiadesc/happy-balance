<script lang="ts">
  import { onMount } from 'svelte';
  import { Building2 } from 'lucide-svelte';
  import { t } from '$lib/stores/i18n';
  import { availableEntities, loadEntities, selectedEntity } from '$lib/stores/entity';

  interface Props {
    collapsed?: boolean;
  }

  const { collapsed = false }: Props = $props();

  onMount(() => {
    loadEntities().catch((error) => console.error('Failed to load entities:', error));
  });

  function handleChange(event: Event) {
    selectedEntity.set((event.target as HTMLSelectElement).value);
    window.location.reload();
  }
</script>

{#if $availableEntities.length > 1}
  <div class="entity-switcher" class:entity-switcher--collapsed={collapsed}>
    {#if collapsed}
      <span class="entity-switcher__icon" title={$selectedEntity || $t('entity.all')}>
        <Building2 size={18} strokeWidth={2} />
      </span>
    {:else}
      <label class="entity-switcher__label" for="entity-switcher">{$t('entity.label')}</label>
      <select
        id="entity-switcher"
        class="entity-switcher__select"
        value={$selectedEntity}
        onchange={handleChange}
      >
        <option value="">{$t('entity.all')}</option>
        {#each $availableEntities as entity (entity)}
          <option value={entity}>{entity}</option>
        {/each}
      </select>
    {/if}
  </div>
{/if}

<style>
  .entity-switcher {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    padding: 0.75rem 1rem;
    border-bottom: 1px solid var(--border-color);
  }

  .entity-switcher--collapsed {
    align-items: center;
    padding: 0.75rem 0;
  }

  .entity-switcher__label {
    font-size: 0.7rem;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--text-secondary);
  }

  .entity-switcher__select {
    width: 100%;
    padding: 0.4rem 0.5rem;
    border: 1px solid var(--border-color);
    border-radius: 0.5rem;
    background: var(--surface);
    color: var(--text-primary);
    font-size: 0.875rem;
  }

  .entity-switcher__icon {
    color: var(--text-secondary);
  }
</style>

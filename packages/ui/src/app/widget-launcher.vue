<template>
  <button
    :aria-expanded="open"
    :aria-label="open ? $t('widget.launcher.close') : $t('widget.launcher.open')"
    class="widget-launcher"
    type="button"
    @click="emit('toggle')"
  >
    <wt-icon
      class="widget-launcher__icon"
      icon="chat--filled"
    />
    <wt-badge
      v-if="unreadCount"
      :value="badgeValue"
      class="widget-launcher__badge"
      severity="error"
    />
  </button>
</template>

<script setup lang="ts">
import WtBadge from '@webitel/ui-sdk/components/wt-badge-new/wt-badge.vue';
import WtIcon from '@webitel/ui-sdk/components/wt-icon/wt-icon.vue';
import { computed } from 'vue';

const props = defineProps<{
	open: boolean;
	unreadCount: number;
}>();

const emit = defineEmits<{
	toggle: [];
}>();

const MAX_SHOWN_UNREAD = 99;

const badgeValue = computed(() =>
	props.unreadCount > MAX_SHOWN_UNREAD
		? `${MAX_SHOWN_UNREAD}+`
		: props.unreadCount,
);
</script>

<style scoped>
.widget-launcher {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: var(--wt-widget-components-launcher-sizes-size);
  height: var(--wt-widget-components-launcher-sizes-size);
  padding: 0;
  border: none;
  border-radius: 50%;
  background: var(--wt-widget-components-launcher-colors-background);
  /* [Claude] wt-icon fills with this ui-sdk variable. */
  --icon-color: var(--wt-widget-components-launcher-colors-icon-color);
  box-shadow: var(--wt-widget-launcher-shadow);
  cursor: pointer;
  transition:
    width var(--transition),
    height var(--transition),
    margin var(--transition),
    background-color var(--transition);
}

/* [Claude] Figma Л8: the button grows to its hover size and darkens. The negative margin (half the growth) keeps the space it takes the same, so it grows from its center instead of from the corner the widget is pinned to. */
.widget-launcher:hover {
  width: var(--wt-widget-components-launcher-sizes-hover-size);
  height: var(--wt-widget-components-launcher-sizes-hover-size);
  margin: calc(
    (
        var(--wt-widget-components-launcher-sizes-size) -
        var(--wt-widget-components-launcher-sizes-hover-size)
      ) /
      2
  );
  background: var(--wt-widget-components-launcher-colors-hover-background);
}

.widget-launcher:focus-visible {
  outline: 2px solid var(--wt-widget-components-launcher-colors-background);
  outline-offset: var(--spacing-3xs);
}

/* [Claude] Two classes: ui-sdk's `wt-icon--size-*` sets the size with one, and its sheet is adopted after the component styles. */
.widget-launcher .widget-launcher__icon {
  width: var(--wt-widget-components-launcher-sizes-icon-size);
  height: var(--wt-widget-components-launcher-sizes-icon-size);
  transition:
    width var(--transition),
    height var(--transition);
}

.widget-launcher:hover .widget-launcher__icon {
  width: var(--wt-widget-components-launcher-sizes-hover-icon-size);
  height: var(--wt-widget-components-launcher-sizes-hover-icon-size);
}

/* [Claude] Figma Л2: a small rounded square with a bold count, smaller than ui-sdk's default badge. */
.widget-launcher__badge {
  position: absolute;
  top: calc(-1 * var(--spacing-3xs));
  right: calc(-1 * var(--spacing-3xs));
  box-sizing: border-box;
  min-width: var(--wt-widget-components-launcher-sizes-badge-size);
  height: var(--wt-widget-components-launcher-sizes-badge-size);
  padding: 0 var(--spacing-2xs);
  border: var(--wt-widget-components-launcher-sizes-badge-border-width) solid
    var(--wt-widget-components-launcher-colors-badge-border-color);
  border-radius: var(--wt-widget-semantic-radius-lg);
  background: var(--wt-widget-components-launcher-colors-badge-background);
  color: var(--wt-widget-components-launcher-colors-badge-text-color);
  /* [Claude] Size and line height come from wt-badge's typo-caption (12/16); Figma's count is bold. */
  font-weight: 700;
}
</style>

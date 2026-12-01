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
      :color="IconColor.ON_DARK"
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
import { IconColor } from '@webitel/ui-sdk/enums';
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

<style>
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
  box-shadow: var(--wt-widget-launcher-shadow);
  cursor: pointer;
  transition:
    transform var(--transition),
    background-color var(--transition);
}

/* [Claude] Figma Л8: the button grows to 67.2px (×1.12) and darkens on hover. */
.widget-launcher:hover {
  transform: scale(1.12);
  background: var(--wt-widget-components-launcher-colors-hover-background);
}

.widget-launcher:focus-visible {
  outline: 2px solid var(--wt-widget-components-launcher-colors-background);
  outline-offset: var(--spacing-3xs);
}

/* [Claude] Two classes: ui-sdk's `wt-icon--color-*` sets the fill with one, and its sheet is adopted after the component styles. */
.widget-launcher .widget-launcher__icon {
  width: 28px;
  height: 28px;
  fill: var(--wt-widget-components-launcher-colors-icon-color);
}

/* [Claude] Figma Л2: a 22px rounded square with a bold count, smaller than ui-sdk's default badge. */
.widget-launcher__badge {
  position: absolute;
  top: calc(-1 * var(--spacing-3xs));
  right: calc(-1 * var(--spacing-3xs));
  box-sizing: border-box;
  min-width: 22px;
  height: 22px;
  padding: 0 var(--spacing-2xs);
  border: 2px solid var(--wt-widget-components-launcher-colors-badge-border-color);
  border-radius: var(--wt-widget-semantic-radius-lg);
  background: var(--wt-widget-components-launcher-colors-badge-background);
  color: var(--wt-widget-components-launcher-colors-badge-text-color);
  /* [Claude] Size and line height come from wt-badge's typo-caption (12/16); Figma's count is bold. */
  font-weight: 700;
}
</style>

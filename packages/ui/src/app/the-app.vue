<template>
  <div class="webitel-widget">
    <!-- [Claude] Mounted on the first open and kept afterwards, so reopening is instant and the window keeps its state. -->
    <widget-window
      v-if="wasOpened"
      v-show="isOpen"
      @close="close"
    />
    <widget-launcher
      :open="isOpen"
      :unread-count="unreadCount"
      @toggle="toggle"
    />
  </div>
</template>

<script setup lang="ts">
import type { WebWidgetClient } from '@webitel/web-widget-core';
import {
	defineAsyncComponent,
	type PropType,
	ref,
	toRef,
	useShadowRoot,
} from 'vue';
import { provideWidgetClient } from '../composables/widget-client';
import { useHostEvents } from '../public-api/events';
import { setupShadowRoot } from '../shadow';
import WidgetLauncher from './widget-launcher.vue';

// [Claude] A separate chunk, downloaded on the first open: the page only pays for the launcher (see build/check-size.ts).
const WidgetWindow = defineAsyncComponent(() => import('./widget-window.vue'));

const props = defineProps({
	client: {
		type: Object as PropType<WebWidgetClient | null>,
		default: null,
	},
});

// [Claude] Runs before any child renders, so ui-sdk styles, PrimeVue's theme and its overlays already target this element's shadow root.
const shadowRoot = useShadowRoot();
if (shadowRoot) {
	setupShadowRoot(shadowRoot);
}

const clientRef = toRef(props, 'client');
const { unreadCount } = provideWidgetClient(clientRef);

const isOpen = ref(false);
const wasOpened = ref(false);

const open = () => {
	isOpen.value = true;
	wasOpened.value = true;
};

const close = () => {
	isOpen.value = false;
};

const toggle = () => {
	if (isOpen.value) {
		close();
	} else {
		open();
	}
};

useHostEvents({
	client: clientRef,
	isOpen,
	unreadCount,
});

// [Claude] Vue puts exposed members on the element itself: `document.querySelector('webitel-widget').open()`.
defineExpose({
	open,
	close,
	toggle,
});
</script>

<style src="../css/theme.css"></style>

<style>
.webitel-widget {
  position: fixed;
  right: var(--wt-widget-semantic-padding-md);
  bottom: var(--wt-widget-semantic-padding-md);
  z-index: var(--wt-widget-z-index);
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: var(--wt-widget-semantic-gap-sm);
}
</style>

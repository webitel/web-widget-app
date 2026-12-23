<template>
  <div class="webitel-web-widget">
    <!-- [Claude] Mounted on the first open and kept afterwards, so reopening is instant and the window keeps its state. Rises from the launcher's corner when it opens and sinks back when it closes. -->
    <transition name="widget-window">
      <widget-window
        v-if="isWindowInitialized"
        v-show="isOpen"
        @close="close"
      />
    </transition>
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
	/** The widget's own fonts (site script). `false`: none is declared or downloaded, and text uses the browser's default sans-serif. */
	loadFonts: {
		// [Claude] Boolean when set as a property; from the `load-fonts` attribute it arrives as text, where "false" would otherwise read as true.
		type: [
			Boolean,
			String,
		] as PropType<boolean | string>,
		default: true,
	},
});

// [Claude] Runs before any child renders, so ui-sdk styles, PrimeVue's theme and its overlays already target this element's shadow root.
const shadowRoot = useShadowRoot();
if (shadowRoot) {
	setupShadowRoot(shadowRoot, {
		loadFonts: props.loadFonts !== false && props.loadFonts !== 'false',
	});
}

const clientRef = toRef(props, 'client');
const { unreadCount } = provideWidgetClient(clientRef);

const isOpen = ref(false);
const isWindowInitialized = ref(false);

const open = () => {
	isOpen.value = true;
	isWindowInitialized.value = true;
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

// [Claude] Vue puts exposed members on the element itself: `document.querySelector('webitel-web-widget').open()`.
defineExpose({
	open,
	close,
	toggle,
});
</script>

<style src="../css/theme.css"></style>

<style scoped>
.webitel-web-widget {
  position: fixed;
  right: var(--wt-widget-semantic-padding-md);
  bottom: var(--wt-widget-semantic-padding-md);
  z-index: var(--wt-widget-z-index);
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: var(--wt-widget-semantic-gap-sm);
}

.widget-window-enter-active,
.widget-window-leave-active {
  transform-origin: bottom right;
}

.widget-window-enter-active {
  transition:
    opacity 200ms ease-out,
    transform 200ms ease-out;
}

.widget-window-leave-active {
  transition:
    opacity 150ms ease-in,
    transform 150ms ease-in;
}

.widget-window-enter-from,
.widget-window-leave-to {
  opacity: 0;
  transform: translateY(var(--wt-widget-semantic-gap-xs)) scale(0.96);
}

/* [Claude] Visitors who ask for less motion get a plain fade. */
@media (prefers-reduced-motion: reduce) {
  .widget-window-enter-from,
  .widget-window-leave-to {
    transform: none;
  }
}
</style>

<template>
  <div class="webitel-widget">
    <!-- [Claude] Mounted on the first open and kept afterwards, so reopening is instant and the window keeps its state. -->
    <widget-window
      v-if="wasOpened"
      v-show="isOpen"
      @close="close"
    />
    <!-- [Claude] Hidden while the window is open: the window's own close button takes over. Kept mounted, so the badge stays up to date. -->
    <widget-launcher
      v-show="!isOpen"
      :open="isOpen"
      :unread-count="unreadCount"
      @toggle="toggle"
    />
  </div>
</template>

<script setup lang="ts">
import type { WebWidgetClient } from '@webitel/web-widget-core';
import { usePrimeVue } from 'primevue/config';
import {
	computed,
	defineAsyncComponent,
	ref,
	toRef,
	useShadowRoot,
	watch,
} from 'vue';
import { useI18n } from 'vue-i18n';
import { useHostEvents } from '../public-api/events';
import { setupShadowRoot } from '../shadow';
import WidgetLauncher from './components/widget-launcher.vue';
import { provideWidgetClient } from './composables/widget-client';
import { loadPrimevueLocale, resolveLanguage } from './locale/i18n';

// [Claude] A separate chunk, downloaded on the first open: the page only pays for the launcher (see build/check-size.ts).
const WidgetWindow = defineAsyncComponent(
	() => import('./components/widget-window.vue'),
);

const props = withDefaults(
	defineProps<{
		client?: WebWidgetClient | null;
		/** Interface language (`uk`, `en`, …). Without it: the page's `<html lang>`, then the browser's languages, then English. */
		language?: string | null;
		/** The widget's own fonts (site script). `false`: none is declared or downloaded, and text uses the browser's default sans-serif. A string from the `load-fonts` attribute, where "false" would otherwise read as true. */
		loadFonts?: boolean | string;
	}>(),
	{
		client: null,
		language: null,
		loadFonts: true,
	},
);

// [Claude] Runs before any child renders, so ui-sdk styles, PrimeVue's theme and its overlays already target this element's shadow root.
const shadowRoot = useShadowRoot();
if (shadowRoot) {
	setupShadowRoot(shadowRoot, {
		loadFonts: props.loadFonts !== false && props.loadFonts !== 'false',
	});
}

const { locale } = useI18n({
	useScope: 'global',
});
const primevue = usePrimeVue();
const resolvedLanguage = computed(() => resolveLanguage(props.language));

// [Claude] Before the first render, so texts appear in the right language straight away; PrimeVue's own texts follow once their file has loaded.
watch(
	resolvedLanguage,
	(current) => {
		locale.value = current;
		loadPrimevueLocale(current).then((primevueLocale) => {
			if (resolvedLanguage.value === current) {
				primevue.config.locale = primevueLocale;
			}
		});
	},
	{
		immediate: true,
	},
);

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

<style src="./css/theme.css"></style>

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

<template>
  <div class="webitel-web-widget">
    <!-- [Claude] Mounted on the first open and kept afterwards, so reopening is instant and the window keeps its state. Rises from the launcher's corner when it opens and sinks back when it closes. -->
    <transition
      name="widget-window"
      @after-leave="onWindowHidden"
      @leave-cancelled="onWindowHidden"
    >
      <widget-window
        v-if="isWindowInitialized"
        v-show="isOpen"
        @close="close"
        @ready="onWindowReady"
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
import { usePrimeVue } from 'primevue/config';
import {
	computed,
	defineAsyncComponent,
	nextTick,
	type PropType,
	ref,
	toRef,
	useShadowRoot,
	watch,
} from 'vue';
import { useI18n } from 'vue-i18n';
import { provideWidgetClient } from '../composables/widget-client';
import { loadPrimevueLocale, resolveLanguage } from '../i18n';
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
	/** Interface language (`uk`, `en`, …). Without it: the page's `<html lang>`, then the browser's languages, then English. */
	language: {
		type: String as PropType<string | null>,
		default: null,
	},
	/** Webitel's fonts, loaded by the site script only (npm: the site's `fonts.css` import). `false`: none is declared or downloaded, and text uses the browser's default sans-serif. */
	loadWebitelFonts: {
		// [Claude] Boolean when set as a property; from the `load-webitel-fonts` attribute it arrives as text, where "false" would otherwise read as true.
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
		loadWebitelFonts:
			props.loadWebitelFonts !== false && props.loadWebitelFonts !== 'false',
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
const isWindowInitialized = ref(false);

// [Claude] open/close/toggle return promises: the window's code downloads on the first open, and closing ends with an animation, so a site can wait for either before doing something with the window.
let isWindowReady = false;
let windowReady: Promise<void> | undefined;
let resolveWindowReady = () => {};
let resolveWindowHidden = () => {};

const onWindowReady = () => {
	isWindowReady = true;
	resolveWindowReady();
};

const onWindowHidden = () => {
	resolveWindowHidden();
};

const open = async (): Promise<void> => {
	windowReady ??= new Promise((resolve) => {
		resolveWindowReady = resolve;
	});
	isOpen.value = true;
	isWindowInitialized.value = true;
	await windowReady;
	await nextTick();
};

const close = async (): Promise<void> => {
	if (!isOpen.value) {
		return;
	}
	// [Claude] A window that hasn't rendered yet has nothing to animate away.
	const hidden = isWindowReady
		? new Promise<void>((resolve) => {
				resolveWindowHidden = resolve;
			})
		: nextTick();
	isOpen.value = false;
	await hidden;
};

const toggle = (): Promise<void> => (isOpen.value ? close() : open());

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

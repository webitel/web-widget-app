<template>
  <section
    :aria-label="$t('widget.window.label')"
    class="widget-window"
    role="dialog"
  >
    <header class="widget-window__header">
      <div class="widget-window__header-start">
        <slot name="header" />
      </div>
      <div class="widget-window__actions">
        <slot name="actions" />
        <wt-button
          :aria-label="$t('widget.window.close')"
          :color="ButtonColor.SECONDARY"
          :variant="ButtonVariant.TEXT"
          icon="close"
          @click="emit('close')"
        />
      </div>
    </header>

    <div class="widget-window__body">
      <slot />
    </div>

    <footer class="widget-window__footer typo-body-2">
      <i18n-t
        keypath="widget.footer.poweredBy"
        scope="global"
      >
        <template #brand>
          <strong class="widget-window__brand">Webitel</strong>
        </template>
      </i18n-t>
    </footer>
  </section>
</template>

<script setup lang="ts">
import WtButton from '@webitel/ui-sdk/components/wt-button/wt-button.vue';
import { ButtonColor, ButtonVariant } from '@webitel/ui-sdk/enums';
import { onMounted } from 'vue';

// [Claude] The frame every widget screen shares (Figma "39. Оператор / Чат", "4. Головна / Базова"): header with the screen's own content on the left and the close button on the right, the screen in the body, the "Powered by" footer. Loaded only on the first open, see the-app.vue.
const emit = defineEmits<{
	close: [];
	/** The window is in the DOM: the first time, once its chunk has loaded. */
	ready: [];
}>();

onMounted(() => emit('ready'));
</script>

<style scoped>
.widget-window {
  display: flex;
  flex-direction: column;
  width: var(--wt-widget-components-widget-sizes-width);
  height: var(--wt-widget-components-widget-sizes-height);
  max-width: calc(100vw - 2 * var(--wt-widget-semantic-padding-md));
  max-height: calc(
    100vh - 2 * var(--wt-widget-semantic-padding-md) - var(--wt-widget-components-launcher-sizes-size) -
      var(--wt-widget-semantic-gap-sm)
  );
  overflow: hidden;
  border: 1px solid var(--wt-widget-components-widget-colors-border-color);
  border-radius: var(--wt-widget-components-widget-sizes-border-radius);
  background: var(--wt-widget-components-widget-colors-background);
  box-shadow: var(--wt-widget-window-shadow);
}

.widget-window__header {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: space-between;
  gap: var(--wt-widget-components-header-sizes-left-gap);
  padding: var(--wt-widget-components-header-sizes-padding);
  border-bottom: 1px solid var(--wt-widget-components-header-colors-border-color);
  background: var(--wt-widget-components-header-colors-background);
  color: var(--wt-widget-components-header-colors-text-color);
  /* [Claude] Header icons (close, menu) take the header's text color: wt-icon fills with this ui-sdk variable, and a text-variant wt-button doesn't color its icon itself. */
  --icon-color: var(--wt-widget-components-header-colors-text-color);
}

.widget-window__header-start {
  display: flex;
  align-items: center;
  gap: var(--wt-widget-components-header-sizes-left-gap);
  min-width: 0;
}

.widget-window__actions {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: var(--wt-widget-components-header-sizes-actions-gap);
}

.widget-window__body {
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
}

.widget-window__footer {
  flex-shrink: 0;
  padding: var(--wt-widget-components-footer-sizes-padding-top) var(--spacing-sm)
    var(--wt-widget-components-footer-sizes-padding-bottom);
  border-top: 1px solid var(--wt-widget-components-footer-colors-border-color);
  background: var(--wt-widget-components-footer-colors-background);
  color: var(--wt-widget-components-footer-colors-text-color);
  text-align: center;
}

.widget-window__brand {
  font-weight: 600;
}
</style>

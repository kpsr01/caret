(function initClaudeCaret() {
  if (!window.CaretInjector || window.__caretClaudeLoaded) {
    return;
  }
  window.__caretClaudeLoaded = true;

  function setSiteMarker() {
    if (document.body) {
      document.body.dataset.caretSite = "claude";
    }
  }

  function resolveContainer() {
    var toolbar = document.querySelector("div.relative.flex.gap-2.w-full.items-center");
    if (toolbar) {
      return toolbar;
    }

    var modelSelector = document.querySelector('button[data-testid="model-selector-dropdown"]');
    if (!modelSelector) {
      return null;
    }

    return modelSelector.closest("div.relative.flex.gap-2.w-full.items-center");
  }

  function injectClaudeButton(container) {
    var modelSelector = container.querySelector('button[data-testid="model-selector-dropdown"]');
    if (!modelSelector) {
      return false;
    }

    var modelWrapper = modelSelector.closest("div.transition-all.duration-200.ease-out");
    if (!modelWrapper || !modelWrapper.parentElement) {
      return false;
    }

    var sendArea = container.querySelector("div.shrink-0.flex.items-center.w-8.z-10");
    var sendButton = sendArea ? sendArea.querySelector("button") : null;

    if (!sendButton) {
      sendButton = container.querySelector('button[type="submit"]');
    }

    if (!sendButton) {
      return false;
    }

    var caretButton = window.CaretInjector.createCaretButton(sendButton);
    modelWrapper.insertAdjacentElement("afterend", caretButton);
    return true;
  }

  if (document.body) {
    setSiteMarker();
  } else {
    document.addEventListener("DOMContentLoaded", setSiteMarker, { once: true });
  }

  window.CaretInjector.observeAndInject(resolveContainer, injectClaudeButton);
})();

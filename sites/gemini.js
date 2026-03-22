(function initGeminiCaret() {
  if (!window.CaretInjector || window.__caretGeminiLoaded) {
    return;
  }
  window.__caretGeminiLoaded = true;

  function setSiteMarker() {
    if (document.body) {
      document.body.dataset.caretSite = "gemini";
    }
  }

  function injectGeminiButton(container) {
    var modelPicker = container.querySelector("div.model-picker-container");
    var inputButtonsGroup = container.querySelector("div.input-buttons-wrapper-bottom");
    var sendButton = container.querySelector("button.send-button");

    if (!modelPicker || !inputButtonsGroup || !sendButton) {
      return false;
    }

    if (!modelPicker.parentElement || modelPicker.parentElement !== inputButtonsGroup.parentElement) {
      return false;
    }

    var caretButton = window.CaretInjector.createCaretButton(sendButton);
    modelPicker.insertAdjacentElement("afterend", caretButton);
    return true;
  }

  if (document.body) {
    setSiteMarker();
  } else {
    document.addEventListener("DOMContentLoaded", setSiteMarker, { once: true });
  }

  window.CaretInjector.observeAndInject("div.trailing-actions-wrapper", injectGeminiButton);
})();

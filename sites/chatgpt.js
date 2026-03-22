(function initChatGPTCaret() {
  if (!window.CaretInjector || window.__caretChatGPTLoaded) {
    return;
  }
  window.__caretChatGPTLoaded = true;

  function setSiteMarker() {
    if (document.body) {
      document.body.dataset.caretSite = "chatgpt";
    }
  }

  function resolveContainer() {
    var trailingGrid = document.querySelector('div[style*="grid-area: trailing"]') ||
      document.querySelector('div[class*="grid-area:trailing"]');
    if (trailingGrid) {
      var trailingInner = trailingGrid.querySelector("div.ms-auto.flex.items-center.gap-1\\.5") ||
        trailingGrid.querySelector("div.ms-auto.flex.items-center");
      return trailingInner || trailingGrid;
    }

    var dictateButton = document.querySelector('button[aria-label="Dictate button"]');
    if (!dictateButton) {
      return null;
    }

    return dictateButton.closest("div.ms-auto.flex.items-center") || dictateButton.parentElement;
  }

  function findSendButton(container) {
    return (
      container.querySelector('button[aria-label="Start Voice"]') ||
      container.querySelector("button.composer-submit-button-color") ||
      document.querySelector("button.composer-submit-button-color")
    );
  }

  function injectChatGPTButton(container) {
    var dictateButton = container.querySelector('button[aria-label="Dictate button"]') ||
      document.querySelector('button[aria-label="Dictate button"]');

    if (!dictateButton) {
      return false;
    }

    var dictateSpan = dictateButton.parentElement;
    if (!dictateSpan || dictateSpan.tagName !== "SPAN") {
      return false;
    }

    var sendButton = findSendButton(container);
    if (!sendButton) {
      return false;
    }

    var caretButton = window.CaretInjector.createCaretButton(sendButton);
    var caretSpan = document.createElement("span");
    caretSpan.appendChild(caretButton);

    dictateSpan.insertAdjacentElement("afterend", caretSpan);
    return true;
  }

  if (document.body) {
    setSiteMarker();
  } else {
    document.addEventListener("DOMContentLoaded", setSiteMarker, { once: true });
  }

  window.CaretInjector.observeAndInject(resolveContainer, injectChatGPTButton);
})();

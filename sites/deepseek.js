(function initDeepSeekCaret() {
  if (!window.CaretInjector || window.__caretDeepSeekLoaded) {
    return;
  }
  window.__caretDeepSeekLoaded = true;

  function setSiteMarker() {
    if (document.body) {
      document.body.dataset.caretSite = "deepseek";
    }
  }

  function findActionBarFromTextarea() {
    var textarea = document.querySelector('textarea[placeholder="Message DeepSeek"]');
    if (!textarea) {
      return null;
    }

    var current = textarea.parentElement;
    while (current) {
      var actionBar = current.querySelector("div.ec4f5d61") ||
        current.querySelector("div[class*='ec4f5d61']");
      if (actionBar) {
        return actionBar;
      }

      var fileSection = current.querySelector("div.bf38813a");
      if (fileSection && fileSection.parentElement) {
        return fileSection.parentElement;
      }

      var buttonRow = current.querySelector("button");
      if (buttonRow && buttonRow.parentElement && buttonRow.parentElement.children.length > 1) {
        return buttonRow.parentElement;
      }

      current = current.parentElement;
    }

    return null;
  }

  function resolveContainer() {
    var actionBars = document.querySelectorAll("div.ec4f5d61");
    for (var i = 0; i < actionBars.length; i += 1) {
      if (actionBars[i].querySelector("div.bf38813a")) {
        return actionBars[i];
      }
    }

    return findActionBarFromTextarea();
  }

  function findFileSection(actionBar) {
    var fileSection = actionBar.querySelector("div.bf38813a");
    if (fileSection) {
      return fileSection;
    }

    var fileInput = actionBar.querySelector('input[type="file"]');
    if (!fileInput) {
      return null;
    }

    return fileInput.closest("div");
  }

  function findSendButton(fileSection) {
    var primary = fileSection.querySelector("div._7436101") ||
      fileSection.querySelector("div[class*='_7436101']");

    if (primary) {
      var iconParentButton = primary.closest("button");
      if (iconParentButton && fileSection.contains(iconParentButton)) {
      return {
        anchor: iconParentButton,
        styleTarget: iconParentButton
      };
      }

      return {
        anchor: primary,
        styleTarget: primary
      };
    }

    var buttonCandidates = fileSection.querySelectorAll("button");
    if (!buttonCandidates.length) {
      return null;
    }

    var lastButton = buttonCandidates[buttonCandidates.length - 1];
    return {
      anchor: lastButton,
      styleTarget: lastButton
    };
  }

  function resolveInsertionAnchor(fileSection, sendAnchor) {
    var current = sendAnchor;
    while (current && current.parentElement && current.parentElement !== fileSection) {
      if (current.parentElement.children.length === 1) {
        current = current.parentElement;
        continue;
      }

      break;
    }

    return current;
  }

  function injectDeepSeekButton(container) {
    var fileSection = findFileSection(container);
    if (!fileSection) {
      return false;
    }

    var sendButtonInfo = findSendButton(fileSection);
    if (!sendButtonInfo || !sendButtonInfo.anchor) {
      return false;
    }

    var insertionAnchor = resolveInsertionAnchor(fileSection, sendButtonInfo.anchor);
    if (!insertionAnchor || !insertionAnchor.parentElement) {
      return false;
    }

    var caretButton = window.CaretInjector.createCaretButton(sendButtonInfo.styleTarget);
    insertionAnchor.parentElement.insertBefore(caretButton, insertionAnchor);
    return true;
  }

  if (document.body) {
    setSiteMarker();
  } else {
    document.addEventListener("DOMContentLoaded", setSiteMarker, { once: true });
  }

  window.CaretInjector.observeAndInject(resolveContainer, injectDeepSeekButton);
})();

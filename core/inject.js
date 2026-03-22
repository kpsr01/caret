(function initCaretInjector() {
  if (window.CaretInjector) {
    return;
  }

  var CARET_QUESTIONS = [
    {
      id: "objective",
      label: "What should the improved prompt prioritize?",
      type: "choice",
      options: [
        "Clearer instructions",
        "Higher quality output",
        "More concise response",
        "More creative response"
      ]
    },
    {
      id: "audience",
      label: "Who is the output for?",
      type: "text",
      placeholder: "e.g. Product managers, senior engineers, students"
    },
    {
      id: "format",
      label: "How should the response be formatted?",
      type: "choice",
      options: [
        "Structured bullets",
        "Step-by-step plan",
        "Checklist",
        "Ready-to-send draft"
      ]
    }
  ];

  var caretInlineState = null;

  function isTransparent(colorValue) {
    if (!colorValue) {
      return true;
    }

    var normalized = colorValue.trim().toLowerCase();
    if (!normalized || normalized === "transparent") {
      return true;
    }

    var fnMatch = normalized.match(/^rgba?\((.*)\)$/);
    if (!fnMatch) {
      return false;
    }

    var content = fnMatch[1].trim();
    if (content.indexOf("/") !== -1) {
      var slashParts = content.split("/");
      var alphaSlash = slashParts[1] ? slashParts[1].trim() : "";
      return parseFloat(alphaSlash) === 0;
    }

    var commaParts = content.split(",");
    if (commaParts.length < 4) {
      return false;
    }

    return parseFloat(commaParts[3]) === 0;
  }

  function normalizeColor(colorValue, fallback) {
    return isTransparent(colorValue) ? fallback : colorValue;
  }

  function parseRgbColor(colorValue) {
    if (!colorValue) {
      return null;
    }

    var normalized = colorValue.trim().toLowerCase();
    var fnMatch = normalized.match(/^rgba?\((.*)\)$/);
    if (!fnMatch) {
      return null;
    }

    var content = fnMatch[1].trim();
    if (content.indexOf("/") !== -1) {
      content = content.split("/")[0].trim();
    }

    var parts = content.indexOf(",") !== -1 ? content.split(",") : content.split(/\s+/);
    if (parts.length < 3) {
      return null;
    }

    var red = parseFloat(parts[0]);
    var green = parseFloat(parts[1]);
    var blue = parseFloat(parts[2]);

    if (Number.isNaN(red) || Number.isNaN(green) || Number.isNaN(blue)) {
      return null;
    }

    return {
      red: Math.max(0, Math.min(255, red)),
      green: Math.max(0, Math.min(255, green)),
      blue: Math.max(0, Math.min(255, blue))
    };
  }

  function parsePixelValue(sizeValue) {
    if (typeof sizeValue === "number") {
      if (!Number.isFinite(sizeValue) || sizeValue <= 0) {
        return null;
      }

      return sizeValue;
    }

    if (typeof sizeValue !== "string") {
      return null;
    }

    var normalized = sizeValue.trim().toLowerCase();
    if (!normalized || normalized === "none" || normalized.slice(-2) !== "px") {
      return null;
    }

    var parsed = parseFloat(normalized.slice(0, -2));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return null;
    }

    return parsed;
  }

  function isChatGPTSite() {
    if (document.body && document.body.dataset && document.body.dataset.caretSite === "chatgpt") {
      return true;
    }

    return /(^|\.)chatgpt\.com$/i.test(window.location.hostname || "");
  }

  function resolveInlineMaxHeight(anchorElement) {
    // We now expand ChatGPT's composer, so no max-height constraint needed
    // Return empty string to allow the panel to size naturally
    return "";
  }

  function rgbaFromColor(colorValue, alpha, fallback) {
    var rgb = parseRgbColor(colorValue);
    if (!rgb) {
      return fallback;
    }

    return "rgba(" + rgb.red + ", " + rgb.green + ", " + rgb.blue + ", " + alpha + ")";
  }

  function isDarkColorValue(colorValue) {
    var rgb = parseRgbColor(colorValue);
    if (!rgb) {
      return false;
    }

    var luminance = ((0.2126 * rgb.red) + (0.7152 * rgb.green) + (0.0722 * rgb.blue)) / 255;
    return luminance < 0.5;
  }

  function resolveBackgroundColor(element) {
    var current = element;
    while (current) {
      var currentStyles = window.getComputedStyle(current);
      if (!isTransparent(currentStyles.backgroundColor)) {
        return currentStyles.backgroundColor;
      }

      current = current.parentElement;
    }

    var bodyBackground = window.getComputedStyle(document.body).backgroundColor;
    if (!isTransparent(bodyBackground)) {
      return bodyBackground;
    }

    return "rgb(255, 255, 255)";
  }

  function resolveBorderColor(element) {
    var current = element;
    while (current) {
      var currentStyles = window.getComputedStyle(current);
      var borderColor = currentStyles.borderColor || currentStyles.borderTopColor;
      if (!isTransparent(borderColor)) {
        return borderColor;
      }

      current = current.parentElement;
    }

    return "rgba(120, 120, 120, 0.45)";
  }

  function invertStyles(sendButton) {
    var computedStyles = window.getComputedStyle(sendButton);
    var backgroundColor = normalizeColor(computedStyles.backgroundColor, "rgb(0, 0, 0)");
    var foregroundColor = normalizeColor(computedStyles.color, "rgb(255, 255, 255)");

    return {
      background: foregroundColor,
      color: backgroundColor,
      borderRadius: computedStyles.borderRadius,
      height: computedStyles.height,
      width: computedStyles.width
    };
  }

  function createCaretButton(sendButton) {
    var caretButton = document.createElement("button");

    caretButton.type = "button";
    caretButton.className = "caret-btn";
    caretButton.dataset.caretBtn = "true";
    caretButton.innerHTML = "<svg width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" style=\"margin-top: 2px;\"><path d=\"M18 15l-6-6-6 6\"/></svg>";

    caretButton.addEventListener("click", function handleCaretClick(event) {
      event.preventDefault();
      event.stopPropagation();
      showCaretInlinePanel(caretButton);
    });

    return caretButton;
  }

  function resolveContainer(containerSelector) {
    if (typeof containerSelector === "function") {
      try {
        return containerSelector();
      } catch (error) {
        return null;
      }
    }

    return document.querySelector(containerSelector);
  }

  function observeAndInject(containerSelector, injectFn) {
    if (typeof injectFn !== "function") {
      throw new Error("injectFn must be a function");
    }

    function runInjection() {
      var container = resolveContainer(containerSelector);
      if (!container) {
        return;
      }

      var markedInjected = container.dataset.caretInjected === "true";
      var existingButton = container.querySelector('[data-caret-btn="true"]');
      if (markedInjected && existingButton) {
        return;
      }

      if (existingButton) {
        container.dataset.caretInjected = "true";
        return;
      }

      if (markedInjected && !existingButton) {
        delete container.dataset.caretInjected;
      }

      var didInject = Boolean(injectFn(container));
      if (didInject) {
        container.dataset.caretInjected = "true";
      }
    }

    function startObserver() {
      runInjection();

      var observer = new MutationObserver(function onMutate() {
        runInjection();
      });

      observer.observe(document.body, {
        childList: true,
        subtree: true
      });
    }

    if (document.body) {
      startObserver();
      return;
    }

    document.addEventListener("DOMContentLoaded", startObserver, { once: true });
  }

  function findTextboxAnchor(caretButtonElement) {
    var editableSelector = [
      "textarea",
      "input[type=\"text\"]",
      "input[type=\"search\"]",
      "div[contenteditable=\"true\"]",
      "div[contenteditable=\"plaintext-only\"]",
      "[role=\"textbox\"]"
    ].join(", ");

    function isElementVisible(element) {
      if (!element || !element.getBoundingClientRect) {
        return false;
      }

      var rect = element.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return false;
      }

      var styles = window.getComputedStyle(element);
      return styles.display !== "none" && styles.visibility !== "hidden";
    }

    function isValidEditable(element) {
      if (!element || element.closest('[data-caret-inline-root="true"]')) {
        return false;
      }

      if (element.dataset && element.dataset.caretInlineHidden === "true") {
        return false;
      }

      var tag = element.tagName;
      if (tag === "INPUT") {
        return !element.disabled && !element.readOnly;
      }

      if (tag === "TEXTAREA") {
        return !element.disabled && !element.readOnly;
      }

      if (element.isContentEditable) {
        return true;
      }

      return element.getAttribute("role") === "textbox";
    }

    var roots = [];
    if (caretButtonElement && caretButtonElement.closest) {
      var formRoot = caretButtonElement.closest("form");
      if (formRoot) {
        roots.push(formRoot);
      }

      var composerRoot = caretButtonElement.closest('[class*="composer"], [class*="prompt"], [class*="input"], [role="group"]');
      if (composerRoot && roots.indexOf(composerRoot) === -1) {
        roots.push(composerRoot);
      }
    }

    roots.push(document);

    var candidates = [];
    for (var rootIndex = 0; rootIndex < roots.length; rootIndex += 1) {
      var root = roots[rootIndex];
      var rootCandidates = root.querySelectorAll(editableSelector);
      for (var candidateIndex = 0; candidateIndex < rootCandidates.length; candidateIndex += 1) {
        var candidate = rootCandidates[candidateIndex];
        if (isValidEditable(candidate) && isElementVisible(candidate)) {
          candidates.push(candidate);
        }
      }

      if (candidates.length > 0) {
        break;
      }
    }

    if (candidates.length === 0) {
      return null;
    }

    var anchorElement = null;
    var bestDistance = Number.POSITIVE_INFINITY;
    var buttonRect = caretButtonElement ? caretButtonElement.getBoundingClientRect() : null;
    var buttonCenterX = buttonRect ? (buttonRect.left + buttonRect.right) / 2 : window.innerWidth / 2;
    var buttonCenterY = buttonRect ? (buttonRect.top + buttonRect.bottom) / 2 : window.innerHeight;

    for (var index = 0; index < candidates.length; index += 1) {
      var candidateRect = candidates[index].getBoundingClientRect();
      var centerX = (candidateRect.left + candidateRect.right) / 2;
      var centerY = (candidateRect.top + candidateRect.bottom) / 2;
      var dx = centerX - buttonCenterX;
      var dy = centerY - buttonCenterY;
      var distance = (dx * dx) + (dy * dy);

      if (distance < bestDistance) {
        bestDistance = distance;
        anchorElement = candidates[index];
      }
    }

    if (!anchorElement) {
      return null;
    }

    return {
      element: anchorElement,
      rect: anchorElement.getBoundingClientRect()
    };
  }

  function getEditableValue(editableElement) {
    if (!editableElement) {
      return "";
    }

    var tagName = editableElement.tagName;
    if (tagName === "TEXTAREA" || tagName === "INPUT") {
      return editableElement.value || "";
    }

    if (editableElement.isContentEditable || editableElement.getAttribute("role") === "textbox") {
      return editableElement.innerText || editableElement.textContent || "";
    }

    return "";
  }

  function dispatchEditableInput(editableElement) {
    if (!editableElement) {
      return;
    }

    var inputEvent = null;
    if (typeof window.InputEvent === "function") {
      try {
        inputEvent = new window.InputEvent("input", {
          bubbles: true,
          composed: true,
          inputType: "insertText",
          data: null
        });
      } catch (error) {
        inputEvent = null;
      }
    }

    if (!inputEvent) {
      try {
        inputEvent = new Event("input", { bubbles: true, composed: true });
      } catch (error) {
        inputEvent = new Event("input", { bubbles: true });
      }
    }

    try {
      editableElement.dispatchEvent(inputEvent);
    } catch (error) {
      return;
    }

    try {
      editableElement.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
    } catch (error) {
      return;
    }
  }

  function setNativeEditableValue(editableElement, nextValue) {
    if (!editableElement) {
      return;
    }

    var prototype = null;
    if (editableElement.tagName === "TEXTAREA" && window.HTMLTextAreaElement) {
      prototype = window.HTMLTextAreaElement.prototype;
    } else if (editableElement.tagName === "INPUT" && window.HTMLInputElement) {
      prototype = window.HTMLInputElement.prototype;
    }

    var descriptor = prototype ? Object.getOwnPropertyDescriptor(prototype, "value") : null;
    if (descriptor && typeof descriptor.set === "function") {
      descriptor.set.call(editableElement, nextValue);
      return;
    }

    editableElement.value = nextValue;
  }

  function resizeTextareaToContent(textarea) {
    if (!textarea || textarea.tagName !== "TEXTAREA") {
      return;
    }

    textarea.style.height = "auto";

    var scrollHeight = textarea.scrollHeight;
    if (!Number.isFinite(scrollHeight) || scrollHeight <= 0) {
      return;
    }

    var maxHeight = parsePixelValue(window.getComputedStyle(textarea).maxHeight);
    if (!maxHeight && isChatGPTSite()) {
      maxHeight = 251.6;
    }

    var nextHeight = maxHeight ? Math.min(scrollHeight, maxHeight) : scrollHeight;
    if (maxHeight && scrollHeight >= (maxHeight - 0.5)) {
      nextHeight = maxHeight;
    }

    textarea.style.height = (Math.round(nextHeight * 10) / 10) + "px";
  }

  function setEditableValue(editableElement, nextValue) {
    if (!editableElement) {
      return;
    }

    var normalizedValue = String(nextValue == null ? "" : nextValue);
    var tagName = editableElement.tagName;

    if (tagName === "TEXTAREA" || tagName === "INPUT") {
      setNativeEditableValue(editableElement, normalizedValue);

      if (tagName === "TEXTAREA") {
        resizeTextareaToContent(editableElement);
      }

      dispatchEditableInput(editableElement);

      if (tagName === "TEXTAREA") {
        requestAnimationFrame(function syncTextareaSizeAfterInput() {
          resizeTextareaToContent(editableElement);
        });
      }

      return;
    }

    if (editableElement.isContentEditable || editableElement.getAttribute("role") === "textbox") {
      editableElement.innerText = normalizedValue;
      dispatchEditableInput(editableElement);
    }
  }

  function focusEditableElement(editableElement) {
    if (!editableElement || typeof editableElement.focus !== "function") {
      return;
    }

    editableElement.focus();

    if (editableElement.tagName === "TEXTAREA" || editableElement.tagName === "INPUT") {
      var length = editableElement.value ? editableElement.value.length : 0;
      try {
        editableElement.setSelectionRange(length, length);
      } catch (error) {
        return;
      }
      return;
    }

    if (!editableElement.isContentEditable) {
      return;
    }

    try {
      var selection = window.getSelection();
      var range = document.createRange();
      range.selectNodeContents(editableElement);
      range.collapse(false);
      selection.removeAllRanges();
      selection.addRange(range);
    } catch (error) {
      return;
    }
  }

  function isAnsweredValue(value) {
    return typeof value === "string" && value.trim().length > 0;
  }

  function buildEnhancedPrompt(originalPrompt, answers) {
    var sourcePrompt = String(originalPrompt || "").trim();
    var guidance = [];

    if (isAnsweredValue(answers.objective)) {
      guidance.push("Primary goal: " + answers.objective.trim());
    }

    if (isAnsweredValue(answers.audience)) {
      guidance.push("Audience: " + answers.audience.trim());
    }

    if (isAnsweredValue(answers.format)) {
      guidance.push("Preferred format: " + answers.format.trim());
    }

    if (isAnsweredValue(answers.constraints)) {
      guidance.push("Constraints: " + answers.constraints.trim());
    }

    if (guidance.length === 0) {
      return sourcePrompt;
    }

    var output = [];
    if (sourcePrompt) {
      output.push(sourcePrompt);
      output.push("");
      output.push("Additional requirements:");
    } else {
      output.push("Create a response using these requirements:");
    }

    for (var index = 0; index < guidance.length; index += 1) {
      output.push("- " + guidance[index]);
    }

    output.push("");
    output.push("Keep the original intent and improve clarity, specificity, and structure.");
    return output.join("\n").trim();
  }

  function detectPlatform() {
    var site = document.body && document.body.dataset && document.body.dataset.caretSite;
    if (site) {
      return site;
    }

    var hostname = window.location.hostname || "";
    if (/(^|\.)claude\.ai$/i.test(hostname)) {
      return "claude";
    }
    if (/(^|\.)chatgpt\.com$/i.test(hostname) || /(^|\.)chat\.openai\.com$/i.test(hostname)) {
      return "chatgpt";
    }
    if (/(^|\.)gemini\.google\.com$/i.test(hostname)) {
      return "gemini";
    }
    if (/(^|\.)deepseek\.com$/i.test(hostname)) {
      return "deepseek";
    }

    return "generic";
  }

  function applyPlatformTheme(panelHost, platform, isDark) {
    if (!panelHost) {
      return;
    }

    panelHost.dataset.platform = platform;

    /* ================================================================
       CHATGPT THEME
       - Söhne font family
       - Teal accent (#10a37f)
       - Rounded corners (12px)
       - Subtle shadows
       ================================================================ */
    if (platform === "chatgpt") {
      panelHost.style.setProperty("--caret-inline-font-family", 'Söhne, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif');
      panelHost.style.setProperty("--caret-inline-accent", "#10a37f");
      panelHost.style.setProperty("--caret-inline-accent-text", "#ffffff");
      panelHost.style.setProperty("--caret-inline-accent-soft", "rgba(16, 163, 127, 0.12)");
      panelHost.style.setProperty("--caret-inline-radius", "16px");
      panelHost.style.setProperty("--caret-btn-radius", "10px");
      panelHost.style.setProperty("--caret-choice-radius", "10px");
      panelHost.style.setProperty("--caret-input-radius", "10px");
      panelHost.style.setProperty("--caret-source-radius", "10px");
      panelHost.style.setProperty("--caret-inline-gap", "14px");
      panelHost.style.setProperty("--caret-inline-padding", "16px 18px");
      panelHost.style.setProperty("--caret-choice-selected-bg", "rgba(16, 163, 127, 0.12)");
      panelHost.style.setProperty("--caret-choice-selected-text", "#10a37f");
      panelHost.style.setProperty("--caret-focus-ring", "0 0 0 2px rgba(16, 163, 127, 0.25)");

      if (isDark) {
        panelHost.style.setProperty("--caret-inline-bg", "#2f2f2f");
        panelHost.style.setProperty("--caret-inline-text", "#ececf1");
        panelHost.style.setProperty("--caret-inline-border", "rgba(255, 255, 255, 0.1)");
        panelHost.style.setProperty("--caret-inline-soft", "rgba(255, 255, 255, 0.06)");
        panelHost.style.setProperty("--caret-inline-soft-strong", "rgba(255, 255, 255, 0.12)");
        panelHost.style.setProperty("--caret-inline-input-bg", "rgba(255, 255, 255, 0.04)");
        panelHost.style.setProperty("--caret-inline-input-border", "rgba(255, 255, 255, 0.1)");
        panelHost.style.setProperty("--caret-inline-muted", "rgba(236, 236, 241, 0.6)");
        panelHost.style.setProperty("--caret-inline-shadow", "0 4px 16px rgba(0, 0, 0, 0.24)");
        panelHost.style.setProperty("--caret-source-border", "rgba(255, 255, 255, 0.08)");
      } else {
        panelHost.style.setProperty("--caret-inline-bg", "#ffffff");
        panelHost.style.setProperty("--caret-inline-text", "#0d0d0d");
        panelHost.style.setProperty("--caret-inline-border", "rgba(0, 0, 0, 0.1)");
        panelHost.style.setProperty("--caret-inline-soft", "rgba(0, 0, 0, 0.04)");
        panelHost.style.setProperty("--caret-inline-soft-strong", "rgba(0, 0, 0, 0.1)");
        panelHost.style.setProperty("--caret-inline-input-bg", "rgba(0, 0, 0, 0.02)");
        panelHost.style.setProperty("--caret-inline-input-border", "rgba(0, 0, 0, 0.1)");
        panelHost.style.setProperty("--caret-inline-muted", "rgba(13, 13, 13, 0.55)");
        panelHost.style.setProperty("--caret-inline-shadow", "0 4px 16px rgba(0, 0, 0, 0.08)");
        panelHost.style.setProperty("--caret-source-border", "rgba(0, 0, 0, 0.06)");
      }
      return;
    }

    /* ================================================================
       CLAUDE THEME
       - System font with refined weights
       - Warm terracotta/coral accent (#d97757)
       - Earth-tone backgrounds
       - Softer, warmer aesthetic
       ================================================================ */
    if (platform === "claude") {
      panelHost.style.setProperty("--caret-inline-font-family", '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen, Ubuntu, sans-serif');
      panelHost.style.setProperty("--caret-inline-accent", "#d97757");
      panelHost.style.setProperty("--caret-inline-accent-text", "#fdfaf6");
      panelHost.style.setProperty("--caret-inline-accent-soft", "rgba(217, 119, 87, 0.12)");
      panelHost.style.setProperty("--caret-inline-radius", "16px");
      panelHost.style.setProperty("--caret-btn-radius", "8px");
      panelHost.style.setProperty("--caret-choice-radius", "10px");
      panelHost.style.setProperty("--caret-input-radius", "10px");
      panelHost.style.setProperty("--caret-source-radius", "10px");
      panelHost.style.setProperty("--caret-inline-gap", "14px");
      panelHost.style.setProperty("--caret-inline-padding", "16px 18px");
      panelHost.style.setProperty("--caret-choice-selected-bg", "rgba(217, 119, 87, 0.1)");
      panelHost.style.setProperty("--caret-choice-selected-text", "#c4694d");
      panelHost.style.setProperty("--caret-focus-ring", "0 0 0 2px rgba(217, 119, 87, 0.2)");
      panelHost.style.setProperty("--caret-primary-shadow", "0 1px 3px rgba(217, 119, 87, 0.15)");

      if (isDark) {
        panelHost.style.setProperty("--caret-inline-bg", "#2a2521");
        panelHost.style.setProperty("--caret-inline-text", "#e8e4dc");
        panelHost.style.setProperty("--caret-inline-border", "#40382f");
        panelHost.style.setProperty("--caret-inline-soft", "rgba(255, 248, 240, 0.06)");
        panelHost.style.setProperty("--caret-inline-soft-strong", "rgba(255, 248, 240, 0.12)");
        panelHost.style.setProperty("--caret-inline-input-bg", "rgba(255, 248, 240, 0.04)");
        panelHost.style.setProperty("--caret-inline-input-border", "rgba(255, 248, 240, 0.12)");
        panelHost.style.setProperty("--caret-inline-muted", "rgba(232, 228, 220, 0.6)");
        panelHost.style.setProperty("--caret-inline-shadow", "0 4px 20px rgba(0, 0, 0, 0.28)");
        panelHost.style.setProperty("--caret-source-border", "rgba(255, 248, 240, 0.08)");
      } else {
        panelHost.style.setProperty("--caret-inline-bg", "#fdfaf6");
        panelHost.style.setProperty("--caret-inline-text", "#3d3929");
        panelHost.style.setProperty("--caret-inline-border", "#e8e0d4");
        panelHost.style.setProperty("--caret-inline-soft", "rgba(61, 57, 41, 0.05)");
        panelHost.style.setProperty("--caret-inline-soft-strong", "rgba(61, 57, 41, 0.1)");
        panelHost.style.setProperty("--caret-inline-input-bg", "rgba(61, 57, 41, 0.025)");
        panelHost.style.setProperty("--caret-inline-input-border", "rgba(61, 57, 41, 0.12)");
        panelHost.style.setProperty("--caret-inline-muted", "rgba(61, 57, 41, 0.55)");
        panelHost.style.setProperty("--caret-inline-shadow", "0 2px 12px rgba(61, 57, 41, 0.08)");
        panelHost.style.setProperty("--caret-source-border", "rgba(61, 57, 41, 0.08)");
      }
      return;
    }

    /* ================================================================
       GEMINI THEME
       - Google Sans font family
       - Soft blue accent (#a8c7fa → #669df6)
       - Pill-shaped elements (large border-radius)
       - Clean, airy Material Design aesthetic
       ================================================================ */
    if (platform === "gemini") {
      panelHost.style.setProperty("--caret-inline-font-family", '"Google Sans", "Google Sans Text", Roboto, -apple-system, sans-serif');
      panelHost.style.setProperty("--caret-inline-accent", "#669df6");
      panelHost.style.setProperty("--caret-inline-accent-text", "#041e49");
      panelHost.style.setProperty("--caret-inline-accent-soft", "rgba(168, 199, 250, 0.18)");
      panelHost.style.setProperty("--caret-inline-radius", "24px");
      panelHost.style.setProperty("--caret-btn-radius", "20px");
      panelHost.style.setProperty("--caret-choice-radius", "14px");
      panelHost.style.setProperty("--caret-input-radius", "14px");
      panelHost.style.setProperty("--caret-source-radius", "14px");
      panelHost.style.setProperty("--caret-dot-radius", "4px");
      panelHost.style.setProperty("--caret-inline-gap", "16px");
      panelHost.style.setProperty("--caret-inline-padding", "18px 20px");
      panelHost.style.setProperty("--caret-choice-selected-bg", "rgba(168, 199, 250, 0.18)");
      panelHost.style.setProperty("--caret-choice-selected-text", "#669df6");
      panelHost.style.setProperty("--caret-focus-ring", "0 0 0 2px rgba(102, 157, 246, 0.3)");

      if (isDark) {
        panelHost.style.setProperty("--caret-inline-bg", "#1e1f20");
        panelHost.style.setProperty("--caret-inline-text", "#e3e3e3");
        panelHost.style.setProperty("--caret-inline-border", "#3c4043");
        panelHost.style.setProperty("--caret-inline-soft", "rgba(255, 255, 255, 0.06)");
        panelHost.style.setProperty("--caret-inline-soft-strong", "rgba(255, 255, 255, 0.12)");
        panelHost.style.setProperty("--caret-inline-input-bg", "rgba(255, 255, 255, 0.05)");
        panelHost.style.setProperty("--caret-inline-input-border", "rgba(255, 255, 255, 0.12)");
        panelHost.style.setProperty("--caret-inline-muted", "rgba(227, 227, 227, 0.6)");
        panelHost.style.setProperty("--caret-inline-shadow", "0 2px 16px rgba(0, 0, 0, 0.3)");
        panelHost.style.setProperty("--caret-source-border", "rgba(255, 255, 255, 0.08)");
        panelHost.style.setProperty("--caret-inline-accent", "#a8c7fa");
      } else {
        panelHost.style.setProperty("--caret-inline-bg", "#ffffff");
        panelHost.style.setProperty("--caret-inline-text", "#1f1f1f");
        panelHost.style.setProperty("--caret-inline-border", "#dadce0");
        panelHost.style.setProperty("--caret-inline-soft", "rgba(31, 31, 31, 0.04)");
        panelHost.style.setProperty("--caret-inline-soft-strong", "rgba(31, 31, 31, 0.1)");
        panelHost.style.setProperty("--caret-inline-input-bg", "rgba(31, 31, 31, 0.02)");
        panelHost.style.setProperty("--caret-inline-input-border", "rgba(31, 31, 31, 0.12)");
        panelHost.style.setProperty("--caret-inline-muted", "rgba(31, 31, 31, 0.55)");
        panelHost.style.setProperty("--caret-inline-shadow", "0 1px 6px rgba(0, 0, 0, 0.06)");
        panelHost.style.setProperty("--caret-source-border", "rgba(31, 31, 31, 0.06)");
      }
      return;
    }

    /* ================================================================
       DEEPSEEK THEME
       - Inter font family
       - Electric blue accent (#4D6BFE)
       - Sharp, modern corners
       - Tech-forward aesthetic
       ================================================================ */
    if (platform === "deepseek") {
      panelHost.style.setProperty("--caret-inline-font-family", 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif');
      panelHost.style.setProperty("--caret-inline-accent", "#4D6BFE");
      panelHost.style.setProperty("--caret-inline-accent-text", "#ffffff");
      panelHost.style.setProperty("--caret-inline-accent-soft", "rgba(77, 107, 254, 0.12)");
      panelHost.style.setProperty("--caret-inline-radius", "12px");
      panelHost.style.setProperty("--caret-btn-radius", "8px");
      panelHost.style.setProperty("--caret-choice-radius", "8px");
      panelHost.style.setProperty("--caret-input-radius", "8px");
      panelHost.style.setProperty("--caret-source-radius", "8px");
      panelHost.style.setProperty("--caret-inline-gap", "14px");
      panelHost.style.setProperty("--caret-inline-padding", "16px 18px");
      panelHost.style.setProperty("--caret-choice-selected-bg", "rgba(77, 107, 254, 0.12)");
      panelHost.style.setProperty("--caret-choice-selected-text", "#4D6BFE");
      panelHost.style.setProperty("--caret-focus-ring", "0 0 0 2px rgba(77, 107, 254, 0.25)");
      panelHost.style.setProperty("--caret-primary-shadow", "0 2px 8px rgba(77, 107, 254, 0.25)");

      if (isDark) {
        panelHost.style.setProperty("--caret-inline-bg", "#1a1b1e");
        panelHost.style.setProperty("--caret-inline-text", "#e5e5e5");
        panelHost.style.setProperty("--caret-inline-border", "#2d2f36");
        panelHost.style.setProperty("--caret-inline-soft", "rgba(255, 255, 255, 0.05)");
        panelHost.style.setProperty("--caret-inline-soft-strong", "rgba(255, 255, 255, 0.1)");
        panelHost.style.setProperty("--caret-inline-input-bg", "rgba(255, 255, 255, 0.04)");
        panelHost.style.setProperty("--caret-inline-input-border", "rgba(255, 255, 255, 0.1)");
        panelHost.style.setProperty("--caret-inline-muted", "rgba(229, 229, 229, 0.55)");
        panelHost.style.setProperty("--caret-inline-shadow", "0 4px 20px rgba(0, 0, 0, 0.35)");
        panelHost.style.setProperty("--caret-source-border", "rgba(255, 255, 255, 0.06)");
      } else {
        panelHost.style.setProperty("--caret-inline-bg", "#ffffff");
        panelHost.style.setProperty("--caret-inline-text", "#1a1b1e");
        panelHost.style.setProperty("--caret-inline-border", "#e5e5e5");
        panelHost.style.setProperty("--caret-inline-soft", "rgba(26, 27, 30, 0.04)");
        panelHost.style.setProperty("--caret-inline-soft-strong", "rgba(26, 27, 30, 0.1)");
        panelHost.style.setProperty("--caret-inline-input-bg", "rgba(26, 27, 30, 0.02)");
        panelHost.style.setProperty("--caret-inline-input-border", "rgba(26, 27, 30, 0.12)");
        panelHost.style.setProperty("--caret-inline-muted", "rgba(26, 27, 30, 0.55)");
        panelHost.style.setProperty("--caret-inline-shadow", "0 2px 12px rgba(0, 0, 0, 0.06)");
        panelHost.style.setProperty("--caret-source-border", "rgba(26, 27, 30, 0.06)");
      }
      return;
    }

    /* ================================================================
       GENERIC / FALLBACK THEME
       Uses the dynamically resolved colors from the page
       ================================================================ */
    // Generic theme uses the base variables already set by applyInlineTheme
    panelHost.style.setProperty("--caret-inline-accent", isDark ? "rgba(255, 255, 255, 0.9)" : "rgba(0, 0, 0, 0.85)");
    panelHost.style.setProperty("--caret-inline-accent-text", isDark ? "rgb(18, 18, 18)" : "rgb(255, 255, 255)");
    panelHost.style.setProperty("--caret-inline-accent-soft", isDark ? "rgba(255, 255, 255, 0.1)" : "rgba(0, 0, 0, 0.08)");
  }

  function applyInlineTheme(panelHost, anchorElement) {
    if (!panelHost || !anchorElement) {
      return;
    }

    var anchorStyles = window.getComputedStyle(anchorElement);
    var backgroundColor = resolveBackgroundColor(anchorElement);
    var borderColor = normalizeColor(resolveBorderColor(anchorElement), "rgba(120, 120, 120, 0.45)");
    var textColor = normalizeColor(anchorStyles.color, "rgb(24, 24, 24)");
    var inlineMaxHeight = resolveInlineMaxHeight(anchorElement);

    var isDark = isDarkColorValue(backgroundColor);
    var platform = detectPlatform();

    // Set base font properties from anchor (may be overridden by platform theme)
    panelHost.style.setProperty("--caret-inline-font-family", anchorStyles.fontFamily || "inherit");
    panelHost.style.setProperty("--caret-inline-font-size", anchorStyles.fontSize || "14px");
    panelHost.style.setProperty("--caret-inline-line-height", anchorStyles.lineHeight && anchorStyles.lineHeight !== "normal" ? anchorStyles.lineHeight : "1.4");

    if (inlineMaxHeight) {
      panelHost.style.setProperty("--caret-inline-max-height", inlineMaxHeight);
    } else {
      panelHost.style.removeProperty("--caret-inline-max-height");
    }

    panelHost.dataset.theme = isDark ? "dark" : "light";

    // Set base colors (platform theme will override if needed)
    panelHost.style.setProperty("--caret-inline-bg", backgroundColor);
    panelHost.style.setProperty("--caret-inline-text", textColor);
    panelHost.style.setProperty("--caret-inline-border", borderColor);

    if (isDark) {
      panelHost.style.setProperty("--caret-inline-soft", "rgba(255, 255, 255, 0.08)");
      panelHost.style.setProperty("--caret-inline-soft-strong", "rgba(255, 255, 255, 0.16)");
      panelHost.style.setProperty("--caret-inline-input-bg", "rgba(255, 255, 255, 0.06)");
      panelHost.style.setProperty("--caret-inline-input-border", "rgba(255, 255, 255, 0.18)");
      panelHost.style.setProperty("--caret-inline-muted", "rgba(255, 255, 255, 0.68)");
    } else {
      panelHost.style.setProperty("--caret-inline-soft", rgbaFromColor(textColor, 0.05, "rgba(0, 0, 0, 0.05)"));
      panelHost.style.setProperty("--caret-inline-soft-strong", rgbaFromColor(textColor, 0.14, "rgba(0, 0, 0, 0.14)"));
      panelHost.style.setProperty("--caret-inline-input-bg", rgbaFromColor(textColor, 0.02, "rgba(0, 0, 0, 0.02)"));
      panelHost.style.setProperty("--caret-inline-input-border", rgbaFromColor(textColor, 0.14, "rgba(0, 0, 0, 0.14)"));
      panelHost.style.setProperty("--caret-inline-muted", rgbaFromColor(textColor, 0.7, "rgba(0, 0, 0, 0.7)"));
    }

    // Apply platform-specific overrides
    applyPlatformTheme(panelHost, platform, isDark);
  }

  function createInlinePanel(anchorElement, originalPrompt, callbacks) {
    var panelHost = document.createElement("div");
    panelHost.dataset.caretInlineRoot = "true";
    panelHost.style.display = "block";
    panelHost.style.width = "100%";
    panelHost.style.minWidth = "0";
    panelHost.style.boxSizing = "border-box";
    panelHost.style.flex = "1 1 auto";
    panelHost.style.alignSelf = "stretch";
    // Prevent parent styles from leaking in (fixes ChatGPT garbled display)
    panelHost.style.position = "relative";
    panelHost.style.zIndex = "1";
    panelHost.style.isolation = "isolate";
    panelHost.style.contain = "layout style";

    var shadowRoot = panelHost.attachShadow({ mode: "open" });

    var flowQuestions = CARET_QUESTIONS;

    var template = document.createElement("template");
    template.innerHTML = ""
      + "<style>"
      + ":host {"
      + "  all: initial;"
      + "  display: block !important;"
      + "  width: 100% !important;"
      + "  box-sizing: border-box !important;"
      + "  color: var(--caret-inline-text, rgb(24, 24, 24));"
      + "  font-family: var(--caret-inline-font-family, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif);"
      + "  font-size: var(--caret-inline-font-size, 14px);"
      + "  line-height: var(--caret-inline-line-height, 1.4);"
      + "  -webkit-font-smoothing: antialiased;"
      + "  -moz-osx-font-smoothing: grayscale;"
      + "  text-align: left;"
      + "  letter-spacing: normal;"
      + "  word-spacing: normal;"
      + "  text-transform: none;"
      + "  text-indent: 0;"
      + "  text-shadow: none;"
      + "  white-space: normal;"
      + "  word-break: normal;"
      + "  word-wrap: normal;"
      + "  direction: ltr;"
      + "}"
      + "*, *::before, *::after { box-sizing: border-box; }"
      + ".panel {"
      + "  display: flex !important;"
      + "  flex-direction: column !important;"
      + "  width: 100% !important;"
      + "  min-width: 0 !important;"
      + "  max-width: 100% !important;"
      + "  border-radius: var(--caret-inline-radius, 12px);"
      + "  border: 1px solid var(--caret-inline-border, rgba(120, 120, 120, 0.45));"
      + "  background: var(--caret-inline-bg, rgb(255, 255, 255));"
      + "  color: inherit;"
      + "  max-height: var(--caret-inline-max-height, none);"
      + "  overflow: hidden;"
      + "  box-shadow: var(--caret-inline-shadow, none);"
      + "  transition: border-color 0.15s ease, box-shadow 0.15s ease;"
      + "  margin: 0 !important;"
      + "  padding: 0 !important;"
      + "  transform: none !important;"
      + "  opacity: 1 !important;"
      + "  visibility: visible !important;"
      + "  position: relative !important;"
      + "  float: none !important;"
      + "  clear: none !important;"
      + "}"
      + ".main {"
      + "  display: flex !important;"
      + "  flex-direction: column !important;"
      + "  gap: 12px;"
      + "  padding: var(--caret-inline-padding, 14px 16px);"
      + "  min-height: 0;"
      + "  width: 100%;"
      + "}"
      + ".header {"
      + "  display: flex !important;"
      + "  align-items: center;"
      + "  justify-content: space-between;"
      + "  gap: 10px;"
      + "  width: 100%;"
      + "}"
      + ".brand {"
      + "  display: inline-flex;"
      + "  align-items: center;"
      + "  gap: 8px;"
      + "  font-size: 11px;"
      + "  letter-spacing: 0.05em;"
      + "  text-transform: uppercase;"
      + "  font-weight: 700;"
      + "  color: var(--caret-inline-accent, var(--caret-inline-muted, rgba(0, 0, 0, 0.68)));"
      + "}"
      + ".dot {"
      + "  width: 8px;"
      + "  height: 8px;"
      + "  border-radius: var(--caret-dot-radius, 999px);"
      + "  background: var(--caret-inline-accent, currentColor);"
      + "}"
      + ".progress {"
      + "  display: inline-flex;"
      + "  align-items: center;"
      + "  gap: 8px;"
      + "  color: var(--caret-inline-muted, rgba(0, 0, 0, 0.55));"
      + "  font-size: 12px;"
      + "  font-weight: 500;"
      + "}"
      + ".nav {"
      + "  appearance: none;"
      + "  border: 1px solid var(--caret-inline-input-border, rgba(0, 0, 0, 0.12));"
      + "  background: var(--caret-inline-input-bg, rgba(0, 0, 0, 0.02));"
      + "  color: inherit;"
      + "  border-radius: var(--caret-btn-radius, 8px);"
      + "  width: 26px;"
      + "  height: 24px;"
      + "  display: inline-flex;"
      + "  align-items: center;"
      + "  justify-content: center;"
      + "  cursor: pointer;"
      + "  transition: all 0.15s ease;"
      + "}"
      + ".nav:hover:not(:disabled) {"
      + "  border-color: var(--caret-inline-accent, rgba(0, 0, 0, 0.28));"
      + "}"
      + ".nav:disabled {"
      + "  opacity: 0.35;"
      + "  cursor: default;"
      + "}"
      + ".question-stage {"
      + "  border: 1px solid var(--caret-source-border, transparent);"
      + "  border-radius: var(--caret-source-radius, 10px);"
      + "  background: var(--caret-inline-soft, rgba(0, 0, 0, 0.04));"
      + "  padding: 12px;"
      + "  min-height: 146px;"
      + "  display: flex;"
      + "  flex-direction: column;"
      + "  justify-content: flex-start;"
      + "}"
      + ".question {"
      + "  display: flex;"
      + "  flex-direction: column;"
      + "  gap: 10px;"
      + "}"
      + ".question[hidden] {"
      + "  display: none !important;"
      + "}"
      + ".question-label {"
      + "  margin: 0;"
      + "  font-size: 14px;"
      + "  font-weight: 600;"
      + "  line-height: 1.4;"
      + "  color: var(--caret-inline-text, inherit);"
      + "}"
      + ".choices {"
      + "  display: flex;"
      + "  flex-direction: column;"
      + "  gap: 8px;"
      + "}"
      + ".choice {"
      + "  -webkit-appearance: none !important;"
      + "  -moz-appearance: none !important;"
      + "  appearance: none !important;"
      + "  border: 1px solid var(--caret-inline-input-border, rgba(0, 0, 0, 0.12)) !important;"
      + "  background: var(--caret-inline-input-bg, rgba(0, 0, 0, 0.02)) !important;"
      + "  color: var(--caret-inline-text, inherit) !important;"
      + "  border-radius: var(--caret-choice-radius, 8px) !important;"
      + "  padding: 9px 10px !important;"
      + "  text-align: left !important;"
      + "  display: flex !important;"
      + "  align-items: center !important;"
      + "  gap: 10px !important;"
      + "  font: inherit;"
      + "  font-size: 12px !important;"
      + "  font-weight: 500 !important;"
      + "  line-height: 1.3 !important;"
      + "  cursor: pointer !important;"
      + "  transition: all 0.15s ease;"
      + "  width: 100% !important;"
      + "  margin: 0 !important;"
      + "  min-height: auto !important;"
      + "  height: auto !important;"
      + "  transform: none !important;"
      + "  box-shadow: none !important;"
      + "}"
      + ".choice:hover {"
      + "  border-color: var(--caret-inline-accent, var(--caret-inline-soft-strong)) !important;"
      + "  background: var(--caret-choice-hover-bg, var(--caret-inline-soft, rgba(0, 0, 0, 0.04))) !important;"
      + "}"
      + ".choice[data-selected=\"true\"] {"
      + "  border-color: var(--caret-inline-accent, rgba(0, 0, 0, 0.25)) !important;"
      + "  background: var(--caret-choice-selected-bg, var(--caret-inline-accent-soft, rgba(0, 0, 0, 0.08))) !important;"
      + "  color: var(--caret-choice-selected-text, var(--caret-inline-text)) !important;"
      + "  font-weight: 600 !important;"
      + "}"
      + ".choice-key {"
      + "  display: inline-flex !important;"
      + "  align-items: center !important;"
      + "  justify-content: center !important;"
      + "  width: 18px !important;"
      + "  height: 18px !important;"
      + "  border-radius: 4px !important;"
      + "  font-size: 10px !important;"
      + "  font-weight: 700 !important;"
      + "  border: 1px solid var(--caret-inline-input-border, rgba(0, 0, 0, 0.12)) !important;"
      + "  color: var(--caret-inline-muted, rgba(0, 0, 0, 0.55)) !important;"
      + "  background: var(--caret-inline-soft, rgba(0, 0, 0, 0.04)) !important;"
      + "  flex-shrink: 0 !important;"
      + "}"
      + ".choice[data-selected=\"true\"] .choice-key {"
      + "  border-color: transparent !important;"
      + "  background: var(--caret-inline-accent, rgba(0, 0, 0, 0.25)) !important;"
      + "  color: var(--caret-inline-accent-text, #fff) !important;"
      + "}"
      + ".input, .textarea {"
      + "  -webkit-appearance: none !important;"
      + "  -moz-appearance: none !important;"
      + "  appearance: none !important;"
      + "  width: 100% !important;"
      + "  border: 1px solid var(--caret-inline-input-border, rgba(0, 0, 0, 0.12)) !important;"
      + "  background: var(--caret-inline-input-bg, rgba(0, 0, 0, 0.02)) !important;"
      + "  color: var(--caret-inline-text, inherit) !important;"
      + "  border-radius: var(--caret-input-radius, 8px) !important;"
      + "  font: inherit;"
      + "  font-size: 13px !important;"
      + "  line-height: 1.4 !important;"
      + "  padding: 10px 12px !important;"
      + "  transition: border-color 0.15s ease, box-shadow 0.15s ease;"
      + "  outline: none !important;"
      + "  margin: 0 !important;"
      + "  min-height: auto !important;"
      + "  height: auto !important;"
      + "  box-shadow: none !important;"
      + "  transform: none !important;"
      + "}"
      + ".input:focus, .textarea:focus {"
      + "  border-color: var(--caret-inline-accent, rgba(0, 0, 0, 0.3)) !important;"
      + "  box-shadow: var(--caret-focus-ring, 0 0 0 2px var(--caret-inline-accent-soft, rgba(0, 0, 0, 0.08))) !important;"
      + "}"
      + ".input::placeholder, .textarea::placeholder {"
      + "  color: var(--caret-inline-muted, rgba(0, 0, 0, 0.45)) !important;"
      + "}"
      + ".textarea {"
      + "  resize: none !important;"
      + "  overflow: hidden !important;"
      + "  min-height: 52px !important;"
      + "}"
      + ".actions {"
      + "  display: flex !important;"
      + "  align-items: center !important;"
      + "  justify-content: space-between !important;"
      + "  gap: 10px !important;"
      + "  width: 100% !important;"
      + "}"
      + ".actions-left {"
      + "  display: inline-flex !important;"
      + "  align-items: center !important;"
      + "  gap: 6px !important;"
      + "  color: var(--caret-inline-muted, rgba(0, 0, 0, 0.55));"
      + "  font-size: 12px !important;"
      + "}"
      + ".ghost {"
      + "  -webkit-appearance: none !important;"
      + "  -moz-appearance: none !important;"
      + "  appearance: none !important;"
      + "  border: 1px solid transparent !important;"
      + "  background: transparent !important;"
      + "  color: inherit !important;"
      + "  font: inherit;"
      + "  font-size: 12px !important;"
      + "  font-weight: 500 !important;"
      + "  line-height: 1.2 !important;"
      + "  border-radius: var(--caret-btn-radius, 8px) !important;"
      + "  padding: 6px 8px !important;"
      + "  cursor: pointer !important;"
      + "  transition: all 0.15s ease;"
      + "}"
      + ".ghost:hover {"
      + "  color: var(--caret-inline-text, inherit) !important;"
      + "  background: var(--caret-inline-soft, rgba(0, 0, 0, 0.05));"
      + "}"
      + ".key {"
      + "  display: inline-flex;"
      + "  align-items: center;"
      + "  justify-content: center;"
      + "  min-width: 28px;"
      + "  height: 18px;"
      + "  border-radius: 4px;"
      + "  border: 1px solid var(--caret-inline-input-border, rgba(0, 0, 0, 0.12));"
      + "  background: var(--caret-inline-soft, rgba(0, 0, 0, 0.04));"
      + "  color: var(--caret-inline-muted, rgba(0, 0, 0, 0.6));"
      + "  font-size: 10px;"
      + "  font-weight: 600;"
      + "  letter-spacing: 0.03em;"
      + "  padding: 0 6px;"
      + "}"
      + ".actions-right {"
      + "  display: inline-flex;"
      + "  align-items: center;"
      + "  gap: 8px;"
      + "  margin-left: auto;"
      + "}"
      + ".secondary {"
      + "  -webkit-appearance: none !important;"
      + "  -moz-appearance: none !important;"
      + "  appearance: none !important;"
      + "  border: 1px solid var(--caret-inline-input-border, rgba(0, 0, 0, 0.12)) !important;"
      + "  background: var(--caret-secondary-bg, transparent) !important;"
      + "  color: var(--caret-inline-text, inherit) !important;"
      + "  border-radius: var(--caret-btn-radius, 8px) !important;"
      + "  padding: 8px 12px !important;"
      + "  font: inherit;"
      + "  font-size: 12px !important;"
      + "  font-weight: 500 !important;"
      + "  line-height: 1.2 !important;"
      + "  cursor: pointer !important;"
      + "  transition: all 0.15s ease;"
      + "  margin: 0 !important;"
      + "  min-height: auto !important;"
      + "  height: auto !important;"
      + "  width: auto !important;"
      + "}"
      + ".secondary:hover {"
      + "  background: var(--caret-inline-soft, rgba(0, 0, 0, 0.05)) !important;"
      + "  border-color: var(--caret-inline-soft-strong, rgba(0, 0, 0, 0.18)) !important;"
      + "}"
      + ".primary {"
      + "  -webkit-appearance: none !important;"
      + "  -moz-appearance: none !important;"
      + "  appearance: none !important;"
      + "  border: none !important;"
      + "  background: var(--caret-inline-accent, #000) !important;"
      + "  color: var(--caret-inline-accent-text, #fff) !important;"
      + "  border-radius: var(--caret-btn-radius, 8px) !important;"
      + "  padding: 8px 16px !important;"
      + "  font: inherit;"
      + "  font-size: 12px !important;"
      + "  font-weight: 600 !important;"
      + "  line-height: 1.2 !important;"
      + "  cursor: pointer !important;"
      + "  transition: all 0.15s ease;"
      + "  box-shadow: var(--caret-primary-shadow, none);"
      + "  margin: 0 !important;"
      + "  min-height: auto !important;"
      + "  height: auto !important;"
      + "  width: auto !important;"
      + "}"
      + ".primary:hover {"
      + "  filter: brightness(1.08);"
      + "  transform: translateY(-0.5px);"
      + "}"
      + ".primary:active {"
      + "  transform: translateY(0);"
      + "}"
      + ".primary:disabled {"
      + "  opacity: 0.45;"
      + "  cursor: not-allowed;"
      + "  filter: none;"
      + "  transform: none;"
      + "}"
      + "@media (max-width: 680px) {"
      + "  .main {"
      + "    gap: 10px;"
      + "  }"
      + "  .question-stage {"
      + "    min-height: 0;"
      + "  }"
      + "  .actions {"
      + "    flex-direction: column;"
      + "    align-items: stretch;"
      + "  }"
      + "  .actions-left, .actions-right {"
      + "    justify-content: space-between;"
      + "    width: 100%;"
      + "    margin-left: 0;"
      + "  }"
      + "}"
      + "</style>"
      + "<section class=\"panel\">"
      + "  <div class=\"main\">"
      + "    <div class=\"header\">"
      + "      <span class=\"brand\"><span class=\"dot\"></span>Questions</span>"
      + "      <span class=\"progress\">"
      + "        <button type=\"button\" class=\"nav\" data-action=\"prev\" aria-label=\"Previous question\">&#x2039;</button>"
      + "        <span data-role=\"progress\">1 of 1</span>"
      + "        <button type=\"button\" class=\"nav\" data-action=\"next\" aria-label=\"Next question\">&#x203A;</button>"
      + "      </span>"
      + "    </div>"
      + "    <div class=\"question-stage\" data-role=\"questions\"></div>"
      + "    <div class=\"actions\">"
      + "      <span class=\"actions-left\">"
      + "        <button type=\"button\" class=\"ghost\" data-action=\"cancel\">Skip</button>"
      + "        <span class=\"key\">Esc</span>"
      + "      </span>"
      + "      <span class=\"actions-right\">"
      + "        <button type=\"button\" class=\"secondary\" data-action=\"restore\">Restore</button>"
      + "        <button type=\"button\" class=\"primary\" data-action=\"continue\">Continue</button>"
      + "      </span>"
      + "    </div>"
      + "  </div>"
      + "</section>";

    shadowRoot.appendChild(template.content.cloneNode(true));

    var questionsRoot = shadowRoot.querySelector('[data-role="questions"]');
    var progressNode = shadowRoot.querySelector('[data-role="progress"]');
    var cancelButton = shadowRoot.querySelector('[data-action="cancel"]');
    var restoreButton = shadowRoot.querySelector('[data-action="restore"]');
    var continueButton = shadowRoot.querySelector('[data-action="continue"]');
    var prevButton = shadowRoot.querySelector('[data-action="prev"]');
    var nextButton = shadowRoot.querySelector('[data-action="next"]');

    var answers = {};
    var questionNodes = [];
    var activeQuestionIndex = 0;

    function autoSizeTextarea(textarea) {
      textarea.style.height = "auto";
      textarea.style.height = textarea.scrollHeight + "px";
    }

    function collectAnswers() {
      var result = {};
      for (var questionIndex = 0; questionIndex < CARET_QUESTIONS.length; questionIndex += 1) {
        var question = CARET_QUESTIONS[questionIndex];
        var answer = answers[question.id];
        if (isAnsweredValue(answer)) {
          result[question.id] = answer.trim();
        }
      }
      return result;
    }

    function canGeneratePrompt() {
      var primaryQuestionId = CARET_QUESTIONS[0].id;
      return isAnsweredValue(answers[primaryQuestionId]);
    }

    function focusCurrentQuestion() {
      if (!questionNodes[activeQuestionIndex]) {
        return;
      }

      var focusTarget = questionNodes[activeQuestionIndex].focusTarget;
      if (focusTarget && typeof focusTarget.focus === "function") {
        focusTarget.focus();
        return;
      }

      var firstChoice = questionNodes[activeQuestionIndex].node.querySelector(".choice");
      if (firstChoice && typeof firstChoice.focus === "function") {
        firstChoice.focus();
      }
    }

    function updateLayoutState() {
      for (var index = 0; index < questionNodes.length; index += 1) {
        questionNodes[index].node.hidden = index !== activeQuestionIndex;
      }

      progressNode.textContent = (activeQuestionIndex + 1) + " of " + questionNodes.length;
      prevButton.disabled = activeQuestionIndex === 0;
      nextButton.disabled = activeQuestionIndex >= questionNodes.length - 1;

      var isLastQuestion = activeQuestionIndex >= questionNodes.length - 1;
      continueButton.textContent = isLastQuestion ? "Continue" : "Next";
      continueButton.disabled = isLastQuestion && !canGeneratePrompt();
    }

    function setAnswer(questionId, value) {
      answers[questionId] = value;
      updateLayoutState();
    }

    function createChoiceQuestion(question, questionIndex) {
      var wrapper = document.createElement("div");
      wrapper.className = "question";

      var label = document.createElement("p");
      label.className = "question-label";
      label.textContent = (questionIndex + 1) + ". " + question.label;
      wrapper.appendChild(label);

      var list = document.createElement("div");
      list.className = "choices";

      for (var optionIndex = 0; optionIndex < question.options.length; optionIndex += 1) {
        var option = question.options[optionIndex];
        var button = document.createElement("button");
        button.type = "button";
        button.className = "choice";
        button.dataset.value = option;
        button.innerHTML = "<span class=\"choice-key\">" + String.fromCharCode(65 + optionIndex) + "</span><span>" + option + "</span>";

        button.addEventListener("click", function onChoiceClick(event) {
          event.preventDefault();
          var selectedValue = this.dataset.value;
          var siblings = list.querySelectorAll(".choice");
          for (var siblingIndex = 0; siblingIndex < siblings.length; siblingIndex += 1) {
            siblings[siblingIndex].removeAttribute("data-selected");
          }

          this.setAttribute("data-selected", "true");
          setAnswer(question.id, selectedValue);

          if (activeQuestionIndex < questionNodes.length - 1) {
            activeQuestionIndex += 1;
            updateLayoutState();
            focusCurrentQuestion();
          }
        });

        list.appendChild(button);
      }

      wrapper.appendChild(list);
      return {
        node: wrapper,
        focusTarget: null
      };
    }

    function createTextQuestion(question, questionIndex) {
      var wrapper = document.createElement("div");
      wrapper.className = "question";

      var label = document.createElement("p");
      label.className = "question-label";
      label.textContent = (questionIndex + 1) + ". " + question.label;
      wrapper.appendChild(label);

      var input = document.createElement("input");
      input.type = "text";
      input.className = "input";
      input.placeholder = question.placeholder || "";
      input.addEventListener("input", function onInput() {
        setAnswer(question.id, this.value);
      });
      input.addEventListener("keydown", function onInputKeyDown(event) {
        if (event.key === "Enter" && !event.shiftKey && !event.metaKey && !event.ctrlKey && !event.altKey) {
          event.preventDefault();
          handleContinue();
        }
      });

      wrapper.appendChild(input);
      return {
        node: wrapper,
        focusTarget: input
      };
    }

    for (var questionIndex = 0; questionIndex < flowQuestions.length; questionIndex += 1) {
      var question = flowQuestions[questionIndex];
      var created = question.type === "choice"
        ? createChoiceQuestion(question, questionIndex)
        : createTextQuestion(question, questionIndex);

      questionNodes.push(created);
      questionsRoot.appendChild(created.node);
    }

    function goToQuestion(index) {
      if (index < 0 || index >= questionNodes.length) {
        return;
      }
      activeQuestionIndex = index;
      updateLayoutState();
      focusCurrentQuestion();
    }

    function handleCancel(event) {
      if (event) {
        event.preventDefault();
      }
      callbacks.onCancel();
    }

    function handleGenerate(event) {
      if (event) {
        event.preventDefault();
      }
      if (!canGeneratePrompt()) {
        return;
      }
      callbacks.onGenerate(collectAnswers());
    }

    function handleContinue(event) {
      if (event) {
        event.preventDefault();
      }

      if (activeQuestionIndex < questionNodes.length - 1) {
        goToQuestion(activeQuestionIndex + 1);
        return;
      }

      handleGenerate();
    }

    function handlePrev(event) {
      if (event) {
        event.preventDefault();
      }
      if (activeQuestionIndex > 0) {
        goToQuestion(activeQuestionIndex - 1);
      }
    }

    function handleNext(event) {
      if (event) {
        event.preventDefault();
      }
      if (activeQuestionIndex < questionNodes.length - 1) {
        goToQuestion(activeQuestionIndex + 1);
      }
    }

    cancelButton.addEventListener("click", handleCancel);
    restoreButton.addEventListener("click", handleCancel);
    continueButton.addEventListener("click", handleContinue);
    prevButton.addEventListener("click", handlePrev);
    nextButton.addEventListener("click", handleNext);

    updateLayoutState();

    return {
      mountElement: panelHost,
      focusFirstControl: function focusFirstControl() {
        focusCurrentQuestion();
      },
      canGeneratePrompt: canGeneratePrompt,
      generateFromKeyboard: function generateFromKeyboard() {
        if (!canGeneratePrompt()) {
          return;
        }
        callbacks.onGenerate(collectAnswers());
      },
      destroy: function destroy() {
        cancelButton.removeEventListener("click", handleCancel);
        restoreButton.removeEventListener("click", handleCancel);
        continueButton.removeEventListener("click", handleContinue);
        prevButton.removeEventListener("click", handlePrev);
        nextButton.removeEventListener("click", handleNext);
      }
    };
  }

  function expandChatGPTComposer(editableElement) {
    if (!isChatGPTSite()) {
      return null;
    }

    var expansionState = {
      composerGroup: null,
      wasExpanded: false,
      parentOverrides: [],
      prosemirrorParent: null,
      prosemirrorParentClass: null
    };

    // Find the composer group container (has group/composer class and data-expanded attribute capability)
    var current = editableElement;
    var depth = 0;
    while (current && depth < 15) {
      if (current.classList && (
        current.classList.contains("group/composer") ||
        current.className.indexOf("group/composer") !== -1 ||
        current.hasAttribute("data-expanded")
      )) {
        expansionState.composerGroup = current;
        expansionState.wasExpanded = current.hasAttribute("data-expanded");
        break;
      }
      current = current.parentElement;
      depth += 1;
    }

    // Set the expanded state on composer group
    if (expansionState.composerGroup) {
      expansionState.composerGroup.setAttribute("data-expanded", "true");
    }

    // Find and handle the prosemirror-parent container (has max-h-52 class)
    var prosemirrorParent = editableElement.closest(".wcDTda_prosemirror-parent") ||
      editableElement.closest('[class*="prosemirror-parent"]');
    if (prosemirrorParent) {
      expansionState.prosemirrorParent = prosemirrorParent;
      expansionState.prosemirrorParentClass = prosemirrorParent.className;
      // Remove max-height and overflow constraints from class-based styling
      prosemirrorParent.style.maxHeight = "none";
      prosemirrorParent.style.overflow = "visible";
      prosemirrorParent.style.minHeight = "auto";
    }

    // Remove max-height constraints from parent containers
    current = editableElement.parentElement;
    depth = 0;
    while (current && depth < 10) {
      var computedStyle = window.getComputedStyle(current);
      var maxHeight = computedStyle.maxHeight;

      if (maxHeight && maxHeight !== "none" && parsePixelValue(maxHeight)) {
        expansionState.parentOverrides.push({
          element: current,
          originalMaxHeight: current.style.maxHeight,
          originalOverflow: current.style.overflow,
          originalMinHeight: current.style.minHeight
        });
        current.style.maxHeight = "none";
        current.style.overflow = "visible";
        current.style.minHeight = "auto";
      }

      // Stop at the composer surface
      if (current.hasAttribute && current.hasAttribute("data-composer-surface")) {
        break;
      }

      current = current.parentElement;
      depth += 1;
    }

    return expansionState;
  }

  function collapseChatGPTComposer(expansionState) {
    if (!expansionState) {
      return;
    }

    // Restore composer group expanded state
    if (expansionState.composerGroup) {
      if (expansionState.wasExpanded) {
        expansionState.composerGroup.setAttribute("data-expanded", "true");
      } else {
        expansionState.composerGroup.removeAttribute("data-expanded");
      }
    }

    // Restore prosemirror-parent styles
    if (expansionState.prosemirrorParent) {
      expansionState.prosemirrorParent.style.removeProperty("max-height");
      expansionState.prosemirrorParent.style.removeProperty("overflow");
      expansionState.prosemirrorParent.style.removeProperty("min-height");
    }

    // Restore parent max-height constraints
    for (var i = 0; i < expansionState.parentOverrides.length; i++) {
      var override = expansionState.parentOverrides[i];
      if (override.originalMaxHeight) {
        override.element.style.maxHeight = override.originalMaxHeight;
      } else {
        override.element.style.removeProperty("max-height");
      }
      if (override.originalOverflow) {
        override.element.style.overflow = override.originalOverflow;
      } else {
        override.element.style.removeProperty("overflow");
      }
      if (override.originalMinHeight) {
        override.element.style.minHeight = override.originalMinHeight;
      } else {
        override.element.style.removeProperty("min-height");
      }
    }
  }

  function hideEditableElement(editableElement) {
    var styleState = {
      display: editableElement.style.display,
      ariaHidden: editableElement.getAttribute("aria-hidden"),
      chatgptExpansion: null
    };

    // Expand ChatGPT composer before hiding the element
    styleState.chatgptExpansion = expandChatGPTComposer(editableElement);

    editableElement.style.display = "none";
    editableElement.dataset.caretInlineHidden = "true";
    editableElement.setAttribute("aria-hidden", "true");

    return styleState;
  }

  function restoreEditableElement(editableElement, styleState) {
    if (!editableElement) {
      return;
    }

    // Restore ChatGPT composer expansion state first
    if (styleState && styleState.chatgptExpansion) {
      collapseChatGPTComposer(styleState.chatgptExpansion);
    }

    if (styleState && typeof styleState.display === "string") {
      editableElement.style.display = styleState.display;
    } else {
      editableElement.style.removeProperty("display");
    }

    if (!styleState || styleState.ariaHidden == null) {
      editableElement.removeAttribute("aria-hidden");
    } else {
      editableElement.setAttribute("aria-hidden", styleState.ariaHidden);
    }

    delete editableElement.dataset.caretInlineHidden;
  }

  function closeCaretInlinePanel(options) {
    if (!caretInlineState) {
      return;
    }

    var state = caretInlineState;
    caretInlineState = null;

    document.removeEventListener("keydown", state.onKeyDown, true);

    if (state.anchorWatcher) {
      state.anchorWatcher.disconnect();
    }

    if (state.panelApi && typeof state.panelApi.destroy === "function") {
      state.panelApi.destroy();
    }

    if (state.mountElement && state.mountElement.parentElement) {
      state.mountElement.parentElement.removeChild(state.mountElement);
    }

    restoreEditableElement(state.anchorElement, state.anchorStyleState);

    var shouldWriteValue = !(options && options.skipValueWrite === true);
    var hasWriteValue = options && Object.prototype.hasOwnProperty.call(options, "writeValue");

    if (shouldWriteValue) {
      if (hasWriteValue) {
        setEditableValue(state.anchorElement, options.writeValue);
      } else if (!options || options.restoreOriginal !== false) {
        setEditableValue(state.anchorElement, state.originalPrompt);
      }
    }

    if (!options || options.focusEditable !== false) {
      focusEditableElement(state.anchorElement);
    }
  }

  function removeDuplicateInlinePanels(keepMountElement) {
    var panels = document.querySelectorAll('[data-caret-inline-root="true"]');
    if (!panels.length) {
      return;
    }

    for (var index = 0; index < panels.length; index += 1) {
      var panel = panels[index];
      if (keepMountElement && panel === keepMountElement) {
        continue;
      }

      if (caretInlineState && panel === caretInlineState.mountElement) {
        continue;
      }

      if (panel.parentElement) {
        panel.parentElement.removeChild(panel);
      }
    }
  }

  function showCaretInlinePanel(caretButtonElement) {
    removeDuplicateInlinePanels(null);

    if (caretInlineState && caretInlineState.triggerButton === caretButtonElement) {
      closeCaretInlinePanel({
        restoreOriginal: true,
        focusEditable: true
      });
      return;
    }

    var anchorInfo = findTextboxAnchor(caretButtonElement);
    if (!anchorInfo || !anchorInfo.element || !anchorInfo.element.parentElement) {
      return;
    }

    var anchorElement = anchorInfo.element;

    if (caretInlineState && caretInlineState.anchorElement === anchorElement) {
      closeCaretInlinePanel({
        restoreOriginal: true,
        focusEditable: true
      });
      return;
    }

    closeCaretInlinePanel({
      restoreOriginal: true,
      focusEditable: false
    });

    var originalPrompt = getEditableValue(anchorElement);
    var panelApi = createInlinePanel(anchorElement, originalPrompt, {
      onCancel: function onCancel() {
        closeCaretInlinePanel({
          restoreOriginal: true,
          focusEditable: true
        });
      },
      onGenerate: function onGenerate(answers) {
        var generatedPrompt = buildEnhancedPrompt(originalPrompt, answers);
        closeCaretInlinePanel({
          restoreOriginal: false,
          writeValue: generatedPrompt,
          focusEditable: true
        });
      }
    });

    var mountElement = panelApi.mountElement;
    applyInlineTheme(mountElement, anchorElement);

    var anchorStyleState = hideEditableElement(anchorElement);
    anchorElement.parentElement.insertBefore(mountElement, anchorElement);
    removeDuplicateInlinePanels(mountElement);

    var onKeyDown = function onKeyDown(event) {
      if (!caretInlineState || caretInlineState.anchorElement !== anchorElement) {
        return;
      }

      if (event.key === "Escape") {
        event.preventDefault();
        closeCaretInlinePanel({
          restoreOriginal: true,
          focusEditable: true
        });
        return;
      }

      if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
        if (!panelApi.canGeneratePrompt()) {
          return;
        }

        event.preventDefault();
        panelApi.generateFromKeyboard();
      }
    };

    document.addEventListener("keydown", onKeyDown, true);

    var anchorWatcher = null;
    if (window.MutationObserver && document.body) {
      anchorWatcher = new MutationObserver(function handleAnchorMutation() {
        if (!caretInlineState || caretInlineState.anchorElement !== anchorElement) {
          return;
        }

        if (!document.documentElement.contains(anchorElement)) {
          closeCaretInlinePanel({
            skipValueWrite: true,
            focusEditable: false
          });
        }
      });

      anchorWatcher.observe(document.body, {
        childList: true,
        subtree: true
      });
    }

    caretInlineState = {
      anchorElement: anchorElement,
      triggerButton: caretButtonElement,
      anchorStyleState: anchorStyleState,
      originalPrompt: originalPrompt,
      mountElement: mountElement,
      panelApi: panelApi,
      onKeyDown: onKeyDown,
      anchorWatcher: anchorWatcher
    };

    requestAnimationFrame(function focusPanel() {
      if (!caretInlineState || caretInlineState.anchorElement !== anchorElement) {
        return;
      }
      panelApi.focusFirstControl();
    });
  }

  window.CaretInjector = {
    observeAndInject: observeAndInject,
    createCaretButton: createCaretButton,
    invertStyles: invertStyles
  };
})();

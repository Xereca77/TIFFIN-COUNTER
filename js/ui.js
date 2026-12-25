/**
 * Small DOM helpers plus toasts and confirmation dialogs.
 * User-entered text is always assigned with textContent.
 */

export function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key === "class") node.className = value;
    else if (key === "text") node.textContent = String(value);
    else if (key === "dataset") Object.assign(node.dataset, value);
    else if (key.startsWith("on") && typeof value === "function") {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (key === "value" && "value" in node) node.value = value;
    else if (key === "checked") node.checked = Boolean(value);
    else if (key === "disabled") node.disabled = Boolean(value);
    else if (key === "hidden") node.hidden = Boolean(value);
    else if (key === "novalidate") node.noValidate = Boolean(value);
    else if (key === "style") node.setAttribute("style", String(value));
    else node.setAttribute(key, value === true ? "" : String(value));
  }
  append(node, children);
  return node;
}

function append(node, children) {
  const list = Array.isArray(children) ? children : [children];
  for (const child of list) {
    if (child == null || child === false) continue;
    if (Array.isArray(child)) append(node, child);
    else node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
}

export function icon(name) {
  const paths = {
    dashboard: "M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1z",
    add: "M12 5v14M5 12h14",
    history: "M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4M12 8v5l3 2",
    calendar: "M5 6h14v13H5zM8 4v4M16 4v4M5 10h14",
    expenses: "M4 8h16v10H4zM4 12h16M8 16h3",
    reports: "M5 19V10M12 19V5M19 19v-7",
    settings: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 12h2M18 12h2M12 4v2M12 18v2",
    close: "M6 6l12 12M18 6 6 18",
  };
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", paths[name] || paths.dashboard);
  path.setAttribute("fill", "none");
  path.setAttribute("stroke", "currentColor");
  path.setAttribute("stroke-width", "1.8");
  path.setAttribute("stroke-linecap", "round");
  path.setAttribute("stroke-linejoin", "round");
  svg.append(path);
  return svg;
}

export function toast(message, { actionLabel, onAction } = {}) {
  const root = document.getElementById("toastRoot");
  const item = el("div", { class: "toast", role: "status" }, [
    el("span", { text: message }),
    actionLabel
      ? el("button", {
        class: "btn small ghost",
        type: "button",
        text: actionLabel,
        onClick: () => {
          item.remove();
          onAction?.();
        },
      })
      : null,
  ]);
  root.append(item);
  const timer = setTimeout(() => item.remove(), 4600);
  item.addEventListener("click", (event) => {
    if (event.target === item) {
      clearTimeout(timer);
      item.remove();
    }
  });
}

export function confirmDialog({ title, message, confirmLabel = "Confirm", danger = false, requiredText = "" }) {
  return new Promise((resolve) => {
    const root = document.getElementById("modalRoot");
    const previous = document.activeElement;
    const input = requiredText
      ? el("input", { class: "input", type: "text", "aria-label": `Type ${requiredText} to confirm` })
      : null;
    const confirmButton = el("button", {
      class: danger ? "btn danger" : "btn",
      type: "button",
      text: confirmLabel,
      disabled: Boolean(requiredText),
    });
    function close(value) {
      document.removeEventListener("keydown", onKey);
      root.replaceChildren();
      resolve(value);
      if (previous instanceof HTMLElement) previous.focus();
    }
    function onKey(event) {
      if (event.key === "Escape") close(false);
    }
    if (input) {
      input.addEventListener("input", () => {
        confirmButton.disabled = input.value.trim() !== requiredText;
      });
    }
    confirmButton.addEventListener("click", () => close(true));
    const dialog = el("div", { class: "modal", role: "alertdialog", "aria-modal": "true" }, [
      el("h2", { text: title }),
      el("p", { text: message }),
      input ? el("p", { class: "hint", text: `Type ${requiredText} to continue.` }) : null,
      input,
      el("div", { class: "modal-actions" }, [
        el("button", { class: "btn ghost", type: "button", text: "Cancel", onClick: () => close(false) }),
        confirmButton,
      ]),
    ]);
    const backdrop = el("div", { class: "backdrop", onClick: () => close(false) }, [dialog]);
    dialog.addEventListener("click", (event) => event.stopPropagation());
    root.replaceChildren(backdrop);
    document.addEventListener("keydown", onKey);
    (input || confirmButton).focus();
  });
}

export function field(label, control, error = "") {
  return el("label", { class: "field" }, [
    el("span", { text: label }),
    control,
    error ? el("small", { class: "field-error", text: error }) : null,
  ]);
}

export function downloadFile(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = el("a", { href: url, download: filename });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function setErrors(form, errors) {
  form.querySelectorAll(".field-error").forEach((node) => node.remove());
  for (const [name, message] of Object.entries(errors)) {
    const control = form.elements[name];
    const holder = control?.closest(".field");
    if (holder) holder.append(el("small", { class: "field-error", text: message }));
  }
}

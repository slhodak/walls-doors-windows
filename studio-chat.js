(() => {
  "use strict";

  const surfaces = ["wall", "casing", "sash"];
  const sixDigitHex = /^#[0-9a-f]{6}$/i;
  const catalog = paints.map(([name, code, hex, family]) => ({ name, code, hex, family }));
  const initialPaints = paints.slice();
  colors = surfaces.map(() => {
    const index = Math.floor(Math.random() * initialPaints.length);
    return initialPaints.splice(index, 1)[0];
  });
  saveVersion();
  render();
  refresh();

  const sidebar = document.querySelector("main > aside");
  const colorControls = [...sidebar.childNodes];
  sidebar.classList.add("studio-sidebar");
  sidebar.innerHTML = `
    <div class="studio-panel-tabs" role="tablist" aria-label="Studio controls">
      <button id="studio-colors-tab" type="button" role="tab" aria-controls="studio-colors"
        aria-selected="true">Colors</button>
      <button id="studio-chat-tab" type="button" role="tab" aria-controls="studio-chat"
        aria-selected="false" tabindex="-1">AI design chat</button>
    </div>
    <div id="studio-colors" class="studio-colors" role="tabpanel" aria-labelledby="studio-colors-tab"></div>
    <div id="studio-chat" class="studio-chat" role="tabpanel" aria-labelledby="studio-chat-tab" hidden>
      <p class="studio-chat-note">Sending a message shares the current render and paint palette with OpenAI.</p>
      <div class="studio-chat-log" role="log" aria-label="Chat messages" tabindex="0"></div>
      <form class="studio-chat-form">
        <label for="studio-chat-input">Message</label>
        <textarea id="studio-chat-input" rows="2" maxlength="4000" required
          placeholder="What do you think?"></textarea>
        <button type="submit">Send</button>
      </form>
      <p class="studio-chat-status" role="status"></p>
    </div>`;
  $("studio-colors").append(...colorControls);

  const panel = $("studio-chat");
  const log = panel.querySelector(".studio-chat-log");
  const form = panel.querySelector("form");
  const input = panel.querySelector("textarea");
  const send = panel.querySelector("button");
  const status = panel.querySelector("[role=status]");
  const conversation = [];
  let pending = false;
  const tabs = [$("studio-colors-tab"), $("studio-chat-tab")];
  const panels = [$("studio-colors"), panel];

  function selectPanel(index) {
    tabs.forEach((tab, tabIndex) => {
      const selected = tabIndex === index;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      panels[tabIndex].hidden = !selected;
    });
    if (panels[index] === panel) log.scrollTop = log.scrollHeight;
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => selectPanel(index));
    tab.addEventListener("keydown", event => {
      let next;
      switch (event.key) {
        case "ArrowLeft":
        case "ArrowRight":
          next = 1 - index;
          break;
        case "Home":
          next = 0;
          break;
        case "End":
          next = tabs.length - 1;
          break;
        default:
          return;
      }
      event.preventDefault();
      selectPanel(next);
      tabs[next].focus();
    });
  });

  function assignedPaint(paint) {
    if (!paint) return null;
    const [name, code, hex] = paint;
    return { name, hex, code: code || null, type: code ? "catalog" : "custom" };
  }

  function studioState() {
    return {
      activeVersion: versions[versionIndex].id,
      versionIds: versions.map(version => version.id),
      lighting,
      compareOriginal: comparing,
      selectedSurfaces: [...active].map(index => surfaces[index]),
      paletteFilter: $("family").value,
      assignedColors: Object.fromEntries(surfaces.map((surface, index) => [
        surface, assignedPaint(colors[index]),
      ])),
    };
  }

  function captureRender() {
    const preview = document.createElement("canvas");
    preview.width = Math.min(1024, c.width);
    preview.height = Math.round(c.height * preview.width / c.width);
    preview.getContext("2d").drawImage(c, 0, 0, preview.width, preview.height);
    return preview.toDataURL("image/jpeg", 0.88);
  }

  function renderAssistantText(body, message) {
    const inlineFormatting = /(`[^`\n]+`|\*\*\*[^*\n]+\*\*\*|\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g;
    for (const [index, segment] of message.split(inlineFormatting).entries()) {
      let target = body;
      let content = segment;
      if (index % 2) {
        const marker = segment.match(/^(?:\*+|`)/)[0];
        target = document.createElement(marker === "`" ? "code" : marker === "*" ? "em" : "strong");
        body.append(target);
        if (marker === "***") target = target.appendChild(document.createElement("em"));
        content = segment.slice(marker.length, -marker.length);
      }
      for (const part of content.split(/(#[0-9a-f]{6}\b)/gi)) {
        if (sixDigitHex.test(part)) {
          const swatch = document.createElement("span");
          swatch.className = "studio-chat-swatch";
          swatch.style.backgroundColor = part;
          swatch.setAttribute("aria-hidden", "true");
          target.append(swatch);
        }
        target.append(document.createTextNode(part));
      }
    }
  }

  function showMessage(role, message) {
    const entry = document.createElement("div");
    entry.className = `studio-chat-message studio-chat-${role}`;
    const speaker = document.createElement("strong");
    speaker.textContent = role === "user" ? "You" : "Assistant";
    const body = document.createElement("p");
    if (role === "assistant") renderAssistantText(body, message);
    else body.textContent = message;
    entry.append(speaker, body);
    log.append(entry);
    log.scrollTop = log.scrollHeight;
  }

  input.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      form.requestSubmit();
    }
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const message = input.value.trim();
    if (!message || pending) return;
    if (!orig) {
      status.textContent = "Wait for the window render to load.";
      return;
    }

    if (customFrame) render();
    const snapshot = studioState();
    const context = {
      message,
      image: captureRender(),
      state: { ...snapshot, catalog },
      history: conversation.slice(-12),
    };
    pending = true;
    send.disabled = true;
    input.value = "";
    showMessage("user", message);
    status.textContent = "Waiting for the assistant…";
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(context),
        signal: AbortSignal.timeout(85000),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Chat is unavailable. Try again.");
      if (typeof result.text !== "string" || !result.text.trim()) {
        throw new Error("The assistant didn't return design feedback. Try again.");
      }
      const answer = result.text;
      showMessage("assistant", answer);
      conversation.push({ role: "user", content: message }, { role: "assistant", content: answer.slice(0, 4000) });
      status.textContent = "";
    } catch (error) {
      status.textContent = error.name === "TimeoutError" ? "The chat request timed out. Try again." : error.message;
      if (!input.value) input.value = message;
    } finally {
      pending = false;
      send.disabled = false;
    }
  });
})();

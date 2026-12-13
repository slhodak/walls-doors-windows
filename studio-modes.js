(() => {
  const modes = document.querySelector("#studio-modes");
  const windowButton = modes.querySelector('[data-study="window"]');
  const entranceButton = modes.querySelector('[data-study="entrance"]');
  const entrance = document.querySelector("#entrance-study");
  const windowContent = document.querySelectorAll("body > main, body > footer, header > small, header > .lighting");

  function selectMode(showEntrance) {
    windowButton.setAttribute("aria-pressed", String(!showEntrance));
    entranceButton.setAttribute("aria-pressed", String(showEntrance));
    if (showEntrance && !$("picker").hidden) finishPicker();
    windowContent.forEach(element => { element.hidden = showEntrance; });
    entrance.hidden = !showEntrance;
    if (showEntrance && !entrance.hasAttribute("src")) entrance.src = "/entrance";
  }

  windowButton.addEventListener("click", () => selectMode(false));
  entranceButton.addEventListener("click", () => selectMode(true));

  // The original window study listens for keyboard shortcuts on the parent document.
  const windowShortcuts = ["c", "j", "k", "n", "x"];
  document.addEventListener("keydown", event => {
    if (!entrance.hidden && windowShortcuts.includes(event.key.toLowerCase())) {
      event.stopPropagation();
    }
  }, true);
})();

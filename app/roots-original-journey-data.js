(function () {
  "use strict";

  const params = new URLSearchParams(window.location.search);
  const storageKey = params.get("key") || "roots-journey-data";
  let data = null;

  try {
    data = JSON.parse(window.sessionStorage.getItem(storageKey) || "null");
  } catch (_) {
    data = null;
  }

  if (!data || !data.people || !data.places) {
    data = {
      meta: { homePerson: "", title: "Roots Journey" },
      people: {},
      places: {},
    };
  }

  window.ANCESTRY_DATA = data;
  window.ANC = {
    requireData(callback) {
      callback();
    },
  };
  window.MyFamilyTreeShell = window.MyFamilyTreeShell || {
    setMode() {},
    setSelectedPerson() {},
    setWorkspace() {},
  };

  function onReady(callback) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", callback, { once: true });
    } else {
      callback();
    }
  }

  onReady(() => {
    const context = document.querySelector(".journey-context");
    if (context) {
      const title = data.meta?.title || data.meta?.sourceName || "GEDCOM replay";
      context.textContent = "Family Journey · " + title;
    }
    document.getElementById("roots-sample")?.classList.toggle("active", data.meta?.source !== "gedcom");
    document.getElementById("roots-imported")?.classList.toggle("active", data.meta?.source === "gedcom");

    const input = document.getElementById("roots-gedcom-input");
    input?.addEventListener("change", async (event) => {
      const file = event.target.files && event.target.files[0];
      if (!file) return;
      const text = await file.text();
      window.parent.ROOTS_JOURNEY_IMPORT_GEDCOM?.(text, file.name);
    });

    document.getElementById("roots-sample")?.addEventListener("click", () => {
      window.parent.ROOTS_JOURNEY_RESET_SAMPLE?.();
    });

    document.getElementById("roots-imported")?.addEventListener("click", () => {
      window.parent.ROOTS_JOURNEY_USE_IMPORTED?.();
    });
  });
})();

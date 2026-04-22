const revealItems = document.querySelectorAll("[data-reveal]");
const uploadInput = document.querySelector("#photo-upload");
const uploadBox = document.querySelector(".upload-box");
const fileState = document.querySelector("#file-state");
const quoteForm = document.querySelector(".quote-form");
const serviceTabs = document.querySelectorAll(".service-tab");
const servicePanel = document.querySelector("#service-panel");
const serviceTitle = document.querySelector("#service-title");
const serviceBody = document.querySelector("#service-body");

const serviceCopy = {
  driveway: {
    title: "Driveway cleaning that improves curb appeal fast",
    body:
      "Your driveway is one of the first things people see when they pull up to the home. We clean away black buildup, grime, and surface staining to help the concrete look brighter, cleaner, and better maintained.",
  },
  walkway: {
    title: "Cleaner sidewalks and walkways around the home",
    body:
      "Sidewalks and walkways collect dirt, organic buildup, and weather staining over time. We clean these walking areas to improve appearance and help them feel cleaner under normal use.",
  },
  entry: {
    title: "Make the path to your front door look cleaner",
    body:
      "Front entry paths affect first impressions more than most homeowners realize. A proper cleaning helps remove the buildup that makes the approach to the home look dull or neglected.",
  },
  patio: {
    title: "Refresh small patios and outdoor sitting areas",
    body:
      "Small concrete patios can collect grime, staining, and organic growth that make outdoor spaces feel less cared for. Cleaning helps the patio look cleaner, brighter, and more usable.",
  },
  pool: {
    title: "Pool deck cleaning for a cleaner-looking outdoor space",
    body:
      "Pool deck concrete can build up dirt, discoloration, and organic growth over time. We clean these surfaces carefully to improve appearance while keeping the process appropriate for the area and surrounding surfaces.",
  },
  porch: {
    title: "Clean up the concrete right at the front of the home",
    body:
      "Small concrete pads, stoops, and porch entry areas are easy to overlook, but they stand out when they are dirty. Cleaning these areas helps the entrance feel sharper and more maintained.",
  },
  curb: {
    title: "Curb cleaning for a cleaner edge out front",
    body:
      "Curbs and gutter-edge concrete can build up dark staining and grime over time. Cleaning these areas can improve the look of the front edge of the property.",
  },
  slab: {
    title: "Small slab cleaning for side areas and utility spots",
    body:
      "Trash can pads and side slabs often collect some of the worst grime on the property. Cleaning these small concrete areas helps the whole exterior feel better kept.",
  },
};

const observer = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      }
    });
  },
  { threshold: 0.16 }
);

revealItems.forEach((item) => {
  item.classList.add("reveal-ready");
  observer.observe(item);
});

function formatFileState(files) {
  if (!files || files.length === 0) {
    return "No photos selected yet";
  }

  const fileNames = Array.from(files)
    .slice(0, 5)
    .map((file) => file.name);

  if (files.length === 1) {
    return fileNames[0];
  }

  return `${files.length} photos selected: ${fileNames.join(", ")}`;
}

if (uploadInput && fileState) {
  uploadInput.addEventListener("change", () => {
    fileState.textContent = formatFileState(uploadInput.files);
  });
}

function setActiveService(serviceKey) {
  const selected = serviceCopy[serviceKey];
  if (!selected || !serviceTitle || !serviceBody || !servicePanel) return;

  serviceTabs.forEach((tab) => {
    const isActive = tab.dataset.service === serviceKey;
    tab.classList.toggle("is-active", isActive);
    tab.setAttribute("aria-selected", String(isActive));
  });

  servicePanel.classList.remove("is-switching");
  void servicePanel.offsetWidth;
  serviceTitle.textContent = selected.title;
  serviceBody.textContent = selected.body;
  servicePanel.classList.add("is-switching");
}

if (serviceTabs.length > 0) {
  serviceTabs.forEach((tab, index) => {
    tab.addEventListener("click", () => setActiveService(tab.dataset.service));
    tab.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;

      event.preventDefault();
      const direction = event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 1;
      const nextIndex = (index + direction + serviceTabs.length) % serviceTabs.length;
      serviceTabs[nextIndex].focus();
      setActiveService(serviceTabs[nextIndex].dataset.service);
    });
  });
}

if (uploadBox) {
  ["dragenter", "dragover"].forEach((eventName) => {
    uploadBox.addEventListener(eventName, () => uploadBox.classList.add("is-dragging"));
  });

  ["dragleave", "drop"].forEach((eventName) => {
    uploadBox.addEventListener(eventName, () => uploadBox.classList.remove("is-dragging"));
  });
}

if (quoteForm) {
  quoteForm.addEventListener("submit", (event) => {
    event.preventDefault();

    const submitButton = quoteForm.querySelector("button[type='submit']");
    if (!submitButton) return;

    submitButton.textContent = "Quote Request Ready";
    submitButton.setAttribute("aria-live", "polite");
    submitButton.disabled = true;

    setTimeout(() => {
      submitButton.textContent = "Submit Quote Request";
      submitButton.disabled = false;
    }, 2600);
  });
}

import { handleFile } from "../logic/fileWorkflow.js";

// Выбор файла
export const bindFileDropZone = (
  dropZone: HTMLDivElement,
  fileInput: HTMLInputElement,
  outputElement: HTMLDivElement,
  resetButton: HTMLButtonElement,
): void => {
  const resetFile = (): void => {
    fileInput.value = "";
    outputElement.innerHTML = "";
    resetButton.hidden = true;
  };

  const processFirstFile = async (files: FileList | null): Promise<void> => {
    const file = files?.[0];
    if (file) {
      resetButton.hidden = false;
      await handleFile(file, outputElement);
    }
  };

  resetButton.addEventListener("click", resetFile);
  dropZone.addEventListener("click", () => fileInput.click());
  dropZone.addEventListener("dragover", (event) => {
    event.preventDefault();
    dropZone.classList.add("dragover");
  });
  dropZone.addEventListener("dragleave", () => dropZone.classList.remove("dragover"));
  dropZone.addEventListener("drop", async (event) => {
    event.preventDefault();
    dropZone.classList.remove("dragover");
    await processFirstFile(event.dataTransfer?.files || null);
  });
  fileInput.addEventListener("change", async (event) => {
    await processFirstFile((event.target as HTMLInputElement).files);
  });
};

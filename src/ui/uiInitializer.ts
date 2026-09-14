import { bindFileDropZone } from "./components/fileDropZone.js";

// DOM-элементы -> запуск загрузок
export const initializeUi = (): void => {
  const dropZone = document.getElementById("dropZone") as HTMLDivElement | null;
  const fileInput = document.getElementById("fileInput") as HTMLInputElement | null;
  const outputElement = document.getElementById("output") as HTMLDivElement | null;
  const resetButton = document.getElementById("resetFileBtn") as HTMLButtonElement | null;

  if (dropZone && fileInput && outputElement && resetButton) {
    bindFileDropZone(dropZone, fileInput, outputElement, resetButton);
  }
};

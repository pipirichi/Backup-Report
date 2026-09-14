import type { RenderedResultData } from "../types.js";

// Действия, которые существуют только для отчёта с ошибками
export const bindResultActions = (result: RenderedResultData, sourceFileName: string): void => {
  if (result.copyText) {
    const copyButton = document.getElementById("copyErrorsBtn");
    copyButton?.addEventListener("click", () => copyToClipboard(result.copyText, copyButton));
  }

  if (result.jsonText) {
    const downloadButton = document.getElementById("downloadJsonBtn");
    downloadButton?.addEventListener("click", () => downloadJson(result.jsonText, sourceFileName));
  }
};

const copyToClipboard = async (text: string, button: HTMLElement): Promise<void> => {
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = "Скопировано";
    button.classList.add("copied");
    setTimeout(() => {
      button.textContent = "Копировать";
      button.classList.remove("copied");
    }, 2000);
  } catch (error) {
    console.error("Ошибка копирования:", error);
  }
};

const downloadJson = (jsonText: string, sourceFileName: string): void => {
  const blob = new Blob([jsonText], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${sourceFileName.replace(/\.[^.]+$/, "")}.json`;
  link.click();
  URL.revokeObjectURL(url);
};

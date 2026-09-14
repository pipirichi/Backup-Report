import { processFile } from "../../core/fileProcessor.js";
import { validateReport } from "../../rules/reportValidator.js";
import { renderValidationResult } from "../components/resultView.js";
import { bindResultActions } from "../components/resultActions.js";
import { escapeHtml } from "../utils/html.js";

// Логика обработки с выводом результата + кнопки
export const handleFile = async (file: File | null | undefined, outputElement: HTMLDivElement): Promise<void> => {
  try {
    if (!file) throw new Error("Не удалось обработать файл: файл не выбран");

    outputElement.innerHTML = `<div class="loading">Обработка файла: ${escapeHtml(file.name)}...</div>`;
    const extractedData = await processFile(file);

    if (extractedData === undefined) {
      outputElement.innerHTML = renderValidationResult({ key: "unsupported_format" }, file.name, extractedData).html;
      return;
    }

    const result = validateReport(extractedData);
    const rendered = renderValidationResult(result, file.name, extractedData);
    outputElement.innerHTML = rendered.html;
    bindResultActions(rendered, file.name);
  } catch (error) {
    const fileName = file ? `<div class="file-name"><strong>Файл:</strong> ${escapeHtml(file.name)}</div>` : "";
    outputElement.innerHTML = `${fileName}<div class="error">Критическая ошибка: ${escapeHtml((error as Error).message)}</div>`;
    console.error(error);
  }
};

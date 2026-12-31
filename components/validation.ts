import { useEffect } from "react";
import { translator, type Language } from "@/lib/i18n";
type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

function message(field: Field, language: Language) {
  const t = translator(language);
  const error = field.validity;
  if (error.valueMissing || (error.patternMismatch && !field.value.trim()))
    return t("Complete this field.");
  if (error.typeMismatch && field.type === "email") return t("Use an address like name@example.com.");
  if (!(field instanceof HTMLSelectElement) && (error.tooShort || error.tooLong)) {
    const limit = error.tooShort ? field.minLength : field.maxLength;
    return t(error.tooShort ? "Minimum characters" : "Maximum characters") + " · " + limit;
  }
  if (error.rangeOverflow || error.rangeUnderflow) {
    const limit = field.getAttribute(error.rangeOverflow ? "max" : "min");
    return t(error.rangeOverflow ? "Maximum value" : "Minimum value") + " · " + limit;
  }
  if (error.badInput || error.stepMismatch) return t("Check the value and the allowed increments.");
  return t("Check the format of this field.");
}

// Native validation keeps its focus and submit behaviour. The accompanying
// description stays available after the browser's short-lived bubble closes.
export function useValidation(language: Language) {
  useEffect(() => {
    const messages = new WeakMap<Field, HTMLElement>();
    function clear(field: Field) {
      const hint = messages.get(field);
      if (!hint) return;
      hint.remove();
      field.removeAttribute("aria-invalid");
      const ids = field
        .getAttribute("aria-describedby")
        ?.split(" ")
        .filter((id) => id !== hint.id);
      if (ids?.length) field.setAttribute("aria-describedby", ids.join(" "));
      else field.removeAttribute("aria-describedby");
      messages.delete(field);
    }
    function report(event: Event) {
      const input = event.target;
      if (
        !(
          input instanceof HTMLInputElement ||
          input instanceof HTMLSelectElement ||
          input instanceof HTMLTextAreaElement
        )
      )
        return;
      clear(input);
      if (event.type !== "invalid" || !input.form) return;
      const label = input.closest("label");
      if (!label) return;
      const hint = document.createElement("span");
      hint.className = "field-hint";
      hint.id = "hint-" + crypto.randomUUID();
      hint.textContent = message(input, language);
      // Exclude the error from the accessible name. Its ID still supplies
      // the description when a screen reader focuses the field.
      hint.setAttribute("aria-hidden", "true");
      input.setAttribute("aria-invalid", "true");
      input.setAttribute(
        "aria-describedby",
        [input.getAttribute("aria-describedby"), hint.id].filter(Boolean).join(" "),
      );
      label.append(hint);
      messages.set(input, hint);
    }
    // On Enter the browser may emit change as it moves focus to the
    // first invalid field. Clear a hint only when the value is edited.
    const events = ["invalid", "input"];
    for (const type of events) document.addEventListener(type, report, true);
    return () => {
      for (const type of events) document.removeEventListener(type, report, true);
      for (const field of document.querySelectorAll<Field>(
        "input[aria-invalid],select[aria-invalid],textarea[aria-invalid]",
      ))
        clear(field);
    };
  }, [language]);
}

export function csvRow(values: unknown[]) {
  return (
    values
      .map((value) => {
        const text =
          value instanceof Date ? value.toISOString() : String(value ?? "");
        const prefix = /^(?:[\t\r\n]|\s*[=+@-])/.test(text) ? "'" : "";
        return '"' + prefix + text.replaceAll('"', '""') + '"';
      })
      .join(",") + "\r\n"
  );
}

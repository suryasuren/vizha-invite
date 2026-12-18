// The editor presents existing template line breaks as spaces on one line.
export function fieldText(value) {
  return String(value ?? "").replace(/\r\n?|\n/g, " ");
}

// Preserve the artwork's line breaks outside the edited range.
export function editFieldText(previous, value) {
  if (!/[\r\n]/.test(previous)) return value;
  const original = previous.replace(/\r\n?/g, "\n");
  const displayed = fieldText(original);
  if (displayed === value) return previous;
  let start = 0;
  const limit = Math.min(displayed.length, value.length);
  while (start < limit && displayed[start] === value[start]) start++;
  let end = 0;
  while (end < limit - start && displayed.at(-1 - end) === value.at(-1 - end))
    end++;
  return (
    original.slice(0, start) +
    value.slice(start, value.length - end) +
    original.slice(original.length - end)
  );
}

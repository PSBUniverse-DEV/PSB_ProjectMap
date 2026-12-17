export function parseAsanaCsv(text) {
  if (typeof text !== "string") throw new Error("CSV content is required.");
  const source = text.replace(/^\uFEFF/, "");
  const records = [];
  let row = [];
  let field = "";
  let quoted = false;
  let afterQuote = false;
  let line = 1;

  const addRecord = () => {
    row.push(field);
    if (row.some((value) => String(value).trim() !== "")) records.push(row);
    row = [];
    field = "";
    afterQuote = false;
  };

  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];

    if (quoted) {
      if (char === '"' && source[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
        afterQuote = true;
      } else if (char === "\r" || char === "\n") {
        field += char;
        if (char === "\r" && source[i + 1] === "\n") {
          field += "\n";
          i += 1;
        }
        line += 1;
      } else {
        field += char;
      }
      continue;
    }

    if (afterQuote) {
      if (char === ",") {
        row.push(field);
        field = "";
        afterQuote = false;
      } else if (char === "\r" || char === "\n") {
        addRecord();
        if (char === "\r" && source[i + 1] === "\n") i += 1;
        line += 1;
      } else {
        throw new Error(`Malformed CSV at line ${line}: unexpected character after a closing quote.`);
      }
      continue;
    }

    if (char === '"') {
      if (field.length) {
        throw new Error(`Malformed CSV at line ${line}: quote found inside an unquoted field.`);
      }
      quoted = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\r" || char === "\n") {
      addRecord();
      if (char === "\r" && source[i + 1] === "\n") i += 1;
      line += 1;
    } else {
      field += char;
    }
  }

  if (quoted) throw new Error(`Malformed CSV at line ${line}: unclosed quoted field.`);
  if (field.length || row.length || afterQuote) addRecord();
  if (!records.length) throw new Error("The CSV is empty.");

  const rawHeaders = records.shift();
  const headers = rawHeaders.map((header) => String(header).trim());
  const collisions = [];
  const seen = new Map();
  headers.forEach((header, index) => {
    const key = header.toLocaleLowerCase();
    if (!key) {
      collisions.push(`Column ${index + 1} has an empty header.`);
      return;
    }
    if (header === "_csvRow") {
      collisions.push('"_csvRow" is reserved for import row tracking.');
      return;
    }
    if (seen.has(key)) collisions.push(`"${header}" collides with "${seen.get(key)}".`);
    else seen.set(key, header);
  });
  if (collisions.length) throw new Error(`Header collision: ${collisions.join(" ")}`);

  const data = records.map((values, index) => {
    const csvRow = index + 2;
    if (values.length !== headers.length) {
      throw new Error(`CSV row ${csvRow} has ${values.length} fields; expected ${headers.length}.`);
    }
    const item = Object.create(null);
    item._csvRow = csvRow;
    headers.forEach((header, columnIndex) => {
      item[header] = String(values[columnIndex] ?? "").trim();
    });
    return item;
  });
  return { headers, data };
}

export function parseImportDate(value) {
  if (value == null) return null;
  const text = String(value).trim();
  if (!text) return null;

  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;

  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const date = new Date(0);
  date.setFullYear(year, month - 1, day);
  date.setHours(0, 0, 0, 0);

  if (
    date.getFullYear() !== year
    || date.getMonth() !== month - 1
    || date.getDate() !== day
  ) {
    return null;
  }

  return date.toISOString();
}

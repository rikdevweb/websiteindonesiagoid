const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const dataSource = fs.readFileSync(path.join(root, "assets/js/data.js"), "utf8");
const appSource = fs.readFileSync(path.join(root, "assets/js/app.js"), "utf8");
const htmlSource = fs.readFileSync(path.join(root, "index.html"), "utf8");

const context = {};
vm.createContext(context);
vm.runInContext(`${dataSource}; this.__directoryData = DATA_PEMDA;`, context, { timeout: 3000 });
const data = context.__directoryData;
const domainPattern = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const listKeys = ["kota", "kabupaten", "ptn", "pts"];

if (!Array.isArray(data) || data.length !== 38) throw new Error("Dataset provinsi tidak sesuai.");
for (const item of data) {
  if (!item || typeof item.provinsi !== "string" || typeof item.wilayah !== "string") {
    throw new Error("Struktur provinsi tidak valid.");
  }
  if (!domainPattern.test(item.domain)) throw new Error(`Domain provinsi tidak valid: ${item.domain}`);
  for (const key of listKeys) {
    if (!Array.isArray(item[key])) throw new Error(`Daftar ${key} bukan array.`);
    for (const domain of item[key]) {
      if (typeof domain !== "string" || !domainPattern.test(domain)) {
        throw new Error(`Domain tidak valid pada ${key}: ${domain}`);
      }
    }
  }
}

for (const [label, source] of [["app.js", appSource], ["index.html", htmlSource]]) {
  if (/\beval\s*\(|new\s+Function\s*\(|document\.write\s*\(/i.test(source)) {
    throw new Error(`Pola JavaScript berisiko ditemukan di ${label}.`);
  }
}
if (!htmlSource.includes('rel="noopener noreferrer"')) {
  throw new Error("Pastikan tautan eksternal memakai rel=noopener noreferrer.");
}
if (!appSource.includes("validateDirectoryData(DATA_PEMDA)")) {
  throw new Error("Validasi dataset belum dipanggil.");
}
console.log(`Security checks passed: ${data.length} provinsi dan seluruh domain valid.`);

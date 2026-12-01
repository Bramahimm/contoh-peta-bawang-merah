import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const webRoot = path.resolve(__dirname, "..");
const sourceDir = path.resolve(webRoot, "..", "data", "processed");
const targetDir = path.resolve(webRoot, "public", "data");

const DATA_FILES = [
  { name: "lampung_kabkota.geojson", required: true },
  { name: "produksi_bawang_merah.csv", required: true },
  // slot buat skripsi (otomatis ikut kesalin kalo file udah ada di data/processed/)
  { name: "lampung_desa.geojson", required: false },
  { name: "kesesuaian_lahan_kabkota.csv", required: false },
  { name: "kesesuaian_lahan_bawang_merah.geojson", required: false },
];

function formatSizeKb(bytes) {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function syncData() {
  fs.mkdirSync(targetDir, { recursive: true });

  let hasMissingRequired = false;

  console.log(
    "[sync-data] Memeriksa sinkronisasi data QGIS ke web2/public/data/",
  );

  for (const file of DATA_FILES) {
    const srcPath = path.join(sourceDir, file.name);
    const destPath = path.join(targetDir, file.name);

    if (fs.existsSync(srcPath)) {
      fs.copyFileSync(srcPath, destPath);
      const stat = fs.statSync(destPath);
      console.log(
        `[sync-data] OK   : ${file.name} (${formatSizeKb(stat.size)})`,
      );
      continue;
    }

    if (fs.existsSync(destPath)) {
      console.log(
        `[sync-data] SKIP : Sumber ../data/processed/${file.name} tidak ditemukan; memakai salinan lokal di public/data/.`,
      );
      continue;
    }

    if (file.required) {
      hasMissingRequired = true;
      console.error(
        `[sync-data] GAGAL: File wajib ${file.name} tidak ditemukan di ${srcPath} maupun ${destPath}.`,
      );
    }
  }

  if (hasMissingRequired) {
    console.error(
      "[sync-data] Sinkronisasi dibatalkan karena ada file wajib yang belum tersedia.",
    );
    process.exit(1);
  }

  console.log("[sync-data] Sinkronisasi selesai.");
}

syncData();

import { crc32 } from "node:zlib";

/** Un texte, un nombre, un montant en centimes ou un jour AAAA-MM-JJ. */
export type Cellule = string | number | { euros: number } | { date: string };

export interface Feuille {
  nom: string;
  lignes: Cellule[][];
}

const entete = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const espace = "http://schemas.openxmlformats.org";
const relations = `${espace}/officeDocument/2006/relationships`;
const typeMime = "application/vnd.openxmlformats-officedocument.spreadsheetml";

/** Échappe le texte et retire les caractères que XML interdit. */
const xml = (texte: string) =>
  texte
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** Excel compte les jours depuis le 30 décembre 1899. */
const numeroDeJour = (date: string) => (Date.parse(`${date}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 86_400_000;

// Les styles, dans l'ordre de `cellXfs` : 0 ordinaire, 1 montant, 2 date.
const styles = `${entete}<styleSheet xmlns="${espace}/spreadsheetml/2006/main">
<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00\\ &quot;€&quot;"/></numFmts>
<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

/** `repere` : la position de la cellule, par exemple « B3 ». */
function cellule(valeur: Cellule, repere: string): string {
  const c = (attributs: string, contenu: string) => `<c r="${repere}"${attributs}>${contenu}</c>`;
  if (typeof valeur === "number") return c("", `<v>${valeur}</v>`);
  // Un texte n'est jamais interprété comme une formule.
  if (typeof valeur === "string") return c(' t="inlineStr"', `<is><t xml:space="preserve">${xml(valeur)}</t></is>`);
  if ("euros" in valeur) return c(' s="1"', `<v>${valeur.euros / 100}</v>`);
  return c(' s="2"', `<v>${numeroDeJour(valeur.date)}</v>`);
}

/** Les colonnes sont des lettres ; aucune feuille n'en a plus de 26. */
const rangee = (valeurs: Cellule[], i: number) =>
  `<row r="${i + 1}">${valeurs.map((v, j) => cellule(v, `${String.fromCharCode(65 + j)}${i + 1}`)).join("")}</row>`;

function feuille({ lignes }: Feuille): string {
  const colonnes = Math.max(...lignes.map((l) => l.length));
  return `${entete}<worksheet xmlns="${espace}/spreadsheetml/2006/main">
<cols><col min="1" max="${colonnes}" width="22" customWidth="1"/></cols>
<sheetData>${lignes.map(rangee).join("")}</sheetData></worksheet>`;
}

/** Une archive zip sans compression : un fichier .xlsx n'est rien d'autre. */
function zip(fichiers: Array<[string, string]>): Buffer {
  const entrees: Buffer[] = [];
  const repertoire: Buffer[] = [];
  let position = 0;
  for (const [nom, texte] of fichiers) {
    const chemin = Buffer.from(nom);
    const contenu = Buffer.from(texte);
    // Communs aux deux en-têtes : version, drapeaux (UTF-8), méthode, heure, date, somme, tailles.
    const commun = Buffer.alloc(22);
    commun.writeUInt16LE(20, 0);
    commun.writeUInt16LE(0x0800, 2);
    commun.writeUInt16LE(0x21, 8); // 1er janvier 1980
    commun.writeUInt32LE(crc32(contenu), 10);
    commun.writeUInt32LE(contenu.length, 14);
    commun.writeUInt32LE(contenu.length, 18);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    commun.copy(local, 4);
    local.writeUInt16LE(chemin.length, 26);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    commun.copy(central, 6);
    central.writeUInt16LE(chemin.length, 28);
    central.writeUInt32LE(position, 42);

    entrees.push(local, chemin, contenu);
    repertoire.push(central, chemin);
    position += local.length + chemin.length + contenu.length;
  }
  const index = Buffer.concat(repertoire);
  const fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0);
  fin.writeUInt16LE(fichiers.length, 8);
  fin.writeUInt16LE(fichiers.length, 10);
  fin.writeUInt32LE(index.length, 12);
  fin.writeUInt32LE(position, 16);
  return Buffer.concat([...entrees, index, fin]);
}

/** Un classeur Excel, produit sans aucune bibliothèque ni appel extérieur. */
export function classeur(feuilles: Feuille[]): Buffer {
  const numeros = feuilles.map((_, i) => i + 1);
  return zip([
    [
      "[Content_Types].xml",
      `${entete}<Types xmlns="${espace}/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="${typeMime}.sheet.main+xml"/>
<Override PartName="/xl/styles.xml" ContentType="${typeMime}.styles+xml"/>
${numeros.map((n) => `<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="${typeMime}.worksheet+xml"/>`).join("")}
</Types>`,
    ],
    [
      "_rels/.rels",
      `${entete}<Relationships xmlns="${espace}/package/2006/relationships">
<Relationship Id="rId1" Type="${relations}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ],
    [
      "xl/workbook.xml",
      `${entete}<workbook xmlns="${espace}/spreadsheetml/2006/main" xmlns:r="${relations}"><sheets>
${feuilles.map((f, i) => `<sheet name="${xml(f.nom)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}
</sheets></workbook>`,
    ],
    [
      "xl/_rels/workbook.xml.rels",
      `${entete}<Relationships xmlns="${espace}/package/2006/relationships">
${numeros.map((n) => `<Relationship Id="rId${n}" Type="${relations}/worksheet" Target="worksheets/sheet${n}.xml"/>`).join("")}
<Relationship Id="rId${feuilles.length + 1}" Type="${relations}/styles" Target="styles.xml"/></Relationships>`,
    ],
    ["xl/styles.xml", styles],
    ...feuilles.map((f, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, feuille(f)]),
  ]);
}

import type { Municipality } from "@/types/types";

// Para comparar lo que escribe la persona: sin tildes ni diéresis, en minúsculas y con los
// espacios colapsados. Igual que DominicanMunicipalities.Normalize en el backend.
export const normalizeText = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");

// El municipio cuyo nombre coincide con el texto (sin tildes ni mayúsculas), o undefined. Los
// alias ("santiago") solo los conoce la API.
export const findMunicipality = (list: Municipality[], text: string) => {
  const key = normalizeText(text);
  return key ? list.find((m) => normalizeText(m.name) === key) : undefined;
};

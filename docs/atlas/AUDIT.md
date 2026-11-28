# ATLAS LAB — texnik audit (2026-11-29)

Mavjud laboratoriya kodi: ≈ 14 300 qator (`src/lib/lab`, `src/components/lab`). Ko‘rib chiqilgan: manba kodi va brauzerda ishlab turgan sahnalarning skrinshotlari (kimyo stoli, molekulalar, hujayra, mikroskop, anatomiya, DNK/RNK, fizika).

## 1. Nima ishlaydi (saqlanadi)

| Qism | Holat |
|---|---|
| Kimyo dvigateli (`formula.ts`, `equation.ts`, `balance.ts`) | Rekursiv parser, BigInt null-space tenglashtirish, zaryad balansi — 23 test. Qayta yozish shart emas. |
| Reaksiya bilimlari (`reactions.ts`, `compounds.ts`, `analyze.ts`) | 26 tekshirilgan profil, 106 modda, ΔfH°, qoidaga asoslangan bashorat. |
| Real miqdorlar (`quantities.ts`) | Cheklovchi reagent, gaz hajmi, kalorimetriya, pH. |
| Vaqt boshqaruvi (`LabClock`) | Sahna holati vaqtning sof funksiyasi — pauza/surish aniq. |
| Biologiya va fizika modellari | 12 + 12 tajriba, RK4, testlar bilan. |
| Kirish nazorati | `lab_access` + admin sahifasi (migratsiya qo‘llanishi kutilmoqda). |

## 2. Vizual jihatdan yetarli emas

1. **Shisha bitta sirt (devor qalinligi yo‘q)** — chetlarida qalinlik va sinish chizig‘i ko‘rinmaydi, shuning uchun «plastik» ko‘rinadi.
2. **Suyuqlik — tekis rangli silindr**, menisk yo‘q, sirt yaltirashi yo‘q.
3. **Atrof yoritish (IBL) — 3 ta Lightformer**: aks ettirishlar sun’iy, metall va shisha «quruq».
4. **Stol va xona primitivlardan** (quti + tekislik): qirralar o‘tkir, kabinet detallari yo‘q.
5. **Jihozlarni sichqoncha bilan surib bo‘lmaydi** — faqat panel tugmalari; to‘qnashuv va «snap» yo‘q.
6. **Kamera ko‘rinishlari** oldindan belgilanmagan; qadamlab (step) o‘tish yo‘q.

## 3. Qayta tuzish (refactor)

- `GlassMaterial` va shisha geometriyasi → qalin devorli profil generatori (`glass.ts`) bilan almashtiriladi.
- Suyuqlik → menisk qopqoqli `LiquidVolume`.
- Atrof yoritish → `RoomEnvironment` (three.js, mahalliy, tashqi fayl yuklamaydi) + laboratoriya bo‘yicha yorug‘lik presetlari (`lighting.tsx`).

## 4. Qayta ishlatiladi

`LabClock`, `QUALITY` presetlari, `LabEffects` (postprocessing), `TextSprite`, molekula modeli (`molecule.ts` VSEPR), `ExperimentView` ish oqimi, barcha ilmiy modellar.

## 5. Yangidan quriladi (shu bosqichda)

- **Molecular Studio** — atomdan molekula qurish, valentlik tekshiruvi, kuch maydoni bilan geometriya, SMILES (halqalar va aromatiklik bilan), taqqoslash, eksport/import.
- **Titrlash laboratoriyasi** — zaryad balansi bo‘yicha aniq pH, byuretka, indikatorlar, titrlash egri chizig‘i, CSV.
- **Genetika studiyasi** — Punnet katakchasi, mono/digibrid, chala dominantlik, kodominantlik (AB0), jinsga bog‘langan irsiyat.

## 6. Tasdiqlangan ma’lumot talab qiladigan joylar

- IQ/UB spektrlari — haqiqiy spektrlarsiz «spektroskopiya» qurilmaydi (keyingi bosqich, NIST WebBook litsenziyasi tekshiriladi).
- Haqiqiy mikroskopiya rasmlari — litsenziyali to‘plam tanlanmaguncha sintetik illyustratsiya sifatida qoladi.
- Anatomik GLB modellar — hozir primitivlar; litsenziyali modellar (masalan, BodyParts3D, CC BY-SA) keyingi bosqichda.

## RDKit qarori

`@rdkit/rdkit` (MinimalLib, ≈ 7,6 MB, WASM) baholandi. U SMILES/2D chizishni yaxshi qiladi, lekin brauzer versiyasida 3D konformer (ETKDG) yo‘q, hajmi esa sahifani sezilarli og‘irlashtiradi. Shuning uchun hozircha o‘z molekulyar graf + VSEPR maqsadli kuch maydonimiz ishlatiladi (`SCIENTIFIC_MODEL_NOTES.md` da cheklovlari bilan). Kelajakda RDKit faqat Molecular Studio sahifasida dinamik yuklanishi mumkin.

## Keyingi bosqichlarga qoldirilgan

Scale Explorer, Hypothesis/Missions/Unknown sample, Experiment Designer, Data Lab, umumiy sessiyalar, spektroskopiya, admin orqali ilmiy kontent boshqaruvi, ekotizim simulyatori, birinchi shaxs rejimi.

# Virtual laboratoriya — manbalar

Laboratoriyaning ilmiy ma’lumotlari va texnik asoslari qayerdan olingani. Kod ichidagi izohlar ham shu manbalarga ishora qiladi.

## Ilmiy ma’lumotlar

| Ma’lumot | Fayl | Manba |
|---|---|---|
| Standart atom massalari (118 element) | `src/lib/lab/elements.ts` | IUPAC CIAAW, Standard Atomic Weights (abridged, 2021) — https://www.ciaaw.org/atomic-weights.htm. Barqaror izotopi yo‘q elementlar uchun eng uzoq yashovchi izotopning massa soni olingan (`estimatedMass`). |
| Kovalent radiuslar | `elements.ts` | Cordero va boshq., *Covalent radii revisited*, Dalton Trans. 2008, 2832 — doi:10.1039/b801115j |
| Van-der-Vaals radiuslari | `elements.ts` | Bondi, J. Phys. Chem. 1964, 68, 441 — doi:10.1021/j100785a001; asosiy guruhdagi bo‘shliqlar uchun Mantina va boshq., J. Phys. Chem. A 2009 |
| Elektromanfiylik | `elements.ts` | Pauling shkalasi (CRC Handbook of Chemistry and Physics) |
| Atom ranglari | `elements.ts` | Jmol/CPK ranglar jadvali — https://jmol.sourceforge.net/jscolors/ |
| Hosil bo‘lish entalpiyalari ΔfH° (298 K) | `src/lib/lab/compounds.ts` | Wagman va boshq., *The NBS Tables of Chemical Thermodynamic Properties*, J. Phys. Chem. Ref. Data 11, Suppl. 2 (1982); CRC Handbook |
| Eruvchanlik qoidalari, faollik qatori, reaksiya turlari | `src/lib/lab/reactions.ts` | OpenStax *Chemistry 2e* (CC BY 4.0), 4, 14, 17-boblar — https://openstax.org/details/books/chemistry-2e |
| Reaksiya profillari (26 ta) va tushuntirishlar | `reactions.ts` | OpenStax *Chemistry 2e* (4, 5, 12, 13, 14, 16, 17, 18-boblar); har bir profil o‘z manbalarini `refs` maydonida ko‘rsatadi |
| Molekula geometriyasi | `src/lib/lab/molecule.ts` | VSEPR nazariyasi (OpenStax *Chemistry 2e*, 7.6-bo‘lim); bog‘ uzunligi kovalent radiuslar yig‘indisidan olinadi |
| Moddalar haqida qo‘shimcha ma’lumot (havola) | `src/lib/lab/sources.ts` | PubChem (NIH) — https://pubchem.ncbi.nlm.nih.gov/ |

### Ma’lumotlar turlari bo‘yicha halollik

- **Hisoblangan:** molyar massa, koeffitsiyentlar, ΔH° (ΔfH° jadvallaridan), cheklovchi reagent va nazariy unum.
- **Manbadan olingan:** atom massalari, ΔfH°, radiuslar, reaksiya profillaridagi kuzatuvlar.
- **Taxminiy / vizual:** eritma va cho‘kma ranglari, pufakchalar, alanga, termometr ko‘rsatkichi. Ular o‘lchov natijasi sifatida ko‘rsatilmaydi.
- **O‘lchangan:** laboratoriyada o‘lchangan eksperimental natijalar yo‘q va bunday deb ko‘rsatilmaydi.

## Texnologiya

| Kutubxona | Versiya | Litsenziya | Nima uchun |
|---|---|---|---|
| three | 0.187.0 | MIT | WebGL 3D render |
| @react-three/fiber | 9.8.2 | MIT | React 19 bilan three.js |
| @react-three/drei | 10.7.9 | MIT | OrbitControls, Environment/Lightformer (tashqi HDR yuklamaydi) |

Hujjatlar: https://threejs.org/docs/, https://r3f.docs.pmnd.rs/

## 3D modellar va rasmlar

Tashqi 3D model, tekstura yoki rasm **ishlatilmagan**. Barcha jihozlar (stakan, kolba, probirka, shtativ, gorelka, tarozi, javon va boshqalar) kod ichida protsedurali geometriya (`LatheGeometry`, `CylinderGeometry` va h.k.) bilan yaratilgan: `src/components/lab/apparatus.tsx`. Yorliq va displey yozuvlari brauzerda `canvas` orqali chiziladi. Shuning uchun atribusiya talab qilinadigan uchinchi tomon aktivlari yo‘q.

## Biologiya laboratoriyasi

| Ma’lumot / model | Fayl | Manba |
|---|---|---|
| Hujayra tuzilmalari, vazifalari | `src/lib/lab/bio/cells.ts` | OpenStax *Biology 2e* (CC BY 4.0), 4-bob |
| Inson anatomiyasi, a’zolar haqida faktlar, bosh miya qismlari | `src/lib/lab/bio/anatomy.ts` | OpenStax *Anatomy and Physiology 2e* (CC BY 4.0) |
| Mikroskop optikasi: ko‘rish maydoni (FN 18 mm), Abbe ajrata olish chegarasi d = λ/(2NA), fokus chuqurligi | `src/lib/lab/bio/microscope.ts` | Standart yorug‘lik mikroskopiyasi formulalari |
| Osmos (Boyl–Vant-Goff), diffuziya (Fik, Stoks–Eynshteyn; glyukoza D ≈ 6,7·10⁻¹⁰ m²/s), suv qovushqoqligi (Vogel tenglamasi) | `src/lib/lab/bio/experiments.ts` | OpenStax *Biology 2e*, 5-bob; CRC Handbook |
| Fotosintez (Blekman cheklovchi omillar), nafas olish, fermentlar (Mikaelis–Menten) | `experiments.ts` | OpenStax *Biology 2e*, 6–8-boblar |
| Mitoz va meyoz bosqichlari, DNK miqdori | `experiments.ts` | OpenStax *Biology 2e*, 10–11-boblar |
| DNK geometriyasi (0,34 nm, ≈ 10,5 juft/o‘ram), Chargaff qoidasi, Meselson–Stal tajribasi | `src/lib/lab/bio/dna.ts` | OpenStax *Biology 2e*, 14-bob; Meselson & Stahl, PNAS 1958 |
| Tabiiy tanlanish (Xardi–Vaynberg, tanlanish koeffitsiyenti) | `experiments.ts` | OpenStax *Biology 2e*, 19-bob |
| Yurakning daqiqalik hajmi | `experiments.ts` | OpenStax *Anatomy and Physiology 2e*, 19-bob |

Barcha biologik 3D modellar (hujayralar, mikroskop, tana, miya, DNK) va mikroskop preparatlari kodda protsedurali chizilgan **sxematik o‘quv illyustratsiyalari**: tashqi rasm yoki model fayllari ishlatilmagan, ular haqiqiy mikrofotografiya yoki anatomik skan emas. Tajribalardagi raqamlar soddalashtirilgan model hisobidir, o‘lchov natijasi emas.

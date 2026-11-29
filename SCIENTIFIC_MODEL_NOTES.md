# ATLAS LAB — ilmiy modellar va ishonchlilik darajalari

Har bir modul o‘z ishonchlilik darajasini ilova ichida ko‘rsatadi.

| Daraja | Ma’nosi |
|---|---|
| **1 — O‘quv vizualizatsiyasi** | G‘oyani tushuntiruvchi konseptual tasvir; raqamlar hisoblanmaydi. |
| **2 — Qoidaga asoslangan model** | Belgilangan ilmiy qoidalar va soddalashtirilgan farazlar asosidagi deterministik model. |
| **3 — Ma’lumotga asoslangan simulyatsiya** | Tasdiqlangan ma’lumotnoma qiymatlari va mos matematik model (aniq tenglamalar, sonli yechim). |
| **4 — Ilg‘or hisoblash modeli** | Ixtisoslashgan hisoblash usullari (kvant kimyosi, molekulyar dinamika). **Hozircha hech bir modul 4-darajada emas.** |

## Kimyo

| Modul | Daraja | Model va farazlar |
|---|---|---|
| Formula parseri, tenglashtirish | 3 | Rekursiv parser; BigInt kasrlar bilan aniq null-space. Tenglashganlik reaksiya amalga oshishini isbotlamaydi. |
| Tekshirilgan reaksiya profillari (26) | 3 | Mahsulotlar va kuzatuvlar OpenStax’ga, ΔfH° — NBS jadvallariga tayanadi. |
| Profilsiz, lekin barcha moddalari bazada | 2 | Turini aniqlash va effektlar qoidalardan (eruvchanlik, faollik qatori, holatlar). |
| Noma’lum moddalar | 1 | Faqat atomlar qayta guruhlanishi. |
| Real miqdorlar | 3 | Ideal gaz (24,47 L/mol, 25 °C); kalorimetriya: ΔT = −ΔH·ξ/(m·c), c = 4,18 J/(g·K), issiqlik yo‘qotilmaydi; pH — kuchli kislota/asos va Ka. |
| Molekulyar animatsiya | 1 | Bog‘lar uzilishi va hosil bo‘lishi — atom xaritalashga asoslangan konseptual tasvir, kvant-mexanik yoki MD simulyatsiya emas. |
| **Titrlash** | 3 | To‘liq zaryad balansi bisektsiya bilan yechiladi (Henderson–Hasselbalch’siz); ideal suyultirilgan eritma, aktivlik = konsentratsiya, Kw = 10⁻¹⁴. Indikator rangi — 1-daraja (o‘tish oralig‘ida chiziqli). |
| **Molecular Studio** | 2 | Valentlik qoidalari (formal zaryad bilan), Kekulé bo‘yicha aromatik valentlik; geometriya — kovalent radiuslardan bog‘ uzunligi, VSEPR burchaklari (taqsimlanmagan juft siqilishi: 107°, 104,5°, 118°), sp² tekislik va sp chiziqlilik shartlari bilan masofa-geometriya «kuch maydoni». Ideal qiymatlardan og‘ish ilovada ko‘rsatiladi. Konformer qidiruvi, stereokimyo va energiya minimallashuvi (MMFF/UFF) yo‘q. |

### RDKit haqida
`@rdkit/rdkit` (MinimalLib) baholandi: hajmi ≈ 7,6 MB (WASM), brauzer API’sida 3D konformer generatsiyasi (ETKDG) yo‘q. Hozircha o‘z modelimiz yetarli va yengil. RDKit kelajakda faqat Studio sahifasida, kanonik SMILES va o‘xshashlik (Tanimoto) uchun dinamik yuklanishi mumkin.

### Reaksiya dinamikasi profillari (`src/lib/lab/dynamics.ts`)
Har bir reaksiya o‘z kinetik modeli va ko‘rinish imzosiga ega; 3D sahna umumiy silliq egri chiziq emas, reaksiya darajasi ξ(t) va tezlik dξ/dt dan boshqariladi.

| Model | Formula (ko‘rsatilgan oyna u ∈ [0, 1]) | Misollar |
|---|---|---|
| Bir zumda | ξ = 1 − e^(−u/0,03) | neytrallanish, cho‘kma hosil bo‘lishi |
| Birinchi tartibli | ξ = (1 − e^(−ku)) / (1 − e^(−k)) | H₂O₂ + MnO₂, NaHCO₃ + sirka, Fe + CuSO₄ |
| Kichrayuvchi yadro | ξ = 1 − (1 − u)³ (v ∝ sirt ∝ (1 − ξ)^⅔) | Zn + HCl, marmar + HCl |
| Termik parchalanish | parchalanish haroratigacha ξ = 0, keyin birinchi tartibli | CaCO₃ (≈ 840 °C), KMnO₄ (≈ 200 °C) |
| Nol tartibli | ξ ≈ u (yonish fronti o‘zgarmas tezlikda) | alangalar, Mg lentasi |
| Muvozanat | ξ → ξ_muv | Haber (bir o‘tishda ≈ 18 %), kontakt usuli (≈ 97 %) |

Ko‘rinish: gaz pufakchalari diametri va paydo bo‘lish joyi (metall sirti, qattiq modda, katalizator, butun hajm), ko‘pik, cho‘kma teksturasi (suzmasimon / dirildoqsimon / mayda / kristall) va cho‘kish tezligi (Stoks qonuni bo‘yicha yirik zarrachalar tezroq), metall qoplami yoki «kumush daraxt» ignalari, alanga balandligi va yorqinligi, MgO tutuni, KMnO₄ chirsillashi, natriyning suv ustida yugurishi. 26 ta reaksiya profilining 25 tasi uchun alohida yozuv bor; qolganlari qoidalar asosida chiqariladi va interfeysda shunday belgilanadi. Haqiqiy davomiylik har doim ko‘rsatiladi — sahnadagi vaqt siqilgan. Daraja: 2 (qoidaga asoslangan, sifat jihatdan to‘g‘ri; tezlik konstantalari o‘lchangan qiymatlar emas).

### Molecular Studio qidiruvi (tuzilma manbai va ishonchliligi)
| Belgi | Ma’nosi | Daraja |
|---|---|---|
| Olingan eksperimental tuzilma | RCSB PDB koordinatalari (rentgen / krio-EM / YaMR) | 3 |
| Olingan hisoblangan tuzilma | PubChem3D konformeri (OMEGA + MMFF94s) | 3 |
| Shu yerda hisoblangan konformer | PubChem’da 3D yo‘q; bog‘lanishlar PubChem 2D yozuvidan, koordinatalar ATLAS VSEPR kuch maydonidan; stereokimyo kafolatlanmaydi | 2 |
| To‘liq bo‘lmagan (faqat 2D) | 220 atomdan katta, 3D yozuvi yo‘q modda — tekis koordinatalar | 1 |

Har bir tuzilma tekshiriladi: koordinatalar chekliligi, elementlar, formula (manba formulasiga nisbatan), umumiy zaryad, valentlik (kichik molekulalar), bog‘ uzunligi (kovalent radiuslar yig‘indisining 0,7–1,35 barobari), bog‘lanmagan atomlar to‘qnashuvi, bog‘langan qismlar soni, stereokimyo holati. Hech qanday AI xizmati ishlatilmaydi va topilmagan modda uchun “taxminiy” tuzilma ko‘rsatilmaydi.

Ma’lum cheklovlar: PDB formatida yo‘q (faqat mmCIF’dagi juda katta) yozuvlar ochilmaydi; makromolekulalarda faqat 1-model va A muqobil joylashuvi; standart qoldiqlar ichidagi bog‘lar masofadan aniqlanadi; 2D formulada stereo-pona belgilari chizilmaydi.

## Biologiya

| Modul | Daraja | Izoh |
|---|---|---|
| Osmos, diffuziya, fotosintez, nafas olish, fermentlar, transport, qon aylanishi | 2 | Tenglamalar `experiments.ts` sarlavhasida; parametrlar darslik qiymatlari. |
| Meselson–Stal, Xardi–Vaynberg tanlanishi | 3 | Aniq analitik formulalar. |
| **Genetika (Punnet)** | 2 | Mustaqil taqsimlanish (birikish yo‘q), gametalar teng hayotchan, mutatsiya yo‘q; χ² testi 5 % chegarada. |
| DNK/RNK spirallari | 3 (geometriya) | O‘lchangan o‘rtacha spiral parametrlari; yirik komplekslar 1-daraja (sxematik). |
| Hujayra, anatomiya, miya modellari | 1 | Sxematik; masshtabda emas; tibbiy vosita emas. |
| Mikroskop optikasi | 3 | Ko‘rish maydoni, Abbe chegarasi, fokus chuqurligi formulalari. Preparatlar — 1-daraja sintetik illyustratsiya, haqiqiy mikrofotografiya emas. |

## Fizika
Barcha 12 tajriba 3-daraja: harakat tenglamalari RK4 bilan integrallanadi yoki aniq formulalar (Snellius, Frenel, Gauss, ideal gaz) ishlatiladi. Farazlar har bir tajribaning «Model» qatorida.

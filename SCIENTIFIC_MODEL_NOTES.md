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

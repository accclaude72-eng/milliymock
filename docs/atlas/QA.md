# ATLAS LAB — vizual QA (2026-11-29, 1440×900, «O‘rta» sifat, dev server)

| Tekshiruv | Natija |
|---|---|
| Molecular Studio: etanol presetdan | ✓ to‘g‘ri geometriya, valentlik ✓, funksional guruh «gidroksil» |
| Molecular Studio: H₂O noldan (O qo‘yish → H bilan to‘ldirish → optimallashtirish) | ✓ H–O–H 104,5°, sp³, «burchakli» |
| Bo‘sh ish maydonini birinchi bosish | ✗ → tuzatildi (bo‘sh instanced mesh bosishni «yutib» xato berardi) |
| Titrlash: CH₃COOH 0,1 M / NaOH 0,1 M, 26 mL | ✓ ekv. 25,00 mL, pH₀ 2,88, pKa 4,76, ekv. 8,73; fenolftalein pushti |
| Titrlash kamerasi | ✗ uzoq edi → yaqinlashtirildi |
| Kimyo stoli: shisha | ✗ «sutdek oq» (qalin devorning 4 sirti DoubleSide bilan ustma-ust) → FrontSide + opacity 0,1: shaffof, qirralar ko‘rinadi |
| Umumiy kontrast | ✗ AgX tonal xaritalash yuvilgan rang berdi → ACES Filmic, bloom chegarasi 1,0 |
| Reagent nomlari, gaz yorliqlari, pH/harorat | ✓ |
| Konsol xatolari | ✓ (tuzatishdan keyin yo‘q) |

Tekshirilmagan: telefon o‘lchami (yangi sahifalar), «Ultra» sifatdagi FPS, ruxsat oqimi (migratsiya qo‘llanmagan).

## Molecular Studio qidiruvi — jonli adversarial sinov (2026-11-29)

Skript: `tests/live/molsearch.live.ts` (PubChem va RCSB’ga haqiqiy so‘rovlar). Brauzerda: 1024×768 va 375×812.

| So‘rov | Kutilgan | Natija | Holat |
|---|---|---|---|
| Water, Ethanol, Glucose, Caffeine, Aspirin, Cholesterol, Acetic acid, ATP | PubChem3D konformeri, tekshiruv xatosiz | Shunday (3–74 atom) | ✓ |
| Benzene, phenol (c1ccccc1O) | 3D | Avval «faqat 2D» deb belgilangan edi (tekis molekulada z = 0) → Molfile sarlavhasidagi «3D» o‘qiladigan qilindi | ✓ tuzatildi |
| Sodium chloride / Osh tuzi / NaCl | 2 ta ion, bog‘siz | PubChem’da 3D yo‘q → hisoblangan konformer, belgisi bilan | ✓ |
| Hemoglobin / Gemoglobin | Eksperimental tuzilma | Brauzerda «Tarmoq xatosi»: o‘zbekcha so‘z RCSB matn qidiruviga yuborilgan, 204 javobi JSON xatosiga aylangan → inglizcha kalit, 204 = topilmadi, JSON xatosi alohida xabar | ✓ tuzatildi |
| Hemoglobin (4HHB) | — | 69 ta bog‘ uzunligi ogohlantirishi: 1984-yilgi gem koordinatalarida haqiqiy nuqsonlar → standart yozuv 2DN2 (1,25 Å), 4HHB ro‘yxatda qoldi | ✓ |
| DNA / DNK, insulin, 1CRN | PDB yozuvi | 1BNA, 4INS, 1CRN — tekshiruv xatosiz | ✓ |
| CCO | SMILES sifatida etanol | Avval PubChem sinonimi bo‘yicha boshqa moddaga ketardi → ikkala o‘qilish nomzod sifatida (SMILES birinchi) | ✓ tuzatildi |
| C2H6O, C60 | Bir nechta izomer → tanlash | 12 ta nomzod | ✓ |
| cafein, asprin, cholestrol | Imlo taklifi, tuzilma yo‘q | Mahalliy Levenshtein takliflari + PubChem autocomplete | ✓ |
| 58-08-3 (noto‘g‘ri CAS) | So‘rovsiz rad etish | Nazorat raqami xatosi | ✓ |
| xyzzyqq, air, bo‘sh so‘rov | Halol «topilmadi» | Shunday | ✓ |
| InChI, InChIKey, CID, CAS 50-78-2 | To‘g‘ri modda | Water, Caffeine, Aspirin | ✓ |
| chlorophyll a, vitamin B12 | 3D yozuv yo‘q | Hisoblangan konformer + «stereokimyo tekshirilmagan» ogohlantirishi | ✓ (2-daraja) |
| Yangi qidiruv | Eski molekula yashirinadi | Avval eski xolesterin nomzodlar ostida qolardi → tozalanadi | ✓ tuzatildi |
| Atom bosish (xolesterin O1) | Element, Z, gibridlanish, qo‘shnilar | O, Z = 8, sp³, C22 1,424 Å, H 0,972 Å | ✓ |
| 3Dmol cartoon (2DN2), VDW sirt (xolesterin), 2D formula | Ko‘rinadi | Ko‘rinadi | ✓ |
| Konstruktorga o‘tkazish (aspirin) | Valentlik to‘g‘ri, guruhlar | Murakkab efir, karbon kislota, aromatik halqa | ✓ |

Konsol: ilova xatosi yo‘q; PubChem «topilmadi» uchun qaytaradigan 404 brauzer tomonidan avtomatik yoziladi.
Tekshirilmagan: Ultra sifatda FPS o‘lchovi, haqiqiy telefon qurilmasi (faqat emulyatsiya), 10 000+ atomli yozuvlar.

## ATLAS CHEM xonasi — vizual QA (2026-11-29, 1440×900 emulyatsiya, «O‘rta» sifat)

Brauzer paneli yashirin bo‘lgani uchun sahifa 1 kadr/s ga cheklangan edi — shu sababli FPS bu seansda o‘lchanmadi (o‘lchangan 1,3 kadr/s — brauzer cheklovi, ilova ko‘rsatkichi emas).

| Tekshiruv | Natija | Holat |
|---|---|---|
| Audit (oldin) | Bitta stol bo‘sh oq fazoda, bitta javon, tortish shkafi va xavfsizlik jihozlari yo‘q | — |
| Butun xona ko‘rinishi | Tortish shkafi, asosiy stol, osma shkaf, rakovina + ko‘z yuvish, xavfsizlik dushi, asboblar stoli, chiqindi idishlari, plitkali pol | ✓ |
| Xona juda oq, kontrast past | Pol to‘qroq, shkaf eshiklari ko‘kish-kulrang, devorlar iliqroq, IBL 0,6 → 0,5 | ✓ tuzatildi |
| «Butun xona» kadri tor | Kamera uzoqroq va balandroq; tor ekranlarda masofa aspect bo‘yicha oshadi | ✓ tuzatildi |
| Spektrofotometr va tarozi displeylari ko‘rinmasdi | Displey tekisliklari korpus ichiga botib qolgan edi → korpus qayta qurildi, displeylar sirtga qo‘yildi | ✓ tuzatildi |
| Kashfiyot rejimi: asboblar stolidan tortish shkafiga | Kamera oldingi yo‘nalishni saqlagani uchun shkaf yon devoriga qarab qolardi → endi obyektga old tomondan yaqinlashadi, xona ichida qoladi | ✓ tuzatildi |
| Kashfiyot: spektrofotometr, rakovina, tortish shkafi | Kamera yaqinlashadi, karta: toifa, vazifasi, ishlash tamoyili, birliklar, tajribalar | ✓ |
| Tajriba (HCl + NaOH) xonada | Quyish, pH va harorat ko‘rsatkichlari ishlaydi; kranlar xalaqit bermaydi | ✓ |
| Har bir 3D obyektning katalog kartasi bor | `tests/lab-catalog.test.ts` | ✓ |

Tekshirilmagan: haqiqiy FPS (panel ko‘rinadigan holatda), telefon o‘lchami, «Ultra» sifat.

## Reaksiya dinamikasi profillari — QA (2026-11-29)

Avtomatik: `tests/lab-dynamics.test.ts` (10 test) — har bir misol reaksiyada profil va real davomiylik bor; kamida 5 xil kinetik model; barcha imzolar har xil; ξ monoton, 0 dan boshlanadi; Haber < 20 %, kontakt usuli > 90 %; AgCl BaSO₄ dan tez cho‘kadi; H₂ pufakchalari CO₂ dan mayda.

Brauzerda (panel yashirin — 1 kadr/s; holatlar vaqt shkalasini surib tekshirildi):

| Reaksiya | Kutilgan | Natija |
|---|---|---|
| AgNO₃ + NaCl | Suzmasimon oq bo‘laklar | Ko‘rinadi ✓ |
| BaCl₂ + Na₂SO₄ (o‘sha u da) | Bir tekis sutsimon loyqa | Ko‘rinadi ✓ |
| Zn + HCl | Rux sirtidan mayda pufakchalar | Ko‘rinadi ✓; topilgan nuqson: rux rangi eritmani «rangli» deb hisoblatib, suyuqlik xira ko‘rinardi → faqat idishdagi suyuqlik hisobga olinadi ✓ tuzatildi |
| NaHCO₃ + CH₃COOH | Kolbada ko‘pik «vulqoni» | Ko‘rinadi ✓ |
| N₂ + 3H₂ ⇌ 2NH₃ | Oxirida reaktivlar qoladi | N₂ va H₂ molekulalari qoladi ✓ |
| Tushuntirish paneli | Model, imzo, real vaqt, ξ va tezlik grafigi | Ko‘rinadi ✓ |

Tekshirilmagan: Mg alangasi va tutuni, Cu + AgNO₃ «kumush daraxt», KMnO₄ chirsillashi va natriy harakati — kod va testlar bor, lekin brauzerda ko‘rib chiqilmadi.

## ATLAS BIO xonasi — vizual QA (2026-11-29)

Brauzer paneli yashirin (1 kadr/s), shuning uchun FPS o‘lchanmadi.

| Tekshiruv | Natija | Holat |
|---|---|---|
| Audit (oldin) | Bitta stol, yashil shkaf, bitta devor; 11 ta oddiy jihoz | — |
| Butun xona | Biologik xavfsizlik shkafi, namunalar javoni, raqamli mikroskop monitori, yashil shkafli stol, molekulyar biologiya stoli, DNK modeli, biologik chiqindi qutisi | ✓ |
| Rasm juda oq, pol yashili ko‘rinmasdi | Bio yoritish 0,75 → 0,5, pol to‘qroq | ✓ tuzatildi |
| Steril ish va kultura | Inkubator ichida Petri likopchalari va pushti muhitli flakonlar, displey | ✓ |
| Inkubatorning ochiq tashqi eshigi biologik xavfsizlik shkafi ichiga kirib qolgan edi | Eshik chap tomonga ilmoqlandi, inkubator oldinga surildi | ✓ tuzatildi |
| Molekulyar biologiya stoli | Suv hammomi gel kamerasini to‘sib qo‘ygan edi → joylashuv qayta tuzildi; gel, tok manbai, mikropipetkalar, uchliklar, mikrosentrifuga ko‘rinadi | ✓ tuzatildi |
| Kashfiyot: DNK modeli | Kamera yaqinlashadi; rangli asos juftlari, katta/kichik ariqchalar, karta va «Ochish» tugmasi | ✓ |
| Kashfiyot: skelet | Skelet, miya modeli, xalatlar va qo‘lqop qutilari | ✓ |
| Katalog izchilligi | `tests/lab-catalog.test.ts`: xonadagi har bir obyektning kartasi bor, «Ochish» tugmalari mavjud tablarga olib boradi | ✓ |

Tekshirilmagan: FPS, telefon o‘lchami, avtoklav va o‘simliklar javoni yaqindan.

## Sayt dizayni — QA (2026-11-29)

| Tekshiruv | Natija | Holat |
|---|---|---|
| Bosh sahifa, ATLAS mavzusi, 1440 px | 3D qahramon (kofein + B-DNK), mahsulotlar qatori, 3 laboratoriya kartasi, Molecular Studio qidiruvi, imtihon interfeysi, o‘quv vositalari | ✓ |
| 3D qahramon kesilib qolardi | Konteyner ustun balandligiga cho‘zilgan edi (971 px) → qat’iy balandlik + kamera aspect bo‘yicha | ✓ tuzatildi |
| O‘quv vositalari to‘rida bo‘sh katak | «Do‘stlar» kengaytirildi | ✓ tuzatildi |
| /muhokama va /sertifikat havolalari | Bu yo‘llarda sahifa yo‘q (faqat [id]) → olib tashlandi; test barcha havolalarni tekshiradi | ✓ |
| Firuza urg‘u kontrasti | #0b8fa3 oq fonda 3,84:1 (AA dan past) → #08788a: 5,17:1 | ✓ tuzatildi |
| Guruhlangan menyu, klaviatura bilan | «Virtual fan» fokusda ochiladi | ✓ |
| Telefon 375 px | Gorizontal aylantirish yo‘q (scrollWidth = 375), molekula sig‘adi | ✓ |
| Mobil menyu (oldindan mavjud xato) | Panel balandligi 0,8 px edi: sarlavhadagi backdrop-blur fixed panel uchun konteyner bo‘lib qolgan → aniq balandlik | ✓ tuzatildi |
| Joriy «bahor» mavzusida yangi bo‘limlar | To‘g‘ri ko‘rinadi | ✓ |
| Molecular Studio ?q= havolasi | /lab/molekula?q=Aspirin aspirinni darhol yuklaydi | ✓ |

ATLAS mavzusi faqat shu brauzerda oldindan ko‘rish orqali tekshirildi; saytning jonli mavzusi o‘zgartirilmadi.

## Laboratoriyalar — 2-bosqich QA (2026-12-08)

Brauzer paneli yashirin bo‘lgani uchun sahifa 1 kadr/s ga cheklangan; haqiqiy FPS bu seansda ham o‘lchanmadi. GPU: Intel UHD (integrallashgan).

| Tekshiruv | Natija | Holat |
|---|---|---|
| ATLAS PHYS xonasi (mayatnik) | Grafit/oq xona, 1 cm/10 cm o‘lchov to‘ri, fizik doimiylar va SI taxtalari | ✓ |
| O‘lchov to‘ri chiziqlari ko‘rinmasdi | Chiziqlar qalinlashtirildi, 5 cm oraliq qo‘shildi; fizika yorug‘ligi 0,8 → 0,55 | ✓ tuzatildi |
| Kashfiyot: ossillograf | Sariq sinus signali, generator va tok manbai ko‘rinadi | ✓ |
| Ma’lumot kartasi kichik 3D oynani to‘sardi | Ixchamlashtirildi (balandlik ≤ 42 %, kenglik ≤ 300 px) | ✓ tuzatildi |
| Kashfiyot: optik skameyka, Van de Graaf | Kamera obyektning o‘rtasiga — oyoqlar/ustun tomonga qarardi → baland obyektlar uchun «focusUp» | ✓ tuzatildi |
| Otish tajribasi (ochiq maydon) | Preetham osmon modeli va o‘rilgan maysa yo‘laklari | ✓ |
| /lab sahifasi | Yangi tuzilma, raqamlar ma’lumotlardan; telefon 375 px da gorizontal aylantirish yo‘q | ✓ |
| /lab dev serverda 500 | `npm run build` dev server ishlab turganda .next ni qayta yozgan — server qayta ishga tushirildi; production build xatosiz | ✓ (kod xatosi emas) |
| Moslashuvchan sifat | PerformanceMonitor: FPS 45 dan tushsa DPR pasayadi, 58 dan oshsa ko‘tariladi | qo‘shildi, haqiqiy GPU da o‘lchanmagan |

## Ishlash tezligi — haqiqiy o‘lchov (2026-12-08, Intel UHD Graphics, ekran 1,25×, «O‘rta» sifat)

Panel ko‘rinib turganda o‘lchandi. Brauzer vaqti-vaqti bilan panelni ~1 s ga to‘xtatadi (aniq 1000 ms bo‘shliqlar); ular hisobdan chiqarildi. O‘lchovlar **dev serverda** — production yig‘ilmada React tezroq ishlaydi, shuning uchun bu sonlar yuqori chegara.

| Holat | Kadr vaqti (mediana) | Uzun vazifalar (> 50 ms) | Izoh |
|---|---|---|---|
| Kimyo, kutish | 33,3 ms (≈ 30 FPS) | 5 / 8 s | — |
| Biologiya, kutish | 16,8 ms (60 FPS) | 1 / 8 s | — |
| Fizika (mayatnik), kutish | 16,7 ms (60 FPS) | 0 | — |
| Kimyo, «Past» sifat | 17,1 ms (60 FPS) | 2 / 8 s | sekinlik GPU/piksel hisobida ekanini ko‘rsatdi |
| Chizish chaqiruvlari | kimyo 495, biologiya 460 / kadr | — | farq chaqiruvlar sonida emas |
| **Topilgan xato** | — | — | AutoQuality ruxsatni ekranning o‘zidan baland qo‘yardi (1,25× ekranda 1,43) |
| Kimyo, kutish — tuzatilgandan keyin | **16,8 ms (60 FPS)** | 1 / 8 s | ruxsat 1,20 ≤ 1,25 |
| Kimyo, reaksiya paytida — oldin | 66,6 ms (≈ 15 FPS) | ~25 ta, 60–170 ms | butun sahifa har 90 ms da qayta chizilardi |
| Kimyo, reaksiya paytida — keyin | 33,2 ms (≈ 30 FPS) | 8 ta, 52–254 ms | vaqt ko‘rsatkichi alohida komponentga ajratildi, yorliqlar ≤ 10 marta/s, sheyderlar oldindan kompilyatsiya qilinadi |

Qolgan uzun vazifalar dev yig‘ilmada reaksiya boshlanishida paydo bo‘ladi (yangi zarrachalar, yorliqlar).

### Production yig‘ilma (`next build` + `next start`), shu kompyuter

| Holat | Haqiqiy kadrlar | Kadr vaqti | Uzun vazifalar | Ishonchliligi |
|---|---|---|---|---|
| Kimyo, kutish, «O‘rta» | 325 ta | mediana **16,7 ms**, p90 16,9 ms (**60 FPS**) | 0 | ishonchli namuna |
| Kimyo, reaksiya paytida | 15 ta | — | **0** (dev da 8–25 ta edi) | kadr vaqti ishonchsiz: brauzer panelni deyarli butunlay sekinlashtirdi (10 ta 1 s lik bo‘shliq) |

Xulosa: kimyo xonasi production’da tinch holatda barqaror 60 FPS; reaksiya paytida asosiy oqim bloklanmaydi. Reaksiya paytidagi aniq FPS’ni brauzer paneli sekinlashtirmaydigan muhitda (oddiy brauzer oynasida) qayta o‘lchash kerak.
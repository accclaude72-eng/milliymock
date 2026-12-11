# ATLAS LAB — aktivlar reyestri va litsenziyalar

**Tashqi 3D model, tekstura, HDR yoki rasm fayllari ishlatilmagan.** Barcha aktivlar kod bilan protsedurali yaratiladi va loyiha litsenziyasi ostida (Milliy Mock) tarqatiladi. Tashqi URL’larga tayanadigan aktiv yo‘q.

| ID | Turi | Fayl | Manba | Geometriya / o‘lcham | Optimallashtirish |
|---|---|---|---|---|---|
| glass.beaker-250 | Shisha idish | `components/lab/apparatus.tsx` | Protsedurali (lathe, qalin devor 1,4 mm) | Ø 72 × 96 mm, 56 segment | Bir marta yaratiladi, useMemo |
| glass.erlenmeyer-250 | Shisha idish | `glass.tsx`, `apparatus.tsx` | Protsedurali | Ø 87 × 135 mm | — |
| glass.test-tube | Shisha idish | `apparatus.tsx` | Protsedurali | 16 × 150 mm, devor 0,9 mm | — |
| glass.burette-50 | Shisha idish | `glass.tsx` | Protsedurali | Ø 12 × 620 mm, 50 belgisi | Belgilar — oddiy meshlar |
| liquid.meniscus | Suyuqlik | `glass.tsx` | Protsedurali (kapillyar egri) | 0,1 mm qadamda qayta quriladi | — |
| env.room-ibl | Atrof yoritish | `lighting.tsx` | three.js `RoomEnvironment` (MIT) | PMREM | Mahalliy, tarmoq so‘rovi yo‘q |
| equip.* (stend, gorelka, tarozi, mikroskop…) | Jihozlar | `apparatus.tsx`, `bio-bench.tsx`, `phys-scenes.tsx` | Protsedurali | — | Instancing (javon shishalari) |
| bio.cell.*, bio.anatomy.*, bio.brain.* | Biologik modellar | `bio/*.tsx` | Protsedurali, sxematik | — | Instanced ribosomalar |
| bio.nucleic.* | DNK/RNK | `bio/nucleic-scene.tsx` | Protsedurali (o‘lchangan spiral parametrlari) | 1 birlik = 1 nm | Instanced asoslar |
| micro.samples.* | Mikroskop preparatlari | `lib/lab/bio/microscope.ts` | Protsedurali (seed asosida, real o‘lchamda) | Kafel (tile) bo‘yicha generatsiya | Ko‘rinmaydigan mayda obyektlar «haze» bilan almashtiriladi |
| room.chem.* (devorlar, pol, shift, yoritgichlar, deraza) | ATLAS CHEM xonasi | `chem-room.tsx` | Protsedurali | 5,4 × 5,5 × 2,75 m | Canvas teksturalar (vinil pol 600 mm, devor plitkasi 100 mm) |
| equip.hood | Tortish shkafi | `equipment.tsx` | Protsedurali | 1200 × 800 mm, oyna 38 cm ochiq | Katta oynalar arzon shaffof material bilan |
| equip.reflux, rbflask, condenser, sepfunnel, funnel, watchglass, petri | Shisha idishlar | `equipment.tsx` | Protsedurali (lathe, qalin devor) | Real o‘lchamda | — |
| equip.balance, spectro, centrifuge, phmeter, conductivity | Asboblar | `equipment.tsx` | Protsedurali, displeylar canvas’da | Real o‘lchamda | Emissive displeylar |
| equip.sink, eyewash, shower, extinguisher, firstaid, turret, wastecan, wallcab | Xona jihozlari | `equipment.tsx` | Protsedurali | — | — |
| room.bio.* (devorlar, pol, dumaloq yoritgichlar, deraza) | ATLAS BIO xonasi | `bio/bio-room.tsx` | Protsedurali | 5,4 × 5,5 × 2,8 m | Canvas tekstura (yashil-kulrang vinil) |
| bio.biosafety, incubator, freezer, autoclave, growshelf | Kultura jihozlari | `bio/bio-equipment.tsx` | Protsedurali, displeylar canvas’da | Real o‘lchamda | — |
| bio.pcr, gel, micropipette, microfuge, vortex, waterbath, digiscope | Molekulyar biologiya / mikroskopiya | `bio/bio-equipment.tsx` | Protsedurali; gel chiziqlari va piyoz hujayralari tasviri canvas’da chizilgan, **sintetik tasvir** deb belgilangan | Real o‘lchamda | — |
| bio.dnamodel, skeleton, brainmodel | Modellar | `bio/bio-equipment.tsx` | Protsedurali, sxematik (DNK nisbatlari real B-DNK parametrlariga mos) | DNK ≈ 1 : 10⁸, skelet 1,7 m | — |
| room.phys.*, phys.oscilloscope, funcgen, psu, multimeter, opticalbench, vandegraaff | ATLAS PHYS xonasi | `phys/phys-room.tsx` | Protsedurali; taxtalar va displeylar canvas’da | Real o‘lchamda | — |
| phys.sky | Ochiq maydon osmoni | `phys/phys-scenes.tsx` | drei `Sky` (Preetham modeli, MIT) | — | Shader, tekstura yo‘q |
| ui.signs | Xavfsizlik belgilari | `room-kit.tsx` | Canvas’da chiziladi, ISO 7010 rang sxemasi (piktogrammalar soddalashtirilgan, rasmiy ISO tasvirlari emas) | — | — |
| ui.labels | Yozuvlar | `apparatus.tsx` (`TextSprite`) | Canvas’da chiziladi | — | Tekstura unmount’da dispose qilinadi |

## Kutubxonalar
three (MIT), @react-three/fiber (MIT), @react-three/drei (MIT), postprocessing (Zlib), @react-three/postprocessing (MIT), 3dmol (BSD-3-Clause, faqat Molecular Studio sahifasida dinamik yuklanadi), three-mesh-bvh (MIT), @react-three/rapier (MIT) va @dimforge/rapier3d-compat (Apache-2.0; WebAssembly fizika dvigateli, faqat fizika laboratoriyasining «Fizika dvigateli» tajribalarida dinamik yuklanadi).

## Tashqi ma’lumotlar
PubChem ma’lumotlari ochiq (NCBI siyosati, https://www.ncbi.nlm.nih.gov/home/about/policies/), RCSB PDB ma’lumotlari CC0 1.0. Molekula koordinatalari foydalanuvchi brauzerida so‘rov bo‘yicha yuklanadi, serverda saqlanmaydi.

## Kelajakdagi tashqi aktivlar uchun qoida
Har bir tashqi aktiv qo‘shishdan oldin: litsenziya tekshiriladi, fayl `public/assets/…` ichida mahalliy saqlanadi (tashqi URL emas), shu jadvalga manba, muallif va atribusiya talabi bilan yoziladi, glTF fayllar `gltf-transform` bilan siqiladi.

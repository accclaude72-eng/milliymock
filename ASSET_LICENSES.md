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
| ui.labels | Yozuvlar | `apparatus.tsx` (`TextSprite`) | Canvas’da chiziladi | — | Tekstura unmount’da dispose qilinadi |

## Kutubxonalar
three (MIT), @react-three/fiber (MIT), @react-three/drei (MIT), postprocessing (Zlib), @react-three/postprocessing (MIT).

## Kelajakdagi tashqi aktivlar uchun qoida
Har bir tashqi aktiv qo‘shishdan oldin: litsenziya tekshiriladi, fayl `public/assets/…` ichida mahalliy saqlanadi (tashqi URL emas), shu jadvalga manba, muallif va atribusiya talabi bilan yoziladi, glTF fayllar `gltf-transform` bilan siqiladi.

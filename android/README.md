# Milliy Mock — Android ilovalar

Uchta alohida, to‘liq native (Kotlin + Jetpack Compose) ilova. Hammasi saytning API’si orqali
(`https://bestacademyweb.vercel.app/api/school/...`) jonli Supabase bazasiga ulanadi. Ilovalarda hech qanday
kalit yoki maxfiy ma’lumot yo‘q — kirish server orqali bo‘ladi.

| Modul     | Ilova          | Paket                  | Kirish                                   |
|-----------|----------------|------------------------|------------------------------------------|
| `student` | Milliy Mock    | `uz.milliymock.student`| Saytdagi ID/email + parol                |
| `parent`  | MM Ota-ona     | `uz.milliymock.parent` | Farzandning login + paroli (faqat ko‘rish)|
| `teacher` | MM O‘qituvchi  | `uz.milliymock.teacher`| Admin yaratgan login + parol             |

`core` — umumiy kod: API mijozi, sessiya, dizayn komponentlari, grafik.

## Yig‘ish

```bash
./build-apks.sh            # tayyor APK'lar ../APK va ../public/ilovalar ga ko‘chiriladi
./build-apks.sh -Pmm.base=http://10.0.2.2:3005   # emulyatorda lokal dev serverga ulash
```

Release imzo kaliti `keystore/milliymock-release.jks` va parollari `keystore.properties` da (ikkalasi ham git’ga
kirmaydi). **Ularni xavfsiz joyda zaxiralang**: kalit yo‘qolsa, ilovaning yangi versiyasini eski versiya ustidan
o‘rnatib bo‘lmaydi.

## Xavfsizlik

- O‘quvchi/o‘qituvchi: Supabase sessiyasi server orqali olinadi, ilovaning maxfiy xotirasida saqlanadi, muddati
  tugashidan oldin yangilanadi.
- Ota-ona: farzand paroli bilan kiradi, lekin server farzand sessiyasini bermaydi — faqat 30 kunlik, faqat
  natijalarni o‘qiydigan imzolangan token beradi. U bilan o‘quvchi ilovasiga yoki saytga kirib bo‘lmaydi.
- 3D laboratoriyalar o‘quvchi ilovasi ichida WebView’da ochiladi; sessiya sahifa skriptlaridan oldin yoziladi.

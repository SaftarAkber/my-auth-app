# Tworing — DESIGN.md

Təhsil platforması (müəllim · tələbə · admin). İstinad: Notion (oxunaqlı, sakit məzmun) və Airbnb (mehriban kartlar) DESIGN.md faylları ([VoltAgent/awesome-design-md](https://github.com/VoltAgent/awesome-design-md), MIT) — prinsiplər götürülüb, brend Tworing-indir.

## Brend
- Ad: **Tworing** (Turinqə işarə: "two ring"). Loqo: dəniz göyü kvadratda nöqtəli tor üzərində yumru "T" (`src/components/Logo.tsx`).
- Əsas rəng: dəniz göyü `#1e3a5f` — yalnız əsas hərəkət (əsas düymə, aktiv vəziyyət).

## Rənglər (CSS dəyişənləri, `src/app/globals.css`)
| Rol | Dəyər |
|---|---|
| bg (səhifə) | `#fbfbfa` + çox incə nöqtəli naxış |
| surface (kart) | `#ffffff` |
| surface-2 / yan panel | `#f1f1ef` / `#f7f7f5` |
| line / line-strong | `#e9e9e7` / `#dcdcd8` |
| ink / muted | `#1f2328` / `#5f6368` |
| brand / hover | `#1e3a5f` / `#132a47` |
| ok / bad / warn / info | `#2f7d5b` / `#b4433b` / `#b7791f` / `#2c6bb3` |
| Məna tintləri ("Bu gün" kartları) | qırmızımtıl `#fbe4e8` = vaxt · göy `#e1eefb` = davam et · sarı `#fbf3d0` = sınaq/yarış/coin · nanə `#ddf3e8` = hazır |

## Tipoqrafiya
- **Inter** (Azərbaycan hərflərinin hamısı: ə Ə ğ ı İ ö ş ü ç). Başlıq 600, mətn 400, düymə 500. `font-extrabold` = 700 (ağır deyil).
- Səhifə başlığı 28px/600, bölmə başlığı 18px/600, mətn 14–16px, sətir hündürlüyü ~1.55.
- Karusel afişalarında başlıq şrifti: Anton (`--font-poster`).

## Forma və dərinlik
- Düymə və sahə: **8px**. Kart: **12px**. Nişan: tam yumru.
- Dərinlik xətlə verilir (1px `line`); kölgə yalnız menyu, pəncərə və bildirişdə.

## Komponentlər
- **Düymələr:** əsas — göy dolu; ikinci — ağ + çərçivə; təhlükə — qırmızı çərçivə.
- **Tablar:** alt xəttli (aktiv: göy 2px xətt + tünd mətn); `Tabs` / `FolderTabs` (`ui.tsx`).
- **Nişanlar:** məlumat — boz; status — dolu rəngli (düzgün/yanlış/qaralama).
- **Sahələr:** şəxsi məlumatda üzən etiket (`FloatInput`), qalan yerlərdə etiket üstdə.
- **Pəncərə:** telefonda aşağıdan qalxan vərəq, kompüterdə mərkəzdə. **Bildiriş:** yuxarı ortada tünd hap.
- **Boş vəziyyət:** kiçik rəngli səhnə + başlıq + düymə. **Yüklənmə:** boz parıldayan bloklar.

## Quruluş (IA)
- **Kompüter:** solda 248px yan panel (Notion), üstdə 56px zolaq (axtarış ortada, dil bayrağı, bildirişlər).
  - Tələbə: Ana səhifə · Bildirişlər · **Qruplarım** (hər qrup ayrıca) · **Məşq** (Testlər, Tapşırıqlar, Nəticələrim) · **Kəşf et** (Müəllimlər, Videolar, Mağaza) · altda coin balansı və profil.
  - Müəllim: **+ Yarat** · Ana səhifə · Bildirişlər · **Qruplar** · **Məzmun** (Mövzular, Test paketləri, Videolar) · **İzləmə** (Tələbələr, Nəticələr, Mağaza).
  - Admin: Panel, İstifadəçilər, Məzmun, Karusel, Sancaqlar, Silinənlər, Sayt.
- **Telefon:** altda 5 bölmə — tələbə: Ana · Qruplar · Məşq · Kəşf · Profil; müəllim: Ana · Qruplar · Məzmun · İzləmə · Profil.
- **Tələbə ana səhifəsi:** salam → "Bu gün" (tapşırıq geri sayımı · yarımçıq test · aylıq sınaq) → karusel → qruplar → paylaşımlar; sağda son bildirişlər və müəllimlər.
- **Müəllim ana səhifəsi:** salam → 4 göstərici → diqqət tələb edən müraciətlər → son nəticələr.

## Qaydalar
- Biznes məntiqi (kim nəyi görür, testlər, banklar, aylıq sınaq, coin, analiz) dizayn dəyişikliyində toxunulmur.
- Mətn kontrastı ≥ 4.5:1. Toxunma sahəsi ≥ 40px. Azaldılmış hərəkət seçilibsə animasiyalar söndürülür.

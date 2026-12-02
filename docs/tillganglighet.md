# Tillgänglighet (NFR-08)

Mål: WCAG 2.1 AA för handläggar-UI:t.

## Genomgång 2026-12-01

| Område | Status | Kommentar |
| --- | --- | --- |
| Tangentbord | OK | j/k/Enter i kö, r/i/a/s i ärende; fokus synlig via `:focus-visible` |
| Skip-länk | OK | "Hoppa till innehållet" → `#tk-main` |
| Kontrast | OK | Text `#13212b` / muted `#4a5c68` på `#f3f6f4`; accent `#0f6b5c` |
| Ikoner | OK | Dekorativa `wa-icon` har `aria-hidden`; knappar har `aria-label` där text saknas |
| Landmarker | OK | `nav` med `aria-label`, `main` med id |
| Rörelse | OK | `prefers-reduced-motion` stänger av animationer |
| Formulär | Delvis | Web Awesome-fält har labels; fortsätt granska admin-vyer manuellt |

## Manuell checklista före release

1. Tabba genom inloggning → kö → ärende utan mus.
2. Zooma 200 %: ingen horisontell scroll på huvudflöden.
3. Skärmläsare (VoiceOver): kölistans valda rad och notisknapp läses upp.
4. Kontrastkontroll på status-/prioritetsbadges mot bakgrund.

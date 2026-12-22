# Trasy – aplikacja dla kierowców i dyspozytora

Aplikacja mobilna do codziennych dostaw. Biuro układa trasę, a kierowca widzi ją na telefonie, zalicza punkty i rozlicza gotówkę. Zmiany są widoczne na drugim telefonie na żywo.

| Logowanie | Panel dyspozytora | Trasa kierowcy |
|---|---|---|
| ![Ekran logowania](docs/logowanie.png) | ![Panel dyspozytora](docs/admin.png) | ![Trasa kierowcy](docs/kierowca.png) |

**[Otwórz demo w przeglądarce](https://kacpero1406.github.io/delivery-routes/)** (zakładka Administrator: `demo` / `demo`)

*Zrzuty pokazują tryb demo. Wszystkie dane są fikcyjne.*

## Funkcje

**Kierowca**
- podgląd trasy na mapie i nawigacja do punktu w Google Maps
- start pracy z zapisaną godziną
- zaliczanie punktów albo pominięcie z podaniem powodu
- rozliczenie gotówki na koniec trasy

**Dyspozytor**
- podgląd wszystkich kierowców na żywo i alarmy
- edycja punktów, okien dostawy i notatek
- szacowanie kilometrów po drogach (OSRM), a bez sieci w linii prostej
- przekazanie trwającej trasy innemu kierowcy
- raport PDF z rozliczeniem

## Uruchomienie

```bash
npm install
npx expo start
```

Bez konfiguracji aplikacja działa w trybie demo: login `demo`, hasło `demo`, a dane zostają na urządzeniu. Aby włączyć synchronizację, skopiuj `.env.example` do `.env` i wpisz dane własnego projektu Firebase. Reguły bazy są w `firestore.rules`.

```bash
npx eas-cli build -p android --profile preview       # plik .apk
```

## Jak to działa

```mermaid
flowchart LR
    K[Telefon kierowcy] <-->|na żywo| F[(Firestore)]
    D[Panel dyspozytora] <-->|na żywo| F
    K -.->|bez Firebase| L[(AsyncStorage)]
    D --> O[OSRM: kilometry]
    K --> G[Google Maps: nawigacja]
```

Ciekawsze miejsca w kodzie:
- `src/backend.js`: dwa wymienne magazyny danych (chmura i lokalny) z tym samym interfejsem
- `src/store.js`: zapis w transakcjach, dzięki czemu edycja trasy w biurze nie kasuje postępu kierowcy
- `src/utils.js`: harmonogram, okna dostaw i rozliczenie gotówki, pokryte testami

## Ograniczenia

To wersja demonstracyjna na fikcyjnych danych. Znane ograniczenia:
- Logowanie dyspozytora jest sprawdzane w aplikacji, a zmienne `EXPO_PUBLIC_*` trafiają do pliku APK. Do użytku produkcyjnego trzeba przenieść je do Firebase Authentication z rolami.
- Reguły Firestore wymagają zalogowania (także anonimowego), ale nie rozróżniają jeszcze kierowcy i dyspozytora.

## Testy

```bash
npm test
```

## Technologie

React Native, Expo, Firebase (Firestore, Auth), Leaflet i OpenStreetMap, EAS Build.

---

[Więcej moich projektów](https://github.com/Kacpero1406)

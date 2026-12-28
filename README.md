# SeekFit

An Android app for your wardrobe: keep photos of your clothes, combine them into outfits, and plan what to wear in a calendar that shows the weather.

![Wardrobe, outfit, calendar, weather switch and statistics](docs/images/version-2.png)

> Version 2 is a complete rewrite and is still in development. Version 1, the original student project, is on the [`main`](https://github.com/cinnmnm/SeekFit/tree/main) branch and is described in the [wiki](https://github.com/cinnmnm/SeekFit/wiki).

## What works now

- **Clothes**: add many photos at once or use the camera; category, colour, size, material, care symbols, price, status and your own tags
- **Outfits**: put clothes together, with your own photo or a cover made from the clothes
- **Search and filters**: including outfits that contain chosen clothes
- **Calendar**: outfits and weather for each day, with notes and more than one outfit a day
- **Weather switch**: when you plan a day, show only outfits that match its weather
- **Statistics**: times worn, last worn, cost per wear, and clothes you have not worn
- **Background removal**: tap a piece of clothing to cut it out, on the phone itself, and fix it with a hard or soft brush
- **Colour adjustment**: brightness, contrast, highlights, shadows, saturation, warmth and tint, which can be changed again later
- **Accounts and backup**: optional, by invitation, with automatic backup to your own [server](server) and everything back on a new phone

Everything is stored on the phone and works offline.

## Not done yet

Photo colour adjustment, export, dark theme, and the second-hand shop map.

## Development

You need Node.js 22.13 or newer and the Android SDK.

```sh
cd mobile
npm install
npm start          # then open it in Expo Go or an emulator (without background removal and colour adjustment)
npm run typecheck
npm test
```

| Folder in `mobile/` | Contents |
|---|---|
| `src/app` | Screens; each file is one route |
| `src/ui` | Shared interface parts |
| `src/data` | Local SQLite database and app state |
| `src/lib` | Dates, filters, weather and photos |
| `modules/cutout` | Native Android part of the background removal, with its model, and of the colour adjustment |
| `tests` | Tests for the logic and the database |

Weather data by [Open-Meteo](https://open-meteo.com/).

## Credits

Version 1 was made by Tia Rapo, Anna Zalesińska, Mateusz Juszczak, Cristian Rotar, Bartul Kajmak and Kyrylo Rotan for the Software Engineering course at the Faculty of Electrical Engineering and Computing, University of Zagreb.

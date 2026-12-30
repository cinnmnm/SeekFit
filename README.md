# SeekFit

An Android app for your wardrobe: keep photos of your clothes, combine them into outfits, and plan what to wear in a calendar that shows the weather.

![Wardrobe, outfit, calendar, weather switch and statistics](docs/images/version-2.png)

> Version 2 is a complete rewrite. Version 1, the original student project, is [still in the history](https://github.com/cinnmnm/SeekFit/tree/4c24bbbcc5b1952a555d828e6e11ac9fd74748d6) and is described in the [wiki](https://github.com/cinnmnm/SeekFit/wiki).

**Contents:** [Features](#features) · [How to use it](#how-to-use-it) · [Accounts for others](#accounts-for-others) · [Development](#development)

## Features

- **Clothes** with photo, category, colours, size, material, care symbols, brand, price, status and your own tags
- **Outfits** with your own photo, a collage of the clothes, or your own arrangement of them
- **Background removal** on the phone itself, by tapping or with a brush
- **Colour adjustment** and cropping of photos
- **Galleries** you can search, filter, sort, and put in your own order
- **Calendar** with outfits, notes and the weather for each day
- **Weather switch** that shows only outfits for the weather of the day you are planning
- **Laundry** list, and an **evening reminder** at a time you choose
- **Statistics**: times worn, last worn, cost per wear, and clothes you do not wear
- **Backup** to your own [server](server): optional, automatic, and by invitation only

Everything is stored on the phone and works offline. Only the weather, the city search and the backup need the internet.

Not there yet: export, a dark theme, and the second-hand shop map.

## How to use it

### Add clothes

1. In **Wardrobe**, tap **+** and choose **Clothes from your photos** (you can pick many at once) or **Clothes with the camera**.
2. Choose a category. Everything else is optional. For a colour that is not in the list, tap **+ Your own colour** and pick it from the photo, from the palette, or by its hex value.
3. Tap **Save**, or **Save and next** when you picked several photos.

To change a piece later, open it and tap **Edit**.

### Improve a photo

The buttons on the photo in the edit screen:

| Button | What it does |
|---|---|
| **Remove the background** | Tap the piece of clothing to select it, then tap wherever something is missing. Choose **Remove** to take parts away again. For details, switch to **Brush** and set its size and a hard or soft edge; it paints a little above your finger, so that you can see it. Zoom with two fingers. |
| **Adjust the colours** | Sliders for brightness, contrast, highlights, shadows, saturation, warmth and tint. Hold the photo to compare it with the original. |
| **Crop the photo** | **Gallery shape** fits the gallery exactly, **Free** allows any shape. |

The original is kept. You can go on with a cut-out or with the colours later, or choose **Bring the background back**.

### Make outfits

Tap **+**, then **Outfits from your photos** or **Outfit from your clothes**. Add the clothes that belong to it: they work like tags, and make it possible to find the outfit by its clothes.

An outfit without a photo shows a collage. With **Arrange the clothes** you place them yourself: drag to move, and use two fingers to resize and turn. This looks best with clothes whose background is removed.

Fill in **Temperature** and **Weather** if you want to use the weather switch.

### Find things

- Type in the search field, or tap the filter icon for filters and **Sort by**.
- For outfits, **Contains these clothes** finds everything with **All of them** or **Any of them**.
- To use your own order, hold an item and drag it. This works while **Sort by** is **My order**.

### Plan and keep track

- In **Calendar**, tap a day and add one or more outfits, for the past or the future. You can add a note to each.
- While you choose an outfit, **Matches the weather** hides those that do not suit that day.
- For the weather, set your place once in **More → Weather location**.
- The shortest way for today is **+ → What I am wearing today**, or **Wearing it today** on an outfit.
- **Stats** counts the days in the calendar, and with a price also shows the cost per wear.

### Laundry

After wearing an outfit, open the day and tap **Mark for laundry**, then tick what needs washing. The washing machine icon in **Wardrobe** shows what is there. When it is done, tap **Everything is clean**. You can also set a piece to **Laundry**, **Borrowed** or **Broken** by editing it.

### Evening reminder

Turn it on in **More**, then tap **Remind me at** to choose the time. It comes only when today or tomorrow has no outfit yet. Android can deliver it a few minutes late.

### Back up and move to a new phone

1. In **More**, tap **Not backed up**, choose **Create account**, and enter the invitation code you were given.
2. From then on everything is backed up by itself. **All backed up** means that nothing is waiting.
3. On a new phone, tap **Sign in** and your wardrobe comes back.

You can be signed in on one phone at a time. An account has room for 2000 photos; hidden originals do not count. If you forget your password, the person who runs the server can set a new one.

## Accounts for others

The person who runs the [server](server) makes one code for each new account, on the server:

```sh
sudo seekfit invite                            # a code for one new account
sudo seekfit password someone@example.org      # set a new password
sudo seekfit limit someone@example.org 3000    # more room for photos
```

How to install the server is described in [its own guide](server/README.md).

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

### Release builds

Updates install only over an app signed with the same key. `node scripts/new-signing-key.mjs` makes the permanent key once, in `SeekFit-signing` in your home folder (or the folder in `SEEKFIT_SIGNING`). Keep a copy of that folder; it never belongs in the repository. Without it, builds are signed with the public debug key.

The logo is sized for phones with square icons. Set `ROUND_ICON=1` for `npx expo prebuild` to get a smaller one, for phones that cut icons into circles.

Weather data by [Open-Meteo](https://open-meteo.com/).

## Credits

Version 1 was made by Tia Rapo, Anna Zalesińska, Mateusz Juszczak, Cristian Rotar, Bartul Kajmak and Kyrylo Rotan for the Software Engineering course at the Faculty of Electrical Engineering and Computing, University of Zagreb.
